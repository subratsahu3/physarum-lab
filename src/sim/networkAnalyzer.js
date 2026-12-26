/**
 * Emergent transport network analyzer for Physarum pheromone fields.
 * Computes:
 * - Minimum Spanning Tree (MST) baseline length across food nodes
 * - Detected pheromone corridor edges connecting adjacent food nodes
 * - Connected components & fault-tolerance estimate (redundant cycles)
 */

export function computeMstEdges(nodes) {
  const n = nodes.length;
  if (n < 2) return { edges: [], totalLength: 0 };

  const inTree = new Uint8Array(n);
  const minDist = new Float64Array(n).fill(Infinity);
  const parent = new Int32Array(n).fill(-1);
  minDist[0] = 0;

  const edges = [];
  let totalLength = 0;

  for (let step = 0; step < n; step++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      if (!inTree[i] && minDist[i] < best) {
        best = minDist[i];
        u = i;
      }
    }
    if (u === -1) break;
    inTree[u] = 1;
    if (parent[u] !== -1) {
      edges.push([parent[u], u, best]);
      totalLength += best;
    }

    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue;
      const d = Math.hypot(nodes[u].x - nodes[v].x, nodes[u].y - nodes[v].y);
      if (d < minDist[v]) {
        minDist[v] = d;
        parent[v] = u;
      }
    }
  }

  return { edges, totalLength: Number(totalLength.toFixed(1)) };
}

function sampleSegmentStrength(engine, a, b, samples = 20) {
  const w = engine.width;
  const h = engine.height;
  let hits = 0;
  let minVal = Infinity;
  let sum = 0;

  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const x = Math.max(0, Math.min(w - 1, Math.round(a.x + (b.x - a.x) * t)));
    const y = Math.max(0, Math.min(h - 1, Math.round(a.y + (b.y - a.y) * t)));
    const idx = y * w + x;
    if (engine.wallField[idx]) return { mean: 0, min: 0, coverage: 0 };

    // Sample tiny 3x3 max around line so slight curve isn't missed
    let localMax = 0;
    for (let oy = -1; oy <= 1; oy++) {
      const ny = y + oy;
      if (ny < 0 || ny >= h) continue;
      for (let ox = -1; ox <= 1; ox++) {
        const nx = x + ox;
        if (nx < 0 || nx >= w) continue;
        const k = ny * w + nx;
        const v = engine.trailA[k] + (engine.dualColony ? engine.trailB[k] : 0);
        if (v > localMax) localMax = v;
      }
    }
    sum += localMax;
    if (localMax < minVal) minVal = localMax;
    if (localMax > 0.18) hits++;
  }

  const denom = Math.max(1, samples - 1);
  return {
    mean: sum / denom,
    min: Number.isFinite(minVal) ? minVal : 0,
    coverage: hits / denom,
  };
}

/**
 * Infer active slime mold corridor edges between nutrient nodes.
 */
export function analyzeTransportNetwork(engine) {
  const nodes = engine.foodNodes;
  const n = nodes.length;
  if (n < 2) {
    return {
      mstLength: 0,
      activeLength: 0,
      efficiencyRatio: 0,
      redundancyPct: 0,
      edges: [],
      mstEdges: [],
      colonyShareA: 100,
    };
  }

  const { edges: mstEdges, totalLength: mstLength } = computeMstEdges(nodes);
  const maxCorridorDist = Math.hypot(engine.width, engine.height) * 0.42;
  const edges = [];
  let activeLength = 0;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dist = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
      if (dist > maxCorridorDist) continue;
      const seg = sampleSegmentStrength(engine, nodes[i], nodes[j], 22);
      if (seg.coverage >= 0.68 && seg.mean >= 0.22) {
        edges.push({ a: i, b: j, dist, strength: Number(seg.mean.toFixed(2)) });
        activeLength += dist;
      }
    }
  }

  // Count how many edges exceed a spanning tree (n-1) as redundancy/cycle proxy
  const extraEdges = Math.max(0, edges.length - Math.max(0, n - 1));
  const redundancyPct = edges.length > 0 ? Math.min(100, Math.round((extraEdges / Math.max(1, n - 1)) * 100)) : 0;
  const efficiencyRatio = mstLength > 0 ? Number((activeLength / mstLength).toFixed(2)) : 0;

  // Dual-colony dominance calculation
  let sumA = 0;
  let sumB = 0;
  if (engine.dualColony) {
    for (let i = 0; i < engine.size; i += 4) {
      sumA += engine.trailA[i];
      sumB += engine.trailB[i];
    }
  }
  const colonyShareA =
    engine.dualColony && sumA + sumB > 1e-6 ? Math.round((sumA / (sumA + sumB)) * 100) : 100;

  return {
    mstLength,
    activeLength: Number(activeLength.toFixed(1)),
    efficiencyRatio,
    redundancyPct,
    edges,
    mstEdges,
    colonyShareA,
  };
}
