// Player Physics, Controls, Inventory, Survival Stats, and Interactions

window.MC = window.MC || {};

MC.Player = (() => {
  const B = MC.Blocks.ID;

  class Player {
    constructor() {
      this.x = 0.5;
      this.y = 70;
      this.z = 0.5;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      this.yaw = 0;
      this.pitch = 0;

      this.width = 0.6;
      this.height = 1.8;
      this.eyeHeight = 1.62;

      this.onGround = false;
      this.inWater = false;
      this.headInWater = false;
      this.sneaking = false;
      this.sprinting = false;
      this.flying = false;
      this.creative = false;

      this.health = 20;
      this.maxHealth = 20;
      this.hunger = 20;
      this.maxHunger = 20;
      this.oxygen = 10;
      this.maxOxygen = 10;
      this.hurtTimer = 0;
      this.hungerTimer = 0;
      this.oxygenTimer = 0;
      this.maxFallY = 0;

      this.walkDist = 0;
      this.stepAccum = 0;
      this.swingAnim = 0;

      this.selectedSlot = 0;
      this.hotbar = new Array(9).fill(null);
      this.inventory = new Array(27).fill(null);

      this.resetInventory('survival');
    }

    resetInventory(mode) {
      this.hotbar.fill(null);
      this.inventory.fill(null);
      this.creative = mode === 'creative';
      if (this.creative) {
        this.flying = true;
        const starter = [
          B.GRASS, B.STONE, B.OAK_PLANKS, B.OAK_LOG, B.GLASS,
          B.TORCH, B.CRAFTING_TABLE, B.TNT, B.DIAMOND_PICKAXE
        ];
        for (let i = 0; i < 9; i++) {
          this.hotbar[i] = { id: starter[i], count: 64 };
        }
      } else {
        this.flying = false;
        this.hotbar[0] = { id: B.WOOD_PICKAXE, count: 1 };
        this.hotbar[1] = { id: B.TORCH, count: 8 };
        this.hotbar[2] = { id: B.APPLE, count: 4 };
      }
      this.health = 20;
      this.hunger = 20;
      this.oxygen = 10;
    }

    getEyePos() {
      const eh = this.sneaking && !this.flying ? 1.38 : this.eyeHeight;
      return [this.x, this.y + eh, this.z];
    }

    getLookDir() {
      const cp = Math.cos(this.pitch);
      return [
        Math.sin(this.yaw) * cp,
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * cp
      ];
    }

    getSelectedSlot() {
      return this.hotbar[this.selectedSlot];
    }

    addItem(id, count = 1) {
      if (!id || id <= 0 || count <= 0) return false;
      const def = MC.Blocks.get(id);
      const maxStack = def.stackSize || 64;
      let rem = count;

      // 1. Merge into existing stacks in hotbar then inventory
      for (const arr of [this.hotbar, this.inventory]) {
        for (let i = 0; i < arr.length && rem > 0; i++) {
          const s = arr[i];
          if (s && s.id === id && s.count < maxStack) {
            const take = Math.min(rem, maxStack - s.count);
            s.count += take;
            rem -= take;
          }
        }
      }

      // 2. Empty slots
      for (const arr of [this.hotbar, this.inventory]) {
        for (let i = 0; i < arr.length && rem > 0; i++) {
          if (!arr[i]) {
            const take = Math.min(rem, maxStack);
            arr[i] = { id, count: take };
            rem -= take;
          }
        }
      }

      return rem < count;
    }

    consumeSelected(amount = 1) {
      if (this.creative) return;
      const s = this.hotbar[this.selectedSlot];
      if (!s) return;
      s.count -= amount;
      if (s.count <= 0) this.hotbar[this.selectedSlot] = null;
    }

    countItem(match) {
      let total = 0;
      for (const arr of [this.hotbar, this.inventory]) {
        for (const s of arr) {
          if (s && MC.Blocks.matchesKey(s.id, match)) total += s.count;
        }
      }
      return total;
    }

    removeItem(match, count) {
      let rem = count;
      for (const arr of [this.inventory, this.hotbar]) {
        for (let i = 0; i < arr.length && rem > 0; i++) {
          const s = arr[i];
          if (s && MC.Blocks.matchesKey(s.id, match)) {
            const take = Math.min(rem, s.count);
            s.count -= take;
            rem -= take;
            if (s.count <= 0) arr[i] = null;
          }
        }
      }
      return rem === 0;
    }

    collidesAt(world, x, y, z) {
      const hw = this.width * 0.5;
      const h = this.sneaking && !this.flying ? 1.5 : this.height;
      const minX = Math.floor(x - hw);
      const maxX = Math.floor(x + hw - 0.0001);
      const minY = Math.floor(y);
      const maxY = Math.floor(y + h - 0.0001);
      const minZ = Math.floor(z - hw);
      const maxZ = Math.floor(z + hw - 0.0001);

      for (let bx = minX; bx <= maxX; bx++) {
        for (let by = minY; by <= maxY; by++) {
          for (let bz = minZ; bz <= maxZ; bz++) {
            const bid = world.getBlock(bx, by, bz);
            if (MC.Blocks.get(bid).solid) return true;
          }
        }
      }
      return false;
    }

    overlapsBlock(bx, by, bz) {
      const hw = this.width * 0.5;
      const h = this.height;
      return (
        this.x + hw > bx && this.x - hw < bx + 1 &&
        this.y + h > by && this.y < by + 1 &&
        this.z + hw > bz && this.z - hw < bz + 1
      );
    }

    update(dt, world, keys, onHurt, onRespawn) {
      if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);
      if (this.swingAnim > 0) this.swingAnim = Math.max(0, this.swingAnim - dt * 5.5);

      const feetBlock = world.getBlock(Math.floor(this.x), Math.floor(this.y + 0.2), Math.floor(this.z));
      const eyePos = this.getEyePos();
      const headBlock = world.getBlock(Math.floor(eyePos[0]), Math.floor(eyePos[1]), Math.floor(eyePos[2]));
      const wasInWater = this.inWater;
      this.inWater = feetBlock === B.WATER || headBlock === B.WATER;
      this.headInWater = headBlock === B.WATER;
      if (this.inWater && !wasInWater && this.vy < -4) MC.Audio.playSplash();

      this.sneaking = !!keys['ShiftLeft'] || !!keys['ShiftRight'];
      const wantSprint = (!!keys['ControlLeft'] || !!keys['KeyR']) && !this.sneaking;

      // Forward / Right horizontal vectors
      const fx = Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = Math.sin(this.yaw);

      let moveF = 0, moveR = 0;
      if (keys['KeyW'] || keys['ArrowUp']) moveF += 1;
      if (keys['KeyS'] || keys['ArrowDown']) moveF -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) moveR += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) moveR -= 1;

      const len = Math.hypot(moveF, moveR);
      if (len > 0) {
        moveF /= len;
        moveR /= len;
      }

      this.sprinting = wantSprint && moveF > 0.1 && (this.creative || this.hunger > 6);

      let speed = 4.6;
      if (this.flying) speed = this.sprinting ? 16.0 : 10.5;
      else if (this.inWater) speed = 3.0;
      else if (this.sneaking) speed = 2.1;
      else if (this.sprinting) speed = 6.6;

      const wishX = (fx * moveF + rx * moveR) * speed;
      const wishZ = (fz * moveF + rz * moveR) * speed;

      const accel = this.onGround || this.flying ? 18 : 6;
      this.vx += (wishX - this.vx) * Math.min(1, accel * dt);
      this.vz += (wishZ - this.vz) * Math.min(1, accel * dt);

      if (this.flying) {
        let vyTarget = 0;
        if (keys['Space']) vyTarget += speed * 0.75;
        if (this.sneaking) vyTarget -= speed * 0.75;
        this.vy += (vyTarget - this.vy) * Math.min(1, 14 * dt);
      } else if (this.inWater) {
        this.vy -= 8.0 * dt;
        if (keys['Space']) this.vy = Math.min(4.8, this.vy + 22 * dt);
        this.vy *= Math.pow(0.18, dt);
        this.maxFallY = this.y;
      } else {
        this.vy -= 28.0 * dt;
        if (this.vy < -48) this.vy = -48;
        if (keys['Space'] && this.onGround) {
          this.vy = 9.3;
          this.onGround = false;
        }
      }

      // Axis-separated collision with edge-safe sneak
      const dx = this.vx * dt;
      const dz = this.vz * dt;
      const dy = this.vy * dt;

      const prevX = this.x;
      const prevZ = this.z;

      // X axis
      if (!this.collidesAt(world, this.x + dx, this.y, this.z)) {
        if (this.onGround && this.sneaking && !this.flying && !this.collidesAt(world, this.x + dx, this.y - 0.55, this.z)) {
          this.vx = 0;
        } else {
          this.x += dx;
        }
      } else {
        this.vx = 0;
      }

      // Z axis
      if (!this.collidesAt(world, this.x, this.y, this.z + dz)) {
        if (this.onGround && this.sneaking && !this.flying && !this.collidesAt(world, this.x, this.y - 0.55, this.z + dz)) {
          this.vz = 0;
        } else {
          this.z += dz;
        }
      } else {
        this.vz = 0;
      }

      // Y axis
      const wasOnGround = this.onGround;
      if (!this.collidesAt(world, this.x, this.y + dy, this.z)) {
        this.y += dy;
        this.onGround = false;
      } else {
        if (dy < 0) {
          this.y = Math.floor(this.y + dy) + 1.0;
          // Fall damage check
          if (!wasOnGround && !this.creative && !this.flying && !this.inWater) {
            const fallDist = this.maxFallY - this.y;
            if (fallDist > 3.5) {
              const dmg = Math.floor(fallDist - 3.0);
              if (dmg > 0) this.takeDamage(dmg, onHurt, onRespawn, world);
            }
          }
          this.onGround = true;
          this.maxFallY = this.y;
        }
        this.vy = 0;
      }

      if (this.onGround || this.flying || this.y > this.maxFallY) {
        this.maxFallY = this.y;
      }

      // Footsteps & walk bob
      const moved = Math.hypot(this.x - prevX, this.z - prevZ);
      if (this.onGround && !this.flying && moved > 0.001) {
        this.walkDist += moved;
        this.stepAccum += moved;
        if (this.stepAccum >= 1.85) {
          this.stepAccum = 0;
          const under = world.getBlock(Math.floor(this.x), Math.floor(this.y - 0.15), Math.floor(this.z));
          MC.Audio.playStep(MC.Blocks.get(under).sound);
        }
      }

      // Survival Oxygen, Hunger, and Passive Regen
      if (!this.creative) {
        if (this.headInWater) {
          this.oxygenTimer += dt;
          if (this.oxygenTimer >= 1.2) {
            this.oxygenTimer = 0;
            if (this.oxygen > 0) this.oxygen--;
            else this.takeDamage(2, onHurt, onRespawn, world);
          }
        } else {
          this.oxygen = this.maxOxygen;
          this.oxygenTimer = 0;
        }

        this.hungerTimer += dt * (this.sprinting ? 2.4 : 0.65);
        if (this.hungerTimer >= 18) {
          this.hungerTimer = 0;
          if (this.hunger > 0) this.hunger--;
        }
        if (this.hunger >= 17 && this.health < this.maxHealth) {
          if (Math.random() < dt * 0.35) this.health = Math.min(this.maxHealth, this.health + 1);
        } else if (this.hunger === 0 && this.health > 1) {
          if (Math.random() < dt * 0.25) this.takeDamage(1, onHurt, onRespawn, world);
        }
      }

      // Void safeguard
      if (this.y < -15) {
        this.respawn(world, onRespawn);
      }
    }

    takeDamage(amount, onHurt, onRespawn, world) {
      if (this.creative) return;
      this.health = Math.max(0, this.health - amount);
      this.hurtTimer = 0.35;
      MC.Audio.playHurt();
      if (onHurt) onHurt();
      if (this.health <= 0) {
        this.respawn(world, onRespawn);
      }
    }

    respawn(world, onRespawn) {
      const col = world.getColumnSurface(0, 0);
      this.x = 0.5;
      this.z = 0.5;
      this.y = Math.max(MC.World.SEA_LEVEL + 2, col.sy + 2);
      this.vx = this.vy = this.vz = 0;
      this.health = this.maxHealth;
      this.hunger = this.maxHunger;
      this.oxygen = this.maxOxygen;
      this.maxFallY = this.y;
      if (onRespawn) onRespawn();
    }

    serialize() {
      return {
        x: this.x, y: this.y, z: this.z,
        yaw: this.yaw, pitch: this.pitch,
        health: this.health, hunger: this.hunger,
        creative: this.creative, flying: this.flying,
        selectedSlot: this.selectedSlot,
        hotbar: this.hotbar,
        inventory: this.inventory
      };
    }

    deserialize(data) {
      if (!data) return;
      this.x = data.x ?? this.x;
      this.y = data.y ?? this.y;
      this.z = data.z ?? this.z;
      this.yaw = data.yaw ?? 0;
      this.pitch = data.pitch ?? 0;
      this.health = data.health ?? 20;
      this.hunger = data.hunger ?? 20;
      this.creative = !!data.creative;
      this.flying = !!data.flying;
      this.selectedSlot = data.selectedSlot ?? 0;
      if (Array.isArray(data.hotbar)) this.hotbar = data.hotbar;
      if (Array.isArray(data.inventory)) this.inventory = data.inventory;
      this.maxFallY = this.y;
    }
  }

  return { Player };
})();
