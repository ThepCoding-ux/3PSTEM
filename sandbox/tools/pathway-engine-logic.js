(function (host) {
  'use strict';

  const DEPTH_LEVELS = ['L1_BASIC', 'L2_HS', 'L3_OLYMPIAD', 'L4_UNI'];
  const DEPTH_LABELS = {
    L1_BASIC: 'L1 พื้นฐาน',
    L2_HS: 'L2 ม.ปลาย',
    L3_OLYMPIAD: 'L3 โอลิมปิก',
    L4_UNI: 'L4 มหาวิทยาลัย'
  };

  const SAMPLE_PATHWAY_TEMPLATE = {
    schema_version: 1,
    title: 'ตัวอย่างแผนผังกระบวนการ (Custom Pathway)',
    subtitle: 'แก้ไขโหนด เส้นเชื่อม ขั้นตอน และเหตุการณ์ What-If ได้ตามต้องการ',
    subject_label: 'วิทยาศาสตร์ทั่วไป',
    counters: [
      { id: 'score', label: 'ความคืบหน้า', unit: 'ขั้น' }
    ],
    nodes: [
      {
        id: 'input',
        label: 'สารตั้งต้น / Input',
        group: 'เริ่มต้น',
        x: 110,
        y: 160,
        depth: {
          L1_BASIC: 'อธิบายสิ่งนำเข้าขั้นพื้นฐาน',
          L2_HS: 'อธิบายเงื่อนไขและตัวแปรนำเข้าในระดับ ม.ปลาย',
          L3_OLYMPIAD: 'วิเคราะห์ข้อจำกัดและจลนพลศาสตร์ของตัวแปรนำเข้า',
          L4_UNI: 'คำอธิบายเชิงกลไกและสมการอ้างอิงระดับมหาวิทยาลัย'
        }
      },
      {
        id: 'process',
        label: 'กระบวนการหลัก',
        group: 'แปลงสภาพ',
        x: 360,
        y: 160,
        depth: {
          L1_BASIC: 'ขั้นตอนหลักที่เปลี่ยน input เป็น output',
          L2_HS: 'กลไกสำคัญและตัวเร่งปฏิกิริยาหรือกฎเกณฑ์ที่ใช้'
        }
      },
      {
        id: 'output',
        label: 'ผลลัพธ์ / Output',
        group: 'สิ้นสุด',
        x: 610,
        y: 160,
        depth: {
          L1_BASIC: 'ผลลัพธ์ที่ได้จากกระบวนการ',
          L2_HS: 'การประเมินผลและผลย้อนกลับ (Feedback)'
        }
      }
    ],
    edges: [
      { id: 'e1', from: 'input', to: 'process', kind: 'activate', label: 'กระตุ้น' },
      { id: 'e2', from: 'process', to: 'output', kind: 'normal', label: 'ส่งต่อ' }
    ],
    steps: [
      {
        title: 'ขั้นที่ 1: รับ Input',
        activeNodes: ['input'],
        activeEdges: [],
        counters: { score: 1 },
        depth: { L1_BASIC: 'เริ่มจากรับสิ่งนำเข้าเข้าสู่ระบบ' }
      },
      {
        title: 'ขั้นที่ 2: ประมวลผล',
        activeNodes: ['input', 'process'],
        activeEdges: ['e1'],
        counters: { score: 1 },
        depth: { L1_BASIC: 'ระบบเริ่มแปลง input เป็นสารมัธยันตร์' }
      },
      {
        title: 'ขั้นที่ 3: ได้ Output',
        activeNodes: ['process', 'output'],
        activeEdges: ['e2'],
        counters: { score: 1 },
        depth: { L1_BASIC: 'ได้ผลลัพธ์สุดท้ายครบสมบูรณ์' }
      }
    ],
    disruptions: [
      {
        id: 'block_process',
        label: 'จำลอง: กระบวนการหลักหยุดชะงัก',
        blockNodes: ['process'],
        blockEdges: ['e2'],
        affectedNodes: ['output'],
        counterOverrides: { score: 1 },
        depth: {
          L1_BASIC: 'เมื่อกระบวนการหลักหยุด ผลลัพธ์ปลายทางจะไม่เกิดขึ้น',
          L2_HS: 'เกิดภาวะคอขวดและสะสมสารตั้งต้นก่อนหน้าจุดขัดขวาง'
        }
      }
    ]
  };

  function validatePathwaySpec(raw) {
    const errors = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, errors: ['JSON ต้องเป็น Object'], spec: null };
    }
    if (!String(raw.title || '').trim()) {
      errors.push('ต้องระบุชื่อแผนผัง (title)');
    }
    if (!Array.isArray(raw.nodes) || raw.nodes.length === 0) {
      errors.push('ต้องมีโหนด (nodes) อย่างน้อย 1 โหนด');
    }
    const nodeIds = new Set();
    const nodes = [];
    if (Array.isArray(raw.nodes)) {
      raw.nodes.forEach((n, idx) => {
        if (!n || typeof n !== 'object') {
          errors.push(`nodes[${idx}] ต้องเป็น Object`);
          return;
        }
        const id = String(n.id || '').trim();
        const label = String(n.label || '').trim();
        if (!id) errors.push(`nodes[${idx}] ไม่มี id`);
        else if (nodeIds.has(id)) errors.push(`id ของโหนดซ้ำกัน: ${id}`);
        else nodeIds.add(id);
        if (!label) errors.push(`nodes[${idx}] ไม่มี label`);
        nodes.push({
          ...n,
          id,
          label,
          x: Number.isFinite(Number(n.x)) ? Number(n.x) : 120 + (idx % 4) * 190,
          y: Number.isFinite(Number(n.y)) ? Number(n.y) : 140 + Math.floor(idx / 4) * 130
        });
      });
    }

    const edges = [];
    const edgeIds = new Set();
    if (raw.edges !== undefined && !Array.isArray(raw.edges)) {
      errors.push('edges ต้องเป็น Array');
    } else if (Array.isArray(raw.edges)) {
      raw.edges.forEach((e, idx) => {
        if (!e || typeof e !== 'object') {
          errors.push(`edges[${idx}] ต้องเป็น Object`);
          return;
        }
        const id = String(e.id || `edge_${idx}`).trim();
        const from = String(e.from || '').trim();
        const to = String(e.to || '').trim();
        if (!nodeIds.has(from)) errors.push(`edges[${idx}].from ไม่พบโหนด: ${from}`);
        if (!nodeIds.has(to)) errors.push(`edges[${idx}].to ไม่พบโหนด: ${to}`);
        if (edgeIds.has(id)) errors.push(`id ของเส้นเชื่อมซ้ำกัน: ${id}`);
        edgeIds.add(id);
        edges.push({ ...e, id, from, to, kind: e.kind || 'normal' });
      });
    }

    const steps = [];
    if (raw.steps !== undefined && !Array.isArray(raw.steps)) {
      errors.push('steps ต้องเป็น Array');
    } else if (Array.isArray(raw.steps)) {
      raw.steps.forEach((st, idx) => {
        if (!st || typeof st !== 'object') {
          errors.push(`steps[${idx}] ต้องเป็น Object`);
          return;
        }
        for (const nid of st.activeNodes || []) {
          if (!nodeIds.has(nid)) errors.push(`steps[${idx}].activeNodes ไม่พบโหนด: ${nid}`);
        }
        for (const eid of st.activeEdges || []) {
          if (!edgeIds.has(eid)) errors.push(`steps[${idx}].activeEdges ไม่พบเส้นเชื่อม: ${eid}`);
        }
        steps.push(st);
      });
    }

    const disruptions = [];
    if (raw.disruptions !== undefined && !Array.isArray(raw.disruptions)) {
      errors.push('disruptions ต้องเป็น Array');
    } else if (Array.isArray(raw.disruptions)) {
      raw.disruptions.forEach((d, idx) => {
        if (!d || typeof d !== 'object') {
          errors.push(`disruptions[${idx}] ต้องเป็น Object`);
          return;
        }
        for (const nid of [...(d.blockNodes || []), ...(d.affectedNodes || [])]) {
          if (!nodeIds.has(nid)) errors.push(`disruptions[${idx}] อ้างถึงโหนดที่ไม่มีอยู่จริง: ${nid}`);
        }
        for (const eid of d.blockEdges || []) {
          if (!edgeIds.has(eid)) errors.push(`disruptions[${idx}] อ้างถึงเส้นเชื่อมที่ไม่มีอยู่จริง: ${eid}`);
        }
        disruptions.push({ ...d, id: String(d.id || `dis_${idx}`).trim() });
      });
    }

    if (errors.length) {
      return { ok: false, errors, spec: null };
    }
    return {
      ok: true,
      errors: [],
      spec: {
        schema_version: Number(raw.schema_version) || 1,
        title: String(raw.title).trim(),
        subtitle: String(raw.subtitle || '').trim(),
        subject_label: String(raw.subject_label || '').trim(),
        counters: Array.isArray(raw.counters) ? raw.counters : [],
        nodes,
        edges,
        steps,
        disruptions
      }
    };
  }

  function resolveDepthContent(depthMap, level) {
    if (typeof depthMap === 'string') return depthMap;
    if (!depthMap || typeof depthMap !== 'object') return '';
    if (depthMap[level]) return String(depthMap[level]);
    const targetIdx = DEPTH_LEVELS.indexOf(level);
    // Walk downward then upward for graceful fallback
    for (let i = targetIdx - 1; i >= 0; i--) {
      if (depthMap[DEPTH_LEVELS[i]]) return String(depthMap[DEPTH_LEVELS[i]]);
    }
    for (let i = targetIdx + 1; i < DEPTH_LEVELS.length; i++) {
      if (depthMap[DEPTH_LEVELS[i]]) return String(depthMap[DEPTH_LEVELS[i]]);
    }
    return '';
  }

  function createPathwayController(spec) {
    const validated = validatePathwaySpec(spec);
    if (!validated.ok) {
      throw new Error(validated.errors.join(' | '));
    }
    const clean = validated.spec;
    const nodeMap = new Map(clean.nodes.map(n => [n.id, n]));
    const edgeMap = new Map(clean.edges.map(e => [e.id, e]));
    const disruptionMap = new Map(clean.disruptions.map(d => [d.id, d]));

    let depthLevel = 'L2_HS';
    let stepIndex = 0;
    let activeDisruptionId = null;
    let selectedNodeId = clean.nodes[0]?.id || null;
    const listeners = new Set();

    const computeCounters = () => {
      const totals = {};
      for (const c of clean.counters) totals[c.id] = 0;
      const limit = Math.min(stepIndex, clean.steps.length - 1);
      for (let i = 0; i <= limit; i++) {
        const delta = clean.steps[i]?.counters || {};
        for (const [k, v] of Object.entries(delta)) {
          if (Number.isFinite(Number(v))) {
            totals[k] = (totals[k] || 0) + Number(v);
          }
        }
      }
      if (activeDisruptionId) {
        const dis = disruptionMap.get(activeDisruptionId);
        if (dis?.counterOverrides) {
          for (const [k, v] of Object.entries(dis.counterOverrides)) {
            if (Number.isFinite(Number(v))) totals[k] = Number(v);
          }
        }
      }
      return totals;
    };

    const getState = () => {
      const step = clean.steps[stepIndex] || null;
      const dis = activeDisruptionId ? disruptionMap.get(activeDisruptionId) : null;
      const activeNodes = new Set(step?.activeNodes || []);
      const activeEdges = new Set(step?.activeEdges || []);
      const blockedNodes = new Set(dis?.blockNodes || []);
      const affectedNodes = new Set(dis?.affectedNodes || []);
      const blockedEdges = new Set(dis?.blockEdges || []);

      const nodeStatus = {};
      for (const n of clean.nodes) {
        if (blockedNodes.has(n.id)) nodeStatus[n.id] = 'blocked';
        else if (affectedNodes.has(n.id)) nodeStatus[n.id] = 'affected';
        else if (activeNodes.has(n.id)) nodeStatus[n.id] = 'active';
        else nodeStatus[n.id] = 'normal';
      }
      const edgeStatus = {};
      for (const e of clean.edges) {
        if (blockedEdges.has(e.id)) edgeStatus[e.id] = 'blocked';
        else if (activeEdges.has(e.id)) edgeStatus[e.id] = 'active';
        else edgeStatus[e.id] = 'normal';
      }

      return {
        spec: clean,
        depthLevel,
        stepIndex,
        totalSteps: clean.steps.length,
        currentStep: step,
        stepText: step ? resolveDepthContent(step.depth || step.detail, depthLevel) : '',
        selectedNodeId,
        selectedNode: selectedNodeId ? nodeMap.get(selectedNodeId) || null : null,
        activeDisruptionId,
        disruption: dis,
        disruptionText: dis ? resolveDepthContent(dis.depth || dis.effect, depthLevel) : '',
        counters: computeCounters(),
        nodeStatus,
        edgeStatus
      };
    };

    const notify = () => {
      const st = getState();
      for (const fn of listeners) fn(st);
    };

    return {
      getState,
      getNodeText(id) {
        const n = nodeMap.get(id);
        return n ? resolveDepthContent(n.depth || n.detail, depthLevel) : '';
      },
      getEdge(id) {
        return edgeMap.get(id) || null;
      },
      setDepth(level) {
        if (DEPTH_LEVELS.includes(level)) {
          depthLevel = level;
          notify();
        }
      },
      selectNode(id) {
        if (nodeMap.has(id)) {
          selectedNodeId = id;
          notify();
        }
      },
      goTo(idx) {
        if (!clean.steps.length) return;
        stepIndex = Math.max(0, Math.min(clean.steps.length - 1, Math.round(Number(idx) || 0)));
        notify();
      },
      next() {
        if (!clean.steps.length) return;
        stepIndex = (stepIndex + 1) % clean.steps.length;
        notify();
      },
      prev() {
        if (!clean.steps.length) return;
        stepIndex = (stepIndex - 1 + clean.steps.length) % clean.steps.length;
        notify();
      },
      reset() {
        stepIndex = 0;
        activeDisruptionId = null;
        notify();
      },
      setDisruption(id) {
        activeDisruptionId = id && disruptionMap.has(id) ? id : null;
        notify();
      },
      onChange(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      }
    };
  }

  const api = {
    DEPTH_LEVELS,
    DEPTH_LABELS,
    SAMPLE_PATHWAY_TEMPLATE,
    validatePathwaySpec,
    resolveDepthContent,
    createPathwayController
  };
  host.StemPathwayEngineLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
