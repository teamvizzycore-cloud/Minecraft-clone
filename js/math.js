// Math, PRNG, 2D/3D Noise, and 4x4 Matrix utilities

window.MC = window.MC || {};

MC.Math = (() => {
  // Fast Mulberry32 PRNG
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hash2i(x, z, seed = 0) {
    let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // Perlin-style gradient noise 2D & 3D
  class Noise {
    constructor(seed = 1337) {
      const rand = mulberry32(seed);
      const p = new Uint8Array(256);
      for (let i = 0; i < 256; i++) p[i] = i;
      for (let i = 255; i > 0; i--) {
        const j = (rand() * (i + 1)) | 0;
        const tmp = p[i];
        p[i] = p[j];
        p[j] = tmp;
      }
      this.perm = new Uint8Array(512);
      for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    }

    static fade(t) {
      return t * t * t * (t * (t * 6 - 15) + 10);
    }

    static lerp(a, b, t) {
      return a + t * (b - a);
    }

    static grad2(hash, x, y) {
      switch (hash & 7) {
        case 0: return x + y;
        case 1: return -x + y;
        case 2: return x - y;
        case 3: return -x - y;
        case 4: return x;
        case 5: return -x;
        case 6: return y;
        default: return -y;
      }
    }

    static grad3(hash, x, y, z) {
      const h = hash & 15;
      const u = h < 8 ? x : y;
      const v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
      return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    }

    noise2D(x, y) {
      const X = Math.floor(x) & 255;
      const Y = Math.floor(y) & 255;
      const xf = x - Math.floor(x);
      const yf = y - Math.floor(y);
      const u = Noise.fade(xf);
      const v = Noise.fade(yf);
      const p = this.perm;

      const aa = p[p[X] + Y];
      const ab = p[p[X] + Y + 1];
      const ba = p[p[X + 1] + Y];
      const bb = p[p[X + 1] + Y + 1];

      const x1 = Noise.lerp(Noise.grad2(aa, xf, yf), Noise.grad2(ba, xf - 1, yf), u);
      const x2 = Noise.lerp(Noise.grad2(ab, xf, yf - 1), Noise.grad2(bb, xf - 1, yf - 1), u);
      return Noise.lerp(x1, x2, v); // roughly [-1, 1]
    }

    noise3D(x, y, z) {
      const X = Math.floor(x) & 255;
      const Y = Math.floor(y) & 255;
      const Z = Math.floor(z) & 255;
      const xf = x - Math.floor(x);
      const yf = y - Math.floor(y);
      const zf = z - Math.floor(z);
      const u = Noise.fade(xf);
      const v = Noise.fade(yf);
      const w = Noise.fade(zf);
      const p = this.perm;

      const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z;
      const B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;

      return Noise.lerp(
        Noise.lerp(
          Noise.lerp(Noise.grad3(p[AA], xf, yf, zf), Noise.grad3(p[BA], xf - 1, yf, zf), u),
          Noise.lerp(Noise.grad3(p[AB], xf, yf - 1, zf), Noise.grad3(p[BB], xf - 1, yf - 1, zf), u),
          v
        ),
        Noise.lerp(
          Noise.lerp(Noise.grad3(p[AA + 1], xf, yf, zf - 1), Noise.grad3(p[BA + 1], xf - 1, yf, zf - 1), u),
          Noise.lerp(Noise.grad3(p[AB + 1], xf, yf - 1, zf - 1), Noise.grad3(p[BB + 1], xf - 1, yf - 1, zf - 1), u),
          v
        ),
        w
      );
    }

    fbm2D(x, y, octaves = 4, lacunarity = 2.0, gain = 0.5) {
      let sum = 0;
      let amp = 1;
      let freq = 1;
      let max = 0;
      for (let i = 0; i < octaves; i++) {
        sum += this.noise2D(x * freq, y * freq) * amp;
        max += amp;
        amp *= gain;
        freq *= lacunarity;
      }
      return sum / max;
    }

    fbm3D(x, y, z, octaves = 3, lacunarity = 2.0, gain = 0.5) {
      let sum = 0;
      let amp = 1;
      let freq = 1;
      let max = 0;
      for (let i = 0; i < octaves; i++) {
        sum += this.noise3D(x * freq, y * freq, z * freq) * amp;
        max += amp;
        amp *= gain;
        freq *= lacunarity;
      }
      return sum / max;
    }
  }

  // Column-major 4x4 Matrix helpers for WebGL
  const Mat4 = {
    create() {
      const m = new Float32Array(16);
      m[0] = m[5] = m[10] = m[15] = 1;
      return m;
    },
    identity(out) {
      out.fill(0);
      out[0] = out[5] = out[10] = out[15] = 1;
      return out;
    },
    perspective(out, fovyRad, aspect, near, far) {
      const f = 1.0 / Math.tan(fovyRad / 2);
      const nf = 1 / (near - far);
      out.fill(0);
      out[0] = f / aspect;
      out[5] = f;
      out[10] = (far + near) * nf;
      out[11] = -1;
      out[14] = 2 * far * near * nf;
      return out;
    },
    multiply(out, a, b) {
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
      const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
      const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
      const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

      for (let i = 0; i < 4; i++) {
        const b0 = b[i * 4], b1 = b[i * 4 + 1], b2 = b[i * 4 + 2], b3 = b[i * 4 + 3];
        out[i * 4]     = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
        out[i * 4 + 1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
        out[i * 4 + 2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
        out[i * 4 + 3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
      }
      return out;
    },
    translate(out, x, y, z) {
      out[12] += out[0] * x + out[4] * y + out[8] * z;
      out[13] += out[1] * x + out[5] * y + out[9] * z;
      out[14] += out[2] * x + out[6] * y + out[10] * z;
      out[15] += out[3] * x + out[7] * y + out[11] * z;
      return out;
    },
    rotateX(out, rad) {
      const s = Math.sin(rad), c = Math.cos(rad);
      const a10 = out[4], a11 = out[5], a12 = out[6], a13 = out[7];
      const a20 = out[8], a21 = out[9], a22 = out[10], a23 = out[11];
      out[4] = a10 * c + a20 * s;
      out[5] = a11 * c + a21 * s;
      out[6] = a12 * c + a22 * s;
      out[7] = a13 * c + a23 * s;
      out[8] = a20 * c - a10 * s;
      out[9] = a21 * c - a11 * s;
      out[10] = a22 * c - a12 * s;
      out[11] = a23 * c - a13 * s;
      return out;
    },
    rotateY(out, rad) {
      const s = Math.sin(rad), c = Math.cos(rad);
      const a00 = out[0], a01 = out[1], a02 = out[2], a03 = out[3];
      const a20 = out[8], a21 = out[9], a22 = out[10], a23 = out[11];
      out[0] = a00 * c - a20 * s;
      out[1] = a01 * c - a21 * s;
      out[2] = a02 * c - a22 * s;
      out[3] = a03 * c - a23 * s;
      out[8] = a00 * s + a20 * c;
      out[9] = a01 * s + a21 * c;
      out[10] = a02 * s + a22 * c;
      out[11] = a03 * s + a23 * c;
      return out;
    },
    rotateZ(out, rad) {
      const s = Math.sin(rad), c = Math.cos(rad);
      const a00 = out[0], a01 = out[1], a02 = out[2], a03 = out[3];
      const a10 = out[4], a11 = out[5], a12 = out[6], a13 = out[7];
      out[0] = a00 * c + a10 * s;
      out[1] = a01 * c + a11 * s;
      out[2] = a02 * c + a12 * s;
      out[3] = a03 * c + a13 * s;
      out[4] = a10 * c - a00 * s;
      out[5] = a11 * c - a01 * s;
      out[6] = a12 * c - a02 * s;
      out[7] = a13 * c - a03 * s;
      return out;
    },
    scale(out, x, y, z) {
      out[0] *= x; out[1] *= x; out[2] *= x; out[3] *= x;
      out[4] *= y; out[5] *= y; out[6] *= y; out[7] *= y;
      out[8] *= z; out[9] *= z; out[10] *= z; out[11] *= z;
      return out;
    }
  };

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  return { mulberry32, hashString, hash2i, Noise, Mat4, clamp };
})();
