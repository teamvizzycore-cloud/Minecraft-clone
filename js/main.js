// Main Game Loop, UI, Crafting, Particles, Dropped Items, and Persistence

window.MC = window.MC || {};

(() => {
  const B = MC.Blocks.ID;
  const SAVE_KEY = 'voxelcraft_save_v1';

  const canvas = document.getElementById('game-canvas');
  const hudEl = document.getElementById('hud');
  const debugEl = document.getElementById('debug-overlay');
  const toastEl = document.getElementById('toast');
  const screenOverlay = document.getElementById('screen-overlay');
  const hotbarEl = document.getElementById('hotbar');
  const itemLabelEl = document.getElementById('item-label');
  const heartsBar = document.getElementById('hearts-bar');
  const hungerBar = document.getElementById('hunger-bar');
  const oxygenBar = document.getElementById('oxygen-bar');

  const menuModal = document.getElementById('menu-modal');
  const btnPlay = document.getElementById('btn-play');
  const btnMode = document.getElementById('btn-mode');
  const btnNewWorld = document.getElementById('btn-new-world');
  const btnSaveWorld = document.getElementById('btn-save-world');
  const renderDistInput = document.getElementById('render-dist');
  const renderDistVal = document.getElementById('render-dist-val');
  const seedInput = document.getElementById('seed-input');

  const invModal = document.getElementById('inventory-modal');
  const invTitle = document.getElementById('inv-title');
  const craftLabel = document.getElementById('craft-label');
  const craftGridEl = document.getElementById('craft-grid');
  const craftOutEl = document.getElementById('craft-output');
  const invMainEl = document.getElementById('inv-main-grid');
  const invHotbarEl = document.getElementById('inv-hotbar-grid');
  const recipeBookEl = document.getElementById('recipe-book');
  const recipeBookLabel = document.getElementById('recipe-book-label');
  const btnCloseInv = document.getElementById('btn-close-inv');
  const heldCursorEl = document.getElementById('held-cursor');

  const renderer = new MC.Renderer.Renderer(canvas);
  const world = new MC.World.World(133742);
  const player = new MC.Player.Player();

  world.onMeshReady = (chunk, data) => renderer.uploadChunkMesh(chunk, data);
  world.onChunkDispose = (chunk) => renderer.disposeChunk(chunk);

  let renderDist = 5;
  let timeOfDay = 0.22; // Start mid-morning
  let elapsed = 0;
  let paused = true;
  let invOpen = false;
  let craftSize = 2;
  let craftGrid = new Array(9).fill(null);
  let heldItem = null; // Cursor item when moving slots in inventory
  let showDebug = false;
  let toastTimer = 0;
  let itemLabelTimer = 0;

  // Mining & combat/particles state
  const keys = {};
  let mouseDownLeft = false;
  let mouseDownRight = false;
  let placeCooldown = 0;
  let lastSpaceTime = 0;
  let miningTargetKey = '';
  let miningTime = 0;
  let miningDuration = 1;
  let breakProgress = 0;

  const particles = [];
  const drops = [];
  const tntQueue = []; // { x, y, z, fuse }

  let fps = 60;
  let frameCount = 0;
  let fpsTimer = 0;

  function showToast(msg, dur = 2.4) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    toastTimer = dur;
  }

  function showItemLabel() {
    const s = player.getSelectedSlot();
    itemLabelEl.textContent = s && s.id > 0 ? MC.Blocks.get(s.id).name : '';
    itemLabelTimer = 2.0;
  }

  function initWorld(newSeed, resetPlayer = true, savedData = null) {
    for (const chunk of world.chunks.values()) renderer.disposeChunk(chunk);
    world.chunks.clear();
    world.modified.clear();
    world.meshQueue = [];
    world.meshQueueSet.clear();
    particles.length = 0;
    drops.length = 0;
    tntQueue.length = 0;

    world.setSeed(newSeed);
    if (savedData && savedData.edits) {
      world.loadEdits(savedData.edits);
    }

    if (resetPlayer) {
      // Find a dry spawn near (0, 0)
      let sx = 0, sz = 0;
      for (let r = 0; r < 64; r += 4) {
        const col = world.getColumnSurface(r, r);
        if (col.sy > MC.World.SEA_LEVEL + 1) { sx = r; sz = r; break; }
      }
      const sy = world.getColumnSurface(sx, sz).sy;
      player.x = sx + 0.5;
      player.z = sz + 0.5;
      player.y = sy + 2;
      player.vx = player.vy = player.vz = 0;
      player.maxFallY = player.y;
      player.resetInventory(player.creative ? 'creative' : 'survival');
    } else if (savedData && savedData.player) {
      player.deserialize(savedData.player);
    }

    world.preloadSpawn(player.x, player.z, 3);
    seedInput.value = String(world.seed);
    updateModeButton();
    renderHUD();
  }

  function saveWorld() {
    try {
      const data = world.serializeState(player);
      data.timeOfDay = timeOfDay;
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      showToast('World saved!');
    } catch (e) {
      showToast('Save failed (storage limit)');
    }
  }

  function tryLoadSavedWorld() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data.timeOfDay !== undefined) timeOfDay = data.timeOfDay;
      initWorld(data.seed || 133742, false, data);
      return true;
    } catch {
      return false;
    }
  }

  function updateModeButton() {
    btnMode.textContent = `Mode: ${player.creative ? 'Creative' : 'Survival'}`;
  }

  function toggleMode() {
    const nextCreative = !player.creative;
    player.creative = nextCreative;
    player.flying = nextCreative;
    if (nextCreative) {
      player.health = player.maxHealth;
      player.hunger = player.maxHunger;
    }
    updateModeButton();
    renderHUD();
    if (invOpen) renderInventoryUI();
    showToast(nextCreative ? 'Creative Mode (Flight + Infinite Blocks)' : 'Survival Mode');
  }

  // HUD Rendering
  function renderHotbar() {
    hotbarEl.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot' + (i === player.selectedSlot ? ' active' : '');
      const key = document.createElement('span');
      key.className = 'slot-key';
      key.textContent = i + 1;
      slot.appendChild(key);

      const item = player.hotbar[i];
      if (item && item.id > 0) {
        const img = document.createElement('img');
        img.className = 'slot-icon';
        img.src = MC.Textures.getItemIconURL(item.id);
        slot.appendChild(img);
        if (item.count > 1) {
          const cnt = document.createElement('span');
          cnt.className = 'slot-count';
          cnt.textContent = item.count;
          slot.appendChild(cnt);
        }
      }
      hotbarEl.appendChild(slot);
    }
  }

  function renderStatusBars() {
    if (player.creative) {
      heartsBar.classList.add('hidden');
      hungerBar.classList.add('hidden');
      oxygenBar.classList.add('hidden');
      return;
    }
    heartsBar.classList.remove('hidden');
    hungerBar.classList.remove('hidden');

    heartsBar.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const sp = document.createElement('span');
      const hpVal = player.health - i * 2;
      sp.className = 'stat-icon ' + (hpVal >= 2 ? 'heart-full' : hpVal === 1 ? 'heart-half' : 'heart-empty');
      sp.textContent = '♥';
      heartsBar.appendChild(sp);
    }

    hungerBar.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const sp = document.createElement('span');
      const fVal = player.hunger - i * 2;
      sp.className = 'stat-icon ' + (fVal >= 1 ? 'food-full' : 'food-empty');
      sp.textContent = '🍖';
      hungerBar.appendChild(sp);
    }

    if (player.headInWater) {
      oxygenBar.classList.remove('hidden');
      oxygenBar.innerHTML = '';
      for (let i = 0; i < 10; i++) {
        const sp = document.createElement('span');
        sp.className = 'stat-icon ' + (i < player.oxygen ? 'bubble-full' : 'bubble-empty');
        sp.textContent = '●';
        oxygenBar.appendChild(sp);
      }
    } else {
      oxygenBar.classList.add('hidden');
    }
  }

  function renderHUD() {
    renderHotbar();
    renderStatusBars();
  }

  // Inventory & Crafting UI
  function openInventory(size = 2) {
    craftSize = size;
    invOpen = true;
    paused = true;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    invModal.classList.remove('hidden');
    hudEl.classList.add('hidden');
    invTitle.textContent = player.creative
      ? 'Creative Inventory'
      : (size === 3 ? 'Crafting Table (3x3)' : 'Inventory & Crafting');
    craftLabel.textContent = size === 3 ? 'Crafting (3x3)' : 'Crafting (2x2)';
    craftGridEl.className = 'craft-grid ' + (size === 3 ? 'grid-3x3' : 'grid-2x2');
    recipeBookLabel.textContent = player.creative
      ? 'Creative Palette (Click to Add)'
      : 'Recipe Book (Click to Craft)';
    renderInventoryUI();
  }

  function closeInventory() {
    // Return crafting grid items & held item to player
    for (let i = 0; i < craftGrid.length; i++) {
      if (craftGrid[i]) {
        player.addItem(craftGrid[i].id, craftGrid[i].count);
        craftGrid[i] = null;
      }
    }
    if (heldItem) {
      player.addItem(heldItem.id, heldItem.count);
      heldItem = null;
    }
    updateHeldCursor();
    invOpen = false;
    paused = false;
    invModal.classList.add('hidden');
    hudEl.classList.remove('hidden');
    renderHUD();
    safePointerLock();
  }

  function safePointerLock() {
    try {
      if (canvas.requestPointerLock) {
        const res = canvas.requestPointerLock();
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {}
  }

  function updateHeldCursor() {
    if (!heldItem) {
      heldCursorEl.classList.add('hidden');
      heldCursorEl.innerHTML = '';
      return;
    }
    heldCursorEl.classList.remove('hidden');
    heldCursorEl.innerHTML = `<img src="${MC.Textures.getItemIconURL(heldItem.id)}" />` +
      (heldItem.count > 1 ? `<span class="slot-count">${heldItem.count}</span>` : '');
  }

  function makeSlotEl(item, onClick) {
    const el = document.createElement('div');
    el.className = 'slot';
    if (item && item.id > 0) {
      el.title = MC.Blocks.get(item.id).name;
      const img = document.createElement('img');
      img.className = 'slot-icon';
      img.src = MC.Textures.getItemIconURL(item.id);
      el.appendChild(img);
      if (item.count > 1) {
        const cnt = document.createElement('span');
        cnt.className = 'slot-count';
        cnt.textContent = item.count;
        el.appendChild(cnt);
      }
    }
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      onClick(e.button === 2);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return el;
  }

  function handleSlotClick(arr, index, rightClick) {
    const slot = arr[index];
    const maxStack = (id) => MC.Blocks.get(id).stackSize || 64;

    if (!heldItem) {
      if (!slot) return;
      if (rightClick && slot.count > 1) {
        const half = Math.ceil(slot.count / 2);
        heldItem = { id: slot.id, count: half };
        slot.count -= half;
        if (slot.count <= 0) arr[index] = null;
      } else {
        heldItem = slot;
        arr[index] = null;
      }
    } else {
      if (!slot) {
        if (rightClick) {
          arr[index] = { id: heldItem.id, count: 1 };
          heldItem.count--;
          if (heldItem.count <= 0) heldItem = null;
        } else {
          arr[index] = heldItem;
          heldItem = null;
        }
      } else if (slot.id === heldItem.id && slot.count < maxStack(slot.id)) {
        const add = rightClick ? 1 : Math.min(heldItem.count, maxStack(slot.id) - slot.count);
        slot.count += add;
        heldItem.count -= add;
        if (heldItem.count <= 0) heldItem = null;
      } else {
        // Swap
        arr[index] = heldItem;
        heldItem = slot;
      }
    }
    updateHeldCursor();
    renderInventoryUI();
  }

  function getActiveCraftSlice() {
    const slice = [];
    for (let y = 0; y < craftSize; y++) {
      for (let x = 0; x < craftSize; x++) {
        slice.push(craftGrid[y * craftSize + x]);
      }
    }
    return slice;
  }

  function renderInventoryUI() {
    // Craft grid
    craftGridEl.innerHTML = '';
    const totalCraft = craftSize * craftSize;
    for (let i = 0; i < totalCraft; i++) {
      craftGridEl.appendChild(makeSlotEl(craftGrid[i], (rc) => handleSlotClick(craftGrid, i, rc)));
    }

    // Craft output
    const matched = MC.Blocks.matchGrid(getActiveCraftSlice(), craftSize);
    craftOutEl.innerHTML = '';
    if (matched) {
      const out = matched.out;
      craftOutEl.title = MC.Blocks.get(out.id).name;
      const img = document.createElement('img');
      img.className = 'slot-icon';
      img.src = MC.Textures.getItemIconURL(out.id);
      craftOutEl.appendChild(img);
      if (out.count > 1) {
        const cnt = document.createElement('span');
        cnt.className = 'slot-count';
        cnt.textContent = out.count;
        craftOutEl.appendChild(cnt);
      }
    }

    // Main inventory (27)
    invMainEl.innerHTML = '';
    for (let i = 0; i < 27; i++) {
      invMainEl.appendChild(makeSlotEl(player.inventory[i], (rc) => handleSlotClick(player.inventory, i, rc)));
    }

    // Hotbar (9)
    invHotbarEl.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      invHotbarEl.appendChild(makeSlotEl(player.hotbar[i], (rc) => handleSlotClick(player.hotbar, i, rc)));
    }

    // Recipe Book OR Creative Palette
    recipeBookEl.innerHTML = '';
    if (player.creative) {
      for (const bid of MC.Blocks.CREATIVE_PALETTE) {
        const def = MC.Blocks.get(bid);
        const row = document.createElement('div');
        row.className = 'recipe-item';
        row.innerHTML = `<img src="${MC.Textures.getItemIconURL(bid)}" /><div class="recipe-info"><span class="recipe-title">${def.name}</span><span class="recipe-reqs">Click to add to hotbar</span></div>`;
        row.addEventListener('click', () => {
          player.addItem(bid, def.stackSize || 64);
          MC.Audio.playPickup();
          renderInventoryUI();
        });
        recipeBookEl.appendChild(row);
      }
    } else {
      for (const recipe of MC.Blocks.RECIPES) {
        if (recipe.needsTable && craftSize < 3) continue;
        const reqs = MC.Blocks.getRecipeIngredients(recipe);
        let canCraft = true;
        for (const req of reqs) {
          if (player.countItem(req.match) < req.count) {
            canCraft = false;
            break;
          }
        }
        const outDef = MC.Blocks.get(recipe.out.id);
        const reqText = reqs.map((r) => {
          const nm = Array.isArray(r.match) ? MC.Blocks.get(r.match[0]).name.replace('Oak ', '') : MC.Blocks.get(r.match).name;
          return `${r.count}x ${nm}`;
        }).join(', ');

        const row = document.createElement('div');
        row.className = 'recipe-item' + (canCraft ? '' : ' unavailable');
        row.innerHTML = `<img src="${MC.Textures.getItemIconURL(recipe.out.id)}" /><div class="recipe-info"><span class="recipe-title">${recipe.out.count}x ${outDef.name}</span><span class="recipe-reqs">${reqText}</span></div>`;
        row.addEventListener('click', () => {
          if (!canCraft) return;
          for (const req of reqs) player.removeItem(req.match, req.count);
          player.addItem(recipe.out.id, recipe.out.count);
          MC.Audio.playPickup();
          renderInventoryUI();
        });
        recipeBookEl.appendChild(row);
      }
    }
  }

  craftOutEl.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const matched = MC.Blocks.matchGrid(getActiveCraftSlice(), craftSize);
    if (!matched) return;
    const out = matched.out;
    const maxS = MC.Blocks.get(out.id).stackSize || 64;
    if (heldItem && (heldItem.id !== out.id || heldItem.count + out.count > maxS)) return;

    if (!heldItem) heldItem = { id: out.id, count: out.count };
    else heldItem.count += out.count;

    for (let i = 0; i < craftSize * craftSize; i++) {
      if (craftGrid[i]) {
        craftGrid[i].count--;
        if (craftGrid[i].count <= 0) craftGrid[i] = null;
      }
    }
    MC.Audio.playPickup();
    updateHeldCursor();
    renderInventoryUI();
  });

  // Particles & Dropped Items & TNT
  function spawnBreakParticles(wx, wy, wz, blockId) {
    const def = MC.Blocks.get(blockId);
    const tile = MC.Blocks.getFaceTile(blockId, 'front');
    let col = [1, 1, 1];
    if (def.tintTop || def.tintAll) col = world.getBiomeTint(wx, wz);

    for (let i = 0; i < 14; i++) {
      particles.push({
        x: wx + 0.15 + Math.random() * 0.7,
        y: wy + 0.15 + Math.random() * 0.7,
        z: wz + 0.15 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 1.5 + Math.random() * 3.5,
        vz: (Math.random() - 0.5) * 4.2,
        size: 0.12 + Math.random() * 0.08,
        tile,
        color: col,
        life: 0.55 + Math.random() * 0.35
      });
    }
  }

  function spawnDrop(wx, wy, wz, id, count = 1) {
    if (!id || id <= 0) return;
    drops.push({
      x: wx + 0.5,
      y: wy + 0.35,
      z: wz + 0.5,
      vx: (Math.random() - 0.5) * 1.8,
      vy: 3.2,
      vz: (Math.random() - 0.5) * 1.8,
      id,
      count,
      age: 0,
      phase: Math.random() * Math.PI * 2
    });
  }

  function explodeAt(cx, cy, cz, radius = 3.6) {
    MC.Audio.playExplosion();
    const rCeil = Math.ceil(radius);
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      for (let dy = -rCeil; dy <= rCeil; dy++) {
        for (let dz = -rCeil; dz <= rCeil; dz++) {
          const dist = Math.hypot(dx, dy, dz);
          if (dist > radius + (Math.random() - 0.5) * 0.7) continue;
          const bx = cx + dx, by = cy + dy, bz = cz + dz;
          const bid = world.getBlock(bx, by, bz);
          if (bid === B.AIR || bid === B.BEDROCK || bid === B.WATER) continue;
          if (bid === B.TNT) {
            world.setBlock(bx, by, bz, B.AIR);
            tntQueue.push({ x: bx, y: by, z: bz, fuse: 0.25 });
          } else {
            spawnBreakParticles(bx, by, bz, bid);
            const def = MC.Blocks.get(bid);
            if (!player.creative && def.drop && Math.random() < 0.45) {
              spawnDrop(bx, by, bz, def.drop, 1);
            }
            world.setBlock(bx, by, bz, B.AIR);
          }
        }
      }
    }
  }

  function updateEntities(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (MC.Blocks.get(world.getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))).solid) {
        p.vy = -p.vy * 0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
    }

    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      if (d.age > 120) { drops.splice(i, 1); continue; }

      d.vy -= 16 * dt;
      const nx = d.x + d.vx * dt;
      const ny = d.y + d.vy * dt;
      const nz = d.z + d.vz * dt;

      if (!MC.Blocks.get(world.getBlock(Math.floor(nx), Math.floor(d.y), Math.floor(d.z))).solid) d.x = nx;
      else d.vx = 0;

      if (!MC.Blocks.get(world.getBlock(Math.floor(d.x), Math.floor(d.y), Math.floor(nz))).solid) d.z = nz;
      else d.vz = 0;

      if (!MC.Blocks.get(world.getBlock(Math.floor(d.x), Math.floor(ny - 0.15), Math.floor(d.z))).solid) {
        d.y = ny;
      } else {
        d.vy = 0;
        d.vx *= 0.8;
        d.vz *= 0.8;
      }

      // Magnetically attract & pick up
      const dist = Math.hypot(player.x - d.x, (player.y + 0.8) - d.y, player.z - d.z);
      if (d.age > 0.35 && dist < 2.2) {
        d.x += (player.x - d.x) * Math.min(1, 9 * dt);
        d.y += (player.y + 0.8 - d.y) * Math.min(1, 9 * dt);
        d.z += (player.z - d.z) * Math.min(1, 9 * dt);
        if (dist < 0.85) {
          if (player.addItem(d.id, d.count)) {
            MC.Audio.playPickup();
            renderHUD();
            drops.splice(i, 1);
          }
        }
      }
    }

    for (let i = tntQueue.length - 1; i >= 0; i--) {
      const t = tntQueue[i];
      t.fuse -= dt;
      if (t.fuse <= 0) {
        tntQueue.splice(i, 1);
        explodeAt(t.x, t.y, t.z);
      }
    }
  }

  function computeMiningDuration(blockId) {
    if (player.creative) return 0.05;
    const def = MC.Blocks.get(blockId);
    if (def.hardness < 0) return Infinity;
    const held = player.getSelectedSlot();
    const toolDef = held ? MC.Blocks.get(held.id) : null;

    let speedMult = 1.0;
    if (toolDef && toolDef.toolType && toolDef.toolType === def.tool) {
      speedMult = toolDef.toolSpeed;
    } else if (def.minTier > 0) {
      // Wrong tool penalty
      speedMult = 0.35;
    }
    if (player.headInWater) speedMult *= 0.45;
    return Math.max(0.08, def.hardness / speedMult);
  }

  function breakBlockAt(target) {
    const bid = target.blockId;
    const def = MC.Blocks.get(bid);
    if (def.hardness < 0 && !player.creative) return;

    MC.Audio.playBreak(def.sound);
    spawnBreakParticles(target.x, target.y, target.z, bid);
    world.setBlock(target.x, target.y, target.z, B.AIR);

    if (!player.creative) {
      const held = player.getSelectedSlot();
      const toolDef = held ? MC.Blocks.get(held.id) : null;
      const tierOk = def.minTier === 0 || (toolDef && toolDef.toolType === def.tool && toolDef.toolTier >= def.minTier);

      if (tierOk && def.drop) {
        spawnDrop(target.x, target.y, target.z, def.drop, 1);
      } else if (bid === B.OAK_LEAVES && Math.random() < 0.14) {
        spawnDrop(target.x, target.y, target.z, B.APPLE, 1);
      }
    }
  }

  function handleRightClick(target) {
    const held = player.getSelectedSlot();

    // Eat food
    if (held && MC.Blocks.get(held.id).food > 0 && !player.creative && player.hunger < player.maxHunger) {
      const food = MC.Blocks.get(held.id).food;
      player.hunger = Math.min(player.maxHunger, player.hunger + food);
      player.consumeSelected(1);
      MC.Audio.playPickup();
      renderHUD();
      return;
    }

    if (target) {
      // Interactive blocks (unless sneaking)
      if (!player.sneaking) {
        if (target.blockId === B.CRAFTING_TABLE) {
          openInventory(3);
          return;
        }
        if (target.blockId === B.TNT) {
          world.setBlock(target.x, target.y, target.z, B.AIR);
          tntQueue.push({ x: target.x, y: target.y, z: target.z, fuse: 1.2 });
          showToast('TNT Ignited!');
          return;
        }
      }

      // Place block
      if (held && held.id > 0 && MC.Blocks.get(held.id).isBlock) {
        const px = target.x + target.nx;
        const py = target.y + target.ny;
        const pz = target.z + target.nz;
        if (py < 0 || py >= MC.World.CHUNK_H) return;

        const existing = world.getBlock(px, py, pz);
        if (existing !== B.AIR && existing !== B.WATER && existing !== B.TALL_GRASS) return;

        const placeDef = MC.Blocks.get(held.id);
        if (placeDef.solid && player.overlapsBlock(px, py, pz)) return;

        // Torch cannot float in midair without a neighbor block
        if (held.id === B.TORCH) {
          const under = world.getBlock(px, py - 1, pz);
          if (!MC.Blocks.get(under).solid) return;
        }

        world.setBlock(px, py, pz, held.id);
        MC.Audio.playPlace(placeDef.sound);
        player.swingAnim = 1.0;
        player.consumeSelected(1);
        renderHUD();
      }
    }
  }

  // Input listeners
  window.addEventListener('resize', () => renderer.resize());

  window.addEventListener('mousemove', (e) => {
    if (invOpen && heldItem) {
      heldCursorEl.style.left = e.clientX + 'px';
      heldCursorEl.style.top = e.clientY + 'px';
    }
    if (paused || document.pointerLockElement !== canvas) return;
    const sens = 0.0022;
    player.yaw += e.movementX * sens;
    player.pitch = MC.Math.clamp(player.pitch - e.movementY * sens, -1.54, 1.54);
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;

    if (e.code === 'KeyE') {
      e.preventDefault();
      if (invOpen) closeInventory();
      else if (!paused) openInventory(2);
      return;
    }

    if (e.code === 'Escape') {
      if (invOpen) {
        closeInventory();
        return;
      }
    }

    if (paused) return;

    if (e.code === 'Space') {
      const now = performance.now();
      if (now - lastSpaceTime < 260 && player.creative) {
        player.flying = !player.flying;
        player.vy = 0;
        showToast(player.flying ? 'Flying ON' : 'Flying OFF', 1.2);
      }
      lastSpaceTime = now;
    }

    if (e.code === 'KeyF') {
      player.flying = !player.flying;
      player.vy = 0;
      showToast(player.flying ? 'Flying ON' : 'Flying OFF', 1.2);
    }

    if (e.code === 'KeyM') {
      toggleMode();
    }

    if (e.code === 'F3') {
      e.preventDefault();
      showDebug = !showDebug;
      debugEl.classList.toggle('hidden', !showDebug);
    }

    if (e.code.startsWith('Digit')) {
      const n = parseInt(e.code.slice(5), 10);
      if (n >= 1 && n <= 9) {
        player.selectedSlot = n - 1;
        renderHotbar();
        showItemLabel();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  window.addEventListener('wheel', (e) => {
    if (paused) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    player.selectedSlot = (player.selectedSlot + dir + 9) % 9;
    renderHotbar();
    showItemLabel();
  }, { passive: true });

  canvas.addEventListener('mousedown', (e) => {
    MC.Audio.ensureCtx();
    if (paused && !invOpen) {
      menuModal.classList.add('hidden');
      hudEl.classList.remove('hidden');
      paused = false;
      safePointerLock();
      return;
    }
    if (document.pointerLockElement !== canvas) {
      safePointerLock();
    }
    if (e.button === 0) mouseDownLeft = true;
    if (e.button === 2) {
      mouseDownRight = true;
      placeCooldown = 0;
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
      mouseDownLeft = false;
      miningTime = 0;
      breakProgress = 0;
      miningTargetKey = '';
    }
    if (e.button === 2) mouseDownRight = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (locked) {
      paused = false;
      menuModal.classList.add('hidden');
      hudEl.classList.remove('hidden');
    } else if (!invOpen) {
      paused = true;
      mouseDownLeft = false;
      mouseDownRight = false;
      menuModal.classList.remove('hidden');
      hudEl.classList.add('hidden');
      btnPlay.textContent = 'Resume Game';
    }
  });

  // Menu Controls
  btnPlay.addEventListener('click', () => {
    MC.Audio.ensureCtx();
    menuModal.classList.add('hidden');
    hudEl.classList.remove('hidden');
    paused = false;
    safePointerLock();
  });

  btnMode.addEventListener('click', () => toggleMode());

  renderDistInput.addEventListener('input', () => {
    renderDist = parseInt(renderDistInput.value, 10);
    renderDistVal.textContent = renderDist;
  });

  btnNewWorld.addEventListener('click', () => {
    const val = seedInput.value.trim();
    const s = val ? (/^-?\d+$/.test(val) ? parseInt(val, 10) : val) : Math.floor(Math.random() * 9999999);
    timeOfDay = 0.22;
    initWorld(s, true);
    showToast(`Generated World (Seed: ${world.seed})`);
  });

  btnSaveWorld.addEventListener('click', () => saveWorld());
  btnCloseInv.addEventListener('click', () => closeInventory());

  // Main Game Loop
  let lastTime = performance.now();

  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    frameCount++;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      fps = Math.round(frameCount / fpsTimer);
      frameCount = 0;
      fpsTimer = 0;
    }

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toastEl.classList.add('hidden');
    }
    if (itemLabelTimer > 0) {
      itemLabelTimer -= dt;
      if (itemLabelTimer <= 0) itemLabelEl.textContent = '';
    }

    let target = null;

    if (!paused) {
      elapsed += dt;
      timeOfDay = (timeOfDay + dt / 360) % 1.0; // 6-minute full day/night cycle

      player.update(
        dt, world, keys,
        () => {
          screenOverlay.classList.add('hurt');
          renderStatusBars();
        },
        () => {
          showToast('You died! Respawned at surface.');
          renderStatusBars();
        }
      );

      if (player.hurtTimer <= 0) screenOverlay.classList.remove('hurt');
      screenOverlay.classList.toggle('underwater', player.headInWater);

      world.updateAroundPlayer(player.x, player.z, renderDist);
      updateEntities(dt);

      // Raycast target
      const eye = player.getEyePos();
      const dir = player.getLookDir();
      target = world.raycast(eye[0], eye[1], eye[2], dir[0], dir[1], dir[2], 5.5);

      // Left-click mining
      if (mouseDownLeft && target) {
        const tKey = `${target.x},${target.y},${target.z}`;
        if (tKey !== miningTargetKey) {
          miningTargetKey = tKey;
          miningTime = 0;
          miningDuration = computeMiningDuration(target.blockId);
        }
        if (player.swingAnim <= 0.05) player.swingAnim = 1.0;

        if (isFinite(miningDuration)) {
          miningTime += dt;
          breakProgress = MC.Math.clamp(miningTime / miningDuration, 0, 1);
          if (miningTime >= miningDuration) {
            breakBlockAt(target);
            miningTime = 0;
            breakProgress = 0;
            miningTargetKey = '';
            if (player.creative) mouseDownLeft = false; // Crisp single-click break in Creative
          }
        }
      } else {
        miningTime = 0;
        breakProgress = 0;
        miningTargetKey = '';
      }

      // Right-click place / interact
      if (mouseDownRight) {
        if (placeCooldown <= 0) {
          handleRightClick(target);
          placeCooldown = 0.22;
        } else {
          placeCooldown -= dt;
        }
      } else {
        placeCooldown = 0;
      }

      // Periodic status & debug refresh
      renderStatusBars();
      if (showDebug) {
        const bx = Math.floor(player.x);
        const by = Math.floor(player.y);
        const bz = Math.floor(player.z);
        const [skyL, blkL] = world.getLight(bx, by, bz);
        debugEl.textContent =
          `VoxelCraft WebGL2 | ${fps} FPS\n` +
          `XYZ: ${player.x.toFixed(1)} / ${player.y.toFixed(1)} / ${player.z.toFixed(1)}\n` +
          `Chunk: ${Math.floor(bx / 16)}, ${Math.floor(bz / 16)} (Loaded: ${world.chunks.size})\n` +
          `Biome: ${world.getBiome(bx, bz)} | Light: Sky ${skyL} / Block ${blkL}\n` +
          `Mode: ${player.creative ? 'Creative' : 'Survival'}${player.flying ? ' [Flying]' : ''} | Seed: ${world.seed}`;
      }
    }

    renderer.render(world, player, {
      timeOfDay,
      elapsed,
      renderDist,
      target,
      breakProgress,
      particles,
      drops
    });

    requestAnimationFrame(tick);
  }

  // Boot
  if (!tryLoadSavedWorld()) {
    initWorld(133742, true);
  }
  window.addEventListener('beforeunload', () => {
    try {
      const data = world.serializeState(player);
      data.timeOfDay = timeOfDay;
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {}
  });

  requestAnimationFrame(tick);
})();
