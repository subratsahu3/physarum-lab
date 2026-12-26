/**
 * High-speed Structure-of-Arrays Physarum polycephalum simulation kernel.
 * Runs identically in browser and Node.js with zero DOM dependencies.
 */

export function createRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class PhysarumEngine {
  constructor(width = 320, height = 200, maxAgents = 40000, seed = 1337) {
    this.width = width;
    this.height = height;
    this.size = width * height;
    this.maxAgents = maxAgents;
    this.rng = createRng(seed);

    this.trailA = new Float32Array(this.size);
    this.trailB = new Float32Array(this.size);
    this.scratch = new Float32Array(this.size);
    this.foodField = new Float32Array(this.size);
    this.repellentField = new Float32Array(this.size);
    this.wallField = new Uint8Array(this.size);

    this.agentX = new Float32Array(maxAgents);
    this.agentY = new Float32Array(maxAgents);
    this.agentAngle = new Float32Array(maxAgents);
    this.agentSpecies = new Uint8Array(maxAgents);
    this.agentCount = 0;

    this.foodNodes = []; // { x, y, radius, label, reached }
    this.stepCount = 0;
    this.dualColony = false;

    this.params = {
      targetAgents: 18000,
      sensorAngleDeg: 32,
      sensorDist: 10,
      turnSpeedDeg: 34,
      stepSize: 1.25,
      deposit: 0.72,
      diffusion: 0.36,
      decay: 0.94,
      foodWeight: 2.2,
      repellentWeight: 4.0,
      speciesRepel: 0.85,
      jitter: 0.14,
    };
  }

  setParams(partial) {
    if (!partial) return;
    for (const [k, v] of Object.entries(partial)) {
      if (k in this.params && Number.isFinite(v)) {
        this.params[k] = v;
      }
    }
    if (this.params.targetAgents > this.maxAgents) {
      this.params.targetAgents = this.maxAgents;
    }
  }

  clearAll() {
    this.trailA.fill(0);
    this.trailB.fill(0);
    this.scratch.fill(0);
    this.foodField.fill(0);
    this.repellentField.fill(0);
    this.wallField.fill(0);
    this.foodNodes = [];
    this.agentCount = 0;
    this.stepCount = 0;
  }

  clearTrails() {
    this.trailA.fill(0);
    this.trailB.fill(0);
    for (const node of this.foodNodes) {
      node.reached = false;
    }
  }

  cutTrail(cx, cy, radius = 9) {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * this.width;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          const idx = row + x;
          this.trailA[idx] = 0;
          this.trailB[idx] = 0;
        }
      }
    }
  }

  pulseNutrients() {
    for (const node of this.foodNodes) {
      this._stampFoodGradient(node.x, node.y, node.radius * 6.2, 1.15);
    }
  }

  exportSnapshot(presetId = 'custom') {
    const wallIndices = [];
    for (let i = 0; i < this.size; i++) {
      if (this.wallField[i]) wallIndices.push(i);
    }
    return {
      version: 1,
      presetId,
      width: this.width,
      height: this.height,
      dualColony: this.dualColony,
      params: { ...this.params },
      foodNodes: this.foodNodes.map((n) => ({
        x: n.x,
        y: n.y,
        radius: n.radius,
        label: n.label || '',
      })),
      wallIndices,
    };
  }

  importSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return false;
    if (snap.width !== this.width || snap.height !== this.height) return false;

    this.clearAll();
    this.dualColony = Boolean(snap.dualColony);
    if (snap.params) this.setParams(snap.params);

    if (Array.isArray(snap.wallIndices)) {
      for (const idx of snap.wallIndices) {
        if (Number.isInteger(idx) && idx >= 0 && idx < this.size) {
          this.wallField[idx] = 1;
        }
      }
    }

    if (Array.isArray(snap.foodNodes)) {
      for (const n of snap.foodNodes) {
        if (Number.isFinite(n.x) && Number.isFinite(n.y)) {
          this.addFoodNode(n.x, n.y, Math.max(2, Number(n.radius) || 3.5), String(n.label || ''));
        }
      }
    }

    const total = Math.min(this.maxAgents, this.params.targetAgents);
    if (this.dualColony) {
      const half = Math.floor(total / 2);
      this.spawnDisc(this.width * 0.25, this.height * 0.5, 18, half, 0, false);
      this.spawnDisc(this.width * 0.75, this.height * 0.5, 18, half, 1, false);
    } else if (this.foodNodes.length > 0) {
      const seed = this.foodNodes[0];
      this.spawnDisc(seed.x, seed.y, 16, total, 0, false);
    } else {
      this.spawnDisc(this.width * 0.5, this.height * 0.5, 18, total, 0, false);
    }
    return true;
  }

  _idx(x, y) {
    const ix = Math.max(0, Math.min(this.width - 1, x | 0));
    const iy = Math.max(0, Math.min(this.height - 1, y | 0));
    return iy * this.width + ix;
  }

  addFoodNode(nx, ny, radius = 4, label = '') {
    const cx = Math.max(2, Math.min(this.width - 3, Math.round(nx)));
    const cy = Math.max(2, Math.min(this.height - 3, Math.round(ny)));
    this.foodNodes.push({ x: cx, y: cy, radius, label, reached: false });
    this._stampFoodGradient(cx, cy, radius * 5.2, 1.0);
  }

  _stampFoodGradient(cx, cy, spread, strength) {
    const r = Math.ceil(spread);
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + r));
    const inv2s2 = 1 / (2 * (spread * 0.42) * (spread * 0.42));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * this.width;
      for (let x = x0; x <= x1; x++) {
        const idx = row + x;
        if (this.wallField[idx]) continue;
        const dx = x - cx;
        const d2 = dx * dx + dy * dy;
        const val = strength * Math.exp(-d2 * inv2s2);
        if (val > this.foodField[idx]) {
          this.foodField[idx] = val;
        }
      }
    }
  }

  paintFood(cx, cy, radius = 4) {
    const existing = this.foodNodes.find((n) => Math.hypot(n.x - cx, n.y - cy) < radius * 2.2);
    if (!existing) {
      this.addFoodNode(cx, cy, radius, '');
    } else {
      this._stampFoodGradient(cx, cy, radius * 4.5, 1.0);
    }
  }

  paintWall(cx, cy, radius = 5, erase = false) {
    const r2 = radius * radius;
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * this.width;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          const idx = row + x;
          this.wallField[idx] = erase ? 0 : 1;
          if (!erase) {
            this.trailA[idx] = 0;
            this.trailB[idx] = 0;
          }
        }
      }
    }
  }

  paintRepellent(cx, cy, radius = 8) {
    const spread = radius * 2.2;
    const r = Math.ceil(spread);
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + r));
    const inv = 1 / (2 * radius * radius);

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * this.width;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const idx = row + x;
        const val = Math.exp(-(dx * dx + dy * dy) * inv);
        this.repellentField[idx] = Math.min(1.5, Math.max(this.repellentField[idx], val));
      }
    }
  }

  spawnDisc(cx, cy, radius, count, species = 0, inward = false) {
    const available = this.maxAgents - this.agentCount;
    const toSpawn = Math.min(available, Math.max(0, Math.floor(count)));

    for (let i = 0; i < toSpawn; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * radius;
      let x = cx + Math.cos(a) * r;
      let y = cy + Math.sin(a) * r;
      if (x < 1) x = 1;
      if (x >= this.width - 1) x = this.width - 2;
      if (y < 1) y = 1;
      if (y >= this.height - 1) y = this.height - 2;
      if (this.wallField[this._idx(x, y)]) continue;

      const idx = this.agentCount++;
      this.agentX[idx] = x;
      this.agentY[idx] = y;
      this.agentAngle[idx] = inward ? a + Math.PI : this.rng() * Math.PI * 2;
      this.agentSpecies[idx] = species ? 1 : 0;
    }
  }

  _sampleSense(x, y, species) {
    const w = this.width;
    const h = this.height;
    let ix = x | 0;
    let iy = y | 0;
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return -10;
    const idx = iy * w + ix;
    if (this.wallField[idx]) return -10;

    const p = this.params;
    const own = species === 0 ? this.trailA[idx] : this.trailB[idx];
    const other = species === 0 ? this.trailB[idx] : this.trailA[idx];

    return (
      own +
      this.foodField[idx] * p.foodWeight -
      this.repellentField[idx] * p.repellentWeight -
      (this.dualColony ? other * p.speciesRepel : 0)
    );
  }

  step() {
    const p = this.params;
    const w = this.width;
    const h = this.height;
    const sensorAngle = (p.sensorAngleDeg * Math.PI) / 180;
    const turnSpeed = (p.turnSpeedDeg * Math.PI) / 180;
    const dist = p.sensorDist;
    const stepSize = p.stepSize;
    const deposit = p.deposit;
    const jitter = p.jitter;
    const activeCount = Math.min(this.agentCount, p.targetAgents);

    // 1. Sense, steer, move, deposit
    for (let i = 0; i < activeCount; i++) {
      let x = this.agentX[i];
      let y = this.agentY[i];
      let angle = this.agentAngle[i];
      const sp = this.agentSpecies[i];

      const f = this._sampleSense(x + Math.cos(angle) * dist, y + Math.sin(angle) * dist, sp);
      const l = this._sampleSense(
        x + Math.cos(angle - sensorAngle) * dist,
        y + Math.sin(angle - sensorAngle) * dist,
        sp
      );
      const r = this._sampleSense(
        x + Math.cos(angle + sensorAngle) * dist,
        y + Math.sin(angle + sensorAngle) * dist,
        sp
      );

      if (f > l && f > r) {
        // Stay on course
      } else if (f < l && f < r) {
        angle += (this.rng() < 0.5 ? -1 : 1) * turnSpeed;
      } else if (l > r) {
        angle -= turnSpeed;
      } else if (r > l) {
        angle += turnSpeed;
      }

      if (jitter > 0) {
        angle += (this.rng() - 0.5) * jitter;
      }

      const nx = x + Math.cos(angle) * stepSize;
      const ny = y + Math.sin(angle) * stepSize;

      if (nx < 1 || nx >= w - 1 || ny < 1 || ny >= h - 1 || this.wallField[this._idx(nx, ny)]) {
        // Bounce off boundary or obstacle
        angle = this.rng() * Math.PI * 2;
      } else {
        x = nx;
        y = ny;
        const idx = (y | 0) * w + (x | 0);
        if (sp === 0) {
          this.trailA[idx] = Math.min(3.0, this.trailA[idx] + deposit);
        } else {
          this.trailB[idx] = Math.min(3.0, this.trailB[idx] + deposit);
        }
      }

      this.agentX[i] = x;
      this.agentY[i] = y;
      this.agentAngle[i] = angle;
    }

    // 2. Diffuse and evaporate pheromone trails
    this._diffuseAndDecay(this.trailA, p.diffusion, p.decay);
    if (this.dualColony) {
      this._diffuseAndDecay(this.trailB, p.diffusion, p.decay);
    }

    this.stepCount++;
  }

  _diffuseAndDecay(field, diffusion, decay) {
    const w = this.width;
    const h = this.height;
    const out = this.scratch;
    const walls = this.wallField;
    const keep = 1 - diffusion;

    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        if (walls[idx]) {
          out[idx] = 0;
          continue;
        }
        const avg =
          (field[idx - 1] +
            field[idx + 1] +
            field[idx - w] +
            field[idx + w] +
            field[idx - w - 1] +
            field[idx - w + 1] +
            field[idx + w - 1] +
            field[idx + w + 1]) *
          0.125;
        const blended = (field[idx] * keep + avg * diffusion) * decay;
        out[idx] = blended < 0.002 ? 0 : blended;
      }
    }

    field.set(out);
  }

  getMetrics() {
    let activeCells = 0;
    let sum = 0;
    for (let i = 0; i < this.size; i++) {
      const v = this.trailA[i] + (this.dualColony ? this.trailB[i] : 0);
      if (v > 0.08) activeCells++;
      sum += v;
    }

    let connectedNodes = 0;
    let newlyConnected = 0;
    for (const node of this.foodNodes) {
      const idx = this._idx(node.x, node.y);
      const local =
        this.trailA[idx] +
        (this.dualColony ? this.trailB[idx] : 0) +
        this.trailA[this._idx(node.x + 2, node.y)] +
        this.trailA[this._idx(node.x - 2, node.y)];
      const nowReached = local > 0.45;
      if (nowReached && !node.reached) {
        newlyConnected++;
      }
      if (nowReached || node.reached) {
        node.reached = true;
        connectedNodes++;
      }
    }

    return {
      activeAgents: Math.min(this.agentCount, this.params.targetAgents),
      coveragePct: Number(((activeCells / this.size) * 100).toFixed(1)),
      meanTrail: Number((sum / this.size).toFixed(3)),
      connectedNodes,
      totalNodes: this.foodNodes.length,
      newlyConnected,
      stepCount: this.stepCount,
    };
  }
}
