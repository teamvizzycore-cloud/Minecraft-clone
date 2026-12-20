// Procedural 16x16 Pixel-Art Texture Generator & Item Icon Cache

window.MC = window.MC || {};

MC.Textures = (() => {
  const SIZE = 16;
  const TILE_COUNT = 63;

  function makeCanvas(w = SIZE, h = SIZE) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function rgb(r, g, b, a = 255) {
    return [r, g, b, a];
  }

  function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
  }

  // Deterministic pixel noise helper
  function pRand(seed) {
    return MC.Math.mulberry32(seed);
  }

  function paint(fn) {
    const c = makeCanvas(SIZE, SIZE);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(SIZE, SIZE);
    const data = img.data;
    const set = (x, y, col) => {
      if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
      const i = (y * SIZE + x) * 4;
      data[i] = clampByte(col[0]);
      data[i + 1] = clampByte(col[1]);
      data[i + 2] = clampByte(col[2]);
      data[i + 3] = col.length > 3 ? clampByte(col[3]) : 255;
    };
    fn(set, data);
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function noisyBlock(base, variance, seed, extraFn) {
    const rand = pRand(seed);
    return paint((set) => {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const d = (rand() - 0.5) * variance * 2;
          set(x, y, [base[0] + d, base[1] + d, base[2] + d, base[3] ?? 255]);
        }
      }
      if (extraFn) extraFn(set, rand);
    });
  }

  function planksTex(base, dark, seed) {
    const rand = pRand(seed);
    return paint((set) => {
      for (let y = 0; y < SIZE; y++) {
        const isSeam = y === 0 || y === 4 || y === 8 || y === 12;
        for (let x = 0; x < SIZE; x++) {
          const vSeam = (y < 4 && x === 8) || (y >= 4 && y < 8 && x === 3) ||
                        (y >= 8 && y < 12 && x === 12) || (y >= 12 && x === 6);
          if (isSeam || vSeam) {
            set(x, y, dark);
          } else {
            const grain = (rand() - 0.5) * 18 + Math.sin(x * 0.7 + y * 2) * 5;
            set(x, y, [base[0] + grain, base[1] + grain, base[2] + grain]);
          }
        }
      }
    });
  }

  function logSideTex(bark, groove, seed) {
    const rand = pRand(seed);
    return paint((set) => {
      for (let x = 0; x < SIZE; x++) {
        const streak = (x % 3 === 0) ? -12 : 0;
        for (let y = 0; y < SIZE; y++) {
          const r = (rand() - 0.5) * 20;
          const col = (rand() < 0.14 && x % 2 === 0) ? groove : [bark[0] + streak + r, bark[1] + streak + r, bark[2] + streak + r];
          set(x, y, col);
        }
      }
    });
  }

  function logTopTex(bark, heart, ring, seed) {
    const rand = pRand(seed);
    return paint((set) => {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const dx = Math.abs(x - 7.5);
          const dy = Math.abs(y - 7.5);
          const d = Math.max(dx, dy);
          const n = (rand() - 0.5) * 14;
          if (d >= 6.5) set(x, y, [bark[0] + n, bark[1] + n, bark[2] + n]);
          else if (Math.floor(d) % 2 === 0) set(x, y, [ring[0] + n, ring[1] + n, ring[2] + n]);
          else set(x, y, [heart[0] + n, heart[1] + n, heart[2] + n]);
        }
      }
    });
  }

  function leavesTex(base, dark, seed) {
    const rand = pRand(seed);
    return paint((set) => {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const r = rand();
          if (r < 0.24) {
            set(x, y, [0, 0, 0, 0]); // alpha cutout
          } else if (r < 0.55) {
            set(x, y, dark);
          } else {
            const v = (rand() - 0.5) * 20;
            set(x, y, [base[0] + v, base[1] + v, base[2] + v, 255]);
          }
        }
      }
    });
  }

  function oreTex(speckCol, seed) {
    const rand = pRand(seed);
    const specks = [
      [3, 3], [4, 3], [4, 4], [10, 4], [11, 4], [11, 5],
      [6, 8], [7, 8], [7, 9], [12, 11], [13, 11], [3, 12], [4, 13]
    ];
    return paint((set) => {
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const n = (rand() - 0.5) * 24;
          set(x, y, [126 + n, 126 + n, 128 + n]);
        }
      }
      for (const [sx, sy] of specks) {
        const j = (rand() - 0.5) * 18;
        set(sx, sy, [speckCol[0] + j, speckCol[1] + j, speckCol[2] + j]);
      }
    });
  }

  function drawTool(headCol, type) {
    const handle = [125, 86, 44];
    const handleDark = [90, 58, 28];
    const hi = [Math.min(255, headCol[0] + 35), Math.min(255, headCol[1] + 35), Math.min(255, headCol[2] + 35)];
    return paint((set) => {
      // Diagonal handle
      for (let i = 2; i <= 11; i++) {
        set(i, 15 - i, handle);
        if (i < 11) set(i + 1, 15 - i, handleDark);
      }
      if (type === 'pickaxe') {
        const pts = [[5,2],[6,2],[7,2],[8,2],[9,2],[10,2],[11,3],[12,4],[13,5],[13,6],[13,7],[13,8],[13,9]];
        for (const [x, y] of pts) set(x, y, headCol);
        set(11, 4, hi); set(10, 3, hi); set(12, 5, hi);
      } else if (type === 'axe') {
        const pts = [[8,2],[9,2],[10,2],[11,2],[12,3],[12,4],[13,4],[13,5],[13,6],[11,5],[12,6],[10,4],[9,3]];
        for (const [x, y] of pts) set(x, y, headCol);
        set(11, 3, hi); set(12, 5, hi);
      } else if (type === 'shovel') {
        const pts = [[10,2],[11,2],[12,2],[13,2],[10,3],[11,3],[12,3],[13,3],[11,4],[12,4],[13,4],[12,5],[13,5]];
        for (const [x, y] of pts) set(x, y, headCol);
        set(12, 3, hi);
      }
    });
  }

  function buildAllTiles() {
    const T = MC.Blocks.T;
    const tiles = new Array(TILE_COUNT);

    // 0: Grass top (grayscale-friendly green base so biome tint looks crisp)
    tiles[T.GRASS_TOP] = noisyBlock([215, 225, 210], 22, 101);

    // 1: Grass side
    tiles[T.GRASS_SIDE] = paint((set) => {
      const rand = pRand(102);
      for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
          const n = (rand() - 0.5) * 24;
          const grassDepth = 3 + ((x * 7 + 3) % 3);
          if (y < grassDepth) {
            set(x, y, [104 + n, 168 + n, 68 + n]);
          } else {
            set(x, y, [134 + n, 96 + n, 67 + n]);
          }
        }
      }
    });

    // 2: Dirt
    tiles[T.DIRT] = noisyBlock([134, 96, 67], 18, 103, (set, rand) => {
      for (let i = 0; i < 16; i++) {
        set((rand() * 16) | 0, (rand() * 16) | 0, [105, 73, 49]);
      }
    });

    // 3: Stone
    tiles[T.STONE] = noisyBlock([126, 126, 128], 16, 104, (set, rand) => {
      for (let y = 0; y < 16; y += 4) {
        for (let x = 0; x < 16; x += 5) {
          if (rand() < 0.6) set(x, y, [106, 106, 110]);
        }
      }
    });

    // 4: Cobblestone
    tiles[T.COBBLESTONE] = paint((set) => {
      const rand = pRand(105);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const border = (y % 4 === 0) || ((x + (y >> 2) * 3) % 5 === 0);
          const v = border ? 78 : 122 + (rand() - 0.5) * 30;
          set(x, y, [v, v, v + 2]);
        }
      }
    });

    // 5: Bedrock
    tiles[T.BEDROCK] = noisyBlock([56, 56, 60], 26, 106);

    // 6: Sand
    tiles[T.SAND] = noisyBlock([219, 207, 158], 14, 107);

    // 7: Gravel
    tiles[T.GRAVEL] = noisyBlock([136, 130, 128], 26, 108);

    // 8: Water (translucent)
    tiles[T.WATER] = paint((set) => {
      const rand = pRand(109);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const wave = Math.sin((x + y) * 0.8) * 14 + (rand() - 0.5) * 10;
          set(x, y, [42 + wave, 118 + wave, 224 + wave, 195]);
        }
      }
    });

    // Wood & Leaves
    tiles[T.OAK_LOG_SIDE] = logSideTex([102, 78, 49], [68, 50, 30], 110);
    tiles[T.OAK_LOG_TOP] = logTopTex([96, 74, 46], [176, 142, 92], [140, 108, 66], 111);
    tiles[T.OAK_PLANKS] = planksTex([162, 130, 78], [116, 90, 48], 112);
    tiles[T.OAK_LEAVES] = leavesTex([200, 215, 195], [140, 165, 135], 113);

    tiles[T.BIRCH_LOG_SIDE] = paint((set) => {
      const rand = pRand(114);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const v = 220 + (rand() - 0.5) * 20;
          const darkMark = ((y === 3 || y === 9 || y === 13) && ((x + y * 5) % 7 < 3));
          set(x, y, darkMark ? [55, 55, 58] : [v, v - 4, v - 10]);
        }
      }
    });
    tiles[T.BIRCH_LOG_TOP] = logTopTex([215, 210, 200], [185, 158, 114], [150, 125, 86], 115);
    tiles[T.BIRCH_PLANKS] = planksTex([198, 182, 130], [152, 136, 92], 116);
    tiles[T.BIRCH_LEAVES] = leavesTex([205, 220, 190], [150, 175, 135], 117);

    tiles[T.SPRUCE_LOG_SIDE] = logSideTex([64, 44, 28], [38, 25, 15], 118);
    tiles[T.SPRUCE_LEAVES] = leavesTex([160, 190, 165], [110, 145, 120], 119);

    // Snow
    tiles[T.SNOW] = noisyBlock([240, 245, 252], 8, 120);
    tiles[T.SNOW_GRASS_SIDE] = paint((set) => {
      const rand = pRand(121);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = (rand() - 0.5) * 16;
          const snowDepth = 4 + ((x * 5 + 1) % 3);
          if (y < snowDepth) set(x, y, [238 + n * 0.4, 244 + n * 0.4, 252]);
          else set(x, y, [134 + n, 96 + n, 67 + n]);
        }
      }
    });

    // Glass
    tiles[T.GLASS] = paint((set) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const border = x === 0 || y === 0 || x === 15 || y === 15;
          const glint = (x === 3 && y === 3) || (x === 4 && y === 2) || (x === 11 && y === 12) || (x === 12 && y === 11);
          if (border) set(x, y, [175, 220, 232, 235]);
          else if (glint) set(x, y, [235, 250, 255, 210]);
          else set(x, y, [190, 235, 245, 38]);
        }
      }
    });

    // Ores
    tiles[T.COAL_ORE] = oreTex([36, 36, 38], 122);
    tiles[T.IRON_ORE] = oreTex([210, 166, 134], 123);
    tiles[T.GOLD_ORE] = oreTex([248, 214, 58], 124);
    tiles[T.DIAMOND_ORE] = oreTex([74, 236, 230], 125);

    // Crafting Table
    tiles[T.CRAFT_TOP] = paint((set) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const border = x === 0 || y === 0 || x === 15 || y === 15;
          const grid = x === 5 || x === 10 || y === 5 || y === 10;
          if (border) set(x, y, [94, 58, 32]);
          else if (grid) set(x, y, [70, 44, 24]);
          else set(x, y, [166, 122, 74]);
        }
      }
    });
    tiles[T.CRAFT_SIDE] = planksTex([144, 104, 62], [86, 56, 30], 126);
    tiles[T.CRAFT_FRONT] = paint((set) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const border = x === 0 || y === 0 || x === 15 || y === 15;
          if (border) set(x, y, [90, 56, 30]);
          else if (y > 4 && y < 13 && (x === 4 || x === 5 || x === 10 || x === 11)) set(x, y, [165, 165, 175]);
          else set(x, y, [152, 110, 66]);
        }
      }
    });

    // Furnace
    tiles[T.FURNACE_SIDE] = noisyBlock([118, 118, 122], 14, 127);
    tiles[T.FURNACE_TOP] = noisyBlock([108, 108, 112], 12, 128);
    tiles[T.FURNACE_FRONT] = paint((set) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const hole = (x >= 4 && x <= 11 && ((y >= 3 && y <= 6) || (y >= 10 && y <= 14)));
          set(x, y, hole ? [35, 32, 30] : [118, 118, 122]);
        }
      }
    });

    // Torch
    tiles[T.TORCH] = paint((set) => {
      for (let y = 4; y < 16; y++) {
        set(7, y, [122, 84, 42]);
        set(8, y, [104, 70, 34]);
      }
      for (let y = 1; y <= 4; y++) {
        for (let x = 6; x <= 9; x++) {
          set(x, y, y <= 2 ? [255, 245, 140] : [255, 162, 42]);
        }
      }
    });

    // Glowstone
    tiles[T.GLOWSTONE] = noisyBlock([242, 198, 86], 34, 129, (set) => {
      for (let y = 2; y < 14; y += 5) {
        for (let x = 2; x < 14; x += 5) set(x, y, [255, 246, 190]);
      }
    });

    // Bricks & Stone Bricks
    tiles[T.BRICKS] = paint((set) => {
      const rand = pRand(130);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const mortar = y % 4 === 0 || (x + ((y >> 2) % 2) * 4) % 8 === 0;
          const n = (rand() - 0.5) * 18;
          set(x, y, mortar ? [196, 192, 184] : [156 + n, 76 + n * 0.5, 60 + n * 0.5]);
        }
      }
    });
    tiles[T.STONE_BRICKS] = paint((set) => {
      const rand = pRand(131);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const mortar = y % 8 === 0 || (x + ((y >> 3) % 2) * 8) % 16 === 0;
          const n = (rand() - 0.5) * 14;
          set(x, y, mortar ? [82, 82, 86] : [126 + n, 126 + n, 130 + n]);
        }
      }
    });

    // TNT
    tiles[T.TNT_TOP] = planksTex([185, 58, 48], [130, 40, 32], 132);
    tiles[T.TNT_SIDE] = paint((set) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (y >= 5 && y <= 10) {
            set(x, y, [240, 240, 240]);
          } else {
            set(x, y, (x % 2 === 0) ? [196, 56, 46] : [172, 48, 38]);
          }
        }
      }
      // Simple "TNT" pixel band
      const dark = [24, 24, 24];
      [[2,6],[3,6],[4,6],[3,7],[3,8],[3,9],
       [6,6],[6,7],[6,8],[6,9],[7,7],[8,8],[9,6],[9,7],[9,8],[9,9],
       [11,6],[12,6],[13,6],[12,7],[12,8],[12,9]].forEach(([x,y]) => set(x, y, dark));
    });

    // Bookshelf
    tiles[T.BOOKSHELF] = paint((set) => {
      const rand = pRand(133);
      const bookCols = [[172,56,48],[64,126,180],[72,150,82],[196,158,64],[142,84,158]];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (y < 2 || y >= 14 || y === 7 || y === 8) {
            set(x, y, [154, 120, 72]);
          } else {
            const c = bookCols[((x / 3) | 0) % bookCols.length];
            const n = (rand() - 0.5) * 14;
            set(x, y, x % 3 === 0 ? [45, 36, 28] : [c[0] + n, c[1] + n, c[2] + n]);
          }
        }
      }
    });

    // Cactus
    tiles[T.CACTUS_SIDE] = paint((set) => {
      const rand = pRand(134);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (x === 0 || x === 15) set(x, y, [0, 0, 0, 0]);
          else if ((x + y * 3) % 9 === 0) set(x, y, [215, 224, 175]);
          else set(x, y, x % 3 === 0 ? [58, 128, 46] : [76 + (rand() - 0.5) * 14, 152, 60]);
        }
      }
    });
    tiles[T.CACTUS_TOP] = noisyBlock([72, 146, 56], 16, 135);

    // Tall Grass & Flowers
    tiles[T.TALL_GRASS] = paint((set) => {
      const blades = [3, 5, 7, 9, 11, 13];
      for (const bx of blades) {
        const h = 4 + ((bx * 3) % 7);
        for (let y = h; y < 16; y++) {
          set(bx, y, [185, 205, 175, 255]);
          if (y > 9 && bx + 1 < 16) set(bx + 1, y, [145, 170, 135, 255]);
        }
      }
    });
    tiles[T.ROSE] = paint((set) => {
      for (let y = 7; y < 16; y++) set(7, y, [56, 142, 46]);
      set(6, 11, [56, 142, 46]); set(8, 10, [56, 142, 46]);
      for (let y = 3; y <= 6; y++) {
        for (let x = 6; x <= 9; x++) set(x, y, (x === 7 && y === 4) ? [170, 20, 20] : [225, 38, 42]);
      }
    });
    tiles[T.DANDELION] = paint((set) => {
      for (let y = 8; y < 16; y++) set(8, y, [62, 150, 50]);
      for (let y = 4; y <= 7; y++) {
        for (let x = 6; x <= 10; x++) set(x, y, [248, 218, 48]);
      }
    });

    // Wool
    tiles[T.WHITE_WOOL] = noisyBlock([236, 236, 238], 10, 136);
    tiles[T.RED_WOOL] = noisyBlock([176, 46, 40], 12, 137);
    tiles[T.BLUE_WOOL] = noisyBlock([46, 68, 168], 12, 138);

    // Items
    tiles[T.STICK] = paint((set) => {
      for (let i = 3; i <= 12; i++) {
        set(i, 15 - i, [138, 96, 52]);
        set(i, 14 - i, [104, 70, 36]);
      }
    });
    tiles[T.COAL] = paint((set) => {
      for (let y = 4; y <= 11; y++) {
        for (let x = 4; x <= 11; x++) {
          if (Math.hypot(x - 7.5, y - 7.5) <= 4.2) set(x, y, (x + y) % 3 === 0 ? [58, 58, 64] : [32, 32, 36]);
        }
      }
    });
    const ingot = (c1, c2) => paint((set) => {
      for (let y = 5; y <= 10; y++) {
        for (let x = 3; x <= 12; x++) {
          if (y === 5 && (x < 5 || x > 10)) continue;
          if (y === 10 && (x < 4 || x > 11)) continue;
          set(x, y, y <= 7 ? c1 : c2);
        }
      }
    });
    tiles[T.IRON_INGOT] = ingot([228, 228, 234], [166, 168, 176]);
    tiles[T.GOLD_INGOT] = ingot([255, 230, 86], [218, 162, 34]);
    tiles[T.DIAMOND] = paint((set) => {
      for (let y = 3; y <= 12; y++) {
        for (let x = 3; x <= 12; x++) {
          const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
          if (d <= 5.2) set(x, y, d < 2.5 ? [175, 255, 252] : [64, 226, 218]);
        }
      }
    });

    tiles[T.WOOD_PICKAXE] = drawTool([156, 118, 66], 'pickaxe');
    tiles[T.STONE_PICKAXE] = drawTool([142, 142, 146], 'pickaxe');
    tiles[T.IRON_PICKAXE] = drawTool([216, 220, 226], 'pickaxe');
    tiles[T.DIAMOND_PICKAXE] = drawTool([74, 232, 226], 'pickaxe');

    tiles[T.WOOD_AXE] = drawTool([156, 118, 66], 'axe');
    tiles[T.STONE_AXE] = drawTool([142, 142, 146], 'axe');
    tiles[T.IRON_AXE] = drawTool([216, 220, 226], 'axe');

    tiles[T.WOOD_SHOVEL] = drawTool([156, 118, 66], 'shovel');
    tiles[T.STONE_SHOVEL] = drawTool([142, 142, 146], 'shovel');

    tiles[T.APPLE] = paint((set) => {
      set(8, 2, [104, 68, 34]); set(9, 3, [66, 152, 52]);
      for (let y = 4; y <= 13; y++) {
        for (let x = 4; x <= 11; x++) {
          if (Math.hypot(x - 7.5, y - 8.5) <= 4.3) set(x, y, (x === 5 && y <= 7) ? [255, 130, 130] : [214, 34, 34]);
        }
      }
    });
    tiles[T.BREAD] = paint((set) => {
      for (let y = 5; y <= 11; y++) {
        for (let x = 2; x <= 13; x++) {
          if (y === 5 && (x < 4 || x > 11)) continue;
          if (y === 11 && (x < 3 || x > 12)) continue;
          set(x, y, y <= 7 ? [214, 158, 72] : [168, 110, 42]);
        }
      }
    });

    return tiles;
  }

  let _tiles = null;
  const _iconCache = {};

  function getTiles() {
    if (!_tiles) _tiles = buildAllTiles();
    return _tiles;
  }

  function createWebGLTextureArray(gl) {
    const tiles = getTiles();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, SIZE, SIZE, tiles.length);

    for (let i = 0; i < tiles.length; i++) {
      const ctx = tiles[i].getContext('2d');
      const imgData = ctx.getImageData(0, 0, SIZE, SIZE);
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY, 0,
        0, 0, i,
        SIZE, SIZE, 1,
        gl.RGBA, gl.UNSIGNED_BYTE,
        imgData.data
      );
    }

    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return tex;
  }

  // Generate crisp 2D data URL icon for hotbar/inventory UI
  function getItemIconURL(id) {
    if (!id || id <= 0) return '';
    if (_iconCache[id]) return _iconCache[id];

    const tiles = getTiles();
    const def = MC.Blocks.get(id);
    const c = makeCanvas(32, 32);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    if (!def.isBlock || def.renderType === 'cross' || def.renderType === 'torch') {
      const tile = tiles[MC.Blocks.getFaceTile(id, 'front')];
      if (def.tintAll) {
        const tmp = makeCanvas(16, 16);
        const tctx = tmp.getContext('2d');
        tctx.drawImage(tile, 0, 0);
        tctx.globalCompositeOperation = 'multiply';
        tctx.fillStyle = '#6ec24a';
        tctx.fillRect(0, 0, 16, 16);
        tctx.globalCompositeOperation = 'destination-in';
        tctx.drawImage(tile, 0, 0);
        ctx.drawImage(tmp, 0, 0, 32, 32);
      } else {
        ctx.drawImage(tile, 0, 0, 32, 32);
      }
    } else {
      // Isometric 2.5D block icon preview
      const topTile = tiles[MC.Blocks.getFaceTile(id, 'top')];
      const sideTile = tiles[MC.Blocks.getFaceTile(id, 'front')];

      // Top face
      ctx.save();
      ctx.translate(16, 2);
      ctx.transform(0.85, 0.42, -0.85, 0.42, 0, 0);
      ctx.drawImage(topTile, 0, 0, 16, 16);
      if (def.tintTop || def.tintAll) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = '#72c84e';
        ctx.fillRect(0, 0, 16, 16);
      }
      ctx.restore();

      // Left face
      ctx.save();
      ctx.translate(2.4, 8.7);
      ctx.transform(0.85, 0.42, 0, 0.95, 0, 0);
      ctx.drawImage(sideTile, 0, 0, 16, 16);
      if (def.tintAll) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = '#5eb23d';
        ctx.fillRect(0, 0, 16, 16);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, 0, 16, 16);
      ctx.restore();

      // Right face
      ctx.save();
      ctx.translate(16, 15.4);
      ctx.transform(0.85, -0.42, 0, 0.95, 0, 0);
      ctx.drawImage(sideTile, 0, 0, 16, 16);
      if (def.tintAll) {
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = '#4c9630';
        ctx.fillRect(0, 0, 16, 16);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, 0, 16, 16);
      ctx.restore();
    }

    _iconCache[id] = c.toDataURL();
    return _iconCache[id];
  }

  return { SIZE, TILE_COUNT, getTiles, createWebGLTextureArray, getItemIconURL };
})();
