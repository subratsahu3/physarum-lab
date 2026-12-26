/**
 * Built-in experiment maps for Physarum Lab.
 */

export const PRESET_LIST = [
  { id: 'tokyo', name: 'Tokyo rail' },
  { id: 'india_rail', name: 'India rail' },
  { id: 'maze', name: 'Maze solver' },
  { id: 'split_maze', name: 'Split maze' },
  { id: 'coral', name: 'Coral bloom' },
  { id: 'dual', name: 'Dual colony' },
  { id: 'free', name: 'Free canvas' },
];

export const PALETTES = {
  biolume: {
    name: 'Biolume',
    bg: [12, 14, 15],
    a: [56, 199, 147],
    b: [235, 160, 68],
    food: [237, 237, 237],
  },
  amber: {
    name: 'Amber',
    bg: [14, 12, 10],
    a: [232, 168, 72],
    b: [94, 178, 224],
    food: [250, 240, 220],
  },
  cobalt: {
    name: 'Cobalt',
    bg: [10, 12, 16],
    a: [98, 170, 245],
    b: [232, 124, 134],
    food: [236, 242, 250],
  },
  ink: {
    name: 'Graphite',
    bg: [16, 16, 17],
    a: [224, 224, 228],
    b: [130, 180, 165],
    food: [255, 255, 255],
  },
  coral: {
    name: 'Coral',
    bg: [14, 12, 13],
    a: [228, 118, 108],
    b: [96, 198, 178],
    food: [248, 238, 234],
  },
};

function drawWallRect(engine, x0, y0, x1, y1) {
  const w = engine.width;
  const h = engine.height;
  const ix0 = Math.max(0, Math.floor(x0));
  const ix1 = Math.min(w - 1, Math.ceil(x1));
  const iy0 = Math.max(0, Math.floor(y0));
  const iy1 = Math.min(h - 1, Math.ceil(y1));
  for (let y = iy0; y <= iy1; y++) {
    for (let x = ix0; x <= ix1; x++) {
      engine.wallField[y * w + x] = 1;
    }
  }
}

export function applyPreset(engine, presetId = 'tokyo') {
  engine.clearAll();
  engine.dualColony = false;
  const w = engine.width;
  const h = engine.height;

  if (presetId === 'tokyo') {
    const cities = [
      [0.48, 0.52, 'Tokyo'],
      [0.41, 0.5, 'Shinjuku'],
      [0.42, 0.58, 'Shibuya'],
      [0.37, 0.72, 'Yokohama'],
      [0.42, 0.65, 'Kawasaki'],
      [0.64, 0.55, 'Chiba'],
      [0.58, 0.47, 'Funabashi'],
      [0.45, 0.34, 'Omiya'],
      [0.46, 0.41, 'Urawa'],
      [0.24, 0.52, 'Hachioji'],
      [0.31, 0.49, 'Tachikawa'],
      [0.62, 0.24, 'Tsukuba'],
      [0.34, 0.22, 'Kumagaya'],
      [0.72, 0.38, 'Narita'],
      [0.52, 0.74, 'Kisarazu'],
    ];

    // Tokyo Bay water barrier
    engine.paintWall(w * 0.53, h * 0.67, h * 0.1);
    engine.paintWall(w * 0.49, h * 0.76, h * 0.08);

    cities.forEach(([fx, fy, label]) => {
      engine.addFoodNode(w * fx, h * fy, 3.5, label);
    });

    engine.spawnDisc(w * 0.48, h * 0.52, 16, Math.min(20000, engine.params.targetAgents), 0, false);
    return;
  }

  if (presetId === 'india_rail') {
    engine.setParams({ sensorAngleDeg: 28, sensorDist: 10, decay: 0.945, deposit: 0.78 });
    const hubs = [
      [0.44, 0.23, 'Delhi'],
      [0.39, 0.31, 'Jaipur'],
      [0.52, 0.29, 'Lucknow'],
      [0.32, 0.42, 'Ahmedabad'],
      [0.34, 0.56, 'Mumbai'],
      [0.38, 0.61, 'Pune'],
      [0.47, 0.6, 'Hyderabad'],
      [0.45, 0.73, 'Bengaluru'],
      [0.52, 0.73, 'Chennai'],
      [0.42, 0.86, 'Kochi'],
      [0.64, 0.45, 'Kolkata'],
      [0.59, 0.54, 'Bhubaneswar'],
    ];

    // Arabian Sea & Bay of Bengal simple barriers
    engine.paintWall(w * 0.24, h * 0.74, h * 0.14);
    engine.paintWall(w * 0.68, h * 0.72, h * 0.16);
    engine.paintWall(w * 0.61, h * 0.83, h * 0.1);

    hubs.forEach(([fx, fy, label]) => {
      engine.addFoodNode(w * fx, h * fy, 3.5, label);
    });

    engine.spawnDisc(w * 0.44, h * 0.23, 14, Math.min(22000, engine.params.targetAgents), 0, false);
    return;
  }

  if (presetId === 'split_maze') {
    engine.dualColony = true;
    engine.setParams({ sensorAngleDeg: 34, sensorDist: 9, decay: 0.94, deposit: 0.8 });
    const thick = 5;
    drawWallRect(engine, w * 0.3, 0, w * 0.3 + thick, h * 0.42);
    drawWallRect(engine, w * 0.3, h * 0.58, w * 0.3 + thick, h);
    drawWallRect(engine, w * 0.7 - thick, 0, w * 0.7, h * 0.42);
    drawWallRect(engine, w * 0.7 - thick, h * 0.58, w * 0.7, h);

    engine.addFoodNode(w * 0.12, h * 0.5, 4.5, 'Colony A');
    engine.addFoodNode(w * 0.5, h * 0.5, 5, 'Core');
    engine.addFoodNode(w * 0.88, h * 0.5, 4.5, 'Colony B');
    engine.addFoodNode(w * 0.5, h * 0.22, 3.5, '');
    engine.addFoodNode(w * 0.5, h * 0.78, 3.5, '');

    const half = Math.floor(Math.min(24000, engine.params.targetAgents) / 2);
    engine.spawnDisc(w * 0.12, h * 0.5, 14, half, 0, false);
    engine.spawnDisc(w * 0.88, h * 0.5, 14, half, 1, false);
    return;
  }

  if (presetId === 'maze') {
    // Vertical baffles with alternating gaps
    const thick = 5;
    drawWallRect(engine, w * 0.24, 0, w * 0.24 + thick, h * 0.72);
    drawWallRect(engine, w * 0.44, h * 0.28, w * 0.44 + thick, h);
    drawWallRect(engine, w * 0.64, 0, w * 0.64 + thick, h * 0.72);
    drawWallRect(engine, w * 0.8, h * 0.28, w * 0.8 + thick, h);

    engine.addFoodNode(w * 0.1, h * 0.5, 5, 'Start');
    engine.addFoodNode(w * 0.34, h * 0.84, 3.5, '');
    engine.addFoodNode(w * 0.54, h * 0.16, 3.5, '');
    engine.addFoodNode(w * 0.72, h * 0.84, 3.5, '');
    engine.addFoodNode(w * 0.91, h * 0.5, 5, 'Goal');

    engine.spawnDisc(w * 0.1, h * 0.5, 14, Math.min(20000, engine.params.targetAgents), 0, false);
    return;
  }

  if (presetId === 'coral') {
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.37;
    const count = 12;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      engine.addFoodNode(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.5, '');
    }
    engine.spawnDisc(cx, cy, 24, Math.min(22000, engine.params.targetAgents), 0, true);
    return;
  }

  if (presetId === 'dual') {
    engine.dualColony = true;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.34;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      engine.addFoodNode(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.5, '');
    }
    engine.addFoodNode(cx, cy, 4.5, 'Core');

    const half = Math.floor(Math.min(24000, engine.params.targetAgents) / 2);
    engine.spawnDisc(w * 0.24, cy, 18, half, 0, false);
    engine.spawnDisc(w * 0.76, cy, 18, half, 1, false);
    return;
  }

  // 'free'
  engine.spawnDisc(w * 0.5, h * 0.5, 18, Math.min(18000, engine.params.targetAgents), 0, false);
}
