// Voxel World: Terrain Generation, Biomes, Caves, Lighting, and Chunk Meshing

window.MC = window.MC || {};

MC.World = (() => {
  const CHUNK_W = 16;
  const CHUNK_H = 128;
  const CHUNK_D = 16;
  const SEA_LEVEL = 38;

  const B = MC.Blocks.ID;

  // 6 face definitions: normal, 4 corners (CCW when viewed from outside), uAxis, vAxis, shade
  const FACES = [
    { // 0: +Y (top)
      name: 'top', dir: [0, 1, 0], shade: 1.0,
      corners: [[0,1,1], [1,1,1], [1,1,0], [0,1,0]],
      uvs: [[0,1], [1,1], [1,0], [0,0]],
      uAxis: [1,0,0], vAxis: [0,0,1],
      cornerSigns: [[-1, 1], [1, 1], [1, -1], [-1, -1]]
    },
    { // 1: -Y (bottom)
      name: 'bottom', dir: [0, -1, 0], shade: 0.52,
      corners: [[0,0,0], [1,0,0], [1,0,1], [0,0,1]],
      uvs: [[0,0], [1,0], [1,1], [0,1]],
      uAxis: [1,0,0], vAxis: [0,0,1],
      cornerSigns: [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    },
    { // 2: +Z (south / front)
      name: 'front', dir: [0, 0, 1], shade: 0.86,
      corners: [[0,0,1], [1,0,1], [1,1,1], [0,1,1]],
      uvs: [[0,1], [1,1], [1,0], [0,0]],
      uAxis: [1,0,0], vAxis: [0,1,0],
      cornerSigns: [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    },
    { // 3: -Z (north)
      name: 'side', dir: [0, 0, -1], shade: 0.82,
      corners: [[1,0,0], [0,0,0], [0,1,0], [1,1,0]],
      uvs: [[0,1], [1,1], [1,0], [0,0]],
      uAxis: [1,0,0], vAxis: [0,1,0],
      cornerSigns: [[1, -1], [-1, -1], [-1, 1], [1, 1]]
    },
    { // 4: +X (east)
      name: 'side', dir: [1, 0, 0], shade: 0.74,
      corners: [[1,0,1], [1,0,0], [1,1,0], [1,1,1]],
      uvs: [[0,1], [1,1], [1,0], [0,0]],
      uAxis: [0,0,1], vAxis: [0,1,0],
      cornerSigns: [[1, -1], [-1, -1], [-1, 1], [1, 1]]
    },
    { // 5: -X (west)
      name: 'side', dir: [-1, 0, 0], shade: 0.70,
      corners: [[0,0,0], [0,0,1], [0,1,1], [0,1,0]],
      uvs: [[0,1], [1,1], [1,0], [0,0]],
      uAxis: [0,0,1], vAxis: [0,1,0],
      cornerSigns: [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    }
  ];

  const AO_TABLE = [0.50, 0.68, 0.84, 1.0];

  class Chunk {
    constructor(cx, cz) {
      this.cx = cx;
      this.cz = cz;
      this.blocks = new Uint8Array(CHUNK_W * CHUNK_H * CHUNK_D);
      this.light = new Uint8Array(CHUNK_W * CHUNK_H * CHUNK_D);
      this.dirty = true;
      this.lightDirty = true;
      this.glMeshes = { opaque: null, water: null, decor: null };
    }

    idx(x, y, z) {
      return (x * CHUNK_D + z) * CHUNK_H + y;
    }

    getBlock(x, y, z) {
      if (y < 0 || y >= CHUNK_H) return B.AIR;
      return this.blocks[(x * CHUNK_D + z) * CHUNK_H + y];
    }

    setBlock(x, y, z, id) {
      if (y < 0 || y >= CHUNK_H) return;
      this.blocks[(x * CHUNK_D + z) * CHUNK_H + y] = id;
    }

    getSkyLight(x, y, z) {
      if (y < 0) return 0;
      if (y >= CHUNK_H) return 15;
      return (this.light[(x * CHUNK_D + z) * CHUNK_H + y] >> 4) & 0xf;
    }

    getBlockLight(x, y, z) {
      if (y < 0 || y >= CHUNK_H) return 0;
      return this.light[(x * CHUNK_D + z) * CHUNK_H + y] & 0xf;
    }

    setSkyLight(x, y, z, v) {
      if (y < 0 || y >= CHUNK_H) return;
      const i = (x * CHUNK_D + z) * CHUNK_H + y;
      this.light[i] = (this.light[i] & 0x0f) | ((v & 0xf) << 4);
    }

    setBlockLight(x, y, z, v) {
      if (y < 0 || y >= CHUNK_H) return;
      const i = (x * CHUNK_D + z) * CHUNK_H + y;
      this.light[i] = (this.light[i] & 0xf0) | (v & 0xf);
    }
  }

  class World {
    constructor(seed = 123456) {
      this.setSeed(seed);
      this.chunks = new Map();
      this.modified = new Map(); // "wx,wy,wz" -> blockId
      this.meshQueue = [];
      this.meshQueueSet = new Set();
      this.onMeshReady = null;
      this.onChunkDispose = null;
    }

    setSeed(seed) {
      this.seed = typeof seed === 'number' ? (seed | 0) : MC.Math.hashString(String(seed));
      this.nHeight = new MC.Math.Noise(this.seed);
      this.nDetail = new MC.Math.Noise(this.seed + 101);
      this.nTemp = new MC.Math.Noise(this.seed + 202);
      this.nMoist = new MC.Math.Noise(this.seed + 303);
      this.nCaveA = new MC.Math.Noise(this.seed + 404);
      this.nCaveB = new MC.Math.Noise(this.seed + 505);
    }

    chunkKey(cx, cz) {
      return `${cx},${cz}`;
    }

    getChunk(cx, cz) {
      return this.chunks.get(`${cx},${cz}`) || null;
    }

    getBiome(wx, wz) {
      const temp = this.nTemp.fbm2D(wx * 0.0028, wz * 0.0028, 3);
      const moist = this.nMoist.fbm2D(wx * 0.0028, wz * 0.0028, 3);
      const ridge = Math.abs(this.nDetail.fbm2D(wx * 0.004, wz * 0.004, 3));
      if (temp < -0.20) return 'Snowy Taiga';
      if (temp > 0.24 && moist < 0.05) return 'Desert';
      if (ridge > 0.42 && temp > -0.15) return 'Mountains';
      if (moist > 0.06) return 'Forest';
      return 'Plains';
    }

    getBiomeTint(wx, wz) {
      const biome = this.getBiome(wx, wz);
      if (biome === 'Desert') return [0.76, 0.74, 0.36];
      if (biome === 'Snowy Taiga') return [0.55, 0.78, 0.62];
      if (biome === 'Forest') return [0.34, 0.76, 0.26];
      if (biome === 'Mountains') return [0.46, 0.72, 0.38];
      return [0.45, 0.80, 0.30];
    }

    getColumnSurface(wx, wz) {
      const cont = this.nHeight.fbm2D(wx * 0.0032, wz * 0.0032, 4);
      const hills = this.nDetail.fbm2D(wx * 0.014, wz * 0.014, 3);
      const ridge = 1.0 - Math.abs(this.nDetail.noise2D(wx * 0.006, wz * 0.006));
      const temp = this.nTemp.fbm2D(wx * 0.0028, wz * 0.0028, 3);
      const moist = this.nMoist.fbm2D(wx * 0.0028, wz * 0.0028, 3);

      let biome = 'Plains';
      if (temp < -0.20) biome = 'Snowy Taiga';
      else if (temp > 0.24 && moist < 0.05) biome = 'Desert';
      else if (cont > 0.22) biome = 'Mountains';
      else if (moist > 0.06) biome = 'Forest';

      let h = 42 + cont * 26 + hills * 8;
      if (biome === 'Desert') {
        h = 40 + cont * 12 + hills * 4;
      } else if (biome === 'Mountains') {
        h += Math.pow(Math.max(0, ridge - 0.35), 1.4) * 38;
      } else if (biome === 'Plains') {
        h = 41 + cont * 15 + hills * 4;
      }

      const sy = MC.Math.clamp(Math.floor(h), 8, CHUNK_H - 22);
      return { sy, biome };
    }

    generateChunk(cx, cz) {
      const chunk = new Chunk(cx, cz);
      const baseX = cx * CHUNK_W;
      const baseZ = cz * CHUNK_D;

      const surfaceGrid = new Int16Array(CHUNK_W * CHUNK_D);
      const biomeGrid = new Array(CHUNK_W * CHUNK_D);

      for (let x = 0; x < CHUNK_W; x++) {
        const wx = baseX + x;
        for (let z = 0; z < CHUNK_D; z++) {
          const wz = baseZ + z;
          const { sy, biome } = this.getColumnSurface(wx, wz);
          surfaceGrid[x * CHUNK_D + z] = sy;
          biomeGrid[x * CHUNK_D + z] = biome;

          const isBeach = sy <= SEA_LEVEL + 2 && sy >= SEA_LEVEL - 3;

          for (let y = 0; y < CHUNK_H; y++) {
            let block = B.AIR;

            if (y === 0) {
              block = B.BEDROCK;
            } else if (y <= sy) {
              // Top surface layers
              if (y === sy) {
                if (sy < SEA_LEVEL) block = B.SAND;
                else if (biome === 'Desert' || isBeach) block = B.SAND;
                else if (biome === 'Snowy Taiga' || y > 72) block = B.SNOW_GRASS;
                else block = B.GRASS;
              } else if (y >= sy - 3) {
                block = (biome === 'Desert' || isBeach || sy < SEA_LEVEL) ? B.SAND : B.DIRT;
              } else {
                block = B.STONE;
              }

              // Cave carving (keep ocean floor & bedrock sealed)
              const allowCave = y >= 2 && (sy > SEA_LEVEL + 1 ? y < sy - 1 : y < sy - 4);
              if (allowCave) {
                const c1 = Math.abs(this.nCaveA.noise3D(wx * 0.045, y * 0.055, wz * 0.045));
                const c2 = Math.abs(this.nCaveB.noise3D(wx * 0.045 + 31.7, y * 0.055, wz * 0.045 + 17.3));
                if (c1 + c2 < 0.145) {
                  block = B.AIR;
                }
              }

              // Ores inside remaining stone
              if (block === B.STONE) {
                const oreR = this.nDetail.noise3D(wx * 0.21, y * 0.21, wz * 0.21);
                const oreR2 = this.nHeight.noise3D(wx * 0.31 + 19, y * 0.31, wz * 0.31 + 7);
                if (y <= 15 && oreR > 0.56 && oreR2 > 0.12) block = B.DIAMOND_ORE;
                else if (y <= 30 && oreR < -0.53 && oreR2 > 0.1) block = B.GOLD_ORE;
                else if (y <= 54 && oreR > 0.49 && oreR2 < -0.05) block = B.IRON_ORE;
                else if (y <= 68 && oreR2 > 0.48) block = B.COAL_ORE;
                else if (y <= 48 && oreR < -0.58) block = B.GRAVEL;
              }
            } else if (y <= SEA_LEVEL) {
              block = B.WATER;
            }

            if (block !== B.AIR) {
              chunk.setBlock(x, y, z, block);
            }
          }
        }
      }

      // Deterministic vegetation & trees (checks 1-chunk margin so trees never clip at borders!)
      for (let tx = baseX - 3; tx <= baseX + CHUNK_W + 3; tx++) {
        for (let tz = baseZ - 3; tz <= baseZ + CHUNK_D + 3; tz++) {
          const r = MC.Math.hash2i(tx, tz, this.seed + 777);
          const colInfo = this.getColumnSurface(tx, tz);
          const ty = colInfo.sy;
          const b = colInfo.biome;

          if (ty <= SEA_LEVEL + 1) continue;

          // Check tree/cactus anchor
          const treeChance = b === 'Forest' ? 0.032 : (b === 'Snowy Taiga' ? 0.022 : (b === 'Plains' ? 0.004 : 0));
          if (r < treeChance && ((tx & 1) === 0 || b === 'Forest')) {
            // Check no solid overhang carved away at anchor
            this._stampTree(chunk, baseX, baseZ, tx, ty + 1, tz, b, r);
          } else if (b === 'Desert' && r > 0.991) {
            // Cactus
            const ch = 2 + ((r * 1000) | 0) % 2;
            for (let dy = 0; dy < ch; dy++) {
              this._setIfInChunk(chunk, baseX, baseZ, tx, ty + 1 + dy, tz, B.CACTUS, false);
            }
          }
        }
      }

      // Grass & flowers inside this chunk
      for (let x = 0; x < CHUNK_W; x++) {
        const wx = baseX + x;
        for (let z = 0; z < CHUNK_D; z++) {
          const wz = baseZ + z;
          const sy = surfaceGrid[x * CHUNK_D + z];
          const b = biomeGrid[x * CHUNK_D + z];
          if (sy <= SEA_LEVEL + 1 || b === 'Desert') continue;
          if (chunk.getBlock(x, sy, z) !== B.GRASS || chunk.getBlock(x, sy + 1, z) !== B.AIR) continue;

          const rf = MC.Math.hash2i(wx, wz, this.seed + 999);
          if (rf < 0.085) chunk.setBlock(x, sy + 1, z, B.TALL_GRASS);
          else if (rf < 0.095) chunk.setBlock(x, sy + 1, z, B.ROSE);
          else if (rf < 0.105) chunk.setBlock(x, sy + 1, z, B.DANDELION);
        }
      }

      // Apply any saved player edits in this chunk
      for (const [key, blockId] of this.modified.entries()) {
        const parts = key.split(',');
        const wx = +parts[0], wy = +parts[1], wz = +parts[2];
        const lx = wx - baseX;
        const lz = wz - baseZ;
        if (lx >= 0 && lx < CHUNK_W && lz >= 0 && lz < CHUNK_D && wy >= 0 && wy < CHUNK_H) {
          chunk.setBlock(lx, wy, lz, blockId);
        }
      }

      this.chunks.set(this.chunkKey(cx, cz), chunk);
      this.computeChunkLight(chunk);
      this.queueMesh(cx, cz);
      // Re-mesh neighbors so border faces cull properly
      this.queueMesh(cx - 1, cz);
      this.queueMesh(cx + 1, cz);
      this.queueMesh(cx, cz - 1);
      this.queueMesh(cx, cz + 1);
      return chunk;
    }

    _setIfInChunk(chunk, baseX, baseZ, wx, wy, wz, id, overwriteSolid = false) {
      const lx = wx - baseX;
      const lz = wz - baseZ;
      if (lx < 0 || lx >= CHUNK_W || lz < 0 || lz >= CHUNK_D || wy < 1 || wy >= CHUNK_H) return;
      if (!overwriteSolid && chunk.getBlock(lx, wy, lz) !== B.AIR) return;
      chunk.setBlock(lx, wy, lz, id);
    }

    _stampTree(chunk, baseX, baseZ, tx, ty, tz, biome, r) {
      if (biome === 'Snowy Taiga') {
        const h = 5 + (((r * 997) | 0) % 3);
        for (let dy = 0; dy < h; dy++) {
          this._setIfInChunk(chunk, baseX, baseZ, tx, ty + dy, tz, B.SPRUCE_LOG, true);
        }
        for (let ly = 2; ly <= h + 1; ly++) {
          const rad = ly === h + 1 ? 0 : (ly >= h - 1 ? 1 : (ly % 2 === 0 ? 2 : 1));
          for (let dx = -rad; dx <= rad; dx++) {
            for (let dz = -rad; dz <= rad; dz++) {
              if (Math.abs(dx) === rad && Math.abs(dz) === rad && rad > 1) continue;
              this._setIfInChunk(chunk, baseX, baseZ, tx + dx, ty + ly, tz + dz, B.SPRUCE_LEAVES, false);
            }
          }
        }
        return;
      }

      const isBirch = biome === 'Forest' && ((r * 10000) | 0) % 3 === 0;
      const logId = isBirch ? B.BIRCH_LOG : B.OAK_LOG;
      const leafId = isBirch ? B.BIRCH_LEAVES : B.OAK_LEAVES;
      const h = 4 + (((r * 733) | 0) % 3);

      for (let dy = 0; dy < h; dy++) {
        this._setIfInChunk(chunk, baseX, baseZ, tx, ty + dy, tz, logId, true);
      }
      for (let dy = h - 2; dy <= h + 1; dy++) {
        const rad = dy >= h ? 1 : 2;
        for (let dx = -rad; dx <= rad; dx++) {
          for (let dz = -rad; dz <= rad; dz++) {
            if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && (((dx + dz + dy) & 1) === 0)) continue;
            this._setIfInChunk(chunk, baseX, baseZ, tx + dx, ty + dy, tz + dz, leafId, false);
          }
        }
      }
    }

    computeChunkLight(chunk) {
      const skyQueue = [];
      const blockQueue = [];

      // 1. Vertical sky light pass + seed light emitters
      for (let x = 0; x < CHUNK_W; x++) {
        for (let z = 0; z < CHUNK_D; z++) {
          let sky = 15;
          for (let y = CHUNK_H - 1; y >= 0; y--) {
            const bid = chunk.getBlock(x, y, z);
            const def = MC.Blocks.get(bid);
            if (def.opaque) {
              sky = 0;
            } else if (bid === B.WATER || bid === B.OAK_LEAVES || bid === B.BIRCH_LEAVES || bid === B.SPRUCE_LEAVES) {
              sky = Math.max(0, sky - 2);
            }
            chunk.setSkyLight(x, y, z, sky);
            if (sky > 1 && !def.opaque) {
              // Check if adjacent lower neighbor might be shaded
              skyQueue.push(x, y, z);
            }
            if (def.lightEmit > 0) {
              chunk.setBlockLight(x, y, z, def.lightEmit);
              blockQueue.push(x, y, z);
            } else {
              chunk.setBlockLight(x, y, z, 0);
            }
          }
        }
      }

      // 2. Local BFS sky light spread (into caves/overhangs)
      const dirs = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
      let head = 0;
      while (head < skyQueue.length) {
        const x = skyQueue[head++];
        const y = skyQueue[head++];
        const z = skyQueue[head++];
        const cur = chunk.getSkyLight(x, y, z);
        if (cur <= 1) continue;
        for (const [dx, dy, dz] of dirs) {
          const nx = x + dx, ny = y + dy, nz = z + dz;
          if (nx < 0 || nx >= CHUNK_W || nz < 0 || nz >= CHUNK_D || ny < 0 || ny >= CHUNK_H) continue;
          const nb = chunk.getBlock(nx, ny, nz);
          if (MC.Blocks.get(nb).opaque) continue;
          const nextVal = cur - 1;
          if (chunk.getSkyLight(nx, ny, nz) < nextVal) {
            chunk.setSkyLight(nx, ny, nz, nextVal);
            skyQueue.push(nx, ny, nz);
          }
        }
      }

      // 3. Block light BFS
      head = 0;
      while (head < blockQueue.length) {
        const x = blockQueue[head++];
        const y = blockQueue[head++];
        const z = blockQueue[head++];
        const cur = chunk.getBlockLight(x, y, z);
        if (cur <= 1) continue;
        for (const [dx, dy, dz] of dirs) {
          const nx = x + dx, ny = y + dy, nz = z + dz;
          if (nx < 0 || nx >= CHUNK_W || nz < 0 || nz >= CHUNK_D || ny < 0 || ny >= CHUNK_H) continue;
          const nb = chunk.getBlock(nx, ny, nz);
          if (MC.Blocks.get(nb).opaque) continue;
          const nextVal = cur - 1;
          if (chunk.getBlockLight(nx, ny, nz) < nextVal) {
            chunk.setBlockLight(nx, ny, nz, nextVal);
            blockQueue.push(nx, ny, nz);
          }
        }
      }

      chunk.lightDirty = false;
    }

    getBlock(wx, wy, wz) {
      if (wy < 0 || wy >= CHUNK_H) return B.AIR;
      const cx = Math.floor(wx / CHUNK_W);
      const cz = Math.floor(wz / CHUNK_D);
      const chunk = this.getChunk(cx, cz);
      if (!chunk) return B.AIR;
      const lx = wx - cx * CHUNK_W;
      const lz = wz - cz * CHUNK_D;
      return chunk.getBlock(lx, wy, lz);
    }

    getLight(wx, wy, wz) {
      if (wy >= CHUNK_H) return [15, 0];
      if (wy < 0) return [0, 0];
      const cx = Math.floor(wx / CHUNK_W);
      const cz = Math.floor(wz / CHUNK_D);
      const chunk = this.getChunk(cx, cz);
      if (!chunk) return [15, 0];
      const lx = wx - cx * CHUNK_W;
      const lz = wz - cz * CHUNK_D;
      return [chunk.getSkyLight(lx, wy, lz), chunk.getBlockLight(lx, wy, lz)];
    }

    setBlock(wx, wy, wz, id, recordEdit = true) {
      if (wy < 0 || wy >= CHUNK_H) return false;
      const cx = Math.floor(wx / CHUNK_W);
      const cz = Math.floor(wz / CHUNK_D);
      const chunk = this.getChunk(cx, cz);
      if (!chunk) return false;

      const lx = wx - cx * CHUNK_W;
      const lz = wz - cz * CHUNK_D;
      chunk.setBlock(lx, wy, lz, id);
      if (recordEdit) {
        this.modified.set(`${wx},${wy},${wz}`, id);
      }

      // Recompute light for chunk (fast ~0.5ms) and propagate across borders if emitter
      this.computeChunkLight(chunk);
      this._spreadCrossChunkLight(cx, cz);

      this.queueMesh(cx, cz);
      if (lx === 0) this.queueMesh(cx - 1, cz);
      if (lx === CHUNK_W - 1) this.queueMesh(cx + 1, cz);
      if (lz === 0) this.queueMesh(cx, cz - 1);
      if (lz === CHUNK_D - 1) this.queueMesh(cx, cz + 1);
      return true;
    }

    // Propagate torch/block light a bit across chunk edges
    _spreadCrossChunkLight(cx, cz) {
      const c = this.getChunk(cx, cz);
      if (!c) return;
      const dirs = [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]];
      for (const [dx, , dz] of dirs) {
        const nb = this.getChunk(cx + dx, cz + dz);
        if (!nb) continue;
        // Simple edge bleed check on border faces
        const xStart = dx === 1 ? CHUNK_W - 1 : 0;
        const xEnd = dx === -1 ? 0 : CHUNK_W - 1;
        const zStart = dz === 1 ? CHUNK_D - 1 : 0;
        const zEnd = dz === -1 ? 0 : CHUNK_D - 1;
        let touched = false;
        for (let x = xStart; x <= xEnd; x++) {
          for (let z = zStart; z <= zEnd; z++) {
            const nx = dx !== 0 ? (dx === 1 ? 0 : CHUNK_W - 1) : x;
            const nz = dz !== 0 ? (dz === 1 ? 0 : CHUNK_D - 1) : z;
            for (let y = 1; y < CHUNK_H - 1; y++) {
              const bl = c.getBlockLight(x, y, z);
              if (bl > 1 && !MC.Blocks.get(nb.getBlock(nx, y, nz)).opaque && nb.getBlockLight(nx, y, nz) < bl - 1) {
                nb.setBlockLight(nx, y, nz, bl - 1);
                touched = true;
              }
            }
          }
        }
        if (touched) this.queueMesh(cx + dx, cz + dz);
      }
    }

    queueMesh(cx, cz) {
      const key = this.chunkKey(cx, cz);
      const chunk = this.chunks.get(key);
      if (!chunk) return;
      chunk.dirty = true;
      if (!this.meshQueueSet.has(key)) {
        this.meshQueueSet.add(key);
        this.meshQueue.push(key);
      }
    }

    updateAroundPlayer(px, pz, renderDist) {
      const pcx = Math.floor(px / CHUNK_W);
      const pcz = Math.floor(pz / CHUNK_D);

      // Generate missing chunks closest-first
      const missing = [];
      for (let dx = -renderDist; dx <= renderDist; dx++) {
        for (let dz = -renderDist; dz <= renderDist; dz++) {
          if (dx * dx + dz * dz > renderDist * renderDist + 2) continue;
          const cx = pcx + dx;
          const cz = pcz + dz;
          const key = this.chunkKey(cx, cz);
          if (!this.chunks.has(key)) {
            missing.push({ cx, cz, d2: dx * dx + dz * dz });
          }
        }
      }
      missing.sort((a, b) => a.d2 - b.d2);

      // Limit chunk generation per frame for silky smoothness
      const genBudget = missing.length > 15 ? 4 : 2;
      for (let i = 0; i < Math.min(genBudget, missing.length); i++) {
        this.generateChunk(missing[i].cx, missing[i].cz);
      }

      // Unload far chunks
      const unloadDist = renderDist + 3;
      for (const [key, chunk] of this.chunks.entries()) {
        if (Math.abs(chunk.cx - pcx) > unloadDist || Math.abs(chunk.cz - pcz) > unloadDist) {
          if (this.onChunkDispose) this.onChunkDispose(chunk);
          this.chunks.delete(key);
          this.meshQueueSet.delete(key);
        }
      }

      // Build queued meshes closest-first
      if (this.meshQueue.length > 0) {
        this.meshQueue.sort((ka, kb) => {
          const ca = this.chunks.get(ka);
          const cb = this.chunks.get(kb);
          if (!ca || !cb) return 0;
          const da = (ca.cx - pcx) ** 2 + (ca.cz - pcz) ** 2;
          const db = (cb.cx - pcx) ** 2 + (cb.cz - pcz) ** 2;
          return da - db;
        });

        let built = 0;
        while (this.meshQueue.length > 0 && built < 4) {
          const key = this.meshQueue.shift();
          this.meshQueueSet.delete(key);
          const chunk = this.chunks.get(key);
          if (!chunk || !chunk.dirty) continue;
          const data = this.buildChunkMesh(chunk);
          if (this.onMeshReady) this.onMeshReady(chunk, data);
          chunk.dirty = false;
          built++;
        }
      }
    }

    // Immediate synchronous load around spawn
    preloadSpawn(px, pz, radius = 3) {
      const pcx = Math.floor(px / CHUNK_W);
      const pcz = Math.floor(pz / CHUNK_D);
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          this.generateChunk(pcx + dx, pcz + dz);
        }
      }
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          const chunk = this.getChunk(pcx + dx, pcz + dz);
          if (chunk && chunk.dirty) {
            const data = this.buildChunkMesh(chunk);
            if (this.onMeshReady) this.onMeshReady(chunk, data);
            chunk.dirty = false;
          }
        }
      }
      this.meshQueue = [];
      this.meshQueueSet.clear();
    }

    buildChunkMesh(chunk) {
      const opaqueVerts = [];
      const waterVerts = [];
      const decorVerts = [];

      const baseX = chunk.cx * CHUNK_W;
      const baseZ = chunk.cz * CHUNK_D;

      const isSolidAO = (wx, wy, wz) => {
        const b = this.getBlock(wx, wy, wz);
        return MC.Blocks.get(b).opaque;
      };

      const pushVert = (arr, x, y, z, u, v, tile, sky, blk, shade, cr, cg, cb) => {
        arr.push(x, y, z, u, v, tile, sky, blk, shade, cr, cg, cb);
      };

      for (let x = 0; x < CHUNK_W; x++) {
        const wx = baseX + x;
        for (let z = 0; z < CHUNK_D; z++) {
          const wz = baseZ + z;
          let biomeTint = null;

          for (let y = 0; y < CHUNK_H; y++) {
            const id = chunk.getBlock(x, y, z);
            if (id === B.AIR) continue;
            const def = MC.Blocks.get(id);

            if (def.renderType === 'cross') {
              const tile = MC.Blocks.getFaceTile(id, 'front');
              const sky = chunk.getSkyLight(x, y, z) / 15;
              const blk = chunk.getBlockLight(x, y, z) / 15;
              let cr = 1, cg = 1, cb = 1;
              if (def.tintAll) {
                if (!biomeTint) biomeTint = this.getBiomeTint(wx, wz);
                [cr, cg, cb] = biomeTint;
              }
              // Two diagonal quads
              const quads = [
                [[wx + 0.15, y, wz + 0.15], [wx + 0.85, y, wz + 0.85], [wx + 0.85, y + 0.9, wz + 0.85], [wx + 0.15, y + 0.9, wz + 0.15]],
                [[wx + 0.15, y, wz + 0.85], [wx + 0.85, y, wz + 0.15], [wx + 0.85, y + 0.9, wz + 0.15], [wx + 0.15, y + 0.9, wz + 0.85]]
              ];
              for (const q of quads) {
                // Front & back so both sides render
                pushVert(decorVerts, q[0][0], q[0][1], q[0][2], 0, 1, tile, sky, blk, 0.9, cr, cg, cb);
                pushVert(decorVerts, q[1][0], q[1][1], q[1][2], 1, 1, tile, sky, blk, 0.9, cr, cg, cb);
                pushVert(decorVerts, q[2][0], q[2][1], q[2][2], 1, 0, tile, sky, blk, 0.9, cr, cg, cb);
                pushVert(decorVerts, q[0][0], q[0][1], q[0][2], 0, 1, tile, sky, blk, 0.9, cr, cg, cb);
                pushVert(decorVerts, q[2][0], q[2][1], q[2][2], 1, 0, tile, sky, blk, 0.9, cr, cg, cb);
                pushVert(decorVerts, q[3][0], q[3][1], q[3][2], 0, 0, tile, sky, blk, 0.9, cr, cg, cb);
              }
              continue;
            }

            if (def.renderType === 'torch') {
              const tile = MC.Blocks.getFaceTile(id, 'front');
              // Thin upright 3D torch box
              const minX = wx + 0.43, maxX = wx + 0.57;
              const minZ = wz + 0.43, maxZ = wz + 0.57;
              const minY = y, maxY = y + 0.65;
              const torchFaces = [
                [[minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ]],
                [[maxX, minY, minZ], [minX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ]],
                [[maxX, minY, maxZ], [maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ]],
                [[minX, minY, minZ], [minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ]],
                [[minX, maxY, maxZ], [maxX, maxY, maxZ], [maxX, maxY, minZ], [minX, maxY, minZ]]
              ];
              for (let fi = 0; fi < torchFaces.length; fi++) {
                const q = torchFaces[fi];
                const u0 = 6/16, u1 = 10/16, v0 = fi === 4 ? 1/16 : 1/16, v1 = fi === 4 ? 4/16 : 16/16;
                pushVert(decorVerts, q[0][0], q[0][1], q[0][2], u0, v1, tile, 1, 1, 1.0, 1, 1, 1);
                pushVert(decorVerts, q[1][0], q[1][1], q[1][2], u1, v1, tile, 1, 1, 1.0, 1, 1, 1);
                pushVert(decorVerts, q[2][0], q[2][1], q[2][2], u1, v0, tile, 1, 1, 1.0, 1, 1, 1);
                pushVert(decorVerts, q[0][0], q[0][1], q[0][2], u0, v1, tile, 1, 1, 1.0, 1, 1, 1);
                pushVert(decorVerts, q[2][0], q[2][1], q[2][2], u1, v0, tile, 1, 1, 1.0, 1, 1, 1);
                pushVert(decorVerts, q[3][0], q[3][1], q[3][2], u0, v0, tile, 1, 1, 1.0, 1, 1, 1);
              }
              continue;
            }

            if (def.renderType === 'water') {
              const tile = MC.Blocks.getFaceTile(id, 'top');
              const aboveWater = this.getBlock(wx, y + 1, wz) === B.WATER;
              const topY = aboveWater ? y + 1.0 : y + 0.88;

              for (let f = 0; f < 6; f++) {
                const face = FACES[f];
                const nx = wx + face.dir[0];
                const ny = y + face.dir[1];
                const nz = wz + face.dir[2];
                const nb = this.getBlock(nx, ny, nz);
                if (nb === B.WATER || MC.Blocks.get(nb).opaque) continue;

                const [sky, blk] = this.getLight(nx, ny, nz);
                const sN = sky / 15, bN = blk / 15;
                const c = face.corners;
                const uvs = face.uvs;
                const yVals = c.map((pt) => (pt[1] === 1 ? topY : y));

                const idxOrder = [0, 1, 2, 0, 2, 3];
                for (const vi of idxOrder) {
                  pushVert(
                    waterVerts,
                    wx + c[vi][0], yVals[vi], wz + c[vi][2],
                    uvs[vi][0], uvs[vi][1],
                    tile, sN, bN, face.shade, 1, 1, 1
                  );
                }
              }
              continue;
            }

            // Standard opaque or cutout cube
            const isLeaves = id === B.OAK_LEAVES || id === B.BIRCH_LEAVES || id === B.SPRUCE_LEAVES;
            const isGlass = id === B.GLASS;
            const isCactus = id === B.CACTUS;

            for (let f = 0; f < 6; f++) {
              const face = FACES[f];
              const nx = wx + face.dir[0];
              const ny = y + face.dir[1];
              const nz = wz + face.dir[2];
              const nb = this.getBlock(nx, ny, nz);
              const nbDef = MC.Blocks.get(nb);

              // Cull face if neighbor is opaque, or both are glass
              if (nbDef.opaque) continue;
              if (isGlass && nb === B.GLASS) continue;

              const tile = MC.Blocks.getFaceTile(id, face.name);
              let cr = 1, cg = 1, cb = 1;
              if (def.tintAll || (def.tintTop && f === 0)) {
                if (!biomeTint) biomeTint = this.getBiomeTint(wx, wz);
                [cr, cg, cb] = biomeTint;
                if (id === B.SPRUCE_LEAVES) { cr *= 0.72; cg *= 0.88; cb *= 0.82; }
              }

              // Per-vertex AO & smooth lighting
              const aos = [3, 3, 3, 3];
              const vSky = [0, 0, 0, 0];
              const vBlk = [0, 0, 0, 0];

              const [nlSky, nlBlk] = this.getLight(nx, ny, nz);

              for (let ci = 0; ci < 4; ci++) {
                const su = face.cornerSigns[ci][0];
                const sv = face.cornerSigns[ci][1];
                const ux = face.uAxis[0] * su, uy = face.uAxis[1] * su, uz = face.uAxis[2] * su;
                const vx = face.vAxis[0] * sv, vy = face.vAxis[1] * sv, vz = face.vAxis[2] * sv;

                const s1 = isSolidAO(nx + ux, ny + uy, nz + uz) ? 1 : 0;
                const s2 = isSolidAO(nx + vx, ny + vy, nz + vz) ? 1 : 0;
                const c0 = isSolidAO(nx + ux + vx, ny + uy + vy, nz + uz + vz) ? 1 : 0;
                aos[ci] = (s1 && s2) ? 0 : 3 - (s1 + s2 + c0);

                // Smooth light average of 4 neighbors on the face normal side
                let skySum = nlSky, blkSum = nlBlk, cnt = 1;
                if (!s1) {
                  const [ls, lb] = this.getLight(nx + ux, ny + uy, nz + uz);
                  skySum += ls; blkSum += lb; cnt++;
                }
                if (!s2) {
                  const [ls, lb] = this.getLight(nx + vx, ny + vy, nz + vz);
                  skySum += ls; blkSum += lb; cnt++;
                }
                if (!c0 && (!s1 || !s2)) {
                  const [ls, lb] = this.getLight(nx + ux + vx, ny + uy + vy, nz + uz + vz);
                  skySum += ls; blkSum += lb; cnt++;
                }
                vSky[ci] = (skySum / cnt) / 15;
                vBlk[ci] = (blkSum / cnt) / 15;
              }

              const pad = isCactus && f >= 2 ? 0.0625 : 0;
              const flip = aos[0] + aos[2] < aos[1] + aos[3];
              const idxOrder = flip ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
              const c = face.corners;
              const uvs = face.uvs;

              for (const vi of idxOrder) {
                const vxPos = wx + c[vi][0] - face.dir[0] * pad;
                const vyPos = y + c[vi][1];
                const vzPos = wz + c[vi][2] - face.dir[2] * pad;
                const shade = face.shade * (isLeaves ? (0.8 + 0.2 * AO_TABLE[aos[vi]]) : AO_TABLE[aos[vi]]);
                pushVert(
                  opaqueVerts,
                  vxPos, vyPos, vzPos,
                  uvs[vi][0], uvs[vi][1],
                  tile, vSky[vi], vBlk[vi], shade, cr, cg, cb
                );
              }
            }
          }
        }
      }

      return {
        opaque: new Float32Array(opaqueVerts),
        water: new Float32Array(waterVerts),
        decor: new Float32Array(decorVerts)
      };
    }

    // Raycast using 3D DDA algorithm
    raycast(ox, oy, oz, dx, dy, dz, maxDist = 5.5) {
      let x = Math.floor(ox);
      let y = Math.floor(oy);
      let z = Math.floor(oz);

      const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
      const stepY = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
      const stepZ = dz > 0 ? 1 : (dz < 0 ? -1 : 0);

      const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : 1e9;
      const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : 1e9;
      const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : 1e9;

      let tMaxX = stepX > 0 ? (x + 1 - ox) * tDeltaX : (ox - x) * tDeltaX;
      let tMaxY = stepY > 0 ? (y + 1 - oy) * tDeltaY : (oy - y) * tDeltaY;
      let tMaxZ = stepZ > 0 ? (z + 1 - oz) * tDeltaZ : (oz - z) * tDeltaZ;

      let nx = 0, ny = 0, nz = 0;
      let dist = 0;

      while (dist <= maxDist) {
        const bid = this.getBlock(x, y, z);
        if (bid !== B.AIR && bid !== B.WATER) {
          return { x, y, z, nx, ny, nz, blockId: bid, dist };
        }
        if (tMaxX < tMaxY) {
          if (tMaxX < tMaxZ) {
            x += stepX; dist = tMaxX; tMaxX += tDeltaX;
            nx = -stepX; ny = 0; nz = 0;
          } else {
            z += stepZ; dist = tMaxZ; tMaxZ += tDeltaZ;
            nx = 0; ny = 0; nz = -stepZ;
          }
        } else {
          if (tMaxY < tMaxZ) {
            y += stepY; dist = tMaxY; tMaxY += tDeltaY;
            nx = 0; ny = -stepY; nz = 0;
          } else {
            z += stepZ; dist = tMaxZ; tMaxZ += tDeltaZ;
            nx = 0; ny = 0; nz = -stepZ;
          }
        }
      }
      return null;
    }

    serializeState(player) {
      const edits = [];
      for (const [k, v] of this.modified.entries()) {
        edits.push([k, v]);
      }
      return {
        seed: this.seed,
        edits,
        player: player.serialize()
      };
    }

    loadEdits(edits) {
      this.modified.clear();
      if (!Array.isArray(edits)) return;
      for (const [k, v] of edits) {
        this.modified.set(k, v);
      }
    }
  }

  return { CHUNK_W, CHUNK_H, CHUNK_D, SEA_LEVEL, World };
})();
