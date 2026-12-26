import test from 'node:test';
import assert from 'node:assert/strict';

import { createRng, PhysarumEngine } from '../src/sim/physarumEngine.js';
import { applyPreset, PRESET_LIST } from '../src/sim/presets.js';
import { analyzeTransportNetwork, computeMstEdges } from '../src/sim/networkAnalyzer.js';
import { createServer } from '../server.js';

test('deterministic PRNG produces bounded values in [0, 1)', () => {
  const r1 = createRng(99);
  const r2 = createRng(99);
  for (let i = 0; i < 50; i++) {
    const v = r1();
    assert.ok(v >= 0 && v < 1);
    assert.equal(v, r2());
  }
});

test('PhysarumEngine deposits, diffuses, decays trails and keeps agents in bounds', () => {
  const eng = new PhysarumEngine(80, 60, 2000, 7);
  eng.addFoodNode(40, 30, 4, 'Center');
  eng.spawnDisc(40, 30, 8, 600, 0, false);

  for (let i = 0; i < 15; i++) {
    eng.step();
  }

  for (let i = 0; i < eng.agentCount; i++) {
    assert.ok(eng.agentX[i] >= 0 && eng.agentX[i] < eng.width);
    assert.ok(eng.agentY[i] >= 0 && eng.agentY[i] < eng.height);
  }

  const m = eng.getMetrics();
  assert.ok(m.activeAgents > 0);
  assert.ok(m.meanTrail > 0);
  assert.ok(m.coveragePct > 0);
  assert.equal(m.connectedNodes, 1);

  eng.clearTrails();
  assert.equal(eng.getMetrics().meanTrail, 0);
});

test('walls block trails and brush API updates fields safely', () => {
  const eng = new PhysarumEngine(60, 40, 1000, 11);
  eng.paintWall(30, 20, 6, false);
  assert.equal(eng.wallField[20 * 60 + 30], 1);

  eng.paintRepellent(15, 15, 4);
  assert.ok(eng.repellentField[15 * 60 + 15] > 0.5);

  eng.paintWall(30, 20, 6, true);
  assert.equal(eng.wallField[20 * 60 + 30], 0);
});

test('all preset maps initialize valid agents and food nodes', () => {
  const eng = new PhysarumEngine(160, 100, 8000, 21);
  for (const preset of PRESET_LIST) {
    applyPreset(eng, preset.id);
    assert.ok(eng.agentCount > 0, `No agents spawned for ${preset.id}`);
    eng.step();
    const m = eng.getMetrics();
    assert.ok(Number.isFinite(m.meanTrail));
    if (preset.id === 'dual') {
      assert.equal(eng.dualColony, true);
    }
  }
});

test('static server serves index.html and returns 404 on missing files', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const ok = await fetch(`${baseUrl}/`);
    assert.equal(ok.status, 200);
    const html = await ok.text();
    assert.ok(html.includes('Physarum Lab'));

    const missing = await fetch(`${baseUrl}/missing.js`);
    assert.equal(missing.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('networkAnalyzer computes exact MST baseline and detects pheromone corridors', () => {
  const nodes = [
    { x: 10, y: 10 },
    { x: 20, y: 10 },
    { x: 20, y: 20 },
  ];
  const mst = computeMstEdges(nodes);
  assert.equal(mst.edges.length, 2);
  assert.equal(mst.totalLength, 20);

  const eng = new PhysarumEngine(60, 40, 500, 3);
  eng.addFoodNode(10, 20, 3, 'A');
  eng.addFoodNode(30, 20, 3, 'B');
  // Paint strong pheromone bridge between A and B
  for (let x = 10; x <= 30; x++) {
    eng.trailA[20 * 60 + x] = 1.0;
  }
  const analysis = analyzeTransportNetwork(eng);
  assert.equal(analysis.mstLength, 20);
  assert.equal(analysis.edges.length, 1);
  assert.ok(analysis.efficiencyRatio >= 1);
});

test('cutTrail, pulseNutrients, and snapshot import/export round-trip cleanly', () => {
  const eng = new PhysarumEngine(80, 60, 1000, 5);
  eng.addFoodNode(20, 30, 3, 'A');
  eng.addFoodNode(60, 30, 3, 'B');
  eng.paintWall(40, 10, 4, false);
  eng.trailA[30 * 80 + 40] = 2.0;

  eng.cutTrail(40, 30, 5);
  assert.equal(eng.trailA[30 * 80 + 40], 0);

  eng.pulseNutrients();
  assert.ok(eng.foodField[30 * 80 + 20] > 0.5);

  const snap = eng.exportSnapshot('custom-test');
  const eng2 = new PhysarumEngine(80, 60, 1000, 9);
  assert.equal(eng2.importSnapshot(snap), true);
  assert.equal(eng2.foodNodes.length, 2);
  assert.equal(eng2.wallField[10 * 80 + 40], 1);

  const wrongSize = new PhysarumEngine(40, 30, 500, 9);
  assert.equal(wrongSize.importSnapshot(snap), false);
});
