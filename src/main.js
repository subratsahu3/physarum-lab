import { PhysarumEngine } from './sim/physarumEngine.js';
import { applyPreset, PALETTES, PRESET_LIST } from './sim/presets.js';
import { analyzeTransportNetwork } from './sim/networkAnalyzer.js';
import { BioSonifier } from './audio/sonifier.js';

const SIM_W = 320;
const SIM_H = 200;
const BRUSH_ORDER = ['food', 'cut', 'wall', 'erase', 'repel', 'colonyA', 'colonyB'];

class PhysarumApp {
  constructor() {
    this.engine = new PhysarumEngine(SIM_W, SIM_H, 40000, 1337);
    this.sonifier = new BioSonifier();
    this.canvas = document.getElementById('sim-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.sparkCanvas = document.getElementById('sparkline-canvas');
    this.sparkCtx = this.sparkCanvas.getContext('2d');

    this.offscreen = document.createElement('canvas');
    this.offscreen.width = SIM_W;
    this.offscreen.height = SIM_H;
    this.offCtx = this.offscreen.getContext('2d');
    this.imgData = this.offCtx.createImageData(SIM_W, SIM_H);

    this.currentPreset = 'tokyo';
    this.paletteKey = 'biolume';
    this.brush = 'food';
    this.brushSize = 7;
    this.paused = false;
    this.showGraph = false;
    this.lastAnalysis = { mstLength: 0, activeLength: 0, efficiencyRatio: 0, redundancyPct: 0, edges: [], mstEdges: [], colonyShareA: 100 };
    this.history = [];

    this.initUI();
    this.loadPreset('tokyo');
    this.startLoop();
  }

  syncSlidersFromParams() {
    const keys = [
      'targetAgents', 'sensorAngleDeg', 'sensorDist',
      'turnSpeedDeg', 'stepSize', 'deposit',
      'diffusion', 'decay', 'foodWeight',
    ];
    keys.forEach((key) => {
      const el = document.getElementById(`ctrl-${key}`);
      const valEl = document.getElementById(`val-${key}`);
      if (el) el.value = String(this.engine.params[key]);
      if (valEl) valEl.textContent = String(this.engine.params[key]);
    });
  }

  loadPreset(id) {
    this.currentPreset = id;
    this.history = [];
    applyPreset(this.engine, id);
    this.syncSlidersFromParams();
    document.querySelectorAll('.preset-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === id);
    });
    document.getElementById('colony-bar').classList.toggle('hidden', !this.engine.dualColony);
    const meta = PRESET_LIST.find((p) => p.id === id);
    document.getElementById('overlay-caption').textContent =
      `${meta ? meta.name : id} — drag to paint nutrients, cut corridors, or place walls`;
  }

  setBrush(name) {
    this.brush = name;
    document.querySelectorAll('.brush-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.brush === name);
    });
  }

  initUI() {
    // Presets
    const presetStrip = document.getElementById('preset-strip');
    PRESET_LIST.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = 'preset-btn';
      btn.dataset.preset = p.id;
      btn.textContent = p.name;
      btn.addEventListener('click', () => this.loadPreset(p.id));
      presetStrip.appendChild(btn);
    });

    // Palettes
    const palStrip = document.getElementById('palette-strip');
    Object.entries(PALETTES).forEach(([key, pal]) => {
      const btn = document.createElement('button');
      btn.className = `palette-btn${key === this.paletteKey ? ' active' : ''}`;
      btn.dataset.pal = key;
      btn.textContent = pal.name;
      btn.addEventListener('click', () => {
        this.paletteKey = key;
        document.querySelectorAll('.palette-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
      palStrip.appendChild(btn);
    });

    // Brushes
    document.querySelectorAll('.brush-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setBrush(btn.dataset.brush));
    });

    document.getElementById('ctrl-brushSize').addEventListener('input', (e) => {
      this.brushSize = Number(e.target.value);
      document.getElementById('val-brushSize').textContent = String(this.brushSize);
    });

    // Parameter sliders
    const keys = [
      'targetAgents', 'sensorAngleDeg', 'sensorDist',
      'turnSpeedDeg', 'stepSize', 'deposit',
      'diffusion', 'decay', 'foodWeight',
    ];
    keys.forEach((key) => {
      const el = document.getElementById(`ctrl-${key}`);
      const valEl = document.getElementById(`val-${key}`);
      if (!el) return;
      el.addEventListener('input', () => {
        const v = Number(el.value);
        if (valEl) valEl.textContent = String(v);
        this.engine.setParams({ [key]: v });
        if (key === 'targetAgents' && v > this.engine.agentCount) {
          this.engine.spawnDisc(SIM_W * 0.5, SIM_H * 0.5, 16, v - this.engine.agentCount, 0, false);
        }
      });
    });

    // Transport actions
    const pauseBtn = document.getElementById('btn-pause');
    const runDot = document.getElementById('run-dot');
    const togglePause = () => {
      this.paused = !this.paused;
      pauseBtn.textContent = this.paused ? 'Resume' : 'Pause';
      runDot.classList.toggle('live', !this.paused);
    };
    pauseBtn.addEventListener('click', togglePause);

    document.getElementById('btn-step').addEventListener('click', () => {
      if (!this.paused) togglePause();
      this.engine.step();
      this.updateTelemetry();
      this.renderField();
    });

    const graphBtn = document.getElementById('btn-graph');
    const toggleGraph = () => {
      this.showGraph = !this.showGraph;
      graphBtn.classList.toggle('active', this.showGraph);
    };
    graphBtn.addEventListener('click', toggleGraph);

    document.getElementById('btn-pulse').addEventListener('click', () => {
      this.engine.pulseNutrients();
      document.getElementById('overlay-caption').textContent = 'Nutrient gradients pulsed';
    });

    const sonifyBtn = document.getElementById('btn-sonify');
    sonifyBtn.addEventListener('click', () => {
      const on = this.sonifier.toggle();
      sonifyBtn.textContent = on ? 'Sound on' : 'Sound off';
      sonifyBtn.classList.toggle('active', on);
      if (on) this.sonifier.playConnectionChime(1);
    });

    document.getElementById('btn-clear-trails').addEventListener('click', () => {
      this.history = [];
      this.engine.clearTrails();
    });

    document.getElementById('btn-reset').addEventListener('click', () => {
      this.loadPreset(this.currentPreset);
    });

    // Save / Load JSON snapshot
    document.getElementById('btn-save-json').addEventListener('click', () => {
      const snap = this.engine.exportSnapshot(this.currentPreset);
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `physarum-${this.currentPreset}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    const jsonInput = document.getElementById('file-json-input');
    document.getElementById('btn-load-json').addEventListener('click', () => jsonInput.click());
    jsonInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const snap = JSON.parse(await file.text());
        if (this.engine.importSnapshot(snap)) {
          this.syncSlidersFromParams();
          document.getElementById('colony-bar').classList.toggle('hidden', !this.engine.dualColony);
          document.getElementById('overlay-caption').textContent = `Loaded snapshot ${file.name}`;
        }
      } catch {
        document.getElementById('overlay-caption').textContent = 'Invalid JSON snapshot';
      }
      jsonInput.value = '';
    });

    document.getElementById('btn-save').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = this.canvas.toDataURL('image/png');
      a.download = `physarum-${this.currentPreset}.png`;
      a.click();
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePause();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'g') toggleGraph();
      else if (k === 'c') {
        this.history = [];
        this.engine.clearTrails();
      } else if (k === 'r') this.loadPreset(this.currentPreset);
      else if (k >= '1' && k <= '7') {
        const b = BRUSH_ORDER[Number(k) - 1];
        if (b) this.setBrush(b);
      }
    });

    // Interactive canvas painting
    let painting = false;
    const paintAt = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * SIM_W;
      const ny = ((e.clientY - rect.top) / rect.height) * SIM_H;
      if (nx < 0 || nx >= SIM_W || ny < 0 || ny >= SIM_H) return;

      const r = this.brushSize;
      if (this.brush === 'food') this.engine.paintFood(nx, ny, Math.max(2, r * 0.55));
      else if (this.brush === 'cut') this.engine.cutTrail(nx, ny, r * 1.4);
      else if (this.brush === 'wall') this.engine.paintWall(nx, ny, r, false);
      else if (this.brush === 'erase') this.engine.paintWall(nx, ny, r * 1.4, true);
      else if (this.brush === 'repel') this.engine.paintRepellent(nx, ny, r);
      else if (this.brush === 'colonyA') this.engine.spawnDisc(nx, ny, r, 400, 0, false);
      else if (this.brush === 'colonyB') {
        this.engine.dualColony = true;
        document.getElementById('colony-bar').classList.remove('hidden');
        this.engine.spawnDisc(nx, ny, r, 400, 1, false);
      }
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      painting = true;
      paintAt(e);
    });
    window.addEventListener('pointermove', (e) => {
      if (painting) paintAt(e);
    });
    window.addEventListener('pointerup', () => {
      painting = false;
    });
  }

  renderSparkline() {
    const c = this.sparkCanvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(60, Math.floor(c.clientWidth * dpr));
    const h = Math.max(18, Math.floor(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }

    const ctx = this.sparkCtx;
    ctx.clearRect(0, 0, w, h);
    if (this.history.length < 2) return;

    let maxVal = 10;
    for (const v of this.history) {
      if (v > maxVal) maxVal = v;
    }

    ctx.strokeStyle = '#38c793';
    ctx.lineWidth = Math.max(1.2, 1.4 * dpr);
    ctx.beginPath();
    this.history.forEach((v, i) => {
      const x = (i / (this.history.length - 1)) * w;
      const y = h - 2 - (v / maxVal) * (h - 4);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  updateTelemetry() {
    const m = this.engine.getMetrics();
    this.lastAnalysis = analyzeTransportNetwork(this.engine);

    document.getElementById('stat-nodes').textContent = `${m.connectedNodes} / ${m.totalNodes}`;
    document.getElementById('stat-efficiency').textContent = `${this.lastAnalysis.efficiencyRatio.toFixed(2)}x`;
    document.getElementById('stat-redundancy').textContent = `${this.lastAnalysis.redundancyPct}%`;
    document.getElementById('stat-coverage').textContent = `${m.coveragePct.toFixed(1)}%`;

    if (this.engine.dualColony) {
      const a = this.lastAnalysis.colonyShareA;
      const b = 100 - a;
      document.getElementById('colony-label-a').textContent = `Colony A ${a}%`;
      document.getElementById('colony-label-b').textContent = `Colony B ${b}%`;
      document.getElementById('colony-fill-a').style.width = `${a}%`;
    }

    this.history.push(m.coveragePct);
    if (this.history.length > 90) this.history.shift();
    this.renderSparkline();

    if (m.newlyConnected > 0) {
      this.sonifier.playConnectionChime(m.newlyConnected);
    }
  }

  renderField() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const dw = Math.max(200, Math.floor(this.canvas.clientWidth * dpr));
    const dh = Math.max(150, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== dw || this.canvas.height !== dh) {
      this.canvas.width = dw;
      this.canvas.height = dh;
    }

    const pal = PALETTES[this.paletteKey] || PALETTES.biolume;
    const pixels = this.imgData.data;
    const tA = this.engine.trailA;
    const tB = this.engine.trailB;
    const walls = this.engine.wallField;
    const repel = this.engine.repellentField;
    const dual = this.engine.dualColony;
    const n = this.engine.size;

    for (let i = 0; i < n; i++) {
      const p = i * 4;
      if (walls[i]) {
        pixels[p] = 44;
        pixels[p + 1] = 46;
        pixels[p + 2] = 52;
        pixels[p + 3] = 255;
        continue;
      }

      const vA = Math.min(1, Math.pow(tA[i] * 0.72, 0.78));
      const vB = dual ? Math.min(1, Math.pow(tB[i] * 0.72, 0.78)) : 0;
      const rep = Math.min(1, repel[i] * 0.55);

      const r = pal.bg[0] + (pal.a[0] - pal.bg[0]) * vA + (pal.b[0] - pal.bg[0]) * vB + rep * 65;
      const g = pal.bg[1] + (pal.a[1] - pal.bg[1]) * vA + (pal.b[1] - pal.bg[1]) * vB - rep * 10;
      const b = pal.bg[2] + (pal.a[2] - pal.bg[2]) * vA + (pal.b[2] - pal.bg[2]) * vB - rep * 10;

      pixels[p] = Math.max(0, Math.min(255, r));
      pixels[p + 1] = Math.max(0, Math.min(255, g));
      pixels[p + 2] = Math.max(0, Math.min(255, b));
      pixels[p + 3] = 255;
    }

    this.offCtx.putImageData(this.imgData, 0, 0);
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.offscreen, 0, 0, dw, dh);

    const sx = dw / SIM_W;
    const sy = dh / SIM_H;

    // Optional MST & inferred corridor graph overlay
    if (this.showGraph && this.engine.foodNodes.length >= 2) {
      const nodes = this.engine.foodNodes;

      // Dashed MST baseline
      ctx.save();
      ctx.setLineDash([4 * dpr, 4 * dpr]);
      ctx.strokeStyle = 'rgba(237, 237, 237, 0.25)';
      ctx.lineWidth = Math.max(1, dpr);
      for (const [a, b] of this.lastAnalysis.mstEdges) {
        ctx.beginPath();
        ctx.moveTo(nodes[a].x * sx, nodes[a].y * sy);
        ctx.lineTo(nodes[b].x * sx, nodes[b].y * sy);
        ctx.stroke();
      }
      ctx.restore();

      // Solid active slime corridor edges
      ctx.strokeStyle = `rgba(${pal.a.join(',')}, 0.85)`;
      for (const e of this.lastAnalysis.edges) {
        ctx.lineWidth = Math.max(1.2, Math.min(3.5, e.strength * 1.4)) * dpr;
        ctx.beginPath();
        ctx.moveTo(nodes[e.a].x * sx, nodes[e.a].y * sy);
        ctx.lineTo(nodes[e.b].x * sx, nodes[e.b].y * sy);
        ctx.stroke();
      }
    }

    // Nutrient node markers and labels
    ctx.font = `${Math.max(10, Math.round(11 * dpr))}px "JetBrains Mono", Consolas, monospace`;
    ctx.textBaseline = 'middle';

    for (const node of this.engine.foodNodes) {
      const px = node.x * sx;
      const py = node.y * sy;
      const pr = Math.max(3, node.radius * 0.9 * dpr);

      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fillStyle = node.reached ? `rgb(${pal.food.join(',')})` : 'rgba(237, 237, 237, 0.55)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, pr + 2.5 * dpr, 0, Math.PI * 2);
      ctx.strokeStyle = node.reached ? 'rgba(255, 255, 255, 0.5)' : 'rgba(237, 237, 237, 0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (node.label) {
        ctx.fillStyle = 'rgba(237, 237, 237, 0.9)';
        ctx.fillText(node.label, px + pr + 6 * dpr, py);
      }
    }
  }

  startLoop() {
    let frames = 0;
    let lastFps = performance.now();
    let metricsTick = 0;

    const tick = (now) => {
      if (!this.paused) {
        this.engine.step();
      }
      this.renderField();

      metricsTick++;
      if (metricsTick % 14 === 0) {
        this.updateTelemetry();
      }

      frames++;
      if (now - lastFps >= 500) {
        const fps = Math.round((frames * 1000) / (now - lastFps));
        document.getElementById('stat-fps').textContent = `${fps} fps`;
        frames = 0;
        lastFps = now;
      }

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new PhysarumApp();
});
