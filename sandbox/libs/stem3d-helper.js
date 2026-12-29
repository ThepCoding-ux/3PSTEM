import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const CAMERA_PRESETS = {
  isometric: { pos: [6, 5, 6], target: [0, 0, 0] },
  top: { pos: [0, 9.5, 0.01], target: [0, 0, 0] },
  front: { pos: [0, 1.2, 9], target: [0, 0, 0] },
  side: { pos: [9, 1.2, 0], target: [0, 0, 0] }
};

function createStem3DRuntime(deps = {}) {
  const T = deps.THREE;
  const OrbitCtor = deps.OrbitControls;
  const GltfCtor = deps.GLTFLoader;
  const DracoCtor = deps.DRACOLoader;
  const get3Dmol = deps.get3Dmol || (() => (typeof window !== 'undefined' ? window.$3Dmol : null));

  const isReducedMotion = () => {
    try {
      return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  };

  const getThemeColors = () => {
    const cream = typeof document !== 'undefined' && document.documentElement?.dataset?.theme === 'cream';
    return cream
      ? { bg: 0xf7f4ee, grid1: 0xbcb3a4, grid2: 0xdfd8cc, text: '#1f1b16', surface: '#fdfbf7', accent: 0x0f766e }
      : { bg: 0x0b0d14, grid1: 0x334155, grid2: 0x1a2232, text: '#eef0f5', surface: '#11141c', accent: 0x2dd4bf };
  };

  function disposeObject3D(obj) {
    if (!obj || typeof obj.traverse !== 'function') return;
    obj.traverse(child => {
      if (child.geometry?.dispose) child.geometry.dispose();
      const mats = child.material ? (Array.isArray(child.material) ? child.material : [child.material]) : [];
      for (const m of mats) {
        if (m?.map?.dispose) m.map.dispose();
        if (m?.dispose) m.dispose();
      }
    });
  }

  function createPlaybackController(onFrame, opts = {}) {
    const externalClock = Boolean(opts.externalClock);
    const onPlayStateChange = typeof opts.onPlayStateChange === 'function' ? opts.onPlayStateChange : null;
    let playing = Boolean(opts.autoPlay);
    let pausedByHidden = false;
    let speed = [0.5, 1, 1.5, 2].includes(opts.speed) ? opts.speed : 1;
    let elapsed = 0;
    let rafId = 0;
    let lastTs = 0;
    let disposed = false;
    const listeners = new Set();

    const getState = () => ({ playing, pausedByHidden, speed, elapsed });

    const notify = () => {
      const st = getState();
      onPlayStateChange?.(st);
      for (const fn of listeners) fn(st);
    };

    function advance(rawDt) {
      if (disposed) return 0;
      const clampedDt = Math.min(0.05, Math.max(0, Number(rawDt) || 0)) * speed;
      elapsed += clampedDt;
      try {
        onFrame?.(clampedDt, elapsed);
      } catch {}
      return clampedDt;
    }

    function tick(now) {
      if (disposed || externalClock || !playing || pausedByHidden) {
        rafId = 0;
        return;
      }
      if (!lastTs) lastTs = now;
      const rawDt = Math.max(0, (now - lastTs) / 1000);
      lastTs = now;
      advance(rawDt);
      rafId = requestAnimationFrame(tick);
    }

    function ensureLoop() {
      if (disposed || externalClock || !playing || pausedByHidden || rafId) return;
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTs = 0;
    }

    const onVisibility = () => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.hidden) {
        if (playing) {
          pausedByHidden = true;
          stopLoop();
          notify();
        }
      } else if (pausedByHidden) {
        pausedByHidden = false;
        ensureLoop();
        notify();
      }
    };

    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', onVisibility);
    }

    if (playing && !(typeof document !== 'undefined' && document.hidden)) {
      ensureLoop();
    }

    return {
      play() {
        if (disposed) return;
        playing = true;
        pausedByHidden = Boolean(typeof document !== 'undefined' && document.hidden);
        if (!pausedByHidden) ensureLoop();
        notify();
      },
      pause() {
        playing = false;
        pausedByHidden = false;
        stopLoop();
        notify();
      },
      toggle() {
        if (playing && !pausedByHidden) this.pause();
        else this.play();
      },
      reset() {
        elapsed = 0;
        lastTs = 0;
        try { onFrame?.(0, 0); } catch {}
        notify();
      },
      step(dt) {
        advance(dt);
        notify();
      },
      advance,
      setSpeed(next) {
        const num = Number(next);
        if (!Number.isFinite(num) || num <= 0) return;
        speed = Math.max(0.5, Math.min(2, num));
        notify();
      },
      onChange(fn) {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      getState,
      dispose() {
        if (disposed) return;
        disposed = true;
        playing = false;
        stopLoop();
        listeners.clear();
        if (typeof document !== 'undefined' && document.removeEventListener) {
          document.removeEventListener('visibilitychange', onVisibility);
        }
      }
    };
  }

  function createLabelSprite(text, opts = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = opts.width || 256;
    canvas.height = opts.height || 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (opts.bg) {
        ctx.fillStyle = opts.bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.font = opts.font || 'bold 28px system-ui, sans-serif';
      ctx.fillStyle = opts.color || '#eef0f5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(text || ''), canvas.width / 2, canvas.height / 2);
    }
    const texture = new T.CanvasTexture(canvas);
    const material = new T.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new T.Sprite(material);
    sprite.scale.set(opts.scaleX || 1.4, opts.scaleY || 0.35, 1);
    return sprite;
  }

  function createAxes(size = 4, opts = {}) {
    const group = new T.Group();
    const dirs = [
      { dir: [1, 0, 0], color: 0xf87171, label: 'X' },
      { dir: [0, 1, 0], color: 0x34d399, label: 'Y' },
      { dir: [0, 0, 1], color: 0x60a5fa, label: 'Z' }
    ];
    for (const d of dirs) {
      const vec = new T.Vector3(...d.dir);
      const arrow = createVectorArrow([0, 0, 0], vec.multiplyScalar(size), { color: d.color, headLength: 0.28, headWidth: 0.14 });
      group.add(arrow);
      if (opts.labels !== false) {
        const lbl = createLabelSprite(d.label, { color: '#' + d.color.toString(16).padStart(6, '0'), scaleX: 0.7, scaleY: 0.22 });
        lbl.position.set(d.dir[0] * (size + 0.35), d.dir[1] * (size + 0.35), d.dir[2] * (size + 0.35));
        group.add(lbl);
      }
    }
    return group;
  }

  function createGrid(size = 10, divisions = 10) {
    const theme = getThemeColors();
    const grid = new T.GridHelper(size, divisions, theme.grid1, theme.grid2);
    return grid;
  }

  function createVectorArrow(origin = [0, 0, 0], tipOrDir = [1, 0, 0], opts = {}) {
    const orig = origin instanceof T.Vector3 ? origin.clone() : new T.Vector3(...origin);
    const target = tipOrDir instanceof T.Vector3 ? tipOrDir.clone() : new T.Vector3(...tipOrDir);
    const dir = opts.mode === 'dir' ? target.clone() : target.clone().sub(orig);
    const len = dir.length();
    const safeLen = Math.max(0.001, len);
    const norm = len > 0.0001 ? dir.normalize() : new T.Vector3(0, 1, 0);
    const color = opts.color ?? 0x2dd4bf;
    const headLength = Math.min(opts.headLength ?? 0.32, safeLen * 0.35);
    const headWidth = opts.headWidth ?? Math.min(0.16, headLength * 0.55);
    const arrow = new T.ArrowHelper(norm, orig, safeLen, color, headLength, headWidth);
    // Clone shared ArrowHelper geometries so dispose() never breaks other arrows
    arrow.traverse?.(child => {
      if (child.geometry?.clone) child.geometry = child.geometry.clone();
    });
    if (opts.label) {
      const sprite = createLabelSprite(opts.label, {
        color: typeof color === 'number' ? '#' + color.toString(16).padStart(6, '0') : color,
        scaleX: 0.9,
        scaleY: 0.24
      });
      sprite.position.copy(norm.clone().multiplyScalar(safeLen + 0.28));
      arrow.add(sprite);
    }
    return arrow;
  }

  function createClippingPlane(normal = [0, 1, 0], constant = 0, opts = {}) {
    const nVec = normal instanceof T.Vector3 ? normal.clone().normalize() : new T.Vector3(...normal).normalize();
    const plane = new T.Plane(nVec, Number(constant) || 0);
    const visualSize = opts.visualSize || 4.8;
    const geo = new T.PlaneGeometry(visualSize, visualSize);
    const mat = new T.MeshBasicMaterial({
      color: opts.color ?? 0x38bdf8,
      opacity: opts.opacity ?? 0.18,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false
    });
    const helperMesh = new T.Mesh(geo, mat);
    const syncHelper = () => {
      const pointOnPlane = plane.normal.clone().multiplyScalar(-plane.constant);
      helperMesh.position.copy(pointOnPlane);
      helperMesh.lookAt?.(pointOnPlane.clone().add(plane.normal));
    };
    syncHelper();
    return {
      plane,
      helperMesh,
      setOffset(offset) {
        plane.constant = -Number(offset || 0);
        syncHelper();
      },
      setNormal(nextNormal, nextConstant) {
        const next = nextNormal instanceof T.Vector3 ? nextNormal.clone().normalize() : new T.Vector3(...nextNormal).normalize();
        plane.set(next, nextConstant !== undefined ? Number(nextConstant) : plane.constant);
        syncHelper();
      },
      dispose() {
        geo.dispose?.();
        mat.dispose?.();
      }
    };
  }

  function createStage(container, opts = {}) {
    const theme = getThemeColors();
    const scene = new T.Scene();
    scene.background = new T.Color(theme.bg);

    const camera = new T.PerspectiveCamera(opts.fov || 44, 1.5, opts.near || 0.1, opts.far || 160);
    const initPreset = CAMERA_PRESETS[opts.preset || 'isometric'] || CAMERA_PRESETS.isometric;
    camera.position.set(...(opts.cameraPos || initPreset.pos));

    let renderer = null;
    try {
      // Defense-in-depth: remove any stale canvas left inside container
      container.querySelectorAll?.('[data-stem3d-canvas="1"]').forEach(el => el.remove?.());
      renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2));
      renderer.localClippingEnabled = Boolean(opts.clipping !== false);
      if (renderer.domElement?.dataset) renderer.domElement.dataset.stem3dCanvas = '1';
      container.appendChild(renderer.domElement);
    } catch {
      const fallback = document.createElement('div');
      fallback.textContent = 'WebGL ไม่พร้อมใช้งานบนเบราว์เซอร์นี้';
      fallback.style.padding = '16px';
      container.appendChild(fallback);
    }

    const hemi = new T.HemisphereLight(0xeef5ff, 0x334155, 1.35);
    const key = new T.DirectionalLight(0xffffff, 1.6);
    key.position.set(7, 11, 8);
    const fill = new T.DirectionalLight(0x38bdf8, 0.55);
    fill.position.set(-7, -4, -6);
    scene.add(hemi, key, fill);

    const orbit = renderer && OrbitCtor ? new OrbitCtor(camera, renderer.domElement) : null;
    if (orbit) {
      orbit.enableDamping = true;
      orbit.dampingFactor = 0.08;
      orbit.minDistance = opts.minDistance ?? 1.2;
      orbit.maxDistance = opts.maxDistance ?? 40;
      if (orbit.target?.set) orbit.target.set(...initPreset.target);
      orbit.update();
    }

    const frameCallbacks = new Set();
    const disposeCallbacks = new Set();
    let camAnim = null;
    let disposed = false;
    let renderRafId = 0;
    let lastRenderTs = 0;
    let dirty = false;
    let orbitInteracting = false;
    let dampingFrames = 0;

    const vecDistSq = (a, b) => {
      const dx = (a.x || 0) - (b.x || 0);
      const dy = (a.y || 0) - (b.y || 0);
      const dz = (a.z || 0) - (b.z || 0);
      return dx * dx + dy * dy + dz * dz;
    };

    const isHidden = () => Boolean(typeof document !== 'undefined' && document.hidden);

    const stopRenderLoop = () => {
      if (renderRafId) {
        cancelAnimationFrame(renderRafId);
        renderRafId = 0;
      }
      lastRenderTs = 0;
    };

    const renderNow = () => {
      if (disposed || !renderer) return;
      renderer.render(scene, camera);
      dirty = false;
    };

    const playback = createPlaybackController((dt, elapsed) => {
      for (const fn of frameCallbacks) {
        try { fn(dt, elapsed); } catch {}
      }
      dirty = true;
      if (dt === 0 && !isHidden()) {
        renderNow();
      }
    }, {
      autoPlay: opts.autoPlay !== false,
      externalClock: true,
      onPlayStateChange: st => {
        if (st.playing && !st.pausedByHidden && !isHidden()) {
          ensureRenderLoop();
        }
      }
    });

    const needsMoreFrames = () => {
      const st = playback.getState();
      return (st.playing && !st.pausedByHidden) || orbitInteracting || dampingFrames > 0 || camAnim !== null || dirty;
    };

    function renderTick(now) {
      renderRafId = 0;
      if (disposed || isHidden()) {
        lastRenderTs = 0;
        return;
      }
      const ts = typeof now === 'number' ? now : (typeof performance !== 'undefined' ? performance.now() : 0);
      if (!lastRenderTs) lastRenderTs = ts;
      const frameDt = Math.min(0.05, Math.max(0, (ts - lastRenderTs) / 1000));
      lastRenderTs = ts;

      if (camAnim && orbit) {
        camAnim.t = Math.min(1, camAnim.t + Math.max(0.06, frameDt * 3.5));
        const ease = 1 - Math.pow(1 - camAnim.t, 3);
        camera.position.copy(camAnim.fromPos).lerp(camAnim.toPos, ease);
        orbit.target.copy(camAnim.fromTarget).lerp(camAnim.toTarget, ease);
        dirty = true;
        if (camAnim.t >= 1) {
          camera.position.copy(camAnim.toPos);
          orbit.target.copy(camAnim.toTarget);
          camAnim = null;
          dampingFrames = Math.max(dampingFrames, 4);
        }
      }

      const pbState = playback.getState();
      if (pbState.playing && !pbState.pausedByHidden) {
        playback.advance(frameDt);
      }

      if (orbit) {
        const prevPos = camera.position.clone();
        const prevTarget = orbit.target.clone();
        orbit.update();
        const moved = vecDistSq(camera.position, prevPos) > 1e-8 || vecDistSq(orbit.target, prevTarget) > 1e-8;
        if (moved) {
          dirty = true;
          if (!orbitInteracting && dampingFrames > 0) dampingFrames--;
        } else if (!orbitInteracting && dampingFrames > 0) {
          dampingFrames--;
        }
      }

      if (dirty || orbitInteracting || dampingFrames > 0 || (pbState.playing && !pbState.pausedByHidden)) {
        renderNow();
      }

      if (needsMoreFrames() && !disposed && !isHidden()) {
        renderRafId = requestAnimationFrame(renderTick);
      } else {
        lastRenderTs = 0;
      }
    }

    function ensureRenderLoop() {
      if (disposed || isHidden() || renderRafId) return;
      renderRafId = requestAnimationFrame(renderTick);
    }

    function requestRender() {
      dirty = true;
      ensureRenderLoop();
    }

    const onOrbitStart = () => {
      orbitInteracting = true;
      camAnim = null;
      dampingFrames = Math.max(dampingFrames, 30);
      dirty = true;
      ensureRenderLoop();
    };
    const onOrbitChange = () => {
      dirty = true;
      dampingFrames = Math.max(dampingFrames, 18);
      ensureRenderLoop();
    };
    const onOrbitEnd = () => {
      orbitInteracting = false;
      dampingFrames = Math.max(dampingFrames, 30);
      dirty = true;
      ensureRenderLoop();
    };
    if (orbit?.addEventListener) {
      orbit.addEventListener('start', onOrbitStart);
      orbit.addEventListener('change', onOrbitChange);
      orbit.addEventListener('end', onOrbitEnd);
    }

    const onStageVisibility = () => {
      if (disposed) return;
      if (isHidden()) {
        stopRenderLoop();
      } else if (needsMoreFrames()) {
        dirty = true;
        ensureRenderLoop();
      }
    };
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', onStageVisibility);
    }

    const setView = name => {
      const preset = CAMERA_PRESETS[name] || CAMERA_PRESETS.isometric;
      const toPos = new T.Vector3(...preset.pos);
      const toTarget = new T.Vector3(...preset.target);
      if (isReducedMotion() || !orbit) {
        camAnim = null;
        camera.position.copy(toPos);
        orbit?.target?.copy(toTarget);
        orbit?.update();
        renderNow();
        return;
      }
      camAnim = {
        fromPos: camera.position.clone(),
        toPos,
        fromTarget: orbit.target.clone(),
        toTarget,
        t: 0
      };
      dirty = true;
      ensureRenderLoop();
    };

    if (playback.getState().playing && !isHidden()) {
      ensureRenderLoop();
    }

    const resize = () => {
      if (disposed || !renderer) return;
      const rect = container.getBoundingClientRect?.() || { width: 640, height: 380 };
      const w = Math.max(180, Math.round(rect.width || container.clientWidth || 640));
      const h = Math.max(180, Math.round(rect.height || container.clientHeight || 380));
      renderer.setSize(w, h, false);
      if (renderer.domElement?.style) {
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
      }
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderNow();
    };

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    ro?.observe(container);
    resize();

    const mo = typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.documentElement
      ? new MutationObserver(() => {
          scene.background = new T.Color(getThemeColors().bg);
          renderNow();
        })
      : null;
    try { mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch {}

    function mountToolbar(hostEl, tbOpts = {}) {
      if (!hostEl) return null;
      // Defense-in-depth: clear any previously mounted Stem3D toolbar in this host
      hostEl.querySelectorAll?.('[data-stem3d-toolbar="1"]').forEach(el => el.remove?.());
      const bar = document.createElement('div');
      if (bar.dataset) bar.dataset.stem3dToolbar = '1';
      bar.style.display = 'flex';
      bar.style.flexWrap = 'wrap';
      bar.style.gap = '6px';
      bar.style.alignItems = 'center';
      const mkBtn = (label, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.addEventListener('click', onClick);
        return b;
      };
      if (tbOpts.playback !== false) {
        const playBtn = mkBtn(playback.getState().playing ? 'หยุดชั่วคราว' : 'เล่น', () => playback.toggle());
        playback.onChange(st => { playBtn.textContent = st.playing && !st.pausedByHidden ? 'หยุดชั่วคราว' : 'เล่น'; });
        bar.appendChild(playBtn);
        bar.appendChild(mkBtn('รีเซ็ต', () => playback.reset()));
        const speedSel = document.createElement('select');
        speedSel.setAttribute('aria-label', 'ความเร็วแอนิเมชัน');
        for (const s of [0.5, 1, 1.5, 2]) {
          const opt = document.createElement('option');
          opt.value = String(s);
          opt.textContent = s + 'x';
          if (s === 1) opt.selected = true;
          speedSel.appendChild(opt);
        }
        speedSel.addEventListener('change', () => playback.setSpeed(Number(speedSel.value)));
        bar.appendChild(speedSel);
      }
      if (tbOpts.presets !== false) {
        for (const [key, label] of [['isometric', 'Iso'], ['top', 'Top'], ['front', 'Front'], ['side', 'Side']]) {
          bar.appendChild(mkBtn(label, () => setView(key)));
        }
      }
      hostEl.appendChild(bar);
      return bar;
    }

    const onDisposeEvent = () => dispose();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('3pstem:dispose', onDisposeEvent);
      window.addEventListener('pagehide', onDisposeEvent);
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      stopRenderLoop();
      if (typeof document !== 'undefined' && document.removeEventListener) {
        document.removeEventListener('visibilitychange', onStageVisibility);
      }
      if (orbit?.removeEventListener) {
        orbit.removeEventListener('start', onOrbitStart);
        orbit.removeEventListener('change', onOrbitChange);
        orbit.removeEventListener('end', onOrbitEnd);
      }
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('3pstem:dispose', onDisposeEvent);
        window.removeEventListener('pagehide', onDisposeEvent);
      }
      playback.dispose();
      ro?.disconnect();
      mo?.disconnect();
      for (const fn of disposeCallbacks) {
        try { fn(); } catch {}
      }
      disposeCallbacks.clear();
      frameCallbacks.clear();
      orbit?.dispose?.();
      disposeObject3D(scene);
      if (renderer) {
        try {
          const gl = renderer.domElement?.getContext?.('webgl2') || renderer.domElement?.getContext?.('webgl');
          gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.();
        } catch {}
        renderer.dispose?.();
      }
    }

    return {
      scene,
      camera,
      renderer,
      orbit,
      playback,
      setView,
      resetCamera: () => setView('isometric'),
      renderNow,
      requestRender,
      onFrame: fn => { frameCallbacks.add(fn); return () => frameCallbacks.delete(fn); },
      onTick: fn => { frameCallbacks.add(fn); return () => frameCallbacks.delete(fn); },
      onDispose: fn => { disposeCallbacks.add(fn); return () => disposeCallbacks.delete(fn); },
      mountToolbar,
      dispose
    };
  }

  function createAtlasViewer(container, opts = {}) {
    const stage = createStage(container, { autoPlay: true, ...opts });
    const annotations = opts.annotations || {};
    const partsList = Array.isArray(annotations.parts) ? annotations.parts : [];
    const partMeta = new Map(partsList.map(p => [String(p.mesh || p.name), p]));

    const meshMap = new Map();
    const originalMaterials = new Map();
    const hiddenMeshes = new Set();
    let loadedRoot = null;
    let xRay = false;
    let peelMode = false;
    let mode = 'explore';
    let selectedMesh = null;
    let learnIdx = 0;

    // Quiz / Test state
    let quizQueue = [];
    let quizIndex = 0;
    let correctCount = 0;
    let streak = 0;
    let bestStreak = 0;
    let missedParts = [];
    let totalCount = 0;

    const getOrder = () => {
      if (partsList.length) return partsList.map(p => String(p.mesh || p.name)).filter(name => meshMap.has(name));
      return [...meshMap.keys()];
    };

    const getLabel = meshName => {
      const meta = partMeta.get(meshName);
      return meta?.label_th || meta?.label_en || meshName;
    };

    function createInMemoryDracoLoader(dracoJs, dracoWasm) {
      if (!DracoCtor) return null;
      const draco = new DracoCtor();
      draco.setDecoderPath('');
      // Override _loadLibrary so DRACOLoader reads buffers from host postMessage (0 network under connect-src 'none')
      draco._loadLibrary = (url, responseType) => {
        if (String(url).includes('draco_wasm_wrapper.js') && dracoJs) {
          return Promise.resolve(dracoJs);
        }
        if (String(url).includes('draco_decoder.wasm') && dracoWasm) {
          return Promise.resolve(dracoWasm instanceof ArrayBuffer ? dracoWasm.slice(0) : dracoWasm);
        }
        if (responseType === 'text' && dracoJs) return Promise.resolve(dracoJs);
        return Promise.reject(new Error('DRACO_OFFLINE_ASSET_MISSING'));
      };
      return draco;
    }

    async function loadGlbFromBuffer(arrayBuffer, { dracoJs = null, dracoWasm = null } = {}) {
      if (!GltfCtor) throw new Error('GLTF_LOADER_MISSING');
      const loader = new GltfCtor();
      const draco = dracoJs || dracoWasm ? createInMemoryDracoLoader(dracoJs, dracoWasm) : null;
      if (draco) loader.setDRACOLoader(draco);

      return new Promise((resolve, reject) => {
        loader.parse(arrayBuffer, '', gltf => {
          if (loadedRoot) {
            disposeObject3D(loadedRoot);
          }
          meshMap.clear();
          originalMaterials.clear();
          hiddenMeshes.clear();

          loadedRoot = gltf.scene;
          // Auto-normalize scale & center
          const box = new T.Box3().setFromObject(loadedRoot);
          if (!box.isEmpty?.()) {
            const center = box.getCenter(new T.Vector3());
            const size = box.getSize(new T.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z) || 1;
            const scale = 4.2 / maxDim;
            loadedRoot.position.sub(center);
            loadedRoot.scale.set(scale, scale, scale);
          }

          let autoIdx = 0;
          loadedRoot.traverse(child => {
            if (child.isMesh) {
              const name = child.name || `Part_${++autoIdx}`;
              child.name = name;
              meshMap.set(name, child);
              originalMaterials.set(name, child.material);
            }
          });
          stage.scene.add(loadedRoot);
          stage.renderNow();
          draco?.dispose?.();
          resolve({ meshes: [...meshMap.keys()] });
        }, err => {
          draco?.dispose?.();
          reject(err);
        });
      });
    }

    function applyMaterialStyle() {
      for (const [name, mesh] of meshMap.entries()) {
        mesh.visible = !hiddenMeshes.has(name);
        if (xRay) {
          mesh.material = new T.MeshStandardMaterial({
            color: name === selectedMesh ? 0x2dd4bf : 0x60a5fa,
            transparent: true,
            opacity: name === selectedMesh ? 0.72 : 0.22,
            depthWrite: false,
            side: T.DoubleSide
          });
        } else {
          mesh.material = originalMaterials.get(name);
        }
      }
      stage.renderNow();
    }

    function setXRay(enabled) {
      xRay = Boolean(enabled);
      applyMaterialStyle();
    }

    function setPeelMode(enabled) {
      peelMode = Boolean(enabled);
    }

    function hideMesh(name) {
      if (!meshMap.has(name)) return;
      hiddenMeshes.add(name);
      applyMaterialStyle();
    }

    function restoreAll() {
      hiddenMeshes.clear();
      applyMaterialStyle();
    }

    function focusPart(name) {
      const mesh = meshMap.get(name);
      if (!mesh) return null;
      selectedMesh = name;
      applyMaterialStyle();
      const box = new T.Box3().setFromObject(mesh);
      const center = box.getCenter(new T.Vector3());
      if (stage.orbit?.target?.copy) {
        stage.orbit.target.copy(center);
        stage.orbit.update();
      }
      stage.renderNow();
      return { mesh: name, label: getLabel(name), meta: partMeta.get(name) || null };
    }

    function setMode(nextMode) {
      mode = ['explore', 'learn', 'test_find', 'test_name'].includes(nextMode) ? nextMode : 'explore';
      const order = getOrder();
      if (mode === 'learn') {
        learnIdx = 0;
        if (order.length) focusPart(order[0]);
      } else if (mode === 'test_find' || mode === 'test_name') {
        quizQueue = [...order];
        quizIndex = 0;
        totalCount = quizQueue.length;
        correctCount = 0;
        streak = 0;
        bestStreak = 0;
        missedParts = [];
        if (mode === 'test_name' && quizQueue.length) focusPart(quizQueue[0]);
      }
      return getCurrentPrompt();
    }

    function getCurrentPrompt() {
      if (mode === 'learn') {
        const order = getOrder();
        const mesh = order[learnIdx];
        return mesh ? { mode, index: learnIdx, total: order.length, mesh, label: getLabel(mesh), meta: partMeta.get(mesh) || null } : null;
      }
      if (mode === 'test_find' || mode === 'test_name') {
        const mesh = quizQueue[quizIndex];
        return mesh ? { mode, index: quizIndex, total: totalCount, mesh, label: getLabel(mesh), choices: mode === 'test_name' ? getOrder().map(m => ({ mesh: m, label: getLabel(m) })) : undefined } : null;
      }
      return null;
    }

    function getProgress() {
      const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
      return {
        mode,
        total: totalCount,
        correct: correctCount,
        accuracy,
        streak,
        best_streak: bestStreak,
        missed_parts: [...missedParts]
      };
    }

    function submitAnswer(answerMeshOrLabel) {
      if (mode !== 'test_find' && mode !== 'test_name') return null;
      const targetMesh = quizQueue[quizIndex];
      if (!targetMesh) return getProgress();
      const targetLabel = getLabel(targetMesh);
      const isCorrect = answerMeshOrLabel === targetMesh || answerMeshOrLabel === targetLabel;
      if (isCorrect) {
        correctCount++;
        streak++;
        if (streak > bestStreak) bestStreak = streak;
      } else {
        streak = 0;
        missedParts.push({ mesh: targetMesh, label: targetLabel, answered: String(answerMeshOrLabel || '') });
      }
      quizIndex++;
      const done = quizIndex >= totalCount;
      if (done) {
        const result = getProgress();
        if (typeof window !== 'undefined' && typeof window.__stemPostAtlasResult === 'function') {
          window.__stemPostAtlasResult(result);
        }
        return { isCorrect, done: true, result };
      }
      if (mode === 'test_name') focusPart(quizQueue[quizIndex]);
      return { isCorrect, done: false, next: getCurrentPrompt() };
    }

    // Raycasting pointer click handler
    if (stage.renderer?.domElement?.addEventListener) {
      const raycaster = new T.Raycaster();
      const pointer = new T.Vector2();
      const onClick = ev => {
        if (!loadedRoot || !meshMap.size) return;
        const rect = stage.renderer.domElement.getBoundingClientRect();
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, stage.camera);
        const hits = raycaster.intersectObjects([...meshMap.values()].filter(m => m.visible), false);
        const hit = hits[0]?.object;
        if (!hit?.name) return;
        if (peelMode) {
          hideMesh(hit.name);
        } else if (mode === 'test_find') {
          const outcome = submitAnswer(hit.name);
          opts.onQuizUpdate?.(outcome);
        } else {
          const info = focusPart(hit.name);
          opts.onPartSelect?.(info);
        }
      };
      stage.renderer.domElement.addEventListener('pointerup', onClick);
      stage.onDispose(() => stage.renderer.domElement.removeEventListener('pointerup', onClick));
    }

    return {
      stage,
      loadGlbFromBuffer,
      setXRay,
      setPeelMode,
      hideMesh,
      restoreAll,
      getHiddenMeshes: () => [...hiddenMeshes],
      getMeshes: () => [...meshMap.keys()],
      focusPart,
      setMode,
      getCurrentPrompt,
      submitAnswer,
      getProgress,
      dispose: () => stage.dispose()
    };
  }

  function createMolViewer(container, opts = {}) {
    const molLib = get3Dmol();
    if (!molLib?.createViewer) {
      throw new Error('3DMOL_NOT_LOADED');
    }
    const theme = getThemeColors();
    const bgHex = '#' + theme.bg.toString(16).padStart(6, '0');
    const viewer = molLib.createViewer(container, { backgroundColor: opts.backgroundColor || bgHex });
    let loaded = false;
    let disposed = false;

    function loadStructure(text, format = 'pdb', molOpts = {}) {
      if (disposed || typeof text !== 'string') return;
      viewer.clear?.();
      // Strictly in-memory parse — NEVER calls $3Dmol.download or network fetch
      viewer.addModel(text, format === 'cif' ? 'cif' : 'pdb');
      setStyle(molOpts.style || 'cartoon');
      if (molOpts.activeSite) {
        highlightSelection(molOpts.activeSite, '#2dd4bf');
      }
      if (molOpts.ligands) {
        highlightSelection(molOpts.ligands, '#f59e0b');
      }
      viewer.zoomTo?.();
      viewer.render?.();
      loaded = true;
    }

    function setStyle(styleName = 'cartoon') {
      viewer.removeAllSurfaces?.();
      if (styleName === 'stick') {
        viewer.setStyle({}, { stick: { colorscheme: 'Jmol' } });
      } else if (styleName === 'sphere') {
        viewer.setStyle({}, { sphere: { scale: 0.35, colorscheme: 'Jmol' } });
      } else if (styleName === 'surface') {
        viewer.setStyle({}, { cartoon: { color: 'spectrum', opacity: 0.65 } });
        viewer.addSurface?.(molLib.SurfaceType?.VDW ?? 'VDW', { opacity: 0.72, color: '#38bdf8' });
      } else {
        viewer.setStyle({}, { cartoon: { color: 'spectrum' } });
      }
      viewer.render?.();
    }

    function highlightSelection(sel, color = '#2dd4bf') {
      if (!sel || typeof sel !== 'object') return;
      viewer.setStyle(sel, { stick: { color, radius: 0.22 }, sphere: { color, scale: 0.25 } });
      viewer.render?.();
    }

    const onDisposeEvent = () => dispose();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('3pstem:dispose', onDisposeEvent);
      window.addEventListener('pagehide', onDisposeEvent);
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (typeof window !== 'undefined' && window.removeEventListener) {
        window.removeEventListener('3pstem:dispose', onDisposeEvent);
        window.removeEventListener('pagehide', onDisposeEvent);
      }
      try { viewer.clear?.(); } catch {}
      try {
        const canvas = viewer.getCanvas?.();
        const gl = canvas?.getContext?.('webgl2') || canvas?.getContext?.('webgl');
        gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.();
      } catch {}
    }

    return {
      viewer,
      isLoaded: () => loaded,
      loadStructure,
      setStyle,
      highlightSelection,
      resetView: () => { viewer.zoomTo?.(); viewer.render?.(); },
      resize: () => viewer.resize?.(),
      dispose
    };
  }

  return {
    Stem3D: {
      THREE: T,
      CAMERA_PRESETS,
      createStage,
      createPlaybackController,
      createAxes,
      createGrid,
      createVectorArrow,
      createClippingPlane,
      createLabelSprite,
      createAtlasViewer,
      disposeObject3D,
      createStem3DRuntime
    },
    StemMol: {
      createViewer: createMolViewer
    }
  };
}

const runtime = createStem3DRuntime({
  THREE,
  OrbitControls,
  GLTFLoader,
  DRACOLoader,
  get3Dmol: () => (typeof window !== 'undefined' ? window.$3Dmol : null)
});

const Stem3D = runtime.Stem3D;
const StemMol = runtime.StemMol;

if (typeof window !== 'undefined') {
  window.THREE = THREE;
  window.Stem3D = Stem3D;
  window.StemMol = StemMol;
}

export { THREE, Stem3D, StemMol, createStem3DRuntime, CAMERA_PRESETS };
