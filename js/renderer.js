// WebGL2 Renderer: Chunks, Sky/Sun/Moon/Clouds, Selection Box, Particles, Dropped Items, Held Viewmodel

window.MC = window.MC || {};

MC.Renderer = (() => {
  const STRIDE = 12 * 4; // 12 floats per vertex

  const VOXEL_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec3 aPos;
  layout(location = 1) in vec2 aUV;
  layout(location = 2) in float aTile;
  layout(location = 3) in vec3 aLight; // x: sky, y: block, z: aoShade
  layout(location = 4) in vec3 aColor;

  uniform mat4 uProj;
  uniform mat4 uView;
  uniform mat4 uModel;
  uniform float uIsWater;
  uniform float uTime;

  out vec2 vUV;
  out float vTile;
  out vec3 vLight;
  out vec3 vColor;
  out float vDist;

  void main() {
    vec3 pos = aPos;
    if (uIsWater > 0.5) {
      pos.y += sin(uTime * 2.4 + pos.x * 1.3 + pos.z * 1.1) * 0.035;
    }
    vec4 worldPos = uModel * vec4(pos, 1.0);
    vec4 viewPos = uView * worldPos;
    gl_Position = uProj * viewPos;

    vUV = aUV;
    vTile = aTile;
    vLight = aLight;
    vColor = aColor;
    vDist = length(viewPos.xyz);
  }`;

  const VOXEL_FS = `#version 300 es
  precision highp float;
  precision highp sampler2DArray;

  in vec2 vUV;
  in float vTile;
  in vec3 vLight;
  in vec3 vColor;
  in float vDist;

  uniform sampler2DArray uAtlas;
  uniform float uSkyBright;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uAlphaCutout;
  uniform float uTintAlpha;

  out vec4 outColor;

  void main() {
    vec4 tex = texture(uAtlas, vec3(vUV, vTile));
    if (uAlphaCutout > 0.5 && tex.a < 0.15) discard;

    vec3 skyCol = vec3(0.98, 0.99, 1.0) * (vLight.x * uSkyBright);
    vec3 torchCol = vec3(1.0, 0.72, 0.34) * (pow(vLight.y, 1.15) * 1.15);
    vec3 ambient = vec3(0.065, 0.075, 0.095);
    vec3 light = clamp(max(skyCol, torchCol) + ambient + torchCol * 0.25, 0.0, 1.25);

    vec3 rgb = tex.rgb * vColor * light * vLight.z;
    float fogFactor = clamp((vDist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 1.0);
    fogFactor = fogFactor * fogFactor;
    rgb = mix(rgb, uFogColor, fogFactor);

    outColor = vec4(rgb, tex.a * uTintAlpha);
  }`;

  const COLOR_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec3 aPos;
  layout(location = 1) in vec4 aCol;

  uniform mat4 uProj;
  uniform mat4 uView;
  uniform mat4 uModel;

  out vec4 vCol;
  void main() {
    gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
    vCol = aCol;
  }`;

  const COLOR_FS = `#version 300 es
  precision highp float;
  in vec4 vCol;
  out vec4 outColor;
  void main() {
    outColor = vCol;
  }`;

  function compileShader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s));
    }
    return s;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p));
    }
    return p;
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
      if (!gl) throw new Error('WebGL2 not supported');
      this.gl = gl;

      this.voxelProg = createProgram(gl, VOXEL_VS, VOXEL_FS);
      this.colorProg = createProgram(gl, COLOR_VS, COLOR_FS);
      this.atlas = MC.Textures.createWebGLTextureArray(gl);

      this.projMat = MC.Math.Mat4.create();
      this.viewMat = MC.Math.Mat4.create();
      this.identMat = MC.Math.Mat4.create();
      this.tmpMat = MC.Math.Mat4.create();

      this._initDynamicBuffers();
      this._initCloudsAndStars();
      this.resize();
    }

    _initDynamicBuffers() {
      const gl = this.gl;

      // Selection wireframe box (0..1 cube edges)
      const edges = new Float32Array([
        0,0,0,0,0,0,0.85,  1,0,0,0,0,0,0.85,
        1,0,0,0,0,0,0.85,  1,0,1,0,0,0,0.85,
        1,0,1,0,0,0,0.85,  0,0,1,0,0,0,0.85,
        0,0,1,0,0,0,0.85,  0,0,0,0,0,0,0.85,
        0,1,0,0,0,0,0.85,  1,1,0,0,0,0,0.85,
        1,1,0,0,0,0,0.85,  1,1,1,0,0,0,0.85,
        1,1,1,0,0,0,0.85,  0,1,1,0,0,0,0.85,
        0,1,1,0,0,0,0.85,  0,1,0,0,0,0,0.85,
        0,0,0,0,0,0,0.85,  0,1,0,0,0,0,0.85,
        1,0,0,0,0,0,0.85,  1,1,0,0,0,0,0.85,
        1,0,1,0,0,0,0.85,  1,1,1,0,0,0,0.85,
        0,0,1,0,0,0,0.85,  0,1,1,0,0,0,0.85
      ]);
      this.boxVao = gl.createVertexArray();
      this.boxVbo = gl.createBuffer();
      gl.bindVertexArray(this.boxVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.boxVbo);
      gl.bufferData(gl.ARRAY_BUFFER, edges, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 7 * 4, 3 * 4);

      // Dynamic color geometry buffer (sky, sun, moon, clouds, stars, break overlay)
      this.dynColorVao = gl.createVertexArray();
      this.dynColorVbo = gl.createBuffer();
      gl.bindVertexArray(this.dynColorVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynColorVbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 7 * 4, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 7 * 4, 3 * 4);

      // Dynamic voxel geometry buffer (particles, dropped items, held viewmodel)
      this.dynVoxelVao = gl.createVertexArray();
      this.dynVoxelVbo = gl.createBuffer();
      gl.bindVertexArray(this.dynVoxelVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynVoxelVbo);
      this._setupVoxelAttribs();

      gl.bindVertexArray(null);
    }

    _setupVoxelAttribs() {
      const gl = this.gl;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, STRIDE, 3 * 4);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, STRIDE, 5 * 4);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 3, gl.FLOAT, false, STRIDE, 6 * 4);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 3, gl.FLOAT, false, STRIDE, 9 * 4);
    }

    _initCloudsAndStars() {
      const rand = MC.Math.mulberry32(9001);
      this.stars = [];
      for (let i = 0; i < 180; i++) {
        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(rand() * 0.85 + 0.15);
        this.stars.push([
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta)
        ]);
      }

      this.cloudBoxes = [];
      for (let i = 0; i < 42; i++) {
        this.cloudBoxes.push({
          x: (rand() - 0.5) * 260,
          z: (rand() - 0.5) * 260,
          w: 8 + ((rand() * 14) | 0),
          d: 6 + ((rand() * 12) | 0)
        });
      }
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(window.innerWidth * dpr);
      const h = Math.floor(window.innerHeight * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.gl.viewport(0, 0, w, h);
    }

    uploadChunkMesh(chunk, meshData) {
      const gl = this.gl;
      const types = ['opaque', 'water', 'decor'];
      for (const t of types) {
        const arr = meshData[t];
        const existing = chunk.glMeshes[t];
        if (!arr || arr.length === 0) {
          if (existing) {
            gl.deleteBuffer(existing.vbo);
            gl.deleteVertexArray(existing.vao);
            chunk.glMeshes[t] = null;
          }
          continue;
        }
        let m = existing;
        if (!m) {
          m = { vao: gl.createVertexArray(), vbo: gl.createBuffer(), count: 0 };
          chunk.glMeshes[t] = m;
        }
        gl.bindVertexArray(m.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
        this._setupVoxelAttribs();
        m.count = arr.length / 12;
      }
      gl.bindVertexArray(null);
    }

    disposeChunk(chunk) {
      const gl = this.gl;
      for (const t of ['opaque', 'water', 'decor']) {
        const m = chunk.glMeshes[t];
        if (m) {
          gl.deleteBuffer(m.vbo);
          gl.deleteVertexArray(m.vao);
          chunk.glMeshes[t] = null;
        }
      }
    }

    getDayMetrics(timeOfDay) {
      // timeOfDay in [0, 1): 0.25 = noon, 0.5 = sunset, 0.75 = midnight, 0.0 = sunrise
      const angle = timeOfDay * Math.PI * 2;
      const sunY = Math.sin(angle);
      const dayFactor = MC.Math.clamp(sunY * 1.7 + 0.35, 0, 1);
      const sunsetFactor = Math.exp(-Math.pow(sunY * 4.5, 2));

      const skyR = 0.03 + dayFactor * 0.45 + sunsetFactor * 0.36;
      const skyG = 0.05 + dayFactor * 0.68 + sunsetFactor * 0.14;
      const skyB = 0.12 + dayFactor * 0.88 - sunsetFactor * 0.10;

      const skyBright = 0.16 + dayFactor * 0.84;
      return {
        angle,
        sunY,
        dayFactor,
        skyBright,
        skyColor: [MC.Math.clamp(skyR, 0, 1), MC.Math.clamp(skyG, 0, 1), MC.Math.clamp(skyB, 0, 1)]
      };
    }

    render(world, player, state) {
      const gl = this.gl;
      this.resize();

      const { timeOfDay, elapsed, renderDist, target, breakProgress, particles, drops } = state;
      const day = this.getDayMetrics(timeOfDay);

      let fogColor = day.skyColor;
      let fogNear = Math.max(24, (renderDist - 1.5) * 16);
      let fogFar = Math.max(48, renderDist * 16 + 8);

      if (player.headInWater) {
        fogColor = [0.08, 0.26, 0.54];
        fogNear = 4;
        fogFar = 28;
      }

      gl.clearColor(fogColor[0], fogColor[1], fogColor[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const aspect = this.canvas.width / Math.max(1, this.canvas.height);
      const fovDeg = player.sprinting ? 78 : 70;
      MC.Math.Mat4.perspective(this.projMat, (fovDeg * Math.PI) / 180, aspect, 0.08, 420);

      // View matrix from player eye
      const eye = player.getEyePos();
      MC.Math.Mat4.identity(this.viewMat);
      MC.Math.Mat4.rotateX(this.viewMat, -player.pitch);
      MC.Math.Mat4.rotateY(this.viewMat, -player.yaw);
      MC.Math.Mat4.translate(this.viewMat, -eye[0], -eye[1], -eye[2]);

      // 1. Sky celestial bodies & clouds (no fog, depth write off for sky)
      if (!player.headInWater) {
        this._renderSkyAndClouds(eye, day, elapsed);
      }

      // 2. Voxel chunks setup
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      gl.useProgram(this.voxelProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.atlas);

      const locProj = gl.getUniformLocation(this.voxelProg, 'uProj');
      const locView = gl.getUniformLocation(this.voxelProg, 'uView');
      const locModel = gl.getUniformLocation(this.voxelProg, 'uModel');
      const locAtlas = gl.getUniformLocation(this.voxelProg, 'uAtlas');
      const locSkyBright = gl.getUniformLocation(this.voxelProg, 'uSkyBright');
      const locFogColor = gl.getUniformLocation(this.voxelProg, 'uFogColor');
      const locFogNear = gl.getUniformLocation(this.voxelProg, 'uFogNear');
      const locFogFar = gl.getUniformLocation(this.voxelProg, 'uFogFar');
      const locCutout = gl.getUniformLocation(this.voxelProg, 'uAlphaCutout');
      const locWater = gl.getUniformLocation(this.voxelProg, 'uIsWater');
      const locTime = gl.getUniformLocation(this.voxelProg, 'uTime');
      const locTintAlpha = gl.getUniformLocation(this.voxelProg, 'uTintAlpha');

      gl.uniformMatrix4fv(locProj, false, this.projMat);
      gl.uniformMatrix4fv(locView, false, this.viewMat);
      gl.uniformMatrix4fv(locModel, false, this.identMat);
      gl.uniform1i(locAtlas, 0);
      gl.uniform1f(locSkyBright, day.skyBright);
      gl.uniform3fv(locFogColor, fogColor);
      gl.uniform1f(locFogNear, fogNear);
      gl.uniform1f(locFogFar, fogFar);
      gl.uniform1f(locTime, elapsed);
      gl.uniform1f(locWater, 0.0);
      gl.uniform1f(locTintAlpha, 1.0);
      gl.uniform1f(locCutout, 1.0);

      // Opaque pass
      gl.disable(gl.BLEND);
      for (const chunk of world.chunks.values()) {
        const m = chunk.glMeshes.opaque;
        if (!m || m.count === 0) continue;
        gl.bindVertexArray(m.vao);
        gl.drawArrays(gl.TRIANGLES, 0, m.count);
      }

      // Decor pass (flowers, tall grass, torches - double-sided)
      gl.disable(gl.CULL_FACE);
      for (const chunk of world.chunks.values()) {
        const m = chunk.glMeshes.decor;
        if (!m || m.count === 0) continue;
        gl.bindVertexArray(m.vao);
        gl.drawArrays(gl.TRIANGLES, 0, m.count);
      }
      gl.enable(gl.CULL_FACE);

      // 3. Dropped item entities & particles
      this._renderDropsAndParticles(world, drops, particles, elapsed, locModel);

      // 4. Water pass (blended, depth mask off)
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.uniformMatrix4fv(locModel, false, this.identMat);
      gl.uniform1f(locCutout, 0.0);
      gl.uniform1f(locWater, 1.0);
      for (const chunk of world.chunks.values()) {
        const m = chunk.glMeshes.water;
        if (!m || m.count === 0) continue;
        gl.bindVertexArray(m.vao);
        gl.drawArrays(gl.TRIANGLES, 0, m.count);
      }
      gl.enable(gl.CULL_FACE);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      // 5. Target block wireframe & breaking progress overlay
      if (target) {
        this._renderTargetOverlay(target, breakProgress);
      }

      // 6. First-person held block/tool viewmodel
      this._renderHeldViewmodel(player, day, elapsed);

      gl.bindVertexArray(null);
    }

    _renderSkyAndClouds(eye, day, elapsed) {
      const gl = this.gl;
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      const verts = [];
      const pushTri = (ax,ay,az, bx,by,bz, cx,cy,cz, r,g,b,a) => {
        verts.push(ax,ay,az,r,g,b,a, bx,by,bz,r,g,b,a, cx,cy,cz,r,g,b,a);
      };
      const pushQuad = (a,b,c,d, r,g,bCol,aCol) => {
        pushTri(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2], r,g,bCol,aCol);
        pushTri(a[0],a[1],a[2], c[0],c[1],c[2], d[0],d[1],d[2], r,g,bCol,aCol);
      };

      // Stars at night
      const nightAlpha = MC.Math.clamp(1.0 - day.dayFactor * 1.8, 0, 0.9);
      if (nightAlpha > 0.02) {
        const dist = 160;
        for (const s of this.stars) {
          const sx = eye[0] + s[0] * dist;
          const sy = eye[1] + s[1] * dist;
          const sz = eye[2] + s[2] * dist;
          const szHalf = 0.65;
          pushQuad(
            [sx - szHalf, sy - szHalf, sz],
            [sx + szHalf, sy - szHalf, sz],
            [sx + szHalf, sy + szHalf, sz],
            [sx - szHalf, sy + szHalf, sz],
            1, 1, 0.92, nightAlpha
          );
        }
      }

      // Sun & Moon billboard quads
      const rOrbit = 150;
      const sx = eye[0] + Math.cos(day.angle) * rOrbit;
      const sy = eye[1] + Math.sin(day.angle) * rOrbit;
      const sz = eye[2] - 25;
      const sunR = 14;
      pushQuad(
        [sx - sunR, sy - sunR, sz],
        [sx + sunR, sy - sunR, sz],
        [sx + sunR, sy + sunR, sz],
        [sx - sunR, sy + sunR, sz],
        1.0, 0.96, 0.68, 1.0
      );

      const mx = eye[0] - Math.cos(day.angle) * rOrbit;
      const my = eye[1] - Math.sin(day.angle) * rOrbit;
      const mz = eye[2] + 25;
      const moonR = 10;
      pushQuad(
        [mx - moonR, my - moonR, mz],
        [mx + moonR, my - moonR, mz],
        [mx + moonR, my + moonR, mz],
        [mx - moonR, my + moonR, mz],
        0.88, 0.92, 1.0, 0.95
      );

      // Blocky clouds at Y=108
      const cloudY = 108;
      const drift = (elapsed * 1.6) % 260;
      const cb = 0.35 + day.dayFactor * 0.65;
      for (const c of this.cloudBoxes) {
        let cx = eye[0] + ((c.x + drift + 130) % 260) - 130;
        let cz = eye[2] + c.z;
        pushQuad(
          [cx, cloudY, cz],
          [cx + c.w, cloudY, cz],
          [cx + c.w, cloudY, cz + c.d],
          [cx, cloudY, cz + c.d],
          cb, cb, cb + 0.03, 0.72
        );
      }

      gl.useProgram(this.colorProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.colorProg, 'uProj'), false, this.projMat);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.colorProg, 'uView'), false, this.viewMat);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.colorProg, 'uModel'), false, this.identMat);

      gl.bindVertexArray(this.dynColorVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynColorVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, verts.length / 7);

      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
    }

    _pushMiniCube(verts, x, y, z, s, tile, sky, blk, cr = 1, cg = 1, cb = 1) {
      const h = s * 0.5;
      const faces = [
        { n: 'top', shade: 1.0, pts: [[-h,h,h],[h,h,h],[h,h,-h],[-h,h,-h]] },
        { n: 'bottom', shade: 0.55, pts: [[-h,-h,-h],[h,-h,-h],[h,-h,h],[-h,-h,h]] },
        { n: 'front', shade: 0.86, pts: [[-h,-h,h],[h,-h,h],[h,h,h],[-h,h,h]] },
        { n: 'side', shade: 0.80, pts: [[h,-h,-h],[-h,-h,-h],[-h,h,-h],[h,h,-h]] },
        { n: 'side', shade: 0.74, pts: [[h,-h,h],[h,-h,-h],[h,h,-h],[h,h,h]] },
        { n: 'side', shade: 0.70, pts: [[-h,-h,-h],[-h,-h,h],[-h,h,h],[-h,h,-h]] }
      ];
      const uvs = [[0,1],[1,1],[1,0],[0,0]];
      const idx = [0,1,2, 0,2,3];
      for (const f of faces) {
        const t = typeof tile === 'function' ? tile(f.n) : tile;
        for (const vi of idx) {
          const p = f.pts[vi];
          verts.push(
            x + p[0], y + p[1], z + p[2],
            uvs[vi][0], uvs[vi][1], t,
            sky, blk, f.shade, cr, cg, cb
          );
        }
      }
    }

    _renderDropsAndParticles(world, drops, particles, elapsed, locModel) {
      const gl = this.gl;
      if (drops.length === 0 && particles.length === 0) return;

      // Particles in world space
      if (particles.length > 0) {
        const pVerts = [];
        for (const p of particles) {
          const [sky, blk] = world.getLight(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z));
          this._pushMiniCube(pVerts, p.x, p.y, p.z, p.size, p.tile, sky / 15, blk / 15, p.color[0], p.color[1], p.color[2]);
        }
        gl.uniformMatrix4fv(locModel, false, this.identMat);
        gl.bindVertexArray(this.dynVoxelVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynVoxelVbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pVerts), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, pVerts.length / 12);
      }

      // Dropped item entities (rotating & bobbing)
      for (const d of drops) {
        const [sky, blk] = world.getLight(Math.floor(d.x), Math.floor(d.y), Math.floor(d.z));
        const def = MC.Blocks.get(d.id);
        let tint = [1, 1, 1];
        if (def.tintTop || def.tintAll) tint = [0.45, 0.80, 0.30];

        const dVerts = [];
        this._pushMiniCube(
          dVerts, 0, 0, 0, 0.28,
          (fn) => MC.Blocks.getFaceTile(d.id, fn),
          sky / 15, blk / 15, tint[0], tint[1], tint[2]
        );

        const bob = Math.sin(elapsed * 3.5 + d.phase) * 0.08;
        MC.Math.Mat4.identity(this.tmpMat);
        MC.Math.Mat4.translate(this.tmpMat, d.x, d.y + 0.2 + bob, d.z);
        MC.Math.Mat4.rotateY(this.tmpMat, elapsed * 2.0 + d.phase);
        gl.uniformMatrix4fv(locModel, false, this.tmpMat);

        gl.bindVertexArray(this.dynVoxelVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynVoxelVbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dVerts), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, dVerts.length / 12);
      }
      gl.uniformMatrix4fv(locModel, false, this.identMat);
    }

    _renderTargetOverlay(target, breakProgress) {
      const gl = this.gl;
      gl.useProgram(this.colorProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.colorProg, 'uProj'), false, this.projMat);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.colorProg, 'uView'), false, this.viewMat);

      MC.Math.Mat4.identity(this.tmpMat);
      MC.Math.Mat4.translate(this.tmpMat, target.x - 0.003, target.y - 0.003, target.z - 0.003);
      MC.Math.Mat4.scale(this.tmpMat, 1.006, 1.006, 1.006);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.colorProg, 'uModel'), false, this.tmpMat);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(this.boxVao);
      gl.drawArrays(gl.LINES, 0, 24);

      // Mining break progress translucent tint over target block
      if (breakProgress > 0.02) {
        const a = Math.min(0.65, breakProgress * 0.65);
        const s = 1.004;
        const x0 = -0.002, y0 = -0.002, z0 = -0.002;
        const x1 = x0 + s, y1 = y0 + s, z1 = z0 + s;
        const q = (ax,ay,az,bx,by,bz,cx,cy,cz,dx,dy,dz) => [
          ax,ay,az,0,0,0,a, bx,by,bz,0,0,0,a, cx,cy,cz,0,0,0,a,
          ax,ay,az,0,0,0,a, cx,cy,cz,0,0,0,a, dx,dy,dz,0,0,0,a
        ];
        const overlay = new Float32Array([
          ...q(x0,y1,z1, x1,y1,z1, x1,y1,z0, x0,y1,z0),
          ...q(x0,y0,z0, x1,y0,z0, x1,y0,z1, x0,y0,z1),
          ...q(x0,y0,z1, x1,y0,z1, x1,y1,z1, x0,y1,z1),
          ...q(x1,y0,z0, x0,y0,z0, x0,y1,z0, x1,y1,z0),
          ...q(x1,y0,z1, x1,y0,z0, x1,y1,z0, x1,y1,z1),
          ...q(x0,y0,z0, x0,y0,z1, x0,y1,z1, x0,y1,z0)
        ]);
        MC.Math.Mat4.identity(this.tmpMat);
        MC.Math.Mat4.translate(this.tmpMat, target.x, target.y, target.z);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.colorProg, 'uModel'), false, this.tmpMat);
        gl.bindVertexArray(this.dynColorVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynColorVbo);
        gl.bufferData(gl.ARRAY_BUFFER, overlay, gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, overlay.length / 7);
      }

      gl.disable(gl.BLEND);
    }

    _renderHeldViewmodel(player, day, elapsed) {
      const slot = player.getSelectedSlot();
      const gl = this.gl;
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.voxelProg);

      const viewProj = MC.Math.Mat4.create();
      const aspect = this.canvas.width / Math.max(1, this.canvas.height);
      MC.Math.Mat4.perspective(viewProj, (55 * Math.PI) / 180, aspect, 0.05, 10);

      gl.uniformMatrix4fv(gl.getUniformLocation(this.voxelProg, 'uProj'), false, viewProj);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.voxelProg, 'uView'), false, this.identMat);
      gl.uniform1f(gl.getUniformLocation(this.voxelProg, 'uSkyBright'), day.skyBright);
      gl.uniform1f(gl.getUniformLocation(this.voxelProg, 'uFogNear'), 50);
      gl.uniform1f(gl.getUniformLocation(this.voxelProg, 'uFogFar'), 100);
      gl.uniform1f(gl.getUniformLocation(this.voxelProg, 'uIsWater'), 0.0);
      gl.uniform1f(gl.getUniformLocation(this.voxelProg, 'uAlphaCutout'), 1.0);
      gl.uniform1f(gl.getUniformLocation(this.voxelProg, 'uTintAlpha'), 1.0);

      const swing = Math.sin(player.swingAnim * Math.PI);
      const bobX = Math.sin(player.walkDist * 2.5) * 0.025;
      const bobY = Math.abs(Math.cos(player.walkDist * 2.5)) * 0.025;
      const handX = Math.min(0.42, 0.28 * aspect);
      const handScale = Math.min(1.0, 0.65 + 0.35 * aspect);

      const verts = [];
      if (!slot || slot.id <= 0) {
        // Empty hand (Minecraft blocky arm)
        this._pushMiniCube(verts, 0, 0, 0, 0.32 * handScale, MC.Blocks.T.SAND, 1, 0, 0.88, 0.72, 0.58);
        MC.Math.Mat4.identity(this.tmpMat);
        MC.Math.Mat4.translate(this.tmpMat, handX + bobX - swing * 0.16, -0.36 - bobY + swing * 0.12, -0.68 - swing * 0.12);
        MC.Math.Mat4.rotateY(this.tmpMat, -0.45 + swing * 0.5);
        MC.Math.Mat4.rotateX(this.tmpMat, -0.35 - swing * 0.7);
        MC.Math.Mat4.scale(this.tmpMat, 0.55, 0.55, 1.35);
      } else {
        const def = MC.Blocks.get(slot.id);
        let tint = [1, 1, 1];
        if (def.tintTop || def.tintAll) tint = [0.45, 0.80, 0.30];

        if (def.isBlock && def.renderType === 'cube') {
          this._pushMiniCube(verts, 0, 0, 0, 0.32 * handScale, (fn) => MC.Blocks.getFaceTile(slot.id, fn), 1, 0, tint[0], tint[1], tint[2]);
          MC.Math.Mat4.identity(this.tmpMat);
          MC.Math.Mat4.translate(this.tmpMat, handX + bobX - swing * 0.14, -0.32 - bobY + swing * 0.1, -0.75 - swing * 0.12);
          MC.Math.Mat4.rotateY(this.tmpMat, 0.55 + swing * 0.4);
          MC.Math.Mat4.rotateX(this.tmpMat, 0.18 - swing * 0.75);
        } else {
          // Flat 2D quad for tools/items/torches/flowers
          const t = MC.Blocks.getFaceTile(slot.id, 'front');
          const h = 0.22 * handScale;
          const q = [[-h,-h,0],[h,-h,0],[h,h,0],[-h,h,0]];
          const uvs = [[0,1],[1,1],[1,0],[0,0]];
          for (const vi of [0,1,2,0,2,3]) {
            verts.push(q[vi][0], q[vi][1], q[vi][2], uvs[vi][0], uvs[vi][1], t, 1, 0, 1, tint[0], tint[1], tint[2]);
          }
          MC.Math.Mat4.identity(this.tmpMat);
          MC.Math.Mat4.translate(this.tmpMat, handX * 0.92 + bobX - swing * 0.15, -0.26 - bobY + swing * 0.12, -0.66 - swing * 0.1);
          MC.Math.Mat4.rotateY(this.tmpMat, -0.65);
          MC.Math.Mat4.rotateZ(this.tmpMat, -0.15 + swing * 0.95);
          gl.disable(gl.CULL_FACE);
        }
      }

      gl.uniformMatrix4fv(gl.getUniformLocation(this.voxelProg, 'uModel'), false, this.tmpMat);
      gl.bindVertexArray(this.dynVoxelVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynVoxelVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, verts.length / 12);
      gl.enable(gl.CULL_FACE);
    }
  }

  return { Renderer };
})();
