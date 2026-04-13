// runtime/runtime.js — Origami Sketchbook browser runtime
//
// Responsibilities (kept intentionally small — ~400 lines):
//   1. Read sketch name from ?sketch=<name> URL param
//   2. fetch() the sketch.json at ../prototypes/<name>/sketch.json
//   3. Render an absolutely-positioned DOM layer tree
//   4. Dynamic-import every patch file declared in sketch.json.patches
//   5. Bind pointer / touch / wheel events to gestures declared in sketch.json.gestures
//   6. requestAnimationFrame loop: evaluate patches in topological order,
//      propagate outputs through wiring, write layer transforms via feel.updateLayers
//
// Everything is plain ES modules. No framework, no reconciler, no bundler magic.

import { feel } from './feel/index.js';

const SCHEMA_VERSION = 'origami-sketch/v1';

const els = {
  stage: document.getElementById('stage'),
  banner: document.getElementById('banner'),
  chooser: document.getElementById('chooser'),
};

function showBanner(msg, level = 'info') {
  els.banner.textContent = msg;
  els.banner.dataset.level = level;
  els.banner.style.display = 'block';
}
function hideBanner() {
  els.banner.style.display = 'none';
}

function sketchNameFromURL() {
  const params = new URLSearchParams(window.location.search);
  return params.get('sketch');
}

async function fetchJSON(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) {
    const err = new Error('fetch failed: ' + path + ' → ' + res.status);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function showChooser() {
  try {
    const list = await fetchJSON('/__sketchbook_list');
    renderChooser(list.sketches ?? []);
  } catch {
    els.chooser.hidden = false;
    els.chooser.innerHTML =
      '<h1>Origami Sketchbook</h1>' +
      '<p>No <code>?sketch=&lt;name&gt;</code> param and no chooser endpoint available.</p>' +
      '<p>Navigate to <code>/?sketch=&lt;name&gt;</code> where <code>&lt;name&gt;</code> matches a folder under <code>prototypes/</code>.</p>';
  }
}

function renderChooser(sketches) {
  els.chooser.hidden = false;
  const frag = document.createDocumentFragment();
  const h = document.createElement('h1');
  h.textContent = 'Origami Sketchbook';
  frag.appendChild(h);
  const p = document.createElement('p');
  p.textContent = sketches.length + ' sketch(es) in prototypes/';
  frag.appendChild(p);
  const ul = document.createElement('ul');
  for (const s of sketches) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '/?sketch=' + encodeURIComponent(s.name);
    a.textContent = s.name;
    if (s.goal) {
      const small = document.createElement('small');
      small.textContent = s.goal;
      a.appendChild(small);
    }
    li.appendChild(a);
    ul.appendChild(li);
  }
  frag.appendChild(ul);
  els.chooser.innerHTML = '';
  els.chooser.appendChild(frag);
}

// Rendered layer state: maps layer id → { el, spec, xPosition, yPosition, scale, zRotation, opacity, width, height }
function buildLayers(sketch) {
  const layers = Object.create(null);
  for (const spec of sketch.layers ?? []) {
    const el = document.createElement('div');
    el.className = 'sbk-layer';
    el.dataset.type = spec.type;
    el.dataset.id = spec.id;
    el.textContent = spec.type === 'text' ? spec.text ?? '' : '';
    if (spec.type === 'image' && spec.src) {
      const img = document.createElement('img');
      img.src = spec.src;
      img.alt = '';
      img.draggable = false;
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = 'cover';
      el.appendChild(img);
    }
    if (spec.style) Object.assign(el.style, spec.style);
    // Normalized [0..1] coords → pixels (host-size-aware, recomputed on resize).
    layers[spec.id] = {
      domElement: el,
      spec,
      width: 0,
      height: 0,
      xPosition: 0,
      yPosition: 0,
      scale: 1,
      zRotation: 0,
      opacity: 1,
      // transform.field — patches write these; LayerHookup.updateLayers consumes them.
    };
    els.stage.appendChild(el);
  }
  return layers;
}

function applyViewport(layers) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  for (const id in layers) {
    const L = layers[id];
    const s = L.spec;
    L.width = s.w * vw;
    L.height = s.h * vh;
    // anchor normalized coord at layer center; DOM element uses left/top of its box.
    L.domElement.style.left = s.x * vw - L.width / 2 + 'px';
    L.domElement.style.top = s.y * vh - L.height / 2 + 'px';
    L.domElement.style.width = L.width + 'px';
    L.domElement.style.height = L.height + 'px';
    if (s.type === 'text') {
      L.domElement.style.fontSize = Math.max(16, L.height * 0.42) + 'px';
    }
  }
}

async function loadPatches(sketchName, sketch) {
  const loaded = [];
  for (const p of sketch.patches ?? []) {
    const url = `/prototypes/${sketchName}/patches/${p.source_file}?t=${Date.now()}`;
    try {
      const mod = await import(/* @vite-ignore */ url);
      const impl = mod.default ?? mod.patch ?? mod;
      loaded.push({
        id: p.id,
        spec: p,
        impl,
        inputs: Object.create(null),
        outputs: Object.create(null),
        state: Object.create(null),
      });
    } catch (err) {
      console.error('[sketchbook] patch load failed:', p.source_file, err);
      showBanner('patch load failed: ' + p.source_file + ' (see console)', 'error');
    }
  }
  return loaded;
}

// Toposort patches by wiring — producers before consumers.
function topologicalPatchOrder(patches, wiring) {
  const idToIndex = new Map();
  patches.forEach((p, i) => idToIndex.set(p.id, i));
  const incoming = patches.map(() => new Set());
  for (const w of wiring ?? []) {
    const [fromPatch] = String(w.from).split('.');
    const [toPatch] = String(w.to).split('.');
    const fi = idToIndex.get(fromPatch);
    const ti = idToIndex.get(toPatch);
    if (fi != null && ti != null && fi !== ti) incoming[ti].add(fi);
  }
  const order = [];
  const remaining = new Set(patches.map((_, i) => i));
  while (remaining.size) {
    const next = [...remaining].find((i) =>
      [...incoming[i]].every((dep) => !remaining.has(dep)),
    );
    if (next == null) {
      for (const i of remaining) order.push(i);
      break;
    }
    order.push(next);
    remaining.delete(next);
  }
  return order.map((i) => patches[i]);
}

// Apply wiring: after each patch evaluates, write its outputs to wired destinations.
function propagateWiring(patches, layers, wiring, gestureState) {
  const byId = new Map(patches.map((p) => [p.id, p]));
  for (const w of wiring ?? []) {
    const { from, to } = w;
    const fromStr = String(from);
    const toStr = String(to);
    // Source: gesture id (no dot) or patch-id.output-name
    let value;
    if (!fromStr.includes('.')) {
      value = gestureState[fromStr];
    } else {
      const [pid, ...rest] = fromStr.split('.');
      const src = byId.get(pid);
      if (!src) continue;
      value = deepGet(src.outputs, rest);
    }
    if (value === undefined) continue;
    // Destination: patch-id.inputs.name or layer-id.transform.field
    if (toStr.includes('.')) {
      const [firstId, ...rest] = toStr.split('.');
      const dstPatch = byId.get(firstId);
      if (dstPatch && rest[0] === 'inputs') {
        deepSet(dstPatch.inputs, rest.slice(1), value);
        continue;
      }
      const dstLayer = layers[firstId];
      if (dstLayer && rest[0] === 'transform') {
        const field = rest[1];
        if (field === 'x') dstLayer.xPosition = value;
        else if (field === 'y') dstLayer.yPosition = value;
        else if (field === 'scale') dstLayer.scale = value;
        else if (field === 'rotation' || field === 'zRotation') dstLayer.zRotation = value;
        else if (field === 'opacity') dstLayer.opacity = value;
      }
    }
  }
}

function deepGet(obj, path) {
  let cur = obj;
  for (const k of path) {
    if (cur == null) return undefined;
    cur = cur[k];
  }
  return cur;
}
function deepSet(obj, path, value) {
  let cur = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const k = path[i];
    if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = Object.create(null);
    cur = cur[k];
  }
  cur[path[path.length - 1]] = value;
}

// Gesture binding: builds a gestureState object keyed by gesture id, updated live from events.
function bindGestures(sketch, layers) {
  const state = Object.create(null);
  const clientToNorm = (clientX, clientY) => ({
    x: clientX / window.innerWidth,
    y: clientY / window.innerHeight,
  });
  const targetElement = (targetId) =>
    targetId === 'root' || !layers[targetId] ? els.stage : layers[targetId].domElement;

  for (const g of sketch.gestures ?? []) {
    const el = targetElement(g.target);
    const id = g.id;
    state[id] = { type: g.type, active: false, phase: 'idle' };

    if (g.type === 'pan') {
      let active = false;
      const onDown = (e) => {
        el.setPointerCapture?.(e.pointerId);
        active = true;
        const n = clientToNorm(e.clientX, e.clientY);
        state[id] = {
          type: 'pan',
          active: true,
          phase: 'begin',
          x: n.x,
          y: n.y,
          startX: n.x,
          startY: n.y,
          deltaX: 0,
          deltaY: 0,
        };
        e.preventDefault();
      };
      const onMove = (e) => {
        if (!active) return;
        const n = clientToNorm(e.clientX, e.clientY);
        const prev = state[id];
        state[id] = {
          type: 'pan',
          active: true,
          phase: 'move',
          x: n.x,
          y: n.y,
          startX: prev.startX ?? n.x,
          startY: prev.startY ?? n.y,
          deltaX: n.x - (prev.startX ?? n.x),
          deltaY: n.y - (prev.startY ?? n.y),
        };
      };
      const onUp = (e) => {
        if (!active) return;
        active = false;
        const prev = state[id];
        state[id] = {
          type: 'pan',
          active: false,
          phase: 'end',
          x: prev.x,
          y: prev.y,
          startX: prev.startX,
          startY: prev.startY,
          deltaX: prev.deltaX,
          deltaY: prev.deltaY,
        };
        // Revert to idle on the next frame.
        requestAnimationFrame(() => {
          state[id] = { type: 'pan', active: false, phase: 'idle' };
        });
      };
      el.addEventListener('pointerdown', onDown, { passive: false });
      el.addEventListener('pointermove', onMove, { passive: false });
      el.addEventListener('pointerup', onUp, { passive: false });
      el.addEventListener('pointercancel', onUp, { passive: false });
    }

    if (g.type === 'tap') {
      el.addEventListener('pointerup', (e) => {
        const n = clientToNorm(e.clientX, e.clientY);
        state[id] = { type: 'tap', active: false, phase: 'tap', x: n.x, y: n.y, at: performance.now() };
        requestAnimationFrame(() => {
          state[id] = { type: 'tap', active: false, phase: 'idle' };
        });
      });
    }

    if (g.type === 'long-press') {
      let timer = null;
      el.addEventListener('pointerdown', (e) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          const n = clientToNorm(e.clientX, e.clientY);
          state[id] = { type: 'long-press', active: true, phase: 'begin', x: n.x, y: n.y };
          requestAnimationFrame(() => {
            state[id] = { type: 'long-press', active: false, phase: 'idle' };
          });
        }, 500);
      });
      el.addEventListener('pointerup', () => {
        if (timer) clearTimeout(timer);
        timer = null;
      });
      el.addEventListener('pointercancel', () => {
        if (timer) clearTimeout(timer);
        timer = null;
      });
    }

    if (g.type === 'wheel') {
      el.addEventListener(
        'wheel',
        (e) => {
          state[id] = {
            type: 'wheel',
            active: true,
            phase: 'move',
            deltaX: e.deltaX,
            deltaY: e.deltaY,
            ctrlKey: e.ctrlKey,
          };
          requestAnimationFrame(() => {
            state[id] = { type: 'wheel', active: false, phase: 'idle', deltaX: 0, deltaY: 0 };
          });
          e.preventDefault();
        },
        { passive: false },
      );
    }

    if (g.type === 'pinch') {
      // macOS trackpad pinch arrives as wheel with ctrlKey.
      el.addEventListener(
        'wheel',
        (e) => {
          if (!e.ctrlKey) return;
          state[id] = {
            type: 'pinch',
            active: true,
            phase: 'move',
            scale: Math.exp(-e.deltaY * 0.01),
            deltaScale: -e.deltaY * 0.01,
          };
          requestAnimationFrame(() => {
            state[id] = { type: 'pinch', active: false, phase: 'idle', scale: 1, deltaScale: 0 };
          });
          e.preventDefault();
        },
        { passive: false },
      );
    }

    if (g.type === 'rotate') {
      // macOS trackpad two-finger rotate also arrives as wheel with ctrlKey on some hardware.
      // We approximate: horizontal wheel delta → rotation delta in radians.
      el.addEventListener(
        'wheel',
        (e) => {
          state[id] = {
            type: 'rotate',
            active: true,
            phase: 'move',
            deltaRad: e.deltaX * 0.002,
            ctrlKey: e.ctrlKey,
          };
          requestAnimationFrame(() => {
            state[id] = { type: 'rotate', active: false, phase: 'idle', deltaRad: 0 };
          });
          e.preventDefault();
        },
        { passive: false },
      );
    }
  }

  return state;
}

async function loadAndRun(sketchName) {
  let sketch;
  try {
    sketch = await fetchJSON(`/prototypes/${sketchName}/sketch.json`);
  } catch (err) {
    if (err.status === 404) {
      showBanner('sketch not found: ' + sketchName, 'error');
    } else {
      showBanner('failed to load sketch: ' + err.message, 'error');
    }
    return;
  }

  if (sketch.schema !== SCHEMA_VERSION) {
    const msg = 'unknown sketch schema version; expected ' + SCHEMA_VERSION + ', got ' + sketch.schema;
    console.error('[sketchbook]', msg);
    showBanner(msg, 'error');
    return;
  }

  hideBanner();
  els.stage.innerHTML = '';

  const layers = buildLayers(sketch);
  applyViewport(layers);
  window.addEventListener('resize', () => applyViewport(layers));

  const patches = await loadPatches(sketchName, sketch);
  const ordered = topologicalPatchOrder(patches, sketch.wiring ?? []);
  const gestureState = bindGestures(sketch, layers);

  let lastTime = performance.now();
  const frame = (now) => {
    const dt = Math.max(0, Math.min(0.064, (now - lastTime) / 1000));
    lastTime = now;
    feel.sharedSystem.loop(dt);
    for (const p of ordered) {
      try {
        p.impl?.evaluate?.({
          inputs: p.inputs,
          outputs: p.outputs,
          state: p.state,
          layers,
          viewport: { w: window.innerWidth, h: window.innerHeight },
          dt,
          now,
          feel,
        });
      } catch (err) {
        console.error('[sketchbook] patch evaluate failed:', p.id, err);
      }
    }
    propagateWiring(ordered, layers, sketch.wiring ?? [], gestureState);
    feel.updateLayers(denormalize(layers));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Hot-reload: if Vite replaces sketch.json mtime, reload the whole sketch.
  if (import.meta.hot) {
    import.meta.hot.accept();
  }

  console.info('[sketchbook] running', sketchName, {
    layers: Object.keys(layers).length,
    patches: ordered.length,
    wires: (sketch.wiring ?? []).length,
    gestures: (sketch.gestures ?? []).length,
  });
}

// Build a dict the Suffix.js helper expects (absolute pixel xPosition/yPosition).
// Patches write to normalized-ish fields on each layer; here we finalize for the hookup.
function denormalize(layers) {
  const out = {};
  for (const id in layers) {
    const L = layers[id];
    out[id] = {
      domElement: L.domElement,
      width: L.width,
      height: L.height,
      opacity: L.opacity,
      xPosition: L.xPosition * window.innerWidth,
      yPosition: L.yPosition * window.innerHeight,
      scale: L.scale,
      zRotation: L.zRotation,
    };
  }
  return out;
}

// Entry point.
(async function main() {
  const name = sketchNameFromURL();
  if (!name) {
    await showChooser();
    return;
  }
  await loadAndRun(name);
})().catch((err) => {
  console.error('[sketchbook] fatal', err);
  showBanner('fatal: ' + err.message, 'error');
});
