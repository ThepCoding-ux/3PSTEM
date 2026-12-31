(function (host) {
  const COLORS = {
    math: '#38bdf8',
    physics: '#2dd4bf',
    chemistry: '#e5a84b',
    biology: '#4cc38a'
  };

  const CORE_STEM_ORDER = ['math', 'physics', 'chemistry', 'biology'];
  const CORE_STEM_IDS = new Set(CORE_STEM_ORDER);

  const DATASET_SLUG_MAP = {
    cn_k12: 'คลังคณิตศาสตร์ K-12',
    olympiads: 'คลังโอลิมปิก',
    amc_aime: 'AMC / AIME',
    aops_forum: 'AoPS Forum',
    omni_math: 'Omni-MATH',
    numina_math: 'NuminaMath',
    math_arena: 'MathArena',
    putnam: 'Putnam'
  };

  const PRESERVED_ACRONYMS = new Set([
    'POSN', 'PAT', 'TGAT', 'TPAT', 'AMC', 'AIME', 'IMO', 'IPHO', 'ICHO', 'IBO',
    'IJSO', 'TBO', 'TMO', 'TPHO', 'TCHO', 'STEM', 'AP', 'IB', 'SAT', 'ACT',
    'MIT', 'AOPS', 'K12', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6'
  ]);

  const NON_STEM_PATTERN = /(สังคมศึกษา|เศรษฐศาสตร์|ประวัติศาสตร์|ภูมิศาสตร์|ภาษาอังกฤษ|ภาษาไทย|ภาษาจีน|ภาษาญี่ปุ่น|ภาษาเกาหลี|ภาษาฝรั่งเศส|หน้าที่พลเมือง|พระพุทธศาสนา|สุขศึกษา|พลศึกษา|ศิลปะ|ดนตรี|การงานอาชีพ|\b(history|economics|english|thai|social\s*studies|civic|geography|literature|language|arts|music|religion)\b)/i;

  const UUID_FULL_OR_PREFIX_RE = /(?<![0-9a-f])[0-9a-f]{8}-[0-9a-f]{4}(?:-[0-9a-f]{4})?(?:-[0-9a-f]{4})?(?:-[0-9a-f]{2,12})?(?![0-9a-f])/gi;
  const FILE_EXT_RE = /\.(?:pdf|md|docx?|csv|jsonl?)\b/gi;
  const SNAKE_ARTIFACT_RE = /\b[A-Za-z0-9]+(?:_[A-Za-z0-9]+){2,}\b/g;

  function foldDedupeKey(label) {
    return String(label || '')
      .toLowerCase()
      .replace(/[\s\-–—_·:,;|/()[\]{}.]+/g, '')
      .trim();
  }

  function humanizeSnakeArtifact(token) {
    const parts = token.split('_').filter(Boolean);
    if (parts.length < 3) return token;
    // Drop trailing numeric index or lone single-letter artifact tag (e.g. ..._T_1)
    while (parts.length > 2 && /^\d+$/.test(parts[parts.length - 1])) {
      parts.pop();
    }
    while (parts.length > 2 && /^[A-Za-z]$/.test(parts[parts.length - 1])) {
      parts.pop();
    }
    const cleaned = parts.map(raw => {
      const upper = raw.toUpperCase();
      if (PRESERVED_ACRONYMS.has(upper)) return upper;
      const partMatch = /^(PART|SET|BOOK|VOL|CH|EX)(\d+)$/i.exec(raw);
      if (partMatch) {
        const word = partMatch[1][0].toUpperCase() + partMatch[1].slice(1).toLowerCase();
        return `${word} ${partMatch[2]}`;
      }
      if (/^[A-Za-z]+$/.test(raw)) {
        return raw[0].toUpperCase() + raw.slice(1).toLowerCase();
      }
      return raw;
    });
    return cleaned.join(' ');
  }

  function cleanRawText(raw) {
    let text = String(raw ?? '').trim();
    if (!text) return '';

    const exactSlug = DATASET_SLUG_MAP[text.toLowerCase()];
    if (exactSlug) return exactSlug;

    // Replace known dataset slugs inside compound strings
    for (const [slug, label] of Object.entries(DATASET_SLUG_MAP)) {
      const re = new RegExp(`\\b${slug}\\b`, 'gi');
      text = text.replace(re, label);
    }

    // Strip full or truncated UUIDs
    text = text.replace(UUID_FULL_OR_PREFIX_RE, ' ');
    // Strip file extensions (.pdf, .md, etc.)
    text = text.replace(FILE_EXT_RE, ' ');
    // Strip Obsidian arrows
    text = text.replace(/\s*(?:->|-->|=>|→|⟶)\s*/g, ' ');
    // Strip hashtag tokens while preserving numeric question refs (e.g. ข้อ #12)
    text = text.replace(/(^|\s)#(?!\d+\b)[a-zA-Z0-9_\u0E00-\u0E7F-]+/g, '$1');
    // Normalize snake_case artifact codes (e.g. POSN_PART3_M6_KORAKOCH_T_1)
    text = text.replace(SNAKE_ARTIFACT_RE, match => {
      const slugHit = DATASET_SLUG_MAP[match.toLowerCase()];
      return slugHit || humanizeSnakeArtifact(match);
    });
    // Replace remaining stray underscores with spaces
    text = text.replace(/_/g, ' ');
    // Collapse whitespace and trim stray edge punctuation
    text = text
      .replace(/\s+/g, ' ')
      .replace(/^[\s\-–—·:,;|/]+|[\s\-–—·:,;|/]+$/g, '')
      .trim();

    return text;
  }

  function isNonStemText(rawText) {
    return NON_STEM_PATTERN.test(String(rawText || ''));
  }

  /**
   * Pure client-side sanitizer guard for graph nodes.
   * Returns a sanitized clone, or null if the node must be dropped.
   */
  function sanitizeGraphNode(node, scope = 'stem') {
    if (!node || typeof node !== 'object') return null;
    const normalizedScope = scope === 'all' ? 'all' : 'stem';
    const kind = String(node.kind || '').toLowerCase();
    const subjId = String(
      node.subject_id ?? node.subjectId ?? node.canonical_subject ?? (kind === 'subject' ? node.id : '') ?? ''
    ).trim().toLowerCase();

    if (normalizedScope === 'stem') {
      if (kind === 'subject' && !CORE_STEM_IDS.has(subjId)) return null;
      if (node.is_core_stem === false) return null;
      if (subjId && !CORE_STEM_IDS.has(subjId)) return null;
    }

    const rawLabel = node.display_title || node.name_th || node.label || node.title || node.contest_name || '';
    const rawOriginal = node.title || node.contest_name || node.name_th || node.label || '';
    const cleaned = cleanRawText(rawLabel) || cleanRawText(rawOriginal);

    // Drop unlabeled / UUID-only / artifact-only nodes
    if (!cleaned) return null;

    // Check raw subject/label strings for non-STEM terms when scope === 'stem'
    if (normalizedScope === 'stem') {
      const checkSubject = String(node.subject || node.sublabel || '');
      if (isNonStemText(cleaned) || isNonStemText(rawOriginal) || isNonStemText(checkSubject)) {
        return null;
      }
    }

    const dedupeKey = foldDedupeKey(cleaned);
    if (!dedupeKey) return null;

    return {
      ...node,
      label: cleaned,
      display_title: cleaned,
      name_th: node.name_th != null ? cleaned : node.name_th,
      dedupeKey
    };
  }

  /**
   * Pure deterministic collision-free label placement solver.
   * Checks right, below, above, left and vertical nudge offsets (±14, ±28, ±42 px).
   * Guarantees zero overlapping bounding boxes among returned labels.
   */
  function placeLabelsCollisionFree(candidates, options = {}) {
    const width = Math.max(120, Number(options.width) || 800);
    const height = Math.max(120, Number(options.height) || 500);
    const pad = Number.isFinite(options.pad) ? Number(options.pad) : 6;
    const minLeft = Number.isFinite(options.minLeft) ? Number(options.minLeft) : 10;
    const minRight = Number.isFinite(options.minRight) ? Number(options.minRight) : 10;
    const minTop = Number.isFinite(options.minTop) ? Number(options.minTop) : 60;
    const minBottom = Number.isFinite(options.minBottom) ? Number(options.minBottom) : 10;

    if (!Array.isArray(candidates) || !candidates.length) return [];

    const ordered = candidates
      .map((c, idx) => ({ c, idx, prio: Number(c?.priority ?? 0) }))
      .sort((a, b) => (b.prio - a.prio) || (a.idx - b.idx));

    const placed = [];
    const maxXLimit = Math.max(minLeft, width - minRight);
    const maxYLimit = Math.max(minTop, height - minBottom);

    const clampBox = (x, y, w, h) => ({
      x: Math.max(minLeft, Math.min(maxXLimit - w, x)),
      y: Math.max(minTop, Math.min(maxYLimit - h, y)),
      w,
      h
    });

    const overlapsAny = box => placed.some(b =>
      box.x < b.x + b.w + pad &&
      box.x + box.w + pad > b.x &&
      box.y < b.y + b.h + pad &&
      box.y + box.h + pad > b.y
    );

    const nudges = [14, -14, 28, -28, 42, -42];

    for (const { c } of ordered) {
      if (!c) continue;
      const w = Math.max(8, Number(c.w) || 48);
      const h = Math.max(8, Number(c.h) || 18);
      const ax = Number(c.anchorX) || 0;
      const ay = Number(c.anchorY) || 0;
      const align = c.align || 'center';
      const baseX = align === 'left' ? ax : (align === 'right' ? ax - w : ax - w / 2);
      const baseY = Number.isFinite(c.baseY) ? c.baseY : ay;

      const rightX = Math.max(ax + 14, baseX + w + pad + 4);
      const leftX = Math.min(ax - w - 14, baseX - w - pad - 4);
      const slots = [
        [baseX, baseY],
        // Right, below, above, left (clearing center box cleanly)
        [rightX, baseY],
        [baseX, ay + h + pad + 4],
        [baseX, ay - h - pad - 4],
        [leftX, baseY]
      ];

      for (const dy of nudges) {
        slots.push([baseX, baseY + dy]);
        slots.push([rightX, baseY + dy]);
        slots.push([leftX, baseY + dy]);
        slots.push([baseX, ay + h + pad + 4 + dy]);
        slots.push([baseX, ay - h - pad - 4 + dy]);
      }

      let chosen = null;
      for (const [sx, sy] of slots) {
        const box = clampBox(sx, sy, w, h);
        if (box.w <= maxXLimit - minLeft + 0.5 && box.h <= maxYLimit - minTop + 0.5 && !overlapsAny(box)) {
          chosen = box;
          break;
        }
      }

      // Deterministic nearest non-overlapping vertical fallback for required primary labels
      if (!chosen && c.required && w <= maxXLimit - minLeft + 0.5 && h <= maxYLimit - minTop + 0.5) {
        const xLanes = [baseX, rightX, leftX, minLeft, maxXLimit - w];
        const stepY = Math.max(6, Math.round(h / 2));
        const maxSteps = Math.ceil((maxYLimit - minTop) / stepY) + 1;
        outer: for (let s = 1; s <= maxSteps; s++) {
          for (const dir of [1, -1]) {
            const ty = baseY + dir * s * stepY;
            if (ty < minTop || ty + h > maxYLimit) continue;
            for (const tx of xLanes) {
              const box = clampBox(tx, ty, w, h);
              if (!overlapsAny(box)) {
                chosen = box;
                break outer;
              }
            }
          }
        }
      }

      if (chosen) {
        placed.push({ ...c, x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h });
      }
    }

    return placed;
  }

  function sanitizeGraphData(raw, scope = 'stem') {
    const normalizedScope = scope === 'all' ? 'all' : 'stem';
    const rawSubjects = Array.isArray(raw?.subjects) ? raw.subjects : [];
    const seenChapterKeys = new Set();
    const seenIds = new Set();
    const subjects = [];

    for (const s of rawSubjects) {
      const safeSub = sanitizeGraphNode({ ...s, kind: 'subject' }, normalizedScope);
      if (!safeSub || safeSub.id == null || seenIds.has(String(safeSub.id))) continue;
      seenIds.add(String(safeSub.id));

      const seenSubChapKeys = new Set();
      const chapters = [];
      for (const ch of (Array.isArray(s.chapters) ? s.chapters : [])) {
        const safeCh = sanitizeGraphNode({ ...ch, kind: 'chapter', subject_id: safeSub.id }, normalizedScope);
        if (!safeCh || safeCh.id == null || seenIds.has(String(safeCh.id))) continue;
        seenIds.add(String(safeCh.id));
        if (seenSubChapKeys.has(safeCh.dedupeKey)) {
          continue;
        }
        seenSubChapKeys.add(safeCh.dedupeKey);
        seenChapterKeys.add(safeCh.dedupeKey);

        const subtopics = [];
        const seenTopicKeys = new Set();
        for (const tp of (Array.isArray(ch.subtopics) ? ch.subtopics : [])) {
          const safeTp = sanitizeGraphNode({ ...tp, kind: 'subtopic', subject_id: safeSub.id, chapter_id: safeCh.id }, normalizedScope);
          if (!safeTp || safeTp.id == null || seenIds.has(String(safeTp.id)) || seenTopicKeys.has(safeTp.dedupeKey)) continue;
          seenIds.add(String(safeTp.id));
          seenTopicKeys.add(safeTp.dedupeKey);
          subtopics.push(safeTp);
        }

        chapters.push({
          ...safeCh,
          name_th: safeCh.label,
          questions: Number(safeCh.questions ?? safeCh.curated_questions ?? 0),
          ready_labs: Number(safeCh.total_labs ?? safeCh.ready_labs ?? safeCh.diagrams ?? 0),
          bkt_mastery_pct: safeCh.bkt_mastery_pct == null ? null : Number(safeCh.bkt_mastery_pct),
          subtopics
        });
      }

      chapters.sort((a, b) => String(a.id).localeCompare(String(b.id)));
      subjects.push({
        ...safeSub,
        name_th: safeSub.label,
        color: /^#[0-9a-f]{3,8}$/i.test(safeSub.color || '') ? safeSub.color : (COLORS[safeSub.id] || '#2dd4bf'),
        questions: Number(safeSub.questions ?? safeSub.curated_questions ?? chapters.reduce((n, c) => n + c.questions, 0)),
        ready_labs: Number(safeSub.total_labs ?? safeSub.ready_labs ?? chapters.reduce((n, c) => n + c.ready_labs, 0)),
        bkt_mastery_pct: safeSub.bkt_mastery_pct == null ? null : Number(safeSub.bkt_mastery_pct),
        chapters
      });
    }

    // Deterministic subject ordering: core STEM first in canonical order
    subjects.sort((a, b) => {
      const ia = CORE_STEM_ORDER.indexOf(String(a.id).toLowerCase());
      const ib = CORE_STEM_ORDER.indexOf(String(b.id).toLowerCase());
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return String(a.id).localeCompare(String(b.id));
    });

    const seenPackKeys = new Set(seenChapterKeys);
    const collections = [];
    for (const col of (Array.isArray(raw?.collections) ? raw.collections : [])) {
      const safeCol = sanitizeGraphNode({ ...col, kind: 'collection' }, normalizedScope);
      if (!safeCol) continue;
      if (safeCol.id == null && safeCol.collection_id == null) continue;
      const packId = 'col:' + String(safeCol.collection_id ?? safeCol.id).replace(/^col:/, '');
      if (seenIds.has(packId) || seenPackKeys.has(safeCol.dedupeKey)) continue;
      seenIds.add(packId);
      seenPackKeys.add(safeCol.dedupeKey);
      collections.push({
        ...safeCol,
        title: safeCol.label,
        total: Number(safeCol.question_count ?? safeCol.total ?? 0)
      });
    }

    const contests = [];
    for (const ct of (Array.isArray(raw?.contests) ? raw.contests : [])) {
      const safeCt = sanitizeGraphNode({ ...ct, kind: 'contest' }, normalizedScope);
      if (!safeCt) continue;
      const contestId = String(safeCt.id || 'contest:' + safeCt.label);
      if (seenIds.has(contestId) || seenPackKeys.has(safeCt.dedupeKey)) continue;
      seenIds.add(contestId);
      seenPackKeys.add(safeCt.dedupeKey);
      contests.push({
        ...safeCt,
        contest_name: safeCt.label,
        total: Number(safeCt.total ?? 0)
      });
    }

    const synapses = [];
    for (const syn of (Array.isArray(raw?.synapses) ? raw.synapses : [])) {
      if (!syn?.source_node || !syn?.target_node) continue;
      synapses.push({
        ...syn,
        label: cleanRawText(syn.label || 'เชื่อมโยง') || 'เชื่อมโยง'
      });
    }

    return {
      ...raw,
      subjects,
      collections,
      contests,
      synapses,
      obsidian_notes: (Array.isArray(raw?.obsidian_notes) ? raw.obsidian_notes : []).filter(Boolean).map(n => ({ ...n, title: cleanRawText(n.title) || 'โน้ต Obsidian' })),
      reference_links: (Array.isArray(raw?.reference_links) ? raw.reference_links : []).filter(Boolean).map(n => ({ ...n, title: cleanRawText(n.title) || 'ลิงก์อ้างอิง' })),
      updated_at: raw?.updated_at || null
    };
  }


  const icon = (name, size = 15) => (host.StemIcons ? host.StemIcons.svg(name, size) : '');
  const esc = s => (host.StemMath ? host.StemMath.escape(s) : String(s ?? ''));
  const isOneClick = () => document.documentElement.dataset.theme === 'oneclick';
  const isCream = () => document.documentElement.dataset.theme === 'cream' || isOneClick();
  const isReducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const SAFE_URL_PROTOCOLS = new Set(['https:', 'http:', 'obsidian:']);
  function isSafeExternalUrl(raw) {
    if (!raw || typeof raw !== 'string') return false;
    try {
      const parsed = new URL(raw, window.location?.origin || 'https://stem.tpwork.site');
      return SAFE_URL_PROTOCOLS.has(parsed.protocol);
    } catch {
      return false;
    }
  }

  function mount(container, {
    api, requestOptions, message, taxonomy, dashboard, activeTarget, defaultMode = 'planetary',
    onSelectChapter, onSelectCollection, onOpenTab, onOpenCopilot, onOpenCandidates,
    onTaxonomyUpdate, onStartPractice
  }) {
    let viewMode = ['planetary', 'neural', 'obsidian'].includes(defaultMode) ? defaultMode : 'planetary';
    let showSubtopics = false;
    let showContests = true;
    let populatedOnly = true;
    let neuralPulse = true;
    let subjectFilter = '';
    let searchQuery = '';
    let selectedNodeId = activeTarget?.subtopic_id || activeTarget?.chapter_id || activeTarget?.subject_id || null;
    let hoveredNode = null;
    let cam = { x: 0, y: 0, scale: 1, targetX: 0, targetY: 0, targetScale: 1 };
    let tickTime = 0;
    let lastSyncedAt = null;
    let syncNote = '';

    let graphData = sanitizeGraphData(buildGraphFromFallback(taxonomy, dashboard));
    let model = computeLayout(graphData);

    function buildGraphFromFallback(tax, dash) {
      const dashSub = new Map((dash?.subjects || []).map(s => [s.id, s]));
      const dashCh = new Map();
      for (const s of (dash?.subjects || [])) {
        for (const c of (Array.isArray(s.chapters) ? s.chapters : [])) dashCh.set(c.id, c);
      }
      const subjects = (tax?.subjects || []).map(s => {
        const ds = dashSub.get(s.id) || {};
        return {
          id: s.id,
          name_th: s.name_th,
          name_en: s.name_en,
          color: s.color || COLORS[s.id] || '#2dd4bf',
          questions: ds.questions ?? s.question_count ?? 0,
          solved: 0,
          freehand: 0,
          diagrams: s.diagram_count || 0,
          errors: ds.errors || 0,
          notes: ds.notes ?? null,
          uncategorized: ds.uncategorized || 0,
          chapters: (Array.isArray(s.chapters) ? s.chapters : []).map(c => {
            const dc = dashCh.get(c.id) || {};
            return {
              id: c.id,
              subject_id: s.id,
              name_th: c.name_th,
              name_en: c.name_en,
              questions: dc.questions ?? c.question_count ?? 0,
              solved: 0,
              freehand: 0,
              diagrams: c.diagram_count || 0,
              errors: dc.errors || 0,
              notes: dc.notes ?? null,
              subtopics: (c.subtopics || []).map(t => ({
                id: t.id,
                chapter_id: c.id,
                subject_id: s.id,
                name_th: t.name_th,
                questions: t.question_count || 0
              }))
            };
          })
        };
      });
      return { subjects, contests: tax?.contests || [], collections: tax?.collections || [], synapses: [] };
    }

    function computeLayout(data) {
      const bktByChapter = data.bkt_by_chapter || {};
      const bktBySubject = data.bkt_by_subject || {};
      const rawSubjectsAll = data.subjects || [];
      const rawSubjects = subjectFilter
        ? rawSubjectsAll.filter(s => s.id === subjectFilter)
        : rawSubjectsAll;
      const hasAnyPopulated = rawSubjects.some(s =>
        (s.questions || 0) > 0 || (s.notes || 0) > 0 || (s.diagrams || 0) > 0 ||
        (Array.isArray(s.chapters) ? s.chapters : []).some(c => (c.questions || 0) > 0 || (c.notes || 0) > 0 || (c.diagrams || 0) > 0 || (c.errors || 0) > 0)
      );
      const useFiltered = populatedOnly && hasAnyPopulated;
      const subjects = rawSubjects
        .map(s => {
          const keptCh = useFiltered
            ? (Array.isArray(s.chapters) ? s.chapters : []).filter(c => (c.questions || 0) > 0 || (c.notes || 0) > 0 || (c.diagrams || 0) > 0 || (c.errors || 0) > 0 || c.id === selectedNodeId)
            : (Array.isArray(s.chapters) ? s.chapters : []);
          return { ...s, chapters: keptCh };
        })
        .filter(s => !useFiltered || s.chapters.length > 0 || (s.questions || 0) > 0 || s.id === selectedNodeId);

      const contests = data.contests || [];
      const collections = data.collections || [];
      const nodes = [];
      const edges = [];
      const nodeMap = new Map();

      const addNode = n => {
        if (n.vx == null) n.vx = 0;
        if (n.vy == null) n.vy = 0;
        if (nodeMap.has(n.id)) return nodeMap.get(n.id);
        nodeMap.set(n.id, n);
        nodes.push(n);
        return n;
      };

      const flatChapters = [];
      const flatTopics = [];

      // Planetary positions (preserving dist = 230 spacing invariant)
      subjects.forEach((subj, sIdx) => {
        const angle = (sIdx / Math.max(1, subjects.length)) * Math.PI * 2 - Math.PI / 4;
        const dist = 230;
        const sx = Math.cos(angle) * dist;
        const sy = Math.sin(angle) * dist;
        const sColor = subj.color || COLORS[subj.id] || '#2dd4bf';
        addNode({
          kind: 'subject',
          id: subj.id,
          label: subj.name_th,
          color: sColor,
          questions: Number(subj.questions || 0),
          solved: Number(subj.solved || 0),
          freehand: Number(subj.freehand || 0),
          diagrams: Number(subj.total_labs ?? subj.ready_labs ?? subj.diagrams ?? 0),
          total_labs: Number(subj.total_labs ?? subj.ready_labs ?? subj.diagrams ?? 0),
          errors: Number(subj.errors || 0),
          notes: subj.notes ?? null,
          uncategorized: Number(subj.uncategorized || 0),
          chapterCount: (subj.chapters || []).length,
          bkt_mastery: Number(bktBySubject[subj.id]?.p_know ?? subj.bkt_mastery ?? 0),
          px: sx, py: sy, nx: 0, ny: 0, ox: sx, oy: sy,
          r: 22,
          chapters: subj.chapters || []
        });
        edges.push({ from: 'core', to: subj.id, color: sColor, kind: 'orbital' });

        const chList = subj.chapters || [];
        chList.forEach((ch, cIdx) => {
          const spread = Math.max(0.28, Math.min(0.45, 2.0 / Math.max(1, chList.length)));
          const cAngle = angle + ((cIdx - (chList.length - 1) / 2) * spread);
          const cDist = 114 + (cIdx % 2) * 46;
          const cx = sx + Math.cos(cAngle) * cDist;
          const cy = sy + Math.sin(cAngle) * cDist;
          const bktInfo = bktByChapter[ch.id] || null;
          const cNode = addNode({
            kind: 'chapter',
            id: ch.id,
            subjectId: subj.id,
            sublabel: subj.name_th,
            label: ch.name_th,
            color: sColor,
            questions: Number(ch.questions || 0),
            solved: Number(ch.solved || 0),
            freehand: Number(ch.freehand || 0),
            diagrams: Number(ch.total_labs ?? ch.ready_labs ?? ch.diagrams ?? 0),
            total_labs: Number(ch.total_labs ?? ch.ready_labs ?? ch.diagrams ?? 0),
            lab_queued: Number(ch.lab_queued || 0),
            errors: Number(ch.errors || 0),
            notes: ch.notes ?? null,
            bkt_mastery: bktInfo ? Number(bktInfo.p_know || 0) : Number(ch.bkt_mastery || 0),
            bkt_attempts: bktInfo ? Number(bktInfo.attempts || 0) : 0,
            px: cx, py: cy, nx: 0, ny: 0, ox: cx * 1.06, oy: cy * 1.06,
            r: 10 + Math.min(7, Math.floor(Math.log10(Math.max(1, Number(ch.questions || 0) + 1)) * 2.3)),
            subtopics: ch.subtopics || []
          });
          flatChapters.push(cNode);
          edges.push({ from: subj.id, to: ch.id, color: sColor, kind: 'branch' });

          if (showSubtopics) {
            const subs = useFiltered
              ? (Array.isArray(ch.subtopics) ? ch.subtopics : []).filter(tp => (tp.questions || 0) > 0 || tp.id === selectedNodeId)
              : (Array.isArray(ch.subtopics) ? ch.subtopics : []);
            subs.forEach((tp, tIdx) => {
              const tAngle = cAngle + ((tIdx - (subs.length - 1) / 2) * 0.42);
              const tDist = 54 + (tIdx % 2) * 18;
              const tx = cx + Math.cos(tAngle) * tDist;
              const ty = cy + Math.sin(tAngle) * tDist;
              const tNode = addNode({
                kind: 'subtopic',
                id: tp.id,
                subjectId: subj.id,
                chapterId: ch.id,
                sublabel: `${subj.name_th} · ${ch.name_th}`,
                label: tp.name_th,
                color: sColor,
                questions: Number(tp.questions || 0),
                px: tx, py: ty, nx: 0, ny: 0, ox: tx, oy: ty,
                r: 7 + Math.min(4, Math.floor((tp.questions || 0) / 50))
              });
              flatTopics.push(tNode);
              edges.push({ from: ch.id, to: tp.id, color: sColor, kind: 'subtopic' });
            });
          }
        });
      });

      const collectionNodes = [];
      const contestNodes = [];
      if (showContests) {
        const ringPacks = [
          ...collections.slice(0, 14).map(col => {
            const rawColId = String(col.collection_id ?? String(col.id ?? '').replace(/^col:/, ''));
            return {
              kind: 'collection',
              id: 'col:' + rawColId,
              collectionId: rawColId,
              subjectId: col.subject_id || '',
              chapterId: col.chapter_id || '',
              label: col.title,
              sublabel: 'ชุดข้อสอบ 3PMock จริง',
              questions: Number(col.question_count ?? col.total ?? 0),
              avg_diff: col.avg_diff || null
            };
          }),
          ...contests.slice(0, 12).map(ct => ({
            kind: 'contest',
            id: ct.id || ('contest:' + ct.contest_name),
            contest_name: ct.contest_name,
            subjectId: ct.subject_id || '',
            chapterId: ct.chapter_id || '',
            label: ct.contest_name,
            sublabel: 'สนามสอบ / แหล่งข้อสอบ',
            questions: Number(ct.total || 0),
            avg_diff: ct.avg_diff || null
          }))
        ];
        if (ringPacks.length) {
          const ringR = showSubtopics ? 445 : 415;
          ringPacks.forEach((pk, k) => {
            const cAngle = (k / ringPacks.length) * Math.PI * 2 - Math.PI / 2;
            const x = Math.cos(cAngle) * ringR;
            const y = Math.sin(cAngle) * ringR;
            const parentCh = pk.chapterId ? nodeMap.get(pk.chapterId) : null;
            const parentSubj = !parentCh && pk.subjectId ? nodeMap.get(pk.subjectId) : null;
            const color = parentCh ? parentCh.color : (parentSubj ? parentSubj.color : (pk.kind === 'collection' ? '#f59e0b' : (COLORS[pk.subjectId] || '#a78bfa')));
            const rNode = addNode({
              ...pk,
              sublabel: parentCh ? `${pk.sublabel} · ${parentCh.label}` : pk.sublabel,
              color,
              px: x, py: y, nx: 0, ny: 0, ox: x, oy: y,
              r: 9 + Math.min(6, Math.floor(Math.log10(Math.max(1, pk.questions + 1)) * 2.1))
            });
            if (pk.kind === 'collection') collectionNodes.push(rNode);
            else contestNodes.push(rNode);
            if (parentCh) edges.push({ from: parentCh.id, to: rNode.id, color, kind: pk.kind });
            else if (parentSubj) edges.push({ from: parentSubj.id, to: rNode.id, color, kind: pk.kind });
            else edges.push({ from: 'core', to: rNode.id, color, kind: pk.kind });
          });
        }
      }

      // Cross-chapter synapses (live co-occurrence + user Obsidian links)
      const synapses = [];
      for (const syn of (data.synapses || [])) {
        if (nodeMap.has(syn.source_node) && nodeMap.has(syn.target_node)) {
          synapses.push(syn);
          edges.push({ from: syn.source_node, to: syn.target_node, color: syn.custom ? '#e5a84b' : '#2dd4bf', kind: 'synapse', label: syn.label, custom: syn.custom, derived: syn.derived });
        }
      }

      // Compute wide, uncrowded 4-column Neural Network coordinates (subject column gets generous vertical spacing)
      const colSubjects = subjects.map(s => nodeMap.get(s.id)).filter(Boolean);
      const externalPacks = [...collectionNodes, ...contestNodes].slice(0, 16);
      const chapterStepY = flatChapters.length > 16 ? 48 : (flatChapters.length > 10 ? 58 : 78);
      const chapterSpanY = Math.max(360, (flatChapters.length - 1) * chapterStepY);
      const subjectStepY = Math.max(136, Math.min(200, Math.round(chapterSpanY / Math.max(1, colSubjects.length))));
      const cols = [
        { x: -500, list: colSubjects, isSubjects: true },
        { x: -170, list: flatChapters },
        { x: 170, list: showSubtopics ? flatTopics.slice(0, 20) : externalPacks },
        ...(showSubtopics && externalPacks.length ? [{ x: 500, list: externalPacks }] : [])
      ];
      cols.forEach(col => {
        const len = col.list.length;
        const stepY = col.isSubjects ? subjectStepY : (len > 16 ? 48 : (len > 10 ? 58 : 78));
        const startY = -((len - 1) * stepY) / 2;
        col.list.forEach((n, idx) => {
          n.nx = col.x;
          n.ny = startY + idx * stepY;
        });
      });

      // Resolve Planetary/Obsidian node positions with repulsion so sibling labels don't overlap
      const movable = nodes.filter(n => n.kind === 'chapter');
      for (let step = 0; step < 36; step++) {
        for (let i = 0; i < movable.length; i++) {
          for (let j = i + 1; j < movable.length; j++) {
            const a = movable[i], b = movable[j];
            const dx = b.px - a.px, dy = b.py - a.py;
            const d = Math.hypot(dx, dy) || 1;
            const minD = 76;
            if (d < minD) {
              const push = ((minD - d) / d) * 0.35;
              a.px -= dx * push; a.py -= dy * push;
              b.px += dx * push; b.py += dy * push;
              a.ox = a.px; a.oy = a.py;
              b.ox = b.px; b.oy = b.py;
            }
          }
        }
      }

      return { nodes, nodeMap, edges, synapses, subjectNodes: colSubjects, flatChapters, collectionNodes, contestNodes };
    }

    const wrap = document.createElement('div');
    wrap.className = 'galaxy-shell';

    const stage = document.createElement('div');
    stage.className = 'galaxy-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'galaxy-canvas';
    canvas.setAttribute('aria-label', 'แผนที่ความรู้');

    // Single clean top HUD bar (no duplicate corner HUD)
    const hud = document.createElement('div');
    hud.className = 'lab-hud-top galaxy-hud-bar';

    const modeGroup = document.createElement('div');
    modeGroup.className = 'galaxy-mode-group';
    const modeButtons = [];
    for (const [mId, mLbl] of [['planetary', 'Planetary'], ['neural', 'Neural Net'], ['obsidian', 'Obsidian Mesh']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn';
      b.textContent = mLbl;
      b.setAttribute('aria-pressed', String(viewMode === mId));
      b.addEventListener('click', () => {
        viewMode = mId;
        modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
        resetFit();
      });
      modeButtons.push(b);
      modeGroup.append(b);
    }

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'galaxy-search';
    searchInput.placeholder = 'ค้นหาโหนด...';
    searchInput.setAttribute('aria-label', 'ค้นหาวิชา บท หรือสนามสอบในแผนที่');
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value.trim().toLowerCase();
      scheduleRender();
      if (searchQuery) {
        const hit = model.nodes.find(n => (n.label || '').toLowerCase().includes(searchQuery));
        if (hit) focusNode(hit, false);
      }
    });

    const hudActions = document.createElement('div');
    hudActions.className = 'lab-hud-actions';
    const mkHudBtn = (ico, txt, pressed, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-quiet';
      if (pressed !== null) b.setAttribute('aria-pressed', String(pressed));
      b.innerHTML = `${ico ? icon(ico, 14) : ''}<span>${esc(txt)}</span>`;
      b.addEventListener('click', onClick);
      return b;
    };

    const popToggleBtn = mkHudBtn('', 'เฉพาะที่มีข้อมูล', populatedOnly, () => {
      populatedOnly = !populatedOnly;
      popToggleBtn.setAttribute('aria-pressed', String(populatedOnly));
      model = computeLayout(graphData);
      paintQuickStrip();
      renderInspector();
      resetFit();
    });
    const subToggleBtn = mkHudBtn('', 'หัวข้อย่อย', showSubtopics, () => {
      showSubtopics = !showSubtopics;
      subToggleBtn.setAttribute('aria-pressed', String(showSubtopics));
      model = computeLayout(graphData);
      resetFit();
    });
    const contestToggleBtn = mkHudBtn('', 'สนามสอบ', showContests, () => {
      showContests = !showContests;
      contestToggleBtn.setAttribute('aria-pressed', String(showContests));
      model = computeLayout(graphData);
      resetFit();
    });
    const pulseToggleBtn = mkHudBtn('', 'Neural Pulse', neuralPulse, () => {
      neuralPulse = !neuralPulse;
      pulseToggleBtn.setAttribute('aria-pressed', String(neuralPulse));
      scheduleRender();
    });
    const syncBtn = mkHudBtn('', 'ซิงก์สด', null, () => refreshLiveGraph(true));
    const zoomInBtn = mkHudBtn('plus', 'ขยาย', null, () => { cam.targetScale = Math.min(2.6, cam.targetScale * 1.25); scheduleRender(); });
    const fitAllBtn = mkHudBtn('rotateCcw', 'Fit All', null, () => resetFit());

    hudActions.append(pulseToggleBtn, popToggleBtn, subToggleBtn, contestToggleBtn, syncBtn, zoomInBtn, fitAllBtn);
    hud.append(modeGroup, searchInput, hudActions);

    const tooltip = document.createElement('div');
    tooltip.className = 'galaxy-tooltip';
    tooltip.hidden = true;
    stage.append(canvas, hud, tooltip);

    const inspector = document.createElement('aside');
    inspector.className = 'galaxy-inspector';

    const navStrip = document.createElement('div');
    navStrip.className = 'galaxy-quick-strip';
    function paintQuickStrip() {
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'chip-btn';
      allBtn.textContent = 'ทุกวิชา';
      allBtn.setAttribute('aria-pressed', String(subjectFilter === ''));
      allBtn.addEventListener('click', () => {
        subjectFilter = '';
        model = computeLayout(graphData);
        paintQuickStrip();
        resetFit();
      });
      const subjList = graphData?.subjects || [];
      const btns = subjList.map(s => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn';
        btn.setAttribute('aria-pressed', String(subjectFilter === s.id));
        const dot = document.createElement('span');
        dot.className = 'dot-inline';
        dot.style.background = s.color || COLORS[s.id] || '#2dd4bf';
        const lbl = document.createElement('span');
        lbl.textContent = s.name_th || s.id;
        btn.append(dot, lbl);
        btn.addEventListener('click', () => {
          subjectFilter = subjectFilter === s.id ? '' : s.id;
          model = computeLayout(graphData);
          paintQuickStrip();
          const targetNode = model.nodeMap.get(s.id);
          if (subjectFilter && targetNode) focusNode(targetNode);
          else resetFit();
        });
        return btn;
      });
      navStrip.replaceChildren(allBtn, ...btns);
    }
    paintQuickStrip();

    wrap.append(stage, inspector);
    const outer = document.createElement('div');
    outer.className = 'galaxy-container';
    const heading = document.createElement('h2');
    heading.className = 'galaxy-title';
    heading.textContent = 'แผนที่ความรู้';
    outer.append(heading, wrap, navStrip);
    container.replaceChildren(outer);

    function nodeXY(n) {
      if (viewMode === 'neural') return [n.nx || 0, n.ny || 0];
      if (viewMode === 'obsidian') return [n.ox ?? n.px ?? 0, n.oy ?? n.py ?? 0];
      return [n.px || 0, n.py || 0];
    }

    function computeBounds() {
      let maxR = 255;
      for (const n of model.nodes) {
        const [x, y] = nodeXY(n);
        maxR = Math.max(maxR, Math.abs(x) + 60, Math.abs(y) + 52);
      }
      return maxR;
    }

    const autoFitScale = (w, h) => {
      const extent = computeBounds();
      return Math.min(1.15, Math.max(0.28, (Math.min(w, h) * 0.44) / extent));
    };

    let fitDone = false;
    function resetFit() {
      const rect = stage.getBoundingClientRect();
      const s = autoFitScale(Math.max(300, rect.width || 640), Math.max(340, rect.height || 460));
      selectedNodeId = null;
      cam.targetX = 0;
      cam.targetY = 0;
      cam.targetScale = s;
      renderInspector();
    }

    function focusNode(n, select = true) {
      if (!n) return;
      if (select) selectedNodeId = n.id;
      const [wx, wy] = nodeXY(n);
      cam.targetX = wx;
      cam.targetY = wy;
      cam.targetScale = n.kind === 'subject' ? 1.35 : 1.7;
      renderInspector();
    }

    function openAddTaxonomyModal(title, fields, onSubmit) {
      const dlg = document.createElement('dialog');
      dlg.className = 'hub-dialog';
      dlg.setAttribute('aria-label', title);
      const dHead = document.createElement('div');
      dHead.className = 'dialog-title';
      const h2 = document.createElement('h2'); h2.textContent = title;
      const closeB = document.createElement('button'); closeB.type = 'button'; closeB.textContent = 'ปิด';
      closeB.addEventListener('click', () => dlg.close());
      dHead.append(h2, closeB);

      const form = document.createElement('form');
      const inputs = {};
      for (const f of fields) {
        const lbl = document.createElement('label');
        lbl.textContent = f.label;
        let ctrl;
        if (f.type === 'select') {
          ctrl = document.createElement('select');
          for (const [val, txt] of (f.options || [])) ctrl.append(new Option(txt, val));
          if (f.value) ctrl.value = f.value;
        } else {
          ctrl = document.createElement('input');
          ctrl.type = f.type || 'text';
          ctrl.value = f.value || '';
          ctrl.required = Boolean(f.required);
          ctrl.placeholder = f.placeholder || '';
        }
        lbl.append(ctrl);
        form.append(lbl);
        inputs[f.name] = ctrl;
      }
      const errP = document.createElement('p'); errP.className = 'field-error'; errP.hidden = true;
      const subB = document.createElement('button'); subB.type = 'submit'; subB.className = 'primary'; subB.textContent = 'บันทึก';
      form.append(errP, subB);
      form.addEventListener('submit', async e => {
        e.preventDefault();
        subB.disabled = true;
        errP.hidden = true;
        try {
          const vals = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value.trim()]));
          await onSubmit(vals);
          dlg.close();
          await refreshLiveGraph();
        } catch (err) {
          errP.textContent = message ? message(err) : err.message;
          errP.hidden = false;
        } finally {
          subB.disabled = false;
        }
      });
      dlg.append(dHead, form);
      document.body.append(dlg);
      dlg.addEventListener('close', () => dlg.remove(), { once: true });
      dlg.showModal();
    }

    function openLinkModal(prefillSource = '') {
      const chOptions = model.flatChapters.map(c => [c.id, `${c.sublabel} · ${c.label}`]);
      if (chOptions.length < 2) return;
      openAddTaxonomyModal('เชื่อมโยงโหนดความรู้ (Obsidian Link)', [
        { name: 'source_node', label: 'บทต้นทาง', type: 'select', options: chOptions, value: prefillSource || chOptions[0][0] },
        { name: 'target_node', label: 'บทปลายทาง', type: 'select', options: chOptions, value: chOptions.find(o => o[0] !== prefillSource)?.[0] || chOptions[1][0] },
        { name: 'label', label: 'ความสัมพันธ์ (เช่น ใช้สูตรร่วมกัน)', placeholder: 'เช่น อินทิกรัลพื้นที่ใต้กราฟ', required: false }
      ], async vals => {
        await api('/hub/graph/links', requestOptions('POST', vals));
      });
    }

    function renderInspector() {
      scheduleRender();
      inspector.replaceChildren();
      const sel = selectedNodeId ? model.nodeMap.get(selectedNodeId) : null;

      if (sel && sel.kind === 'chapter') {
        const badge = document.createElement('span');
        badge.className = 'pill-tag';
        badge.innerHTML = `<span class="dot-inline" style="background:${esc(sel.color)}"></span><span>${esc(sel.sublabel)}</span>`;
        const h3 = document.createElement('h3'); h3.textContent = sel.label;

        const bktPct = Math.round((Number(sel.bkt_mastery || 0)) * 100);
        const stats = document.createElement('dl');
        stats.className = 'telemetry-grid';
        for (const [k, v] of [
          ['BKT Mastery', sel.bkt_attempts ? `${bktPct}%` : '—'],
          ['โจทย์', sel.questions.toLocaleString('th-TH')],
          ['ผ่านแล้ว', sel.solved.toLocaleString('th-TH')],
          ['Lab เฉพาะข้อ', sel.diagrams.toLocaleString('th-TH')],
          ['Error ค้าง', sel.errors.toLocaleString('th-TH')],
          ['โน้ต/ตำรา', sel.notes == null ? '—' : sel.notes.toLocaleString('th-TH')]
        ]) {
          const box = document.createElement('div'); box.className = 'telemetry-cell';
          const dt = document.createElement('dt'); dt.textContent = k;
          const dd = document.createElement('dd'); dd.className = 'tabular-num'; dd.textContent = v;
          box.append(dt, dd); stats.append(box);
        }

        const ctas = document.createElement('div');
        ctas.className = 'inspector-ctas';
        if (onStartPractice && sel.questions > 0) {
          const focusBtn = document.createElement('button');
          focusBtn.type = 'button'; focusBtn.className = 'primary';
          const lbl = document.createElement('span');
          lbl.textContent = 'ฝึก 5 ข้อบทนี้';
          focusBtn.append(lbl);
          focusBtn.title = 'เริ่มฝึกบทนี้ใน /practice';
          focusBtn.addEventListener('click', () => onStartPractice({ chapter_id: sel.id, subject_id: sel.subjectId, count: 5, title: `ฝึกทำ · ${sel.label}` }));
          ctas.append(focusBtn);
        }
        const notesBtn = document.createElement('button');
        notesBtn.type = 'button';
        notesBtn.innerHTML = `${icon('book', 15)}<span>ดูโน้ต Obsidian</span>`;
        notesBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: sel.subjectId, chapter_id: sel.id }, 'notes'));

        const labBtn = document.createElement('button');
        labBtn.type = 'button';
        labBtn.innerHTML = `${icon('flask', 15)}<span>เปิด Lab บทนี้</span>`;
        labBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: sel.subjectId, chapter_id: sel.id }, 'lab'));

        const qBtn = document.createElement('button');
        qBtn.type = 'button';
        qBtn.innerHTML = `${icon('layers', 15)}<span>จัดการคลัง & สนามสอบ</span>`;
        qBtn.addEventListener('click', () => onSelectChapter?.({ subject_id: sel.subjectId, chapter_id: sel.id }, 'questions'));

        const copBtn = document.createElement('button');
        copBtn.type = 'button';
        copBtn.innerHTML = `${icon('bot', 15)}<span>ถาม Copilot บทนี้</span>`;
        copBtn.addEventListener('click', () => onOpenCopilot?.({ subject_id: sel.subjectId, chapter_id: sel.id }, sel.label));

        ctas.append(notesBtn, labBtn, qBtn, copBtn);

        if (api) {
          const addSubBtn = document.createElement('button');
          addSubBtn.type = 'button'; addSubBtn.className = 'btn-quiet';
          addSubBtn.textContent = '+ เพิ่มหัวข้อย่อยในบทนี้';
          addSubBtn.addEventListener('click', () => openAddTaxonomyModal(`เพิ่มหัวข้อย่อยใน ${sel.label}`, [
            { name: 'name_th', label: 'ชื่อหัวข้อย่อย', required: true }
          ], async vals => {
            const out = await api('/taxonomy/subtopics', requestOptions('POST', { chapter_id: sel.id, ...vals }));
            onTaxonomyUpdate?.(out.taxonomy);
          }));

          const linkBtn = document.createElement('button');
          linkBtn.type = 'button'; linkBtn.className = 'btn-quiet';
          linkBtn.textContent = '+ เชื่อมกับบทอื่น (Obsidian Link)';
          linkBtn.addEventListener('click', () => openLinkModal(sel.id));
          ctas.append(addSubBtn, linkBtn);
        }

        const relLinks = model.synapses.filter(s => s.source_node === sel.id || s.target_node === sel.id);
        inspector.append(badge, h3, stats, ctas);

        const matchingObs = (graphData.obsidian_notes || []).filter(n => !n.chapter_id || n.chapter_id === sel.id || n.subject_id === sel.subjectId);
        if (matchingObs.length) {
          const obsHead = document.createElement('p');
          obsHead.className = 'hint';
          obsHead.textContent = `โน้ต Obsidian (${matchingObs.length})`;
          const obsList = document.createElement('div');
          obsList.className = 'inspector-chapter-list';
          for (const note of matchingObs.slice(0, 4)) {
            const row = document.createElement('div');
            row.className = 'galaxy-link-row';
            const obsUrl = note.deep_link || note.url || '';
            if (isSafeExternalUrl(obsUrl)) {
              const a = document.createElement('a');
              a.className = 'inspector-chapter-row';
              a.href = obsUrl;
              if (!obsUrl.startsWith('obsidian:')) {
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
              }
              const s1 = document.createElement('span'); s1.textContent = note.title || note.path || 'Obsidian Note';
              const s2 = document.createElement('span'); s2.className = 'hint'; s2.textContent = 'Obsidian';
              a.append(s1, s2);
              row.append(a);
            } else {
              const btn = document.createElement('button');
              btn.type = 'button'; btn.className = 'inspector-chapter-row';
              const s1 = document.createElement('span'); s1.textContent = note.title || note.path || 'Obsidian Note';
              const s2 = document.createElement('span'); s2.className = 'hint'; s2.textContent = 'ชีทสรุป';
              btn.append(s1, s2);
              btn.addEventListener('click', () => onSelectChapter?.({ subject_id: sel.subjectId, chapter_id: sel.id }, 'notes'));
              row.append(btn);
            }
            obsList.append(row);
          }
          inspector.append(obsHead, obsList);
        }

        const matchingRefs = (graphData.reference_links || []).filter(r =>
          r.chapter_id === sel.id || (!r.chapter_id && r.subject_id === sel.subjectId) || (!r.chapter_id && !r.subject_id)
        );
        if (matchingRefs.length) {
          const refHead = document.createElement('p');
          refHead.className = 'hint';
          refHead.textContent = `ลิงก์อ้างอิง & สื่อภายนอก (${matchingRefs.length})`;
          const refList = document.createElement('div');
          refList.className = 'inspector-chapter-list';
          for (const ref of matchingRefs.slice(0, 5)) {
            if (!isSafeExternalUrl(ref.url)) continue;
            const a = document.createElement('a');
            a.className = 'inspector-chapter-row';
            a.href = ref.url;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            const s1 = document.createElement('span'); s1.textContent = ref.title || ref.url;
            const s2 = document.createElement('span'); s2.className = 'hint'; s2.textContent = ref.kind || 'Link';
            a.append(s1, s2);
            refList.append(a);
          }
          if (refList.children.length) inspector.append(refHead, refList);
        }

        if (relLinks.length) {
          const synHead = document.createElement('p');
          synHead.className = 'hint';
          synHead.textContent = `ความเชื่อมโยงข้ามบท (${relLinks.length})`;
          const synList = document.createElement('div');
          synList.className = 'inspector-chapter-list';
          for (const syn of relLinks.slice(0, 6)) {
            const otherId = syn.source_node === sel.id ? syn.target_node : syn.source_node;
            const other = model.nodeMap.get(otherId);
            const row = document.createElement('div');
            row.className = 'galaxy-link-row';
            const jumpB = document.createElement('button');
            jumpB.type = 'button'; jumpB.className = 'inspector-chapter-row';
            jumpB.innerHTML = `<span>${esc(other?.label || otherId)}</span><span class="hint">${esc(syn.label || 'เชื่อมโยง')}</span>`;
            jumpB.addEventListener('click', () => focusNode(other));
            row.append(jumpB);
            if (syn.custom && api) {
              const delB = document.createElement('button');
              delB.type = 'button'; delB.className = 'btn-quiet'; delB.textContent = 'ลบ';
              delB.addEventListener('click', async () => {
                await api('/hub/graph/links/' + syn.id, { method: 'DELETE' });
                await refreshLiveGraph();
              });
              row.append(delB);
            }
            synList.append(row);
          }
          inspector.append(synHead, synList);
        }
        return;
      }

      if (sel && sel.kind === 'subject') {
        const badge = document.createElement('span');
        badge.className = 'pill-tag';
        badge.innerHTML = `<span class="dot-inline" style="background:${esc(sel.color)}"></span><span>กลุ่มดาวรายวิชา</span>`;
        const h3 = document.createElement('h3'); h3.textContent = sel.label;
        const meta = document.createElement('p');
        meta.className = 'hint tabular-num';
        meta.textContent = `${sel.chapterCount} บท · ${sel.questions.toLocaleString('th-TH')} โจทย์ · วิธีทำ ${sel.freehand} · Lab ${sel.diagrams}`;

        const list = document.createElement('div');
        list.className = 'inspector-chapter-list';
        for (const c of (sel.chapters || [])) {
          const item = document.createElement('button');
          item.type = 'button'; item.className = 'inspector-chapter-row';
          item.innerHTML = `<span>${esc(c.name_th)}</span><span class="tabular-num">${Number(c.questions || 0).toLocaleString('th-TH')} ข้อ</span>`;
          item.addEventListener('click', () => focusNode(model.nodeMap.get(c.id)));
          list.append(item);
        }

        const ctas = document.createElement('div');
        ctas.className = 'inspector-ctas';
        if (onStartPractice && sel.questions > 0) {
          const pBtn = document.createElement('button'); pBtn.type = 'button'; pBtn.className = 'primary';
          pBtn.innerHTML = `${icon('play', 15)}<span>ฝึกทำวิชานี้ (10 ข้อ)</span>`;
          pBtn.addEventListener('click', () => onStartPractice({ subject_id: sel.id, title: `ฝึกทำ · ${sel.label}` }));
          ctas.append(pBtn);
        }
        if (api) {
          const addCh = document.createElement('button'); addCh.type = 'button';
          addCh.textContent = '+ เพิ่มบทใหม่ในวิชานี้';
          addCh.addEventListener('click', () => openAddTaxonomyModal(`เพิ่มบทใหม่ใน ${sel.label}`, [
            { name: 'name_th', label: 'ชื่อบท (ไทย)', required: true },
            { name: 'name_en', label: 'ชื่อบท (อังกฤษ)', required: false }
          ], async vals => {
            const out = await api('/taxonomy/chapters', requestOptions('POST', { subject_id: sel.id, ...vals }));
            onTaxonomyUpdate?.(out.taxonomy);
          }));
          ctas.append(addCh);
        }
        if (sel.uncategorized > 0) {
          const uBtn = document.createElement('button'); uBtn.type = 'button';
          uBtn.textContent = `จัดโจทย์รอเข้าบท (${sel.uncategorized} ข้อ)`;
          uBtn.addEventListener('click', () => onOpenCandidates?.(sel.id));
          ctas.append(uBtn);
        }
        inspector.append(badge, h3, meta, list, ctas);
        return;
      }

      if (sel && (sel.kind === 'collection' || sel.kind === 'contest' || sel.kind === 'subtopic')) {
        const badge = document.createElement('span');
        badge.className = 'pill-tag';
        const kindLbl = sel.kind === 'collection' ? 'ชุดข้อสอบ 3PMock' : (sel.kind === 'contest' ? 'สนามสอบ / แหล่งโจทย์' : 'หัวข้อย่อย');
        badge.innerHTML = `<span class="dot-inline" style="background:${esc(sel.color)}"></span><span>${kindLbl}</span>`;
        const h3 = document.createElement('h3'); h3.textContent = sel.label;
        const meta = document.createElement('p');
        meta.className = 'hint tabular-num';
        meta.textContent = `${sel.questions.toLocaleString('th-TH')} ข้อ${sel.avg_diff ? ` · Avg Diff ${sel.avg_diff}` : ''}`;

        const ctas = document.createElement('div'); ctas.className = 'inspector-ctas';
        if (onStartPractice) {
          const pBtn = document.createElement('button'); pBtn.type = 'button'; pBtn.className = 'primary';
          pBtn.innerHTML = `${icon('play', 15)}<span>ฝึกทำทันที (10 ข้อ)</span>`;
          pBtn.addEventListener('click', () => {
            if (sel.kind === 'collection') onStartPractice({ collection_id: sel.collectionId, title: `ฝึก · ${sel.label}` });
            else if (sel.kind === 'contest') onStartPractice({ contest_name: sel.contest_name, title: `ฝึก · ${sel.label}` });
            else onStartPractice({ subtopic_id: sel.id, chapter_id: sel.chapterId, title: `ฝึก · ${sel.label}` });
          });
          ctas.append(pBtn);
        }
        if (sel.kind === 'collection' && onSelectCollection) {
          const openColBtn = document.createElement('button'); openColBtn.type = 'button';
          openColBtn.textContent = 'เปิดหน้าชุดข้อสอบ';
          openColBtn.addEventListener('click', () => onSelectCollection(sel.collectionId));
          ctas.append(openColBtn);
        }
        const backBtn = document.createElement('button'); backBtn.type = 'button';
        backBtn.textContent = 'กลับภาพรวม';
        backBtn.addEventListener('click', () => resetFit());
        ctas.append(backBtn);
        inspector.append(badge, h3, meta, ctas);
        return;
      }

      // Root Dynamic MindCorpus Inspector
      const totalQ = model.subjectNodes.reduce((n, s) => n + s.questions, 0);
      const totalFreehand = model.subjectNodes.reduce((n, s) => n + s.freehand, 0);
      const totalDiag = model.subjectNodes.reduce((n, s) => n + s.diagrams, 0);
      const h3 = document.createElement('h3');
      h3.textContent = 'MindCorpus · แผนผังบทเรียน';
      const p = document.createElement('p');
      p.className = 'hint tabular-num';
      const colSummary = model.collectionNodes.length ? ` · ${model.collectionNodes.length} ชุด 3PMock` : '';
      p.textContent = `${model.subjectNodes.length} วิชา · ${model.flatChapters.length} บท · ${totalQ.toLocaleString('th-TH')} โจทย์ · วิธีทำ ${totalFreehand.toLocaleString('th-TH')} · Lab ${totalDiag}${colSummary}`;

      const syncInfo = document.createElement('p');
      syncInfo.className = 'hint tabular-num';
      syncInfo.textContent = syncNote
        ? syncNote
        : (lastSyncedAt
          ? `ซิงก์สดล่าสุด: ${new Date(lastSyncedAt).toLocaleTimeString('th-TH')}`
          : 'กำลังเชื่อมข้อมูลสดจากคลัง 3PMock');

      const subList = document.createElement('div');
      subList.className = 'inspector-chapter-list';
      for (const s of model.subjectNodes) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'inspector-chapter-row';
        btn.innerHTML = `<span><span class="dot-inline" style="background:${esc(s.color)}"></span>${esc(s.label)}</span><span class="tabular-num">${s.chapterCount} บท · ${s.questions.toLocaleString('th-TH')} ข้อ</span>`;
        btn.addEventListener('click', () => focusNode(s));
        subList.append(btn);
      }

      const rootCtas = document.createElement('div');
      rootCtas.className = 'inspector-ctas';
      const labJump = document.createElement('button');
      labJump.type = 'button'; labJump.className = 'primary';
      labJump.innerHTML = `${icon('flask', 15)}<span>เปิดคิวคัดโจทย์ & Lab ทั้งหมด</span>`;
      labJump.addEventListener('click', () => onOpenTab?.('lab'));
      rootCtas.append(labJump);

      if (api) {
        const row2 = document.createElement('div');
        row2.className = 'tools';
        const addSub = document.createElement('button'); addSub.type = 'button'; addSub.textContent = '+ เพิ่มวิชาใหม่';
        addSub.addEventListener('click', () => openAddTaxonomyModal('เพิ่มรายวิชา STEM ใหม่', [
          { name: 'name_th', label: 'ชื่อวิชา (ไทย)', required: true, placeholder: 'เช่น ดาราศาสตร์' },
          { name: 'name_en', label: 'ชื่อวิชา (อังกฤษ)', placeholder: 'Astronomy' },
          { name: 'color', label: 'สีกลุ่มดาว', type: 'color', value: '#a78bfa' }
        ], async vals => {
          const out = await api('/taxonomy/subjects', requestOptions('POST', vals));
          onTaxonomyUpdate?.(out.taxonomy);
        }));

        const addLink = document.createElement('button'); addLink.type = 'button'; addLink.textContent = '+ เชื่อมโหนดข้ามบท';
        addLink.addEventListener('click', () => openLinkModal(''));
        row2.append(addSub, addLink);
        rootCtas.append(row2);
      }

      inspector.append(h3, p, syncInfo, subList, rootCtas);

      const globalRefs = (graphData.reference_links || []).filter(r => isSafeExternalUrl(r.url)).slice(0, 5);
      if (globalRefs.length) {
        const refHead = document.createElement('p');
        refHead.className = 'hint';
        refHead.textContent = `ลิงก์อ้างอิง & Lab ภายนอก (${globalRefs.length})`;
        const refList = document.createElement('div');
        refList.className = 'inspector-chapter-list';
        for (const ref of globalRefs) {
          const a = document.createElement('a');
          a.className = 'inspector-chapter-row';
          a.href = ref.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          const s1 = document.createElement('span'); s1.textContent = ref.title || ref.url;
          const s2 = document.createElement('span'); s2.className = 'hint'; s2.textContent = ref.kind || 'External';
          a.append(s1, s2);
          refList.append(a);
        }
        inspector.append(refHead, refList);
      }
    }

    let graphRequestId = 0;
    async function refreshLiveGraph(forceRefit = false) {
      if (!api) return;
      try {
        const request = ++graphRequestId;
        const res = await api('/hub/graph?local=1&scope=stem&source_pool=curated');
        if (request !== graphRequestId) return;
        if (!wrap.isConnected || !res?.subjects) return;
        lastSyncedAt = res.updated_at || new Date().toISOString();
        syncNote = '';
        graphData = sanitizeGraphData(res);
        model = computeLayout(graphData);
        if (forceRefit) fitDone = false;
        paintQuickStrip();
        renderInspector();
      } catch (err) {
        const is404 = err?.message === 'HTTP_404' || /404/.test(String(err?.message || ''));
        syncNote = is404
          ? 'Backend /hub/graph ยังไม่รองรับ v3.4 (HTTP 404) — ใช้ข้อมูลสำรองจากคลัง'
          : `ซิงก์ไม่สำเร็จ: ${message ? message(err) : (err?.message || 'error')}`;
        renderInspector();
      }
    }

    function worldToScreen(wx, wy, w, h) {
      return [w / 2 + (wx - cam.x) * cam.scale, h / 2 + (wy - cam.y) * cam.scale];
    }

    function screenToWorld(sx, sy, w, h) {
      return [(sx - w / 2) / cam.scale + cam.x, (sy - h / 2) / cam.scale + cam.y];
    }

    const stars = Array.from({ length: 58 }, (_, i) => ({
      rx: ((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1,
      ry: ((Math.sin(i * 269.5) * 43758.5453) % 1 + 1) % 1,
      r: (i % 4 === 0 ? 1.5 : 0.8),
      a: 0.14 + (i % 4) * 0.06
    }));

    function drawPolyhedralCore(ctx, cx, cy, r, t, cream, oneClick) {
      const col = oneClick ? '#2563eb' : (cream ? '#0f766e' : '#2dd4bf');
      if (!cream) {
        const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 2.5);
        grad.addColorStop(0, 'rgba(45, 212, 191, 0.25)');
        grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.09)');
        grad.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(cx, cy, r * 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.save();
      ctx.strokeStyle = col;
      ctx.fillStyle = cream ? 'rgba(253,251,247,0.92)' : 'rgba(11,14,22,0.88)';
      ctx.lineWidth = 1.4;
      const sides = 6;
      ctx.beginPath();
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2 + t * 0.22;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.fill();
      ctx.stroke();

      // Inner crystal facets
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 + t * 0.22;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = cream ? '#1f1b16' : '#eef0f5';
      ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3PSTEM', cx, cy);
    }

    function stepObsidianPhysics() {
      const nList = model.nodes;
      if (!nList.length) return;
      const minD = 88;
      for (let i = 0; i < nList.length; i++) {
        const a = nList[i];
        const ax = a.ox ?? a.px ?? 0, ay = a.oy ?? a.py ?? 0;
        for (let j = i + 1; j < nList.length; j++) {
          const b = nList[j];
          const bx = b.ox ?? b.px ?? 0, by = b.oy ?? b.py ?? 0;
          const dx = bx - ax, dy = by - ay;
          const dist = Math.hypot(dx, dy) || 0.5;
          if (dist < minD) {
            const force = (minD - dist) * 0.018 / dist;
            if (a !== draggingNode) { a.vx -= dx * force; a.vy -= dy * force; }
            if (b !== draggingNode) { b.vx += dx * force; b.vy += dy * force; }
          }
        }
      }
      for (const edge of model.edges) {
        const n1 = edge.from === 'core' ? { ox: 0, oy: 0 } : model.nodeMap.get(edge.from);
        const n2 = model.nodeMap.get(edge.to);
        if (!n1 || !n2) continue;
        const x1 = n1.ox ?? n1.px ?? 0, y1 = n1.oy ?? n1.py ?? 0;
        const x2 = n2.ox ?? n2.px ?? 0, y2 = n2.oy ?? n2.py ?? 0;
        const dx = x2 - x1, dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const rest = edge.kind === 'orbital' ? 210 : (edge.kind === 'synapse' ? 170 : 125);
        const stretch = (dist - rest) * 0.008 / dist;
        if (edge.from !== 'core' && n1 !== draggingNode) { n1.vx += dx * stretch; n1.vy += dy * stretch; }
        if (n2 !== draggingNode) { n2.vx -= dx * stretch; n2.vy -= dy * stretch; }
      }
      for (const n of nList) {
        if (n === draggingNode) { n.vx = 0; n.vy = 0; continue; }
        n.vx = (n.vx - (n.ox ?? n.px ?? 0) * 0.0012) * 0.82;
        n.vy = (n.vy - (n.oy ?? n.py ?? 0) * 0.0012) * 0.82;
        const spd = Math.hypot(n.vx, n.vy);
        if (spd > 4.5) { n.vx *= 4.5 / spd; n.vy *= 4.5 / spd; }
        n.ox = (n.ox ?? n.px ?? 0) + n.vx;
        n.oy = (n.oy ?? n.py ?? 0) + n.vy;
      }
    }

    function renderFrame() {
      if (!wrap.isConnected) return;
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width || 640));
      const h = Math.max(340, Math.round(rect.height || 460));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      if (!fitDone) {
        const s = autoFitScale(w, h);
        cam.x = 0; cam.y = 0; cam.scale = s;
        cam.targetX = 0; cam.targetY = 0; cam.targetScale = s;
        fitDone = true;
      }

      if (isReducedMotion()) {
        cam.x = cam.targetX; cam.y = cam.targetY; cam.scale = cam.targetScale;
      } else {
        if (viewMode === 'obsidian') stepObsidianPhysics();
        cam.x += (cam.targetX - cam.x) * 0.16;
        cam.y += (cam.targetY - cam.y) * 0.16;
        cam.scale += (cam.targetScale - cam.scale) * 0.16;
        tickTime += 0.016;
      }

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const oneClick = isOneClick();
      const cream = isCream();
      ctx.fillStyle = oneClick ? '#ffffff' : (cream ? '#f7f4ee' : '#040507');
      ctx.fillRect(0, 0, w, h);

      // Background subtle starfield
      for (const st of stars) {
        ctx.fillStyle = oneClick ? `rgba(37,99,235,${st.a * 0.45})` : (cream ? `rgba(15,118,110,${st.a * 0.45})` : `rgba(226,232,240,${st.a})`);
        ctx.beginPath(); ctx.arc(st.rx * w, st.ry * h, st.r, 0, Math.PI * 2); ctx.fill();
      }

      const [cx0, cy0] = worldToScreen(0, 0, w, h);

      // Orbital planetary rings only in Planetary view
      if (viewMode === 'planetary') {
        ctx.strokeStyle = cream ? 'rgba(31,27,22,0.08)' : 'rgba(238,240,245,0.06)';
        ctx.lineWidth = 1;
        for (const radius of [125, 230, 345, showContests ? 425 : 0].filter(Boolean)) {
          ctx.beginPath();
          ctx.ellipse(cx0, cy0, radius * cam.scale, radius * 0.86 * cam.scale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (viewMode === 'neural') {
        // Subtle column guides in Neural Network mode clearing the top HUD bar
        const hasExternal = (model.collectionNodes.length + model.contestNodes.length) > 0;
        const colMeta = [
          [-500, 'รายวิชา'],
          [-170, 'บทเรียน'],
          [170, showSubtopics ? 'หัวข้อย่อย' : 'ชุดข้อสอบ / สนามสอบ'],
          ...(showSubtopics && hasExternal ? [[500, 'ชุดข้อสอบ / สนามสอบ']] : [])
        ];
        ctx.font = '500 10.5px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        for (const [wx, lbl] of colMeta) {
          const [sx] = worldToScreen(wx, 0, w, h);
          ctx.strokeStyle = cream ? 'rgba(31,27,22,0.05)' : 'rgba(238,240,245,0.04)';
          ctx.beginPath(); ctx.moveTo(sx, 66); ctx.lineTo(sx, h - 20); ctx.stroke();
          ctx.fillStyle = cream ? 'rgba(31,27,22,0.55)' : 'rgba(163,169,184,0.72)';
          ctx.fillText(lbl, sx, 70);
        }
      }

      const focusSet = new Set();
      if (selectedNodeId || hoveredNode) {
        const pivot = hoveredNode?.id || selectedNodeId;
        focusSet.add(pivot);
        for (const e of model.edges) {
          if (e.from === pivot) focusSet.add(e.to);
          if (e.to === pivot) focusSet.add(e.from);
        }
      }

      // Draw edges & synapses
      model.edges.forEach((edge, ei) => {
        if (viewMode === 'neural' && edge.kind === 'orbital') return;
        const p1 = edge.from === 'core' ? [0, 0] : (() => { const n = model.nodeMap.get(edge.from); return n ? nodeXY(n) : null; })();
        const n2 = model.nodeMap.get(edge.to);
        if (!p1 || !n2) return;
        const p2 = nodeXY(n2);
        const [x1, y1] = worldToScreen(p1[0], p1[1], w, h);
        const [x2, y2] = worldToScreen(p2[0], p2[1], w, h);
        const isLit = focusSet.size ? (focusSet.has(edge.from) && focusSet.has(edge.to)) : false;

        ctx.save();
        if (edge.kind === 'synapse') ctx.setLineDash([4, 4]);
        ctx.strokeStyle = edge.color || '#2dd4bf';
        ctx.globalAlpha = focusSet.size ? (isLit ? 0.8 : 0.09) : (edge.kind === 'synapse' ? 0.34 : 0.25);
        ctx.lineWidth = isLit ? 1.8 : (edge.kind === 'synapse' ? 1.1 : 1.0);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        if (viewMode === 'neural') {
          const midX = (x1 + x2) / 2;
          ctx.bezierCurveTo(midX, y1, midX, y2, x2, y2);
        } else {
          const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          const dx = x2 - x1, dy = y2 - y1;
          const sign = ei % 2 === 0 ? 1 : -1;
          ctx.quadraticCurveTo(mx - dy * 0.14 * sign, my + dx * 0.14 * sign, x2, y2);
        }
        ctx.stroke();

        // Neural / synapse pulse particles when Neural Pulse enabled and not reduced motion
        if (neuralPulse && !isReducedMotion() && (edge.kind === 'synapse' || viewMode === 'neural') && (!focusSet.size || isLit)) {
          const tPulse = ((tickTime * 0.28 + ei * 0.17) % 1);
          const u = 1 - tPulse;
          let px, py;
          if (viewMode === 'neural') {
            const midX = (x1 + x2) / 2;
            px = u*u*u*x1 + 3*u*u*tPulse*midX + 3*u*tPulse*tPulse*midX + tPulse*tPulse*tPulse*x2;
            py = u*u*u*y1 + 3*u*u*tPulse*y1 + 3*u*tPulse*tPulse*y2 + tPulse*tPulse*tPulse*y2;
          } else {
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
            const dx = x2 - x1, dy = y2 - y1;
            const sign = ei % 2 === 0 ? 1 : -1;
            const cpx = mx - dy * 0.14 * sign, cpy = my + dx * 0.14 * sign;
            px = u*u*x1 + 2*u*tPulse*cpx + tPulse*tPulse*x2;
            py = u*u*y1 + 2*u*tPulse*cpy + tPulse*tPulse*y2;
          }
          ctx.globalAlpha = 0.88;
          ctx.fillStyle = edge.color || '#2dd4bf';
          ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      });

      if (viewMode !== 'neural') {
        drawPolyhedralCore(ctx, cx0, cy0, 26 * Math.min(1.25, Math.max(0.75, cam.scale)), tickTime, cream, oneClick);
      }

      const labelCandidates = [];
      const tryPlaceLabel = (anchorX, anchorY, text, color, subtle, align = 'center', priority = 0) => {
        if (anchorX < 0 || anchorX > w || anchorY < 0 || anchorY > h) return;
        ctx.font = '500 11.5px "IBM Plex Sans Thai", sans-serif';
        labelCandidates.push({ anchorX, anchorY, text, color, subtle, align, priority,
          required: priority >= 80, w: ctx.measureText(text).width + 12, h: 19 });
      };

      // Draw nodes in layer order: collections/contests/subtopics -> chapters -> subjects
      const ordered = [
        ...model.nodes.filter(n => n.kind === 'collection' || n.kind === 'contest' || n.kind === 'subtopic'),
        ...model.nodes.filter(n => n.kind === 'chapter'),
        ...model.nodes.filter(n => n.kind === 'subject')
      ];

      for (const n of ordered) {
        const [wx, wy] = nodeXY(n);
        const [sx, sy] = worldToScreen(wx, wy, w, h);
        const rr = n.r * Math.min(1.22, Math.max(0.7, cam.scale * 0.92));
        const matchSearch = searchQuery && (n.label || '').toLowerCase().includes(searchQuery);
        const isActive = n.id === selectedNodeId || n === hoveredNode || matchSearch;
        const dimmed = (searchQuery && !matchSearch) || (focusSet.size > 0 && !focusSet.has(n.id));

        ctx.save();
        if (dimmed && !isActive) ctx.globalAlpha = 0.25;

        ctx.fillStyle = n.kind === 'subject'
          ? (cream ? '#fdfbf7' : '#121724')
          : (cream ? '#fdfbf7' : '#0c1018');
        ctx.strokeStyle = n.errors > 0 ? '#e5a84b' : n.color;
        ctx.lineWidth = isActive ? 2.5 : (n.kind === 'subject' ? 1.9 : 1.3);
        ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // BKT Mastery progress arc ring around chapter nodes
        if (n.kind === 'chapter' && Number(n.bkt_mastery || 0) > 0) {
          const mFrac = Math.max(0.05, Math.min(1, Number(n.bkt_mastery)));
          ctx.strokeStyle = mFrac >= 0.8 ? '#22c55e' : (mFrac >= 0.5 ? '#0f766e' : '#e5a84b');
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(sx, sy, rr + 3.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * mFrac);
          ctx.stroke();
        }

        if (isActive) {
          ctx.strokeStyle = n.color;
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(sx, sy, rr + 4.5, 0, Math.PI * 2); ctx.stroke();
        }

        if (n.kind === 'subject') {
          ctx.fillStyle = cream ? '#1f1b16' : '#eef0f5';
          ctx.font = '600 11.5px "IBM Plex Sans Thai", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          tryPlaceLabel(sx, sy + rr + 4, n.label, n.color, false, 'center', 100);
        } else {
          ctx.fillStyle = n.color;
          ctx.beginPath(); ctx.arc(sx, sy, n.kind === 'chapter' ? 3.4 : 2.3, 0, Math.PI * 2); ctx.fill();
          const showLbl = n.kind === 'chapter' || n.kind === 'collection' || isActive || cam.scale >= 0.85 || viewMode === 'neural';
          if (showLbl) {
            const txt = n.questions > 0 && (isActive || viewMode === 'neural' || n.kind === 'collection')
              ? `${n.label} (${n.questions > 999 ? (n.questions / 1000).toFixed(1) + 'k' : n.questions})`
              : n.label;
            if (viewMode === 'neural') {
              tryPlaceLabel(sx + rr + 6, sy - 8, txt.slice(0, 26), n.color, n.kind === 'subtopic', 'left', isActive ? 120 : n.kind === 'chapter' ? 80 : 20);
            } else {
              tryPlaceLabel(sx, sy + rr + 4, txt.slice(0, 26), n.color, n.kind === 'subtopic', 'center', isActive ? 120 : n.kind === 'chapter' ? 80 : 20);
            }
          }
        }
        ctx.restore();
      }
      const hudHeight = hud.getBoundingClientRect().bottom - stage.getBoundingClientRect().top;
      const placedLabels = placeLabelsCollisionFree(labelCandidates, { width: w, height: h, minTop: Math.max(8, hudHeight + 4), pad: 3 });
      for (const lbl of placedLabels) {
        ctx.fillStyle = cream ? '#f7f4ee' : '#151923';
        ctx.fillRect(lbl.x, lbl.y, lbl.w, lbl.h);
        ctx.fillStyle = cream ? '#1f1b16' : '#e4e8f0';
        ctx.font = '500 11.5px "IBM Plex Sans Thai", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(lbl.text, lbl.x + lbl.w / 2, lbl.y + lbl.h / 2);
      }

    }

    function hitNode(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const [wx, wy] = screenToWorld(sx, sy, rect.width, rect.height);
      for (let i = model.nodes.length - 1; i >= 0; i--) {
        const n = model.nodes[i];
        const [nx, ny] = nodeXY(n);
        if (Math.hypot(wx - nx, wy - ny) <= n.r + 9) return { node: n, sx, sy };
      }
      return null;
    }

    let panning = false, draggingNode = null, movedDuringDrag = false, dragLast = null;
    canvas.addEventListener('pointerdown', e => {
      const hit = hitNode(e.clientX, e.clientY);
      if (hit && viewMode === 'obsidian') {
        draggingNode = hit.node;
        movedDuringDrag = false;
        dragLast = [e.clientX, e.clientY];
        canvas.setPointerCapture?.(e.pointerId);
        return;
      }
      if (hit) return;
      panning = true;
      movedDuringDrag = false;
      dragLast = [e.clientX, e.clientY];
      canvas.setPointerCapture?.(e.pointerId);
    });

    canvas.addEventListener('pointermove', e => {
      scheduleRender();
      if (draggingNode && dragLast) {
        const dx = (e.clientX - dragLast[0]) / cam.scale;
        const dy = (e.clientY - dragLast[1]) / cam.scale;
        if (Math.abs(dx) + Math.abs(dy) > 2) movedDuringDrag = true;
        draggingNode.ox = (draggingNode.ox ?? draggingNode.px) + dx;
        draggingNode.oy = (draggingNode.oy ?? draggingNode.py) + dy;
        dragLast = [e.clientX, e.clientY];
        return;
      }
      if (panning && dragLast) {
        const dx = e.clientX - dragLast[0];
        const dy = e.clientY - dragLast[1];
        if (Math.abs(dx) + Math.abs(dy) > 3) movedDuringDrag = true;
        cam.targetX -= dx / cam.scale;
        cam.targetY -= dy / cam.scale;
        cam.x = cam.targetX;
        cam.y = cam.targetY;
        dragLast = [e.clientX, e.clientY];
        return;
      }
      const hit = hitNode(e.clientX, e.clientY);
      hoveredNode = hit ? hit.node : null;
      canvas.style.cursor = hit ? (viewMode === 'obsidian' ? 'grab' : 'pointer') : 'grab';
      if (hit) {
        tooltip.hidden = false;
        tooltip.style.left = Math.min(canvas.clientWidth - 200, hit.sx + 12) + 'px';
        tooltip.style.top = Math.max(48, hit.sy - 10) + 'px';
        tooltip.textContent = `${hit.node.label} · ${hit.node.questions.toLocaleString('th-TH')} โจทย์`;
      } else {
        tooltip.hidden = true;
      }
    });

    const releaseDrag = () => { panning = false; draggingNode = null; };
    canvas.addEventListener('pointerup', releaseDrag);
    canvas.addEventListener('pointercancel', releaseDrag);

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      cam.targetScale = Math.max(0.28, Math.min(2.8, cam.targetScale * factor));
      scheduleRender();
    }, { passive: false });

    canvas.addEventListener('click', e => {
      if (movedDuringDrag) return;
      const hit = hitNode(e.clientX, e.clientY);
      if (!hit) return;
      focusNode(hit.node);
    });

    canvas.addEventListener('dblclick', e => {
      const hit = hitNode(e.clientX, e.clientY);
      if (hit?.node.kind === 'chapter') {
        onSelectChapter?.({ subject_id: hit.node.subjectId, chapter_id: hit.node.id }, 'notes');
      }
    });

    let rafId = 0, paused = false, framesLeft = 0, destroyed = false;
    function loop() {
      rafId = 0;
      if (destroyed || paused || !wrap.isConnected) return;
      if (framesLeft <= 1) {
        cam.x = cam.targetX; cam.y = cam.targetY; cam.scale = cam.targetScale;
      }
      renderFrame();
      if (--framesLeft > 0) rafId = requestAnimationFrame(loop);
    }
    function scheduleRender() {
      if (destroyed || paused || !wrap.isConnected) return;
      framesLeft = isReducedMotion() ? 1 : 36;
      if (!rafId) rafId = requestAnimationFrame(loop);
    }
    const setPaused = next => {
      paused = Boolean(next);
      if (paused) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
      } else scheduleRender();
    };
    const removalObserver = typeof MutationObserver === 'function' ? new MutationObserver(() => { if (!wrap.isConnected) destroy(); }) : null;
    removalObserver?.observe(document.body, { childList: true, subtree: true });
    const sizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleRender) : null;
    sizeObserver?.observe(stage);
    const ac = new AbortController();
    window.addEventListener('3pstem:theme-change', scheduleRender, { signal: ac.signal });
    window.addEventListener('3pstem:data-changed', () => refreshLiveGraph(), { signal: ac.signal });
    document.addEventListener('visibilitychange', () => setPaused(document.hidden), { signal: ac.signal });
    const vpObs = host.StemLoader?.observeViewport
      ? host.StemLoader.observeViewport(stage, { rootMargin: '120px 0px', once: false, onVisibilityChange: vis => setPaused(!vis || document.hidden) })
      : null;

    renderInspector();
    scheduleRender();
    refreshLiveGraph();

    function destroy() {
      if (destroyed) return;
      destroyed = true; paused = true; ++graphRequestId;
      sizeObserver?.disconnect(); removalObserver?.disconnect();
      vpObs?.disconnect?.(); cancelAnimationFrame(rafId); ac.abort();
    }
    return { refresh: refreshLiveGraph, setPaused, destroy };
  }

  host.StemGalaxy = { mount, sanitizeGraphData, sanitizeGraphNode, cleanRawText, placeLabelsCollisionFree };
})(window);
