// Block & Item Registry, Tool Tiers, and Crafting Recipes

window.MC = window.MC || {};

MC.Blocks = (() => {
  const ID = {
    AIR: 0,
    GRASS: 1,
    DIRT: 2,
    STONE: 3,
    COBBLESTONE: 4,
    BEDROCK: 5,
    SAND: 6,
    GRAVEL: 7,
    WATER: 8,
    OAK_LOG: 9,
    OAK_PLANKS: 10,
    OAK_LEAVES: 11,
    BIRCH_LOG: 12,
    BIRCH_PLANKS: 13,
    BIRCH_LEAVES: 14,
    SPRUCE_LOG: 15,
    SPRUCE_LEAVES: 16,
    SNOW_GRASS: 17,
    SNOW_BLOCK: 18,
    GLASS: 19,
    COAL_ORE: 20,
    IRON_ORE: 21,
    GOLD_ORE: 22,
    DIAMOND_ORE: 23,
    CRAFTING_TABLE: 24,
    FURNACE: 25,
    TORCH: 26,
    GLOWSTONE: 27,
    BRICKS: 28,
    STONE_BRICKS: 29,
    TNT: 30,
    BOOKSHELF: 31,
    CACTUS: 32,
    TALL_GRASS: 33,
    ROSE: 34,
    DANDELION: 35,
    WHITE_WOOL: 36,
    RED_WOOL: 37,
    BLUE_WOOL: 38,

    // Items (100+)
    STICK: 100,
    COAL: 101,
    IRON_INGOT: 102,
    GOLD_INGOT: 103,
    DIAMOND: 104,
    WOOD_PICKAXE: 105,
    STONE_PICKAXE: 106,
    IRON_PICKAXE: 107,
    DIAMOND_PICKAXE: 108,
    WOOD_AXE: 109,
    STONE_AXE: 110,
    IRON_AXE: 111,
    WOOD_SHOVEL: 112,
    STONE_SHOVEL: 113,
    APPLE: 114,
    BREAD: 115
  };

  // Texture tile indices (must match MC.Textures order)
  const T = {
    GRASS_TOP: 0,
    GRASS_SIDE: 1,
    DIRT: 2,
    STONE: 3,
    COBBLESTONE: 4,
    BEDROCK: 5,
    SAND: 6,
    GRAVEL: 7,
    WATER: 8,
    OAK_LOG_SIDE: 9,
    OAK_LOG_TOP: 10,
    OAK_PLANKS: 11,
    OAK_LEAVES: 12,
    BIRCH_LOG_SIDE: 13,
    BIRCH_LOG_TOP: 14,
    BIRCH_PLANKS: 15,
    BIRCH_LEAVES: 16,
    SPRUCE_LOG_SIDE: 17,
    SPRUCE_LEAVES: 18,
    SNOW: 19,
    SNOW_GRASS_SIDE: 20,
    GLASS: 21,
    COAL_ORE: 22,
    IRON_ORE: 23,
    GOLD_ORE: 24,
    DIAMOND_ORE: 25,
    CRAFT_TOP: 26,
    CRAFT_SIDE: 27,
    CRAFT_FRONT: 28,
    FURNACE_FRONT: 29,
    FURNACE_SIDE: 30,
    FURNACE_TOP: 31,
    TORCH: 32,
    GLOWSTONE: 33,
    BRICKS: 34,
    STONE_BRICKS: 35,
    TNT_SIDE: 36,
    TNT_TOP: 37,
    BOOKSHELF: 38,
    CACTUS_SIDE: 39,
    CACTUS_TOP: 40,
    TALL_GRASS: 41,
    ROSE: 42,
    DANDELION: 43,
    WHITE_WOOL: 44,
    RED_WOOL: 45,
    BLUE_WOOL: 46,
    // Item icons (47+)
    STICK: 47,
    COAL: 48,
    IRON_INGOT: 49,
    GOLD_INGOT: 50,
    DIAMOND: 51,
    WOOD_PICKAXE: 52,
    STONE_PICKAXE: 53,
    IRON_PICKAXE: 54,
    DIAMOND_PICKAXE: 55,
    WOOD_AXE: 56,
    STONE_AXE: 57,
    IRON_AXE: 58,
    WOOD_SHOVEL: 59,
    STONE_SHOVEL: 60,
    APPLE: 61,
    BREAD: 62
  };

  const REGISTRY = {};

  function def(id, props) {
    REGISTRY[id] = {
      id,
      name: props.name,
      isBlock: id < 100,
      solid: props.solid !== undefined ? props.solid : (id < 100),
      opaque: props.opaque !== undefined ? props.opaque : (id < 100),
      renderType: props.renderType || (id < 100 ? 'cube' : 'item'),
      lightEmit: props.lightEmit || 0,
      hardness: props.hardness !== undefined ? props.hardness : 1.0,
      tool: props.tool || null,
      minTier: props.minTier || 0,
      drop: props.drop !== undefined ? props.drop : id,
      sound: props.sound || 'stone',
      stackSize: props.stackSize || 64,
      toolType: props.toolType || null,
      toolTier: props.toolTier || 0,
      toolSpeed: props.toolSpeed || 1,
      food: props.food || 0,
      tiles: props.tiles || { all: 0 },
      tintTop: !!props.tintTop,
      tintAll: !!props.tintAll
    };
  }

  def(ID.AIR, { name: 'Air', solid: false, opaque: false, renderType: 'none', hardness: 0 });
  def(ID.GRASS, { name: 'Grass Block', hardness: 0.75, tool: 'shovel', drop: ID.DIRT, sound: 'grass', tiles: { top: T.GRASS_TOP, bottom: T.DIRT, side: T.GRASS_SIDE }, tintTop: true });
  def(ID.DIRT, { name: 'Dirt', hardness: 0.65, tool: 'shovel', sound: 'dirt', tiles: { all: T.DIRT } });
  def(ID.STONE, { name: 'Stone', hardness: 2.2, tool: 'pickaxe', minTier: 1, drop: ID.COBBLESTONE, sound: 'stone', tiles: { all: T.STONE } });
  def(ID.COBBLESTONE, { name: 'Cobblestone', hardness: 2.5, tool: 'pickaxe', minTier: 1, sound: 'stone', tiles: { all: T.COBBLESTONE } });
  def(ID.BEDROCK, { name: 'Bedrock', hardness: -1, sound: 'stone', tiles: { all: T.BEDROCK } });
  def(ID.SAND, { name: 'Sand', hardness: 0.65, tool: 'shovel', sound: 'sand', tiles: { all: T.SAND } });
  def(ID.GRAVEL, { name: 'Gravel', hardness: 0.75, tool: 'shovel', sound: 'sand', tiles: { all: T.GRAVEL } });
  def(ID.WATER, { name: 'Water', solid: false, opaque: false, renderType: 'water', hardness: -1, sound: 'water', tiles: { all: T.WATER } });

  def(ID.OAK_LOG, { name: 'Oak Log', hardness: 1.8, tool: 'axe', sound: 'wood', tiles: { top: T.OAK_LOG_TOP, bottom: T.OAK_LOG_TOP, side: T.OAK_LOG_SIDE } });
  def(ID.OAK_PLANKS, { name: 'Oak Planks', hardness: 1.5, tool: 'axe', sound: 'wood', tiles: { all: T.OAK_PLANKS } });
  def(ID.OAK_LEAVES, { name: 'Oak Leaves', opaque: false, hardness: 0.3, sound: 'leaves', drop: null, tiles: { all: T.OAK_LEAVES }, tintAll: true });

  def(ID.BIRCH_LOG, { name: 'Birch Log', hardness: 1.8, tool: 'axe', sound: 'wood', tiles: { top: T.BIRCH_LOG_TOP, bottom: T.BIRCH_LOG_TOP, side: T.BIRCH_LOG_SIDE } });
  def(ID.BIRCH_PLANKS, { name: 'Birch Planks', hardness: 1.5, tool: 'axe', sound: 'wood', tiles: { all: T.BIRCH_PLANKS } });
  def(ID.BIRCH_LEAVES, { name: 'Birch Leaves', opaque: false, hardness: 0.3, sound: 'leaves', drop: null, tiles: { all: T.BIRCH_LEAVES }, tintAll: true });

  def(ID.SPRUCE_LOG, { name: 'Spruce Log', hardness: 1.8, tool: 'axe', sound: 'wood', tiles: { top: T.OAK_LOG_TOP, bottom: T.OAK_LOG_TOP, side: T.SPRUCE_LOG_SIDE } });
  def(ID.SPRUCE_LEAVES, { name: 'Spruce Leaves', opaque: false, hardness: 0.3, sound: 'leaves', drop: null, tiles: { all: T.SPRUCE_LEAVES }, tintAll: true });

  def(ID.SNOW_GRASS, { name: 'Snowy Grass', hardness: 0.75, tool: 'shovel', drop: ID.DIRT, sound: 'grass', tiles: { top: T.SNOW, bottom: T.DIRT, side: T.SNOW_GRASS_SIDE } });
  def(ID.SNOW_BLOCK, { name: 'Snow Block', hardness: 0.5, tool: 'shovel', sound: 'sand', tiles: { all: T.SNOW } });
  def(ID.GLASS, { name: 'Glass', opaque: false, hardness: 0.45, drop: null, sound: 'glass', tiles: { all: T.GLASS } });

  def(ID.COAL_ORE, { name: 'Coal Ore', hardness: 2.8, tool: 'pickaxe', minTier: 1, drop: ID.COAL, sound: 'stone', tiles: { all: T.COAL_ORE } });
  def(ID.IRON_ORE, { name: 'Iron Ore', hardness: 3.4, tool: 'pickaxe', minTier: 2, drop: ID.IRON_ORE, sound: 'stone', tiles: { all: T.IRON_ORE } });
  def(ID.GOLD_ORE, { name: 'Gold Ore', hardness: 3.6, tool: 'pickaxe', minTier: 3, drop: ID.GOLD_ORE, sound: 'stone', tiles: { all: T.GOLD_ORE } });
  def(ID.DIAMOND_ORE, { name: 'Diamond Ore', hardness: 4.2, tool: 'pickaxe', minTier: 3, drop: ID.DIAMOND, sound: 'stone', tiles: { all: T.DIAMOND_ORE } });

  def(ID.CRAFTING_TABLE, { name: 'Crafting Table', hardness: 1.6, tool: 'axe', sound: 'wood', tiles: { top: T.CRAFT_TOP, bottom: T.OAK_PLANKS, front: T.CRAFT_FRONT, side: T.CRAFT_SIDE } });
  def(ID.FURNACE, { name: 'Furnace', hardness: 2.8, tool: 'pickaxe', minTier: 1, sound: 'stone', tiles: { top: T.FURNACE_TOP, bottom: T.FURNACE_TOP, front: T.FURNACE_FRONT, side: T.FURNACE_SIDE } });
  def(ID.TORCH, { name: 'Torch', solid: false, opaque: false, renderType: 'torch', lightEmit: 14, hardness: 0.1, sound: 'wood', tiles: { all: T.TORCH } });
  def(ID.GLOWSTONE, { name: 'Glowstone', lightEmit: 15, hardness: 0.6, sound: 'glass', tiles: { all: T.GLOWSTONE } });
  def(ID.BRICKS, { name: 'Bricks', hardness: 2.5, tool: 'pickaxe', minTier: 1, sound: 'stone', tiles: { all: T.BRICKS } });
  def(ID.STONE_BRICKS, { name: 'Stone Bricks', hardness: 2.4, tool: 'pickaxe', minTier: 1, sound: 'stone', tiles: { all: T.STONE_BRICKS } });
  def(ID.TNT, { name: 'TNT', hardness: 0.25, sound: 'grass', tiles: { top: T.TNT_TOP, bottom: T.TNT_TOP, side: T.TNT_SIDE } });
  def(ID.BOOKSHELF, { name: 'Bookshelf', hardness: 1.4, tool: 'axe', sound: 'wood', tiles: { top: T.OAK_PLANKS, bottom: T.OAK_PLANKS, side: T.BOOKSHELF } });
  def(ID.CACTUS, { name: 'Cactus', hardness: 0.6, sound: 'grass', tiles: { top: T.CACTUS_TOP, bottom: T.CACTUS_TOP, side: T.CACTUS_SIDE } });

  def(ID.TALL_GRASS, { name: 'Tall Grass', solid: false, opaque: false, renderType: 'cross', hardness: 0.05, drop: null, sound: 'grass', tiles: { all: T.TALL_GRASS }, tintAll: true });
  def(ID.ROSE, { name: 'Poppy', solid: false, opaque: false, renderType: 'cross', hardness: 0.05, sound: 'grass', tiles: { all: T.ROSE } });
  def(ID.DANDELION, { name: 'Dandelion', solid: false, opaque: false, renderType: 'cross', hardness: 0.05, sound: 'grass', tiles: { all: T.DANDELION } });

  def(ID.WHITE_WOOL, { name: 'White Wool', hardness: 0.8, sound: 'leaves', tiles: { all: T.WHITE_WOOL } });
  def(ID.RED_WOOL, { name: 'Red Wool', hardness: 0.8, sound: 'leaves', tiles: { all: T.RED_WOOL } });
  def(ID.BLUE_WOOL, { name: 'Blue Wool', hardness: 0.8, sound: 'leaves', tiles: { all: T.BLUE_WOOL } });

  // Items
  def(ID.STICK, { name: 'Stick', tiles: { all: T.STICK } });
  def(ID.COAL, { name: 'Coal', tiles: { all: T.COAL } });
  def(ID.IRON_INGOT, { name: 'Iron Ingot', tiles: { all: T.IRON_INGOT } });
  def(ID.GOLD_INGOT, { name: 'Gold Ingot', tiles: { all: T.GOLD_INGOT } });
  def(ID.DIAMOND, { name: 'Diamond', tiles: { all: T.DIAMOND } });

  def(ID.WOOD_PICKAXE, { name: 'Wooden Pickaxe', stackSize: 1, toolType: 'pickaxe', toolTier: 1, toolSpeed: 2.5, tiles: { all: T.WOOD_PICKAXE } });
  def(ID.STONE_PICKAXE, { name: 'Stone Pickaxe', stackSize: 1, toolType: 'pickaxe', toolTier: 2, toolSpeed: 4.5, tiles: { all: T.STONE_PICKAXE } });
  def(ID.IRON_PICKAXE, { name: 'Iron Pickaxe', stackSize: 1, toolType: 'pickaxe', toolTier: 3, toolSpeed: 7.0, tiles: { all: T.IRON_PICKAXE } });
  def(ID.DIAMOND_PICKAXE, { name: 'Diamond Pickaxe', stackSize: 1, toolType: 'pickaxe', toolTier: 4, toolSpeed: 10.0, tiles: { all: T.DIAMOND_PICKAXE } });

  def(ID.WOOD_AXE, { name: 'Wooden Axe', stackSize: 1, toolType: 'axe', toolTier: 1, toolSpeed: 2.5, tiles: { all: T.WOOD_AXE } });
  def(ID.STONE_AXE, { name: 'Stone Axe', stackSize: 1, toolType: 'axe', toolTier: 2, toolSpeed: 4.5, tiles: { all: T.STONE_AXE } });
  def(ID.IRON_AXE, { name: 'Iron Axe', stackSize: 1, toolType: 'axe', toolTier: 3, toolSpeed: 7.0, tiles: { all: T.IRON_AXE } });

  def(ID.WOOD_SHOVEL, { name: 'Wooden Shovel', stackSize: 1, toolType: 'shovel', toolTier: 1, toolSpeed: 2.5, tiles: { all: T.WOOD_SHOVEL } });
  def(ID.STONE_SHOVEL, { name: 'Stone Shovel', stackSize: 1, toolType: 'shovel', toolTier: 2, toolSpeed: 4.5, tiles: { all: T.STONE_SHOVEL } });

  def(ID.APPLE, { name: 'Apple', food: 4, tiles: { all: T.APPLE } });
  def(ID.BREAD, { name: 'Bread', food: 5, tiles: { all: T.BREAD } });

  function get(id) {
    return REGISTRY[id] || REGISTRY[0];
  }

  function getFaceTile(id, face) {
    const b = get(id);
    if (face === 'top' && b.tiles.top !== undefined) return b.tiles.top;
    if (face === 'bottom' && b.tiles.bottom !== undefined) return b.tiles.bottom;
    if (face === 'front' && b.tiles.front !== undefined) return b.tiles.front;
    if (b.tiles.side !== undefined) return b.tiles.side;
    return b.tiles.all !== undefined ? b.tiles.all : 0;
  }

  // Crafting Recipes (both grid pattern and recipe-book summary)
  // Pattern rows use single-char keys mapped in `key`. `needsTable: true` requires 3x3 Crafting Table.
  const RECIPES = [
    { out: { id: ID.OAK_PLANKS, count: 4 }, shapeless: [ID.OAK_LOG], needsTable: false },
    { out: { id: ID.OAK_PLANKS, count: 4 }, shapeless: [ID.SPRUCE_LOG], needsTable: false },
    { out: { id: ID.BIRCH_PLANKS, count: 4 }, shapeless: [ID.BIRCH_LOG], needsTable: false },
    {
      out: { id: ID.STICK, count: 4 },
      pattern: ['P', 'P'],
      key: { P: [ID.OAK_PLANKS, ID.BIRCH_PLANKS] },
      needsTable: false
    },
    {
      out: { id: ID.CRAFTING_TABLE, count: 1 },
      pattern: ['PP', 'PP'],
      key: { P: [ID.OAK_PLANKS, ID.BIRCH_PLANKS] },
      needsTable: false
    },
    {
      out: { id: ID.TORCH, count: 4 },
      pattern: ['C', 'S'],
      key: { C: ID.COAL, S: ID.STICK },
      needsTable: false
    },
    {
      out: { id: ID.FURNACE, count: 1 },
      pattern: ['CCC', 'C C', 'CCC'],
      key: { C: ID.COBBLESTONE },
      needsTable: true
    },
    // Quick smelting recipes (work in 2x2 or 3x3 for smooth gameplay)
    { out: { id: ID.IRON_INGOT, count: 1 }, shapeless: [ID.IRON_ORE, ID.COAL], needsTable: false },
    { out: { id: ID.GOLD_INGOT, count: 1 }, shapeless: [ID.GOLD_ORE, ID.COAL], needsTable: false },
    { out: { id: ID.GLASS, count: 2 }, shapeless: [ID.SAND, ID.COAL], needsTable: false },
    { out: { id: ID.STONE, count: 2 }, shapeless: [ID.COBBLESTONE, ID.COAL], needsTable: false },
    {
      out: { id: ID.STONE_BRICKS, count: 4 },
      pattern: ['SS', 'SS'],
      key: { S: ID.STONE },
      needsTable: false
    },
    {
      out: { id: ID.GLOWSTONE, count: 1 },
      pattern: ['TC', 'CT'],
      key: { T: ID.TORCH, C: ID.GLASS },
      needsTable: false
    },
    {
      out: { id: ID.WOOD_PICKAXE, count: 1 },
      pattern: ['PPP', ' S ', ' S '],
      key: { P: [ID.OAK_PLANKS, ID.BIRCH_PLANKS], S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.STONE_PICKAXE, count: 1 },
      pattern: ['CCC', ' S ', ' S '],
      key: { C: ID.COBBLESTONE, S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.IRON_PICKAXE, count: 1 },
      pattern: ['III', ' S ', ' S '],
      key: { I: ID.IRON_INGOT, S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.DIAMOND_PICKAXE, count: 1 },
      pattern: ['DDD', ' S ', ' S '],
      key: { D: ID.DIAMOND, S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.WOOD_AXE, count: 1 },
      pattern: ['PP', 'PS', ' S'],
      key: { P: [ID.OAK_PLANKS, ID.BIRCH_PLANKS], S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.STONE_AXE, count: 1 },
      pattern: ['CC', 'CS', ' S'],
      key: { C: ID.COBBLESTONE, S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.IRON_AXE, count: 1 },
      pattern: ['II', 'IS', ' S'],
      key: { I: ID.IRON_INGOT, S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.WOOD_SHOVEL, count: 1 },
      pattern: ['P', 'S', 'S'],
      key: { P: [ID.OAK_PLANKS, ID.BIRCH_PLANKS], S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.STONE_SHOVEL, count: 1 },
      pattern: ['C', 'S', 'S'],
      key: { C: ID.COBBLESTONE, S: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.BOOKSHELF, count: 1 },
      pattern: ['PPP', 'GGG', 'PPP'],
      key: { P: [ID.OAK_PLANKS, ID.BIRCH_PLANKS], G: ID.STICK },
      needsTable: true
    },
    {
      out: { id: ID.TNT, count: 1 },
      pattern: ['CSC', 'SCS', 'CSC'],
      key: { C: ID.COAL, S: ID.SAND },
      needsTable: true
    },
    {
      out: { id: ID.BREAD, count: 2 },
      pattern: ['GGG'],
      key: { G: ID.TALL_GRASS },
      needsTable: true
    }
  ];

  function matchesKey(itemId, expected) {
    if (Array.isArray(expected)) return expected.includes(itemId);
    return itemId === expected;
  }

  // Match a 2x2 or 3x3 grid (array of {id, count}|null) against RECIPES
  function matchGrid(grid, size) {
    for (const r of RECIPES) {
      if (r.needsTable && size < 3) continue;

      if (r.shapeless) {
        const present = [];
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] && grid[i].id > 0) present.push(grid[i].id);
        }
        if (present.length !== r.shapeless.length) continue;
        const remaining = present.slice();
        let ok = true;
        for (const req of r.shapeless) {
          const idx = remaining.findIndex((id) => matchesKey(id, req));
          if (idx === -1) { ok = false; break; }
          remaining.splice(idx, 1);
        }
        if (ok) return r;
      } else if (r.pattern) {
        const ph = r.pattern.length;
        const pw = r.pattern[0].length;
        if (ph > size || pw > size) continue;

        // Try all offsets (ox, oy) inside size x size
        for (let oy = 0; oy <= size - ph; oy++) {
          for (let ox = 0; ox <= size - pw; ox++) {
            let ok = true;
            for (let gy = 0; gy < size && ok; gy++) {
              for (let gx = 0; gx < size && ok; gx++) {
                const slot = grid[gy * size + gx];
                const slotId = slot ? slot.id : 0;
                const py = gy - oy;
                const px = gx - ox;
                if (py >= 0 && py < ph && px >= 0 && px < pw) {
                  const ch = r.pattern[py][px];
                  if (ch === ' ') {
                    if (slotId !== 0) ok = false;
                  } else {
                    if (!matchesKey(slotId, r.key[ch])) ok = false;
                  }
                } else {
                  if (slotId !== 0) ok = false;
                }
              }
            }
            if (ok) return r;
          }
        }
      }
    }
    return null;
  }

  function getRecipeIngredients(recipe) {
    const reqs = []; // array of { match: id|id[], count }
    const addReq = (m) => {
      const key = Array.isArray(m) ? m.join(',') : String(m);
      const found = reqs.find((x) => x.key === key);
      if (found) found.count++;
      else reqs.push({ key, match: m, count: 1 });
    };
    if (recipe.shapeless) {
      for (const m of recipe.shapeless) addReq(m);
    } else if (recipe.pattern) {
      for (const row of recipe.pattern) {
        for (const ch of row) {
          if (ch !== ' ') addReq(recipe.key[ch]);
        }
      }
    }
    return reqs;
  }

  const CREATIVE_PALETTE = [
    ID.GRASS, ID.DIRT, ID.STONE, ID.COBBLESTONE, ID.SAND, ID.GRAVEL,
    ID.OAK_LOG, ID.OAK_PLANKS, ID.OAK_LEAVES, ID.BIRCH_LOG, ID.BIRCH_PLANKS, ID.SPRUCE_LOG,
    ID.GLASS, ID.TORCH, ID.GLOWSTONE, ID.CRAFTING_TABLE, ID.FURNACE, ID.BRICKS,
    ID.STONE_BRICKS, ID.TNT, ID.BOOKSHELF, ID.SNOW_BLOCK, ID.CACTUS,
    ID.WHITE_WOOL, ID.RED_WOOL, ID.BLUE_WOOL, ID.ROSE, ID.DANDELION,
    ID.DIAMOND_PICKAXE, ID.IRON_AXE, ID.STONE_SHOVEL, ID.APPLE
  ];

  return {
    ID,
    T,
    REGISTRY,
    RECIPES,
    CREATIVE_PALETTE,
    get,
    getFaceTile,
    matchGrid,
    getRecipeIngredients,
    matchesKey
  };
})();
