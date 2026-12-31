(function (host) {
  const KIND_LABELS = {
    glb_atlas_3d: '3D Atlas (.glb)',
    molecular_3d: 'Molecular 3D (.pdb/.cif)',
    procedural_3d: 'Procedural 3D',
    interactive_tool: 'Interactive Tool',
    '2d_problem_lab': '2D Problem Lab',
    zoomable_chart: 'แผนผังภาพขยายได้ (Zoom Chart)',
    external_link: 'ลิงก์ภายนอก',
    notion_ref: 'หน้า Notion'
  };
  const DEPTH_LABELS = {
    L1_BASIC: 'L1 พื้นฐาน',
    L2_HS: 'L2 ม.ปลาย',
    L3_OLYMPIAD: 'L3 โอลิมปิก',
    L4_UNI: 'L4 มหาวิทยาลัย'
  };
  const ROLE_LABELS = {
    reference: 'อ้างอิง',
    chapter_lab: 'Lab ประจำบท',
    workbench: 'Workbench Lab',
    solution: 'Solution Lab'
  };

  let activeStageDispose = null;

  function acquireActiveStage(disposeFn) {
    if (typeof activeStageDispose === 'function') {
      try { activeStageDispose(); } catch {}
    }
    activeStageDispose = typeof disposeFn === 'function' ? disposeFn : null;
  }

  function releaseActiveStage() {
    if (typeof activeStageDispose === 'function') {
      try { activeStageDispose(); } catch {}
      activeStageDispose = null;
    }
  }

  function extractGlbMeshNames(arrayBuffer) {
    try {
      if (!(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength < 20) return [];
      const view = new DataView(arrayBuffer);
      const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
      const version = view.getUint32(4, true);
      if (magic !== 'glTF' || version !== 2) return [];
      const chunkLen = view.getUint32(12, true);
      const chunkType = view.getUint32(16, true);
      if (chunkType !== 0x4E4F534A || 20 + chunkLen > arrayBuffer.byteLength) return [];
      const bytes = new Uint8Array(arrayBuffer, 20, chunkLen);
      const text = new TextDecoder('utf-8').decode(bytes).replace(/\0+$/, '').trim();
      const gltf = JSON.parse(text);
      const names = new Set();
      if (Array.isArray(gltf.meshes)) {
        gltf.meshes.forEach((m, i) => {
          if (m && typeof m.name === 'string' && m.name.trim()) names.add(m.name.trim());
          else names.add('Mesh_' + (i + 1));
        });
      }
      if (Array.isArray(gltf.nodes)) {
        gltf.nodes.forEach(n => {
          if (n && n.mesh !== undefined && typeof n.name === 'string' && n.name.trim()) names.add(n.name.trim());
        });
      }
      return [...names];
    } catch {
      return [];
    }
  }

  function buildGlbAtlasHtml() {
    return `<!doctype html>
<html lang="th"><head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 400 13px/1.45 system-ui, sans-serif; }
  .wrap { display: grid; grid-template-columns: minmax(0,1.6fr) minmax(200px,1fr); gap: 8px; padding: 8px; min-height: 460px; }
  #viewport { width: 100%; height: 420px; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
  .side { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; }
  #info { margin: 0; font-size: 12px; color: var(--secondary); }
  #parts { display: grid; gap: 4px; max-height: 220px; overflow: auto; }
  button[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
  @media (max-width: 680px) { .wrap { grid-template-columns: 1fr; } #viewport { height: 290px; } }
</style></head>
<body>
<section class="wrap">
  <div><div id="viewport"></div><div id="toolbar" class="row" style="margin-top:6px"></div></div>
  <aside class="side">
    <div class="row">
      <button type="button" id="mExplore" aria-pressed="true">Explore</button>
      <button type="button" id="mLearn">Learn</button>
      <button type="button" id="mFind">Find it</button>
      <button type="button" id="mName">Name it</button>
    </div>
    <div class="row">
      <button type="button" id="btnXray">X-Ray</button>
      <button type="button" id="btnPeel">Peel Layer</button>
      <button type="button" id="btnRestore">คืนค่าชิ้นส่วน</button>
    </div>
    <p id="info">กำลังรอข้อมูลโมเดล 3D...</p>
    <div id="parts"></div>
  </aside>
</section>
<script type="module">
  const Stem3D = window.Stem3D;
  const info = document.getElementById('info');
  const partsEl = document.getElementById('parts');
  let atlas = null;
  let xrayOn = false, peelOn = false;

  async function mountAsset(detail) {
    if (!detail || !detail.buffer) return;
    if (atlas) atlas.dispose();
    atlas = Stem3D.createAtlasViewer(document.getElementById('viewport'), {
      annotations: detail.annotations || {},
      onPartSelect: p => { if (p) info.textContent = p.label + (p.meta && p.meta.note ? ' — ' + p.meta.note : ''); },
      onQuizUpdate: out => {
        if (!out) return;
        info.textContent = out.done
          ? 'สรุปผล: ถูก ' + out.result.correct + '/' + out.result.total + ' (' + out.result.accuracy + '%)'
          : (out.isCorrect ? 'ถูกต้อง! ' : 'ยังไม่ถูก ') + (out.next ? 'ถัดไป: ' + out.next.label : '');
      }
    });
    atlas.stage.mountToolbar(document.getElementById('toolbar'), { playback: false, presets: true });
    const loaded = await atlas.loadGlbFromBuffer(detail.buffer, { dracoJs: detail.dracoJs, dracoWasm: detail.dracoWasm });
    info.textContent = 'โหลดโมเดลสำเร็จ (' + loaded.meshes.length + ' ชิ้นส่วน)';
    partsEl.replaceChildren();
    for (const name of loaded.meshes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = name;
      btn.addEventListener('click', () => {
        const res = atlas.focusPart(name);
        if (res) info.textContent = res.label + (res.meta && res.meta.note ? ' — ' + res.meta.note : '');
      });
      partsEl.appendChild(btn);
    }
  }

  document.getElementById('btnXray').addEventListener('click', e => {
    xrayOn = !xrayOn; e.currentTarget.setAttribute('aria-pressed', String(xrayOn)); atlas?.setXRay(xrayOn);
  });
  document.getElementById('btnPeel').addEventListener('click', e => {
    peelOn = !peelOn; e.currentTarget.setAttribute('aria-pressed', String(peelOn)); atlas?.setPeelMode(peelOn);
  });
  document.getElementById('btnRestore').addEventListener('click', () => atlas?.restoreAll());
  for (const [id, mode] of [['mExplore','explore'],['mLearn','learn'],['mFind','test_find'],['mName','test_name']]) {
    document.getElementById(id).addEventListener('click', e => {
      if (!atlas) return;
      for (const bid of ['mExplore','mLearn','mFind','mName']) document.getElementById(bid).setAttribute('aria-pressed', String(bid === id));
      const p = atlas.setMode(mode);
      info.textContent = p ? (mode === 'test_find' ? 'คลิกหาชิ้นส่วน: ' + p.label : p.label) : 'โหมด ' + mode;
    });
  }

  window.addEventListener('3pstem:asset', ev => mountAsset(ev.detail));
  if (window.__stemPendingAsset) mountAsset(window.__stemPendingAsset);
</script>
</body></html>`;
  }

  function buildMolecularHtml() {
    return `<!doctype html>
<html lang="th"><head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 400 13px/1.45 system-ui, sans-serif; }
  .wrap { display: flex; flex-direction: column; gap: 8px; padding: 8px; }
  #mol { width: 100%; height: 390px; position: relative; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  #status { margin: 0; font-size: 12px; color: var(--secondary); }
</style></head>
<body>
<section class="wrap">
  <div id="mol"></div>
  <div class="row">
    <button type="button" data-style="cartoon">Cartoon</button>
    <button type="button" data-style="stick">Stick</button>
    <button type="button" data-style="sphere">Sphere</button>
    <button type="button" data-style="surface">Surface</button>
    <button type="button" id="resetView">รีเซ็ตมุมมอง</button>
    <span id="status">กำลังรอข้อมูลโครงสร้างโมเลกุล...</span>
  </div>
</section>
<script>
  const status = document.getElementById('status');
  let viewer = null;
  function load(detail) {
    if (!detail || !detail.text || !window.StemMol) return;
    if (viewer) viewer.dispose();
    viewer = window.StemMol.createViewer(document.getElementById('mol'));
    const ann = detail.annotations || {};
    viewer.loadStructure(detail.text, detail.assetKind === 'cif' ? 'cif' : 'pdb', {
      style: ann.default_style || 'cartoon',
      activeSite: ann.active_site || null,
      ligands: ann.ligands || null
    });
    status.textContent = 'โหลดโครงสร้างโมเลกุล (' + (detail.assetKind || 'pdb').toUpperCase() + ') สำเร็จ';
  }
  document.querySelectorAll('[data-style]').forEach(btn => {
    btn.addEventListener('click', () => viewer?.setStyle(btn.dataset.style));
  });
  document.getElementById('resetView').addEventListener('click', () => viewer?.resetView());
  window.addEventListener('3pstem:asset', ev => load(ev.detail));
  if (window.__stemPendingAsset) load(window.__stemPendingAsset);
</script>
</body></html>`;
  }

  function makeEl(tag, text = '', cls = '') {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  function makeBtn(label, onClick, cls = '') {
    const b = makeEl('button', label, cls);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function launchResourceViewer(item, stageHost, { managed = true, solutionUnlocked = true } = {}) {
    if (managed) releaseActiveStage();
    let spec;
    if ((item.resource_kind === '2d_problem_lab' || item.workbench_spec?.html) && host.StemDualLabViewer?.mount) {
      const hasSol = Boolean(item.solution_spec && typeof item.solution_spec === 'object' && Object.keys(item.solution_spec).length > 0);
      const inst = host.StemDualLabViewer.mount(stageHost, {
        ...item,
        solution_unlocked: solutionUnlocked,
        has_solution_lab: item.has_solution_lab || hasSol
      }, { showLockBanner: !solutionUnlocked });
      if (inst && managed) {
        acquireActiveStage(() => {
          inst.dispose?.();
          stageHost.replaceChildren();
        });
      }
      if (managed) stageHost.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      return inst;
    }
    if (item.resource_kind === 'zoomable_chart') {
      const inst = host.StemZoomableChart?.mount?.(stageHost, item, { inline: !managed });
      if (inst && managed) {
        acquireActiveStage(() => {
          inst.dispose?.();
          stageHost.replaceChildren();
        });
      }
      return inst;
    }
    if (item.resource_kind === 'interactive_tool') {
      const ws = item.workbench_spec || {};
      if (ws.tool_id === 'pathway_engine' && ws.pathway && host.StemFlagshipTools?.buildPathwayToolSpec) {
        spec = host.StemFlagshipTools.buildPathwayToolSpec(ws.pathway, item.title);
      } else if (ws.tool_id === 'periodic_table' && host.StemFlagshipTools?.buildPeriodicTableSpec) {
        spec = host.StemFlagshipTools.buildPeriodicTableSpec(item.title);
      } else if (ws.tool_id === 'econ_market' && host.StemFlagshipTools?.buildEconLabSpec) {
        spec = host.StemFlagshipTools.buildEconLabSpec(item.title);
      } else {
        return null;
      }
    } else {
      if (!item.asset_path || !['glb_atlas_3d', 'molecular_3d'].includes(item.resource_kind)) return null;
      const isGlb = item.resource_kind === 'glb_atlas_3d';
      spec = {
        title: item.title,
        html: isGlb ? buildGlbAtlasHtml() : buildMolecularHtml(),
        libs: isGlb ? ['three', 'stem3d'] : ['3dmol', 'stem3d'],
        height: 500,
        asset_url: item.asset_path ? '/bff/assets/' + item.asset_path : '',
        asset_kind: isGlb ? 'glb' : (item.asset_path?.endsWith('.cif') ? 'cif' : 'pdb'),
        annotations: item.annotations || {}
      };
    }
    const instance = host.StemSandbox?.mount(stageHost, spec, {
      inline: !managed,
      onAtlasResult: result => {
        host.StemStudyHome?.toast?.(
          'สรุปผล Atlas: ถูก ' + result.correct + '/' + result.total + ' (' + result.accuracy + '%)'
        );
      }
    });
    if (instance && managed) {
      acquireActiveStage(() => {
        instance.dispose();
        stageHost.replaceChildren();
      });
    }
    return instance;
  }

  function launchBuiltinStarter(tpl, stageHost) {
    releaseActiveStage();
    if (tpl.hostModule && host[tpl.hostModule]?.mount) {
      const inst = host[tpl.hostModule].mount(stageHost, tpl);
      if (inst) {
        acquireActiveStage(() => {
          inst.dispose?.();
          stageHost.replaceChildren();
        });
      }
      return inst;
    }
    const spec = typeof tpl.buildSpec === 'function'
      ? tpl.buildSpec()
      : { ...tpl.spec, title: tpl.spec?.title || tpl.title || tpl.question_title || '3D Lab' };
    const instance = host.StemSandbox?.mount(stageHost, spec);
    if (instance) {
      acquireActiveStage(() => {
        instance.dispose();
        stageHost.replaceChildren();
      });
    }
    return instance;
  }

  async function renderRegistrySection(container, opts = {}) {
    releaseActiveStage();
    const wrap = makeEl('section', '', 'resource-studio');
    const head = makeEl('div', '', 'resource-studio-head');
    head.append(makeEl('h3', opts.title || 'คลัง Resource 3D, ลิงก์เว็บ & Notion'));
    const headActions = makeEl('div', '', 'tools');
    if (host.StemAiLabStudio?.open) {
      headActions.append(makeBtn('สร้าง Lab ด้วย AI', () => host.StemAiLabStudio.open({
        subject_id: opts.subject_id || '',
        chapter_id: opts.chapter_id || ''
      }, () => renderRegistrySection(container, opts))));
    }
    const addBtn = makeBtn('+ เพิ่ม Resource', () => openAddResourceModal({
      subject_id: opts.subject_id || '',
      chapter_id: opts.chapter_id || ''
    }, () => renderRegistrySection(container, opts)), 'primary');
    headActions.append(addBtn);
    head.append(headActions);

    const facetBar = makeEl('div', '', 'resource-studio-facets');
    const stageWrap = makeEl('div', '', 'resource-studio-stage');
    const listWrap = makeEl('div', '', 'resource-studio-grid');
    const status = makeEl('p', '', 'hint');
    status.setAttribute('role', 'status');

    wrap.append(head, facetBar, stageWrap, status, listWrap);
    container.replaceChildren(wrap);

    const filter = {
      subject_id: opts.subject_id || '',
      chapter_id: opts.chapter_id || '',
      resource_kind: '',
      depth_level: ''
    };

    async function load() {
      status.textContent = 'กำลังโหลด Resource...';
      try {
        const needAiInfo = opts.isAdmin == null && !host.engineInfo;
        const [facets, listRes, prefsRes, aiInfo] = await Promise.all([
          host.api('/registry/facets'),
          host.api('/registry?' + new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString()),
          host.api('/registry/preferences').catch(() => ({ hidden_builtin_ids: [] })),
          needAiInfo ? host.api('/ai').catch(() => null) : Promise.resolve(null)
        ]);
        if (aiInfo && !host.engineInfo) host.engineInfo = aiInfo;
        const hiddenIds = new Set(Array.isArray(prefsRes?.hidden_builtin_ids) ? prefsRes.hidden_builtin_ids : []);
        const isAdmin = Boolean(opts.isAdmin ?? host.engineInfo?.is_admin ?? aiInfo?.is_admin);
        const hideBuiltin = async builtinId => {
          const next = [...new Set([...hiddenIds, builtinId])];
          await host.api('/registry/preferences', host.requestOptions('PUT', { hidden_builtin_ids: next }));
          host.StemStudyHome?.toast?.('ซ่อน Prebuild แล้ว — กู้คืนได้ในหน้า "จัดการ Lab"');
          await load();
        };

        // Dynamic Facets — filter hidden builtins BEFORE counting while preserving ZERO empty shells
        const allBuiltins3d = opts.includeBuiltins
          ? (host.StemTemplates3D?.TEMPLATES || []).filter(t => !hiddenIds.has(t.id))
          : [];
        const allFlagships = opts.includeBuiltins
          ? (host.StemFlagshipTools?.TOOLS || []).filter(t => !hiddenIds.has(t.id))
          : [];
        const subjectMap = new Map();
        for (const s of (facets.subjects || [])) subjectMap.set(s.id, { ...s });
        const kindMap = new Map();
        for (const k of (facets.resource_kinds || [])) kindMap.set(k.kind, { ...k });
        const depthMap = new Map();
        for (const d of (facets.depth_levels || [])) depthMap.set(d.level, { ...d });

        const bumpFacet = (map, key, create) => {
          if (!key) return;
          if (map.has(key)) map.get(key).count += 1;
          else map.set(key, create());
        };
        for (const t of allBuiltins3d) {
          const sLabel = host.StemFlagshipTools?.SUBJECT_LABELS?.[t.subject_id] || (t.subject_id === 'math' ? 'คณิตศาสตร์' : 'ฟิสิกส์');
          bumpFacet(subjectMap, t.subject_id, () => ({ id: t.subject_id, name_th: sLabel, count: 1 }));
          bumpFacet(kindMap, 'procedural_3d', () => ({ kind: 'procedural_3d', count: 1 }));
          bumpFacet(depthMap, 'L2_HS', () => ({ level: 'L2_HS', count: 1 }));
        }
        for (const t of allFlagships) {
          bumpFacet(subjectMap, t.subject_id, () => ({ id: t.subject_id, name_th: t.subject_name_th || t.subject_id, count: 1 }));
          bumpFacet(kindMap, t.resource_kind, () => ({ kind: t.resource_kind, count: 1 }));
          bumpFacet(depthMap, t.depth_level, () => ({ level: t.depth_level, count: 1 }));
        }

        facetBar.replaceChildren();
        facetBar.classList.add('resource-facet-groups');
        if (!opts.chapter_id && subjectMap.size) {
          const subjRow = makeEl('div', '', 'resource-facet-row');
          subjRow.append(makeEl('span', 'วิชา', 'resource-facet-label'));
          const allBtn = makeBtn('ทุกวิชา', () => { filter.subject_id = ''; filter.chapter_id = ''; load(); }, 'chip-btn');
          allBtn.setAttribute('aria-pressed', String(!filter.subject_id));
          subjRow.append(allBtn);
          for (const s of subjectMap.values()) {
            const c = makeBtn(`${s.name_th} (${s.count})`, () => { filter.subject_id = s.id; filter.chapter_id = ''; load(); }, 'chip-btn');
            c.setAttribute('aria-pressed', String(filter.subject_id === s.id));
            subjRow.append(c);
          }
          facetBar.append(subjRow);
          host.StemMotionUX?.bindSlidingIndicator?.(subjRow, 'button');
        }
        if (kindMap.size) {
          const kindRow = makeEl('div', '', 'resource-facet-row');
          kindRow.append(makeEl('span', 'ประเภท', 'resource-facet-label'));
          for (const k of kindMap.values()) {
            const c = makeBtn(`${KIND_LABELS[k.kind] || k.kind} (${k.count})`, () => {
              filter.resource_kind = filter.resource_kind === k.kind ? '' : k.kind;
              load();
            }, 'chip-btn');
            c.setAttribute('aria-pressed', String(filter.resource_kind === k.kind));
            kindRow.append(c);
          }
          facetBar.append(kindRow);
          host.StemMotionUX?.bindSlidingIndicator?.(kindRow, 'button');
        }
        if (depthMap.size) {
          const depthRow = makeEl('div', '', 'resource-facet-row');
          depthRow.append(makeEl('span', 'ระดับ', 'resource-facet-label'));
          for (const d of depthMap.values()) {
            const c = makeBtn(`${DEPTH_LABELS[d.level] || d.level} (${d.count})`, () => {
              filter.depth_level = filter.depth_level === d.level ? '' : d.level;
              load();
            }, 'chip-btn');
            c.setAttribute('aria-pressed', String(filter.depth_level === d.level));
            depthRow.append(c);
          }
          facetBar.append(depthRow);
          host.StemMotionUX?.bindSlidingIndicator?.(depthRow, 'button');
        }

        const isCrossDisciplinary = new Set(['social', 'economics', 'geography', 'astronomy', 'english']).has(filter.subject_id);
        const rawItems = (isCrossDisciplinary ? [] : (listRes.items || [])).filter(it => !opts.excludeCatalogResources || !['2d_problem_lab', 'procedural_3d', 'glb_atlas_3d', 'molecular_3d', 'interactive_tool', 'zoomable_chart'].includes(it.resource_kind));
        const seenItemIds = new Set();
        const items = rawItems.filter(it => {
          if (!it || seenItemIds.has(it.id)) return false;
          seenItemIds.add(it.id);
          return true;
        });
        const builtins = allBuiltins3d.filter(t =>
          (!filter.subject_id || t.subject_id === filter.subject_id) &&
          (!filter.chapter_id || t.chapter_id === filter.chapter_id) &&
          (!filter.resource_kind || filter.resource_kind === 'procedural_3d') &&
          (!filter.depth_level || filter.depth_level === 'L2_HS')
        );
        const flagships = allFlagships.filter(t =>
          (!filter.subject_id || t.subject_id === filter.subject_id) &&
          (!filter.chapter_id || t.chapter_id === filter.chapter_id) &&
          (!filter.resource_kind || filter.resource_kind === t.resource_kind) &&
          (!filter.depth_level || filter.depth_level === t.depth_level)
        );
        listWrap.replaceChildren();
        status.textContent = (items.length || builtins.length || flagships.length)
          ? ''
          : 'ยังไม่มี Resource ในหมวดนี้ — กด "+ เพิ่ม Resource" เพื่ออัปโหลด .glb/.pdb, Pathway JSON หรือปักลิงก์ Notion';

        for (const tool of flagships) {
          const card = makeEl('article', '', 'resource-card is-flagship');
          const badges = makeEl('div', '', 'tools');
          badges.append(
            makeEl('span', 'Interactive Tool', 'pill-tag'),
            makeEl('span', tool.subject_name_th || tool.subject_id, 'pill-tag is-subtle'),
            makeEl('span', DEPTH_LABELS[tool.depth_level] || tool.depth_level, 'pill-tag is-subtle')
          );
          card.append(badges, makeEl('h4', tool.title));
          if (tool.summary_th) card.append(makeEl('p', tool.summary_th, 'hint'));
          if (Array.isArray(tool.tags) && tool.tags.length) {
            const tagRow = makeEl('div', '', 'tools');
            tool.tags.slice(0, 6).forEach(t => tagRow.append(makeEl('span', '#' + t, 'hint')));
            card.append(tagRow);
          }
          const actions = makeEl('div', '', 'tools resource-card-actions');
          actions.append(
            makeBtn('เปิดใช้งาน', () => launchBuiltinStarter(tool, stageWrap), 'primary')
          );
          actions.append(makeBtn('เต็มจอ', () => {
            releaseActiveStage();
            if (host.StemMotionUX?.expandLabSpecimen) {
              let mounted = null;
              host.StemMotionUX.expandLabSpecimen({
                sourceEl: card,
                title: tool.title || 'Interactive Tool',
                subtitle: tool.subject_name_th || '',
                mountContent: mountHost => {
                  if (tool.hostModule && host[tool.hostModule]?.mount) {
                    mounted = host[tool.hostModule].mount(mountHost, tool);
                  } else {
                    mounted = host.StemSandbox?.mount?.(mountHost, tool.buildSpec(), { inline: true });
                  }
                  return mounted;
                },
                onDispose: () => {
                  try { mounted?.dispose?.(); } catch {}
                  mounted = null;
                }
              });
            } else if (!tool.hostModule) {
              host.StemDiagrams?.openFullscreenLab?.('interactive_html', tool.buildSpec());
            }
          }));
          if (isAdmin) {
            actions.append(makeBtn('ซ่อน / ถอดออก', () => hideBuiltin(tool.id), 'btn-quiet'));
          }
          if (tool.chapter_id) {
            actions.append(makeBtn('ลองฝึกโจทย์บทนี้ทันที', () => {
              if (typeof host.__startStemPractice === 'function') {
                host.__startStemPractice({ subject_id: tool.subject_id || '', chapter_id: tool.chapter_id, forceSplit: true });
              } else {
                host.StemStudyHome?.navigate?.('questions', { subject_id: tool.subject_id || '', chapter_id: tool.chapter_id });
              }
            }));
          }
          card.append(actions);
          listWrap.append(card);
        }

        for (const tpl of builtins) {
          const card = makeEl('article', '', 'resource-card');
          const badges = makeEl('div', '', 'tools');
          badges.append(
            makeEl('span', 'Procedural 3D Starter', 'pill-tag'),
            makeEl('span', tpl.subject_id === 'math' ? 'คณิตศาสตร์' : 'ฟิสิกส์', 'pill-tag is-subtle')
          );
          card.append(badges, makeEl('h4', tpl.spec?.title || tpl.question_title || tpl.id));
          if (tpl.spec?.summary) card.append(makeEl('p', tpl.spec.summary, 'hint'));
          const actions = makeEl('div', '', 'tools resource-card-actions');
          actions.append(
            makeBtn('เปิดเล่น 3D', () => launchBuiltinStarter(tpl, stageWrap), 'primary'),
            makeBtn('เต็มจอ', () => {
              releaseActiveStage();
              if (host.StemMotionUX?.expandLabSpecimen) {
                let mounted = null;
                host.StemMotionUX.expandLabSpecimen({
                  sourceEl: card,
                  title: tpl.spec?.title || tpl.question_title || tpl.id,
                  subtitle: tpl.subject_id === 'math' ? 'คณิตศาสตร์ · 3D Lab' : 'ฟิสิกส์ · 3D Lab',
                  mountContent: mountHost => {
                    mounted = host.StemSandbox?.mount?.(mountHost, tpl.spec, { inline: true });
                    return mounted;
                  },
                  onDispose: () => {
                    try { mounted?.dispose?.(); } catch {}
                    mounted = null;
                  }
                });
              } else {
                host.StemDiagrams?.openFullscreenLab?.(tpl.renderer, tpl.spec);
              }
            })
          );
          if (isAdmin) {
            actions.append(makeBtn('ซ่อน / ถอดออก', () => hideBuiltin(tpl.id), 'btn-quiet'));
          }
          if (tpl.chapter_id) {
            actions.append(makeBtn('ลองฝึกโจทย์บทนี้ทันที', () => {
              if (typeof host.__startStemPractice === 'function') {
                host.__startStemPractice({ subject_id: tpl.subject_id || '', chapter_id: tpl.chapter_id, forceSplit: true });
              } else if (key === 'chart') {
        fileInput = host.field(form, 'ไฟล์ภาพแผนผังความละเอียดสูง (.png, .jpg, .webp <= 20 MB)', host.input('file'));
        fileInput.accept = '.png,.jpg,.jpeg,.webp';
        fileInput.required = true;
      } else if (key === 'pathway') {
            const parsed = JSON.parse(pathwayInput.value || '{}');
            const check = host.StemPathwayEngineLogic?.validatePathwaySpec?.(parsed);
            if (check && !check.ok) throw new Error('Pathway JSON ไม่ถูกต้อง: ' + check.errors.join(' · '));
            payload = {
              ...base,
              resource_kind: 'interactive_tool',
              workbench_spec: {
                tool_id: 'pathway_engine',
                schema_version: 1,
                pathway: check ? check.spec : parsed
              }
            };
          } else {
                host.StemStudyHome?.navigate?.('questions', { subject_id: tpl.subject_id || '', chapter_id: tpl.chapter_id });
              }
            }));
          }
          card.append(actions);
          listWrap.append(card);
        }

        for (const item of items) {
          const card = makeEl('article', '', 'resource-card');
          const badges = makeEl('div', '', 'tools');
          badges.append(
            makeEl('span', KIND_LABELS[item.resource_kind] || item.resource_kind, 'pill-tag'),
            makeEl('span', DEPTH_LABELS[item.depth_level] || item.depth_level, 'pill-tag is-subtle')
          );
          if (item.credit_text) badges.append(makeEl('span', item.credit_text, 'pill-tag is-subtle'));

          card.append(badges, makeEl('h4', host.StemLabStudio?.sanitizeText(item.title, 'Resource') || item.title));
          if (item.summary_th) card.append(makeEl('p', item.summary_th, 'hint'));

          if (!opts.excludeCatalogResources && Array.isArray(item.tags) && item.tags.length) {
            const tagRow = makeEl('div', '', 'tools');
            item.tags.slice(0, 6).forEach(t => tagRow.append(makeEl('span', '#' + t, 'hint')));
            card.append(tagRow);
          }

          const actions = makeEl('div', '', 'tools resource-card-actions');
          if (item.resource_kind === '2d_problem_lab') {
            actions.append(
              makeBtn('เปิดเล่น Lab', () => launchResourceViewer(item, stageWrap), 'primary'),
              makeBtn('เต็มจอ', () => {
                releaseActiveStage();
                const hasSol = Boolean(item.solution_spec && typeof item.solution_spec === 'object' && Object.keys(item.solution_spec).length > 0);
                if (host.StemMotionUX?.expandLabSpecimen && host.StemDualLabViewer?.mount) {
                  let mounted = null;
                  host.StemMotionUX.expandLabSpecimen({
                    sourceEl: card,
                    title: item.title || '2D Problem Lab',
                    subtitle: 'Dual-Mode Lab · Workbench & Solution',
                    mountContent: mountHost => {
                      mounted = host.StemDualLabViewer.mount(mountHost, { ...item, solution_unlocked: true, has_solution_lab: hasSol }, { showLockBanner: false });
                      return mounted;
                    },
                    onDispose: () => {
                      try { mounted?.dispose?.(); } catch {}
                      mounted = null;
                    }
                  });
                } else {
                  launchResourceViewer(item, stageWrap);
                }
              })
            );
          } else if (item.resource_kind === 'zoomable_chart' && item.asset_path) {
            actions.append(
              makeBtn('เปิดดูแผนผัง', () => launchResourceViewer(item, stageWrap), 'primary'),
              makeBtn('เต็มจอ', () => host.StemZoomableChart?.openFullscreen?.(item))
            );
          } else if ((item.resource_kind === 'glb_atlas_3d' || item.resource_kind === 'molecular_3d') && item.asset_path) {
            actions.append(makeBtn('เปิดเล่น 3D', () => launchResourceViewer(item, stageWrap), 'primary'));
          } else if (item.resource_kind === 'interactive_tool' && item.workbench_spec?.tool_id === 'pathway_engine') {
            actions.append(
              makeBtn('เปิดใช้งาน', () => launchResourceViewer(item, stageWrap), 'primary'),
              makeBtn('เต็มจอ', () => {
                const sp = host.StemFlagshipTools?.buildPathwayToolSpec?.(item.workbench_spec.pathway, item.title);
                if (sp) host.StemDiagrams?.openFullscreenLab?.('interactive_html', sp);
              })
            );
          }
          const url = item.external_url || item.notion_url;
          if (url) {
            const link = makeEl('a', item.resource_kind === 'notion_ref' ? 'เปิดหน้า Notion' : 'เปิดลิงก์ภายนอก', 'button');
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            actions.append(link);
            // Allow inline embed ONLY if verifiedEmbed allowlist matches
            for (const kind of ['phet', 'geogebra', 'desmos']) {
              const verified = host.StemDiagrams?.verifiedEmbed?.(kind, url);
              if (verified) {
                actions.append(makeBtn('เปิด Embed', () => {
                  releaseActiveStage();
                  host.StemDiagrams?.openFullscreenLab?.(kind, { title: item.title, url: verified });
                }));
                break;
              }
            }
          }
          const boundChap = (item.bindings || []).find(b => b.chapter_id)?.chapter_id || opts.chapter_id;
          const boundSubj = (item.bindings || []).find(b => b.subject_id)?.subject_id || opts.subject_id;
          if (boundChap) {
            actions.append(makeBtn('ลองฝึกโจทย์บทนี้ทันที', () => {
              if (typeof host.__startStemPractice === 'function') {
                host.__startStemPractice({ subject_id: boundSubj || '', chapter_id: boundChap, forceSplit: true });
              } else {
                host.StemStudyHome?.navigate?.('questions', { subject_id: boundSubj || '', chapter_id: boundChap });
              }
            }));
          }
          if (isAdmin) {
            actions.append(makeBtn('ลบ', async () => {
              if (!window.confirm(`ต้องการลบ "${item.title}" ออกจากคลังหรือไม่?`)) return;
              try {
                await host.api('/registry/' + encodeURIComponent(item.id), {
                  method: 'DELETE',
                  headers: { 'content-type': 'application/json' }
                });
                host.StemStudyHome?.toast?.('ลบ Lab / Resource เรียบร้อยแล้ว');
                if (typeof host.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                  host.dispatchEvent(new CustomEvent('3pstem:lab-queue-changed', { detail: { deleted_id: item.id } }));
                  host.dispatchEvent(new CustomEvent('3pstem:stats-changed', { detail: { deleted_id: item.id } }));
                }
                await load();
              } catch (err) {
                status.textContent = host.message ? host.message(err) : String(err?.message || err);
              }
            }, 'btn-quiet is-danger'));
          }
          card.append(actions);
          listWrap.append(card);
        }
      } catch (err) {
        status.textContent = host.message ? host.message(err) : String(err?.message || err);
      }
    }

    await load();
  }

  function openAddResourceModal(initial = {}, onSaved = () => {}) {
    const { body, dialog } = host.drawer('เพิ่ม Resource ใหม่ (3D / โมเลกุล / เว็บ / Notion)');
    dialog.classList.add('resource-add-dialog');

    const tabs = makeEl('div', '', 'resource-modal-tabs');
    const panel = makeEl('div', '', 'resource-modal-panel');
    body.append(tabs, panel);

    const common = {
      title: '',
      summary_th: '',
      depth_level: 'L2_HS',
      tags: '',
      credit_text: '',
      subject_id: initial.subject_id || '',
      chapter_id: initial.chapter_id || '',
      question_id: initial.question_id || '',
      scope: initial.question_id ? 'question' : (initial.chapter_id ? 'chapter' : 'general'),
      binding_role: initial.question_id ? 'workbench' : (initial.chapter_id ? 'chapter_lab' : 'reference')
    };

    function renderCommonFields(form) {
      const titleInput = host.field(form, 'ชื่อ Resource', host.input('text', common.title));
      titleInput.required = true;
      const summaryInput = host.field(form, 'คำอธิบายย่อ (ภาษาไทย)', document.createElement('textarea'));
      summaryInput.rows = 2;
      summaryInput.value = common.summary_th;
      const depthSelect = host.field(form, 'ระดับความลึก', host.dropdown(Object.entries(DEPTH_LABELS), common.depth_level));
      const tagsInput = host.field(form, 'แท็ก (คั่นด้วยจุลภาค)', host.input('text', common.tags));
      const creditInput = host.field(form, 'เครดิต / แหล่งที่มา', host.input('text', common.credit_text));
      const scopeSelect = host.field(form, 'ขอบเขตการผูก (Scope)', host.dropdown([
        ['question', 'แล็บประจำข้อ (Question Lab)'],
        ['chapter', 'แล็บประจำบท (Chapter Lab)'],
        ['general', 'เครื่องมือทั่วไป / Lab Studio']
      ], common.scope));
      const picker = host.targetPicker(form, { subject_id: common.subject_id, chapter_id: common.chapter_id }, { chapterOnly: true });
      const questionInput = host.field(form, 'รหัสโจทย์ (question_id สำหรับแล็บประจำข้อ)', host.input('number', common.question_id));
      const questionRow = questionInput.closest('label') || questionInput;
      const roleSelect = host.field(form, 'บทบาทการผูก', host.dropdown(Object.entries(ROLE_LABELS), common.binding_role));
      const syncScopeFields = () => {
        const sc = scopeSelect.value;
        questionRow.hidden = sc !== 'question';
        if (sc === 'chapter') roleSelect.value = 'chapter_lab';
        else if (sc === 'question') roleSelect.value = 'workbench';
        else roleSelect.value = 'reference';
      };
      scopeSelect.addEventListener('change', syncScopeFields);
      syncScopeFields();
      return {
        read: () => {
          const target = picker.read();
          const sc = scopeSelect.value;
          const qNum = Number(questionInput.value);
          if (sc === 'chapter' && !target.chapter_id) throw new Error('กรุณาเลือกบทเรียนสำหรับแล็บประจำบท');
          if (sc === 'question' && (!Number.isSafeInteger(qNum) || qNum < 1)) throw new Error('กรุณาระบุรหัสโจทย์สำหรับแล็บประจำข้อ');
          const bindings = [];
          if (sc === 'question') {
            bindings.push({ subject_id: target.subject_id || null, chapter_id: target.chapter_id || null, question_id: qNum, binding_role: roleSelect.value || 'workbench' });
          } else if (sc === 'chapter') {
            bindings.push({ subject_id: target.subject_id || null, chapter_id: target.chapter_id, question_id: null, binding_role: 'chapter_lab' });
          } else if (target.subject_id || target.chapter_id) {
            bindings.push({ subject_id: target.subject_id || null, chapter_id: target.chapter_id || null, question_id: null, binding_role: 'reference' });
          }
          return {
            scope: sc,
            title: titleInput.value.trim(),
            summary_th: summaryInput.value.trim(),
            depth_level: depthSelect.value,
            tags: tagsInput.value.split(',').map(s => s.trim()).filter(Boolean),
            credit_text: creditInput.value.trim(),
            bindings
          };
        }
      };
    }

    function showTab(key) {
      panel.replaceChildren();
      for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tab === key));

      if (key === 'procedural') {
        panel.append(
          makeEl('p', 'สร้าง Procedural 3D เฉพาะคณิตศาสตร์–ฟิสิกส์ผ่าน window.Stem3D (0 CDN) หรือนำเข้าโค้ด Interactive HTML', 'hint'),
          makeBtn('เปิด Prompt Builder (Stem3D)', () => {
            dialog.close();
            host.StemLabManager?.openPromptBuilder?.(initial, onSaved);
          }, 'primary')
        );
        return;
      }

      const form = document.createElement('form');
      form.className = 'lab-manager-form';
      const status = makeEl('p', '', 'hint');
      status.setAttribute('role', 'status');
      let fileInput = null, annInput = null, urlInput = null, kindSelect = null, styleSelect = null, pathwayInput = null;

      if (key === 'glb') {
        fileInput = host.field(form, 'ไฟล์โมเดล 3D (.glb, <= 25 MB)', host.input('file'));
        fileInput.accept = '.glb';
        fileInput.required = true;
        annInput = host.field(form, 'รายชื่อชิ้นส่วน (annotations JSON — สแกนอัตโนมัติเมื่อเลือกไฟล์)', document.createElement('textarea'));
        annInput.rows = 5;
        annInput.className = 'mono-input';
        annInput.value = JSON.stringify({ parts: [] }, null, 2);
        fileInput.addEventListener('change', async () => {
          const f = fileInput.files?.[0];
          if (!f) return;
          const names = extractGlbMeshNames(await f.arrayBuffer());
          annInput.value = JSON.stringify({ parts: names.map(mesh => ({ mesh, label_th: mesh, layer: 'default' })) }, null, 2);
          status.textContent = names.length ? `สแกนพบ ${names.length} ชิ้นส่วนในไฟล์ .glb` : 'ไม่พบชื่อ mesh ย่อยในส่วน JSON ของไฟล์';
        });
      } else if (key === 'pdb') {
        fileInput = host.field(form, 'ไฟล์โครงสร้างโปรตีน/เอนไซม์ (.pdb หรือ .cif, <= 10 MB)', host.input('file'));
        fileInput.accept = '.pdb,.cif';
        fileInput.required = true;
        styleSelect = host.field(form, 'มุมมองเริ่มต้น', host.dropdown([
          ['cartoon', 'Cartoon'], ['stick', 'Stick'], ['sphere', 'Sphere'], ['surface', 'Surface']
        ], 'cartoon'));
      } else if (key === 'chart') {
        fileInput = host.field(form, 'ไฟล์ภาพแผนผังความละเอียดสูง (.png, .jpg, .webp <= 20 MB)', host.input('file'));
        fileInput.accept = '.png,.jpg,.jpeg,.webp';
        fileInput.required = true;
      } else if (key === 'pathway') {
        const sampleBtn = makeBtn('โหลดโครงร่างตัวอย่าง', () => {
          const sample = host.StemPathwayEngineLogic?.SAMPLE_PATHWAY_TEMPLATE || {};
          pathwayInput.value = JSON.stringify(sample, null, 2);
          status.textContent = 'โหลดโครงร่างตัวอย่างแล้ว แก้ไขโหนด/L1-L4/What-If และกดบันทึกได้เลย';
        });
        form.append(sampleBtn);
        pathwayInput = host.field(form, 'Pathway JSON (nodes, edges, steps, disruptions, depth L1-L4)', document.createElement('textarea'));
        pathwayInput.rows = 10;
        pathwayInput.required = true;
        pathwayInput.className = 'mono-input';
        pathwayInput.placeholder = 'วาง Pathway JSON หรือกด "โหลดโครงร่างตัวอย่าง"';
        pathwayInput.addEventListener('input', () => {
          if (!pathwayInput.value.trim()) { status.textContent = ''; return; }
          try {
            const parsed = JSON.parse(pathwayInput.value);
            const res = host.StemPathwayEngineLogic?.validatePathwaySpec?.(parsed);
            if (res && !res.ok) status.textContent = 'ตรวจสอบ JSON: ' + res.errors.join(' · ');
            else status.textContent = 'โครงสร้าง Pathway JSON ถูกต้อง';
          } catch {
            status.textContent = 'รูปแบบ JSON ไม่ถูกต้อง';
          }
        });
      } else if (key === 'link') {
        kindSelect = host.field(form, 'ประเภทลิงก์', host.dropdown([
          ['external_link', 'ลิงก์เว็บภายนอก (SampleSize_1, ACS, PhET, GeoGebra, Desmos)'],
          ['notion_ref', 'หน้า Notion (Reference / Notes)']
        ], 'external_link'));
        urlInput = host.field(form, 'URL (https:// หรือ http://)', host.input('url'));
        urlInput.required = true;
        urlInput.placeholder = 'https://...';
      }

      const meta = renderCommonFields(form);
      const saveBtn = makeEl('button', 'บันทึก Resource', 'primary');
      saveBtn.type = 'submit';
      form.append(saveBtn, status);

      form.addEventListener('submit', async ev => {
        ev.preventDefault();
        saveBtn.disabled = true;
        status.textContent = 'กำลังบันทึก...';
        try {
          const base = meta.read();
          let payload;
          if (key === 'glb' || key === 'pdb' || key === 'chart') {
            const f = fileInput.files?.[0];
            if (!f) throw new Error('กรุณาเลือกไฟล์');
            const category = key === 'glb' ? 'models3d' : (key === 'pdb' ? 'pdb' : 'charts');
            const up = await host.api(
              '/assets/upload?' + new URLSearchParams({ filename: f.name, category }).toString(),
              { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: f }
            );
            payload = {
              ...base,
              resource_kind: key === 'glb' ? 'glb_atlas_3d' : (key === 'pdb' ? 'molecular_3d' : 'zoomable_chart'),
              asset_path: up.asset_path,
              asset_mime: up.mime_type,
              asset_size_bytes: up.size_bytes,
              asset_sha256: up.sha256,
              annotations: key === 'glb'
                ? JSON.parse(annInput.value || '{"parts":[]}')
                : (key === 'pdb' ? { default_style: styleSelect.value } : {})
            };
          } else if (key === 'pathway') {
            const parsed = JSON.parse(pathwayInput.value || '{}');
            const check = host.StemPathwayEngineLogic?.validatePathwaySpec?.(parsed);
            if (check && !check.ok) throw new Error('Pathway JSON ไม่ถูกต้อง: ' + check.errors.join(' · '));
            payload = {
              ...base,
              resource_kind: 'interactive_tool',
              workbench_spec: {
                tool_id: 'pathway_engine',
                schema_version: 1,
                pathway: check ? check.spec : parsed
              }
            };
          } else {
            const rk = kindSelect.value;
            payload = {
              ...base,
              resource_kind: rk,
              ...(rk === 'notion_ref' ? { notion_url: urlInput.value.trim() } : { external_url: urlInput.value.trim() })
            };
          }
          await host.api('/registry', host.requestOptions('POST', payload));
          dialog.close();
          host.StemStudyHome?.toast?.('เพิ่ม Resource เรียบร้อยแล้ว');
          onSaved();
        } catch (err) {
          status.textContent = host.message ? host.message(err) : String(err?.message || err);
        } finally {
          saveBtn.disabled = false;
        }
      });

      panel.append(form);
    }

    for (const [key, label] of [
      ['glb', 'อัปโหลด .glb'],
      ['pdb', 'อัปโหลด .pdb/.cif'],
      ['chart', 'แผนผังภาพ (.png/.jpg/.webp)'],
      ['pathway', 'Pathway (JSON)'],
      ['link', 'เว็บ / Notion'],
      ['procedural', 'Procedural / HTML']
    ]) {
      const b = makeBtn(label, () => showTab(key), 'chip-btn');
      b.dataset.tab = key;
      tabs.append(b);
    }
    showTab('glb');
  }

  const api = {
    KIND_LABELS,
    DEPTH_LABELS,
    ROLE_LABELS,
    extractGlbMeshNames,
    acquireActiveStage,
    releaseActiveStage,
    launchResourceViewer,
    launchBuiltinStarter,
    renderRegistrySection,
    mount: renderRegistrySection,
    openAddResourceModal,
    openAddModal: openAddResourceModal
  };
  host.StemResourceStudio = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
