(function (host) {
  const DEFAULT_VALUES = Object.freeze({
    battery: 12,
    current_source: 0.5,
    resistor: 100,
    bulb: 50,
    capacitor: 100
  });

  function unitScale(type, unit) {
    const u = String(unit || '').trim();
    if (!u) return type === 'capacitor' ? 1e-6 : 1;
    if (type === 'resistor' || type === 'bulb') {
      if (/^k/i.test(u)) return 1e3;
      if (u.startsWith('M')) return 1e6;
      if (u.startsWith('m') && !/^ohm/i.test(u)) return 1e-3;
      return 1;
    }
    if (type === 'capacitor') {
      if (u === 'F') return 1;
      if (u === 'mF') return 1e-3;
      if (u === 'uF' || u === 'µF' || u === 'μF') return 1e-6;
      if (u === 'nF') return 1e-9;
      if (u === 'pF') return 1e-12;
      return 1e-6;
    }
    if (type === 'battery' || type === 'current_source') {
      if (u.startsWith('m')) return 1e-3;
      if (u.startsWith('k')) return 1e3;
      return 1;
    }
    return 1;
  }

  function componentTerminals(comp) {
    const x = Number(comp.x) || 0;
    const y = Number(comp.y) || 0;
    if (comp.type === 'ground') {
      return { t1: [x, y], t2: [x, y] };
    }
    const rot = ((Number(comp.rotation) || 0) % 360 + 360) % 360;
    let dx = 1, dy = 0;
    if (rot === 90) { dx = 0; dy = 1; }
    else if (rot === 180) { dx = -1; dy = 0; }
    else if (rot === 270) { dx = 0; dy = -1; }
    return {
      t1: [x - dx, y - dy],
      t2: [x + dx, y + dy]
    };
  }

  const ptKey = ([x, y]) => `${x},${y}`;

  function gaussianSolve(matrix, rhs) {
    const n = rhs.length;
    if (n === 0) return [];
    const A = matrix.map((row, i) => [...row, rhs[i]]);

    for (let col = 0; col < n; col++) {
      let pivot = col;
      let best = Math.abs(A[col][col]);
      for (let r = col + 1; r < n; r++) {
        const val = Math.abs(A[r][col]);
        if (val > best) { best = val; pivot = r; }
      }
      if (best < 1e-14 || !Number.isFinite(best)) return null;
      if (pivot !== col) {
        const tmp = A[col]; A[col] = A[pivot]; A[pivot] = tmp;
      }
      const diag = A[col][col];
      for (let r = col + 1; r < n; r++) {
        const factor = A[r][col] / diag;
        if (factor === 0) continue;
        for (let c = col; c <= n; c++) A[r][c] -= factor * A[col][c];
      }
    }

    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
      let sum = A[r][n];
      for (let c = r + 1; c < n; c++) sum -= A[r][c] * x[c];
      x[r] = sum / A[r][r];
      if (!Number.isFinite(x[r])) return null;
    }
    return x;
  }

  function pointOnOrthogonalSegment(pt, a, b) {
    const [px, py] = pt;
    const [x1, y1] = a;
    const [x2, y2] = b;
    if (x1 === x2 && px === x1) {
      return py >= Math.min(y1, y2) && py <= Math.max(y1, y2);
    }
    if (y1 === y2 && py === y1) {
      return px >= Math.min(x1, x2) && px <= Math.max(x1, x2);
    }
    return false;
  }

  function solve(spec = {}) {
    const components = Array.isArray(spec.components) ? spec.components : [];
    const wires = Array.isArray(spec.wires) ? spec.wires : [];
    const warnings = [];

    // 1. Collect all points from terminals and wire endpoints
    const pointsMap = new Map();
    const addPt = pt => {
      if (!Array.isArray(pt) || pt.length !== 2) return null;
      const p = [Math.round(Number(pt[0])), Math.round(Number(pt[1]))];
      const k = ptKey(p);
      if (!pointsMap.has(k)) pointsMap.set(k, p);
      return k;
    };

    const compTerms = components.map(c => {
      const { t1, t2 } = componentTerminals(c);
      return { comp: c, t1, t2, k1: addPt(t1), k2: addPt(t2) };
    });

    const normWires = wires.map((w, idx) => ({
      idx,
      from: w.from,
      to: w.to,
      kf: addPt(w.from),
      kt: addPt(w.to)
    }));

    // 2. Union-Find on points including T-junctions where a point lies on an orthogonal wire segment
    const parent = new Map();
    for (const k of pointsMap.keys()) parent.set(k, k);
    const find = k => {
      let cur = k;
      while (parent.get(cur) !== cur) cur = parent.get(cur);
      let walk = k;
      while (walk !== cur) {
        const next = parent.get(walk);
        parent.set(walk, cur);
        walk = next;
      }
      return cur;
    };
    const union = (a, b) => {
      if (!a || !b) return;
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };

    for (const w of normWires) {
      union(w.kf, w.kt);
      for (const [pk, pt] of pointsMap.entries()) {
        if (pointOnOrthogonalSegment(pt, w.from, w.to)) {
          union(w.kf, pk);
        }
      }
    }

    // 3. Assign ground (node 0) and non-ground electrical node indices (1..N)
    const groundRoots = new Set();
    for (const item of compTerms) {
      if (item.comp.type === 'ground') groundRoots.add(find(item.k1));
    }
    if (groundRoots.size === 0) {
      const firstBattery = compTerms.find(item => item.comp.type === 'battery');
      if (firstBattery) groundRoots.add(find(firstBattery.k1));
      else if (pointsMap.size > 0) groundRoots.add(find(pointsMap.keys().next().value));
    }

    const rootToNodeId = new Map();
    let nextNodeId = 1;
    for (const k of pointsMap.keys()) {
      const r = find(k);
      if (rootToNodeId.has(r)) continue;
      if (groundRoots.has(r)) rootToNodeId.set(r, 0);
      else rootToNodeId.set(r, nextNodeId++);
    }
    const numNodes = nextNodeId - 1;

    const voltageSources = compTerms.filter(item => item.comp.type === 'battery');
    const numVS = voltageSources.length;
    const dim = numNodes + numVS;

    const G = Array.from({ length: dim }, () => new Array(dim).fill(0));
    const b = new Array(dim).fill(0);

    // Subtle leakage from every non-ground node to reference node prevents singular disconnected islands
    for (let i = 0; i < numNodes; i++) G[i][i] += 1e-12;

    const stampG = (n1, n2, cond) => {
      if (n1 === n2 || cond === 0) return;
      if (n1 > 0) G[n1 - 1][n1 - 1] += cond;
      if (n2 > 0) G[n2 - 1][n2 - 1] += cond;
      if (n1 > 0 && n2 > 0) {
        G[n1 - 1][n2 - 1] -= cond;
        G[n2 - 1][n1 - 1] -= cond;
      }
    };

    const stampI = (nFrom, nTo, cur) => {
      if (nFrom === nTo || cur === 0) return;
      if (nFrom > 0) b[nFrom - 1] -= cur;
      if (nTo > 0) b[nTo - 1] += cur;
    };

    const vsIndexMap = new Map();
    let vsCounter = 0;

    for (const item of compTerms) {
      const c = item.comp;
      const n1 = rootToNodeId.get(find(item.k1));
      const n2 = rootToNodeId.get(find(item.k2));
      item.n1 = n1;
      item.n2 = n2;

      if (c.type === 'ground') continue;

      if (c.type === 'resistor' || c.type === 'bulb') {
        const rawR = c.value !== undefined ? Number(c.value) : DEFAULT_VALUES[c.type];
        const R = Math.max(1e-4, Math.abs(rawR) * unitScale(c.type, c.unit));
        item.effectiveR = R;
        stampG(n1, n2, 1 / R);
      } else if (c.type === 'switch') {
        const closed = c.closed !== false;
        item.effectiveR = closed ? 1e-4 : 1e12;
        stampG(n1, n2, closed ? 1e4 : 1e-12);
      } else if (c.type === 'ammeter') {
        item.effectiveR = 1e-4;
        stampG(n1, n2, 1e4);
      } else if (c.type === 'voltmeter') {
        item.effectiveR = 1e9;
        stampG(n1, n2, 1e-9);
      } else if (c.type === 'capacitor') {
        item.effectiveR = 1e11;
        stampG(n1, n2, 1e-11);
      } else if (c.type === 'current_source') {
        const I = (c.value !== undefined ? Number(c.value) : DEFAULT_VALUES.current_source) * unitScale('current_source', c.unit);
        item.sourceI = I;
        stampI(n1, n2, I);
      } else if (c.type === 'battery') {
        if (n1 === n2) {
          return {
            ok: false,
            error: 'SHORT_CIRCUIT',
            warnings: [`แหล่งจ่ายไฟ ${c.label || c.id} ต่อถึงกันโดยตรง (Short circuit)`],
            nodeVoltages: {},
            components: {},
            wires: normWires.map((_, i) => ({ index: i, current_est: 0 }))
          };
        }
        const V = (c.value !== undefined ? Number(c.value) : DEFAULT_VALUES.battery) * unitScale('battery', c.unit);
        const col = numNodes + vsCounter;
        vsIndexMap.set(c.id, vsCounter);
        vsCounter++;
        // Positive current Ik leaves n2 (+) into external circuit and returns into n1 (-)
        if (n2 > 0) { G[n2 - 1][col] -= 1; G[col][n2 - 1] += 1; }
        if (n1 > 0) { G[n1 - 1][col] += 1; G[col][n1 - 1] -= 1; }
        b[col] = V;
      }
    }

    const sol = dim > 0 ? gaussianSolve(G, b) : [];
    if (!sol) {
      return {
        ok: false,
        error: 'SHORT_CIRCUIT',
        warnings: ['ไม่สามารถหาผลเฉลยวงจรได้ (อาจเกิดไฟฟ้าลัดวงจรหรือแหล่งแรงดันขนานกันขัดแย้ง)'],
        nodeVoltages: {},
        components: {},
        wires: normWires.map((_, i) => ({ index: i, current_est: 0 }))
      };
    }

    const nodeVoltages = { 0: 0 };
    for (let id = 1; id <= numNodes; id++) {
      nodeVoltages[id] = Math.abs(sol[id - 1]) < 1e-11 ? 0 : Number(sol[id - 1].toFixed(6));
    }

    // 4. Compute branch currents, power, brightness & check short circuits
    const compResults = {};
    const ptInject = new Map();
    for (const k of pointsMap.keys()) ptInject.set(k, 0);

    for (const item of compTerms) {
      const c = item.comp;
      const v1 = nodeVoltages[item.n1] ?? 0;
      const v2 = nodeVoltages[item.n2] ?? 0;
      const voltage_drop = Number((v2 - v1).toFixed(6));
      let current = 0;
      let power = 0;
      let brightness = 0;
      let charge_c;

      if (c.type === 'battery') {
        const vsIdx = vsIndexMap.get(c.id);
        current = sol[numNodes + vsIdx];
        if (!Number.isFinite(current) || Math.abs(current) > 1000) {
          return {
            ok: false,
            error: 'SHORT_CIRCUIT',
            warnings: [`กระแสในแหล่งจ่าย ${c.label || c.id} เกิน 1000 A (ไฟฟ้าลัดวงจร)`],
            nodeVoltages,
            components: {},
            wires: normWires.map((_, i) => ({ index: i, current_est: 0 }))
          };
        }
        power = Math.abs(voltage_drop * current);
        // Battery pushes current out of t2 (+) into grid, pulls from t1 (-)
        ptInject.set(item.k2, (ptInject.get(item.k2) || 0) + current);
        ptInject.set(item.k1, (ptInject.get(item.k1) || 0) - current);
      } else if (c.type === 'current_source') {
        current = item.sourceI || 0;
        power = Math.abs(voltage_drop * current);
        ptInject.set(item.k2, (ptInject.get(item.k2) || 0) + current);
        ptInject.set(item.k1, (ptInject.get(item.k1) || 0) - current);
      } else if (c.type !== 'ground') {
        // Passive / meter branch: positive current flows internally t1 -> t2 (draws from wire at t1, injects at t2)
        current = (v1 - v2) / item.effectiveR;
        if (Math.abs(current) < 1e-11) current = 0;
        power = c.type === 'voltmeter' || c.type === 'capacitor' ? 0 : current * current * item.effectiveR;
        if (c.type === 'bulb') {
          brightness = power < 1e-4 ? 0 : Math.min(1, Math.sqrt(power / 2.5));
        }
        if (c.type === 'capacitor') {
          const capF = (c.value !== undefined ? Number(c.value) : DEFAULT_VALUES.capacitor) * unitScale('capacitor', c.unit);
          charge_c = Number((capF * Math.abs(voltage_drop)).toExponential(4));
        }
        ptInject.set(item.k1, (ptInject.get(item.k1) || 0) - current);
        ptInject.set(item.k2, (ptInject.get(item.k2) || 0) + current);
      }

      if (c.type === 'ammeter' && Math.abs(voltage_drop) > 0.5) {
        warnings.push(`แอมมิเตอร์ ${c.label || c.id} มีความต่างศักย์สูงผิดปกติ`);
      }

      compResults[c.id] = {
        id: c.id,
        type: c.type,
        node1: item.n1,
        node2: item.n2,
        v1,
        v2,
        voltage_drop: Number(voltage_drop.toFixed(4)),
        current: Number(current.toFixed(5)),
        power: Number(power.toFixed(5)),
        ...(c.type === 'bulb' ? { brightness: Number(brightness.toFixed(4)) } : {}),
        ...(charge_c !== undefined ? { charge_c } : {})
      };
    }

    // 5. Estimate directed wire currents on subdivided wire segments (supports T-junctions)
    const wireResults = normWires.map(w => ({ index: w.idx, current_est: 0 }));
    const subAdj = new Map();
    const ensureAdj = k => { if (!subAdj.has(k)) subAdj.set(k, []); };
    const subEdges = [];

    for (const w of normWires) {
      const [x1, y1] = w.from;
      const [x2, y2] = w.to;
      const onSeg = [];
      for (const [pk, pt] of pointsMap.entries()) {
        if (pointOnOrthogonalSegment(pt, w.from, w.to)) onSeg.push({ k: pk, pt });
      }
      onSeg.sort((a, b) => (a.pt[0] - b.pt[0]) || (a.pt[1] - b.pt[1]));
      const forwardSign = (x2 > x1 || (x2 === x1 && y2 >= y1)) ? 1 : -1;

      for (let i = 0; i < onSeg.length - 1; i++) {
        const u = onSeg[i].k;
        const v = onSeg[i + 1].k;
        if (u === v) continue;
        ensureAdj(u);
        ensureAdj(v);
        const edgeIdx = subEdges.length;
        subEdges.push({ wireIdx: w.idx, u, v, forwardSign, current: 0 });
        subAdj.get(u).push({ to: v, edgeIdx, dir: 1 });
        subAdj.get(v).push({ to: u, edgeIdx, dir: -1 });
      }
    }

    const visitedPts = new Set();
    const dfsFlow = (u, parentEdgeIdx, parentDir) => {
      visitedPts.add(u);
      let net = ptInject.get(u) || 0;
      for (const link of (subAdj.get(u) || [])) {
        if (visitedPts.has(link.to)) continue;
        net += dfsFlow(link.to, link.edgeIdx, link.dir);
      }
      if (parentEdgeIdx !== null) {
        // net leaves subtree u toward parent via parentEdge
        const flowUtoV = parentDir === -1 ? net : -net;
        subEdges[parentEdgeIdx].current = flowUtoV * subEdges[parentEdgeIdx].forwardSign;
      }
      return net;
    };

    for (const startK of subAdj.keys()) {
      if (!visitedPts.has(startK)) dfsFlow(startK, null, 1);
    }

    const segsByWire = new Map();
    for (const se of subEdges) {
      if (!segsByWire.has(se.wireIdx)) segsByWire.set(se.wireIdx, []);
      segsByWire.get(se.wireIdx).push(se.current);
    }
    for (const [wireIdx, flows] of segsByWire.entries()) {
      const nonZero = flows.filter(f => Math.abs(f) > 1e-6);
      if (nonZero.length) {
        const dominant = nonZero.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
        wireResults[wireIdx].current_est = Number(dominant.toFixed(5));
      }
    }

    // Build point-key -> nodeId map for voltage probe overlay
    const pointNodes = {};
    for (const [pk] of pointsMap.entries()) {
      const nid = rootToNodeId.get(find(pk));
      pointNodes[pk] = { nodeId: nid, voltage: nodeVoltages[nid] ?? 0 };
    }

    return {
      ok: true,
      error: null,
      warnings,
      nodeVoltages,
      pointNodes,
      components: compResults,
      wires: wireResults
    };
  }

  const PRESET_CIRCUITS = {
    voltage_divider: {
      title: 'DC Voltage Divider Starter Board',
      grid: { cols: 14, rows: 9 },
      components: [
        { id: 'v1', type: 'battery', x: 2, y: 4, rotation: 270, value: 12, unit: 'V', label: '12V' },
        { id: 'sw1', type: 'switch', x: 5, y: 2, rotation: 0, closed: true, label: 'S1' },
        { id: 'r1', type: 'resistor', x: 8, y: 2, rotation: 0, value: 100, unit: 'ohm', label: 'R1' },
        { id: 'b1', type: 'bulb', x: 11, y: 4, rotation: 90, value: 200, unit: 'ohm', label: 'L1' },
        { id: 'a1', type: 'ammeter', x: 6, y: 7, rotation: 180, label: 'A' },
        { id: 'gnd1', type: 'ground', x: 2, y: 7 }
      ],
      wires: [
        { from: [2, 3], to: [2, 2] },
        { from: [2, 2], to: [4, 2] },
        { from: [6, 2], to: [7, 2] },
        { from: [9, 2], to: [11, 2] },
        { from: [11, 2], to: [11, 3] },
        { from: [11, 5], to: [11, 7] },
        { from: [11, 7], to: [7, 7] },
        { from: [5, 7], to: [2, 7] },
        { from: [2, 7], to: [2, 5] }
      ]
    },
    parallel_bulbs: {
      title: 'วงจรขนานหลอดไฟ 2 ดวง + สวิตช์แยกสาขา',
      grid: { cols: 14, rows: 9 },
      components: [
        { id: 'v1', type: 'battery', x: 2, y: 4, rotation: 270, value: 12, unit: 'V', label: '12V' },
        { id: 'b1', type: 'bulb', x: 7, y: 4, rotation: 90, value: 60, unit: 'ohm', label: 'L1' },
        { id: 'sw2', type: 'switch', x: 9, y: 2, rotation: 0, closed: true, label: 'S2' },
        { id: 'b2', type: 'bulb', x: 11, y: 4, rotation: 90, value: 120, unit: 'ohm', label: 'L2' },
        { id: 'gnd1', type: 'ground', x: 2, y: 7 }
      ],
      wires: [
        { from: [2, 3], to: [2, 2] },
        { from: [2, 2], to: [8, 2] },
        { from: [7, 2], to: [7, 3] },
        { from: [10, 2], to: [11, 2] },
        { from: [11, 2], to: [11, 3] },
        { from: [7, 5], to: [7, 7] },
        { from: [11, 5], to: [11, 7] },
        { from: [11, 7], to: [2, 7] },
        { from: [2, 7], to: [2, 5] }
      ]
    },
    wheatstone_bridge: {
      title: 'สะพานวีตสโตน (Wheatstone Bridge)',
      grid: { cols: 14, rows: 9 },
      components: [
        { id: 'v1', type: 'battery', x: 2, y: 4, rotation: 270, value: 10, unit: 'V', label: '10V' },
        { id: 'r1', type: 'resistor', x: 6, y: 2, rotation: 0, value: 100, unit: 'ohm', label: 'R1' },
        { id: 'r2', type: 'resistor', x: 10, y: 2, rotation: 0, value: 200, unit: 'ohm', label: 'R2' },
        { id: 'r3', type: 'resistor', x: 6, y: 7, rotation: 0, value: 150, unit: 'ohm', label: 'R3' },
        { id: 'r4', type: 'resistor', x: 10, y: 7, rotation: 0, value: 300, unit: 'ohm', label: 'R4' },
        { id: 'vm1', type: 'voltmeter', x: 8, y: 4, rotation: 90, label: 'Vg' },
        { id: 'gnd1', type: 'ground', x: 2, y: 8 }
      ],
      wires: [
        { from: [2, 3], to: [2, 1] },
        { from: [2, 1], to: [4, 1] },
        { from: [4, 1], to: [4, 7] },
        { from: [4, 2], to: [5, 2] },
        { from: [4, 7], to: [5, 7] },
        { from: [7, 2], to: [9, 2] },
        { from: [8, 2], to: [8, 3] },
        { from: [7, 7], to: [9, 7] },
        { from: [8, 5], to: [8, 7] },
        { from: [11, 2], to: [12, 2] },
        { from: [12, 2], to: [12, 8] },
        { from: [11, 7], to: [12, 7] },
        { from: [12, 8], to: [2, 8] },
        { from: [2, 8], to: [2, 5] }
      ]
    },
    empty: {
      title: 'แผงวงจรเปล่า',
      grid: { cols: 14, rows: 9 },
      components: [],
      wires: []
    }
  };

  const api = { solve, componentTerminals, unitScale, PRESET_CIRCUITS };
  host.StemCircuitMNA = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
