// prototypes/_parametric-engine/engine-core.mjs
//
// Pure ES module for the parametric snap engine. This is the runtime
// counterpart of the top-level /patches/*.js Kami files (the 1:1 Swift
// port targets). Every prototype (feel-snap, parametric-snap,
// template-snap) imports from this module via small per-layer wrapper
// files in its own patches/ folder.
//
// COORDINATE CONVENTION — matches the runtime exactly:
//   - Positions, sizes, and snap radii are NORMALIZED [0..1] over the
//     viewport.
//   - A layer's static spec position (spec.x, spec.y) is applied via CSS
//     left/top in applyViewport at mount time.
//   - During the frame loop, patches write to L.xPosition / L.yPosition
//     as NORMALIZED OFFSETS from spec position (0 = layer stays at spec
//     position; 0.1 = shift 10% of viewport width right).
//   - The runtime's denormalize() step multiplies those by viewport px
//     before feel.updateLayers applies translate3d(xPosition_px, ...).
//
// Exports:
//   goldenRatioFoundation, thirdsFoundation, halvesFoundation
//   bboxTargets
//   snapResolve
//   rotationCardinalSnap
//   Foundations                  (string → foundation fn lookup table)
//   createSceneSnapPatch({...})  (runtime patch factory)
//   createRotationSnapPatch({...})

const PHI = 1.6180339887;

// ─── Foundations ─────────────────────────────────────────────────────────────

export function goldenRatioFoundation({ showCenter = false } = {}) {
  const A = 1 / PHI; // ≈ 0.382
  const B = 1 - A;   // ≈ 0.618
  const guides = [
    { axis: 'vertical',   value: A, key: 'v-phi-1' },
    { axis: 'vertical',   value: B, key: 'v-phi-2' },
    { axis: 'horizontal', value: A, key: 'h-phi-1' },
    { axis: 'horizontal', value: B, key: 'h-phi-2' },
  ];
  if (showCenter) {
    guides.push({ axis: 'vertical',   value: 0.5, key: 'v-center' });
    guides.push({ axis: 'horizontal', value: 0.5, key: 'h-center' });
  }
  return { guides, targets: guidesToTargets(guides) };
}

export function thirdsFoundation({ showCenter = false } = {}) {
  const A = 1 / 3;
  const B = 2 / 3;
  const guides = [
    { axis: 'vertical',   value: A, key: 'v-third-1' },
    { axis: 'vertical',   value: B, key: 'v-third-2' },
    { axis: 'horizontal', value: A, key: 'h-third-1' },
    { axis: 'horizontal', value: B, key: 'h-third-2' },
  ];
  if (showCenter) {
    guides.push({ axis: 'vertical',   value: 0.5, key: 'v-center' });
    guides.push({ axis: 'horizontal', value: 0.5, key: 'h-center' });
  }
  const targets = guidesToTargets(guides);
  // Bonus: the four "power points" as explicit point targets.
  targets.push({ kind: 'point', geometry: { x: A, y: A }, priority: 1, ownerId: 'foundation', role: 'power-tl' });
  targets.push({ kind: 'point', geometry: { x: B, y: A }, priority: 1, ownerId: 'foundation', role: 'power-tr' });
  targets.push({ kind: 'point', geometry: { x: A, y: B }, priority: 1, ownerId: 'foundation', role: 'power-bl' });
  targets.push({ kind: 'point', geometry: { x: B, y: B }, priority: 1, ownerId: 'foundation', role: 'power-br' });
  return { guides, targets };
}

export function halvesFoundation() {
  const guides = [
    { axis: 'vertical',   value: 0.5, key: 'v-half' },
    { axis: 'horizontal', value: 0.5, key: 'h-half' },
  ];
  const targets = guidesToTargets(guides);
  targets.push({ kind: 'point', geometry: { x: 0.5, y: 0.5 }, priority: 1, ownerId: 'foundation', role: 'center' });
  return { guides, targets };
}

function guidesToTargets(guides) {
  return guides.map((g) => ({
    kind: 'line',
    geometry: { axis: g.axis === 'vertical' ? 'x' : 'y', value: g.value },
    priority: 1,
    ownerId: 'foundation',
    role: g.key,
  }));
}

export const Foundations = {
  golden: goldenRatioFoundation,
  thirds: thirdsFoundation,
  halves: halvesFoundation,
};

// ─── Layer bbox target provider (v1 default SnapTargetProvider) ──────────────

export function bboxTargets({ id, x, y, w, h }) {
  const halfW = w / 2;
  const halfH = h / 2;
  const L = x - halfW, R = x + halfW, CX = x;
  const T = y - halfH, B = y + halfH, CY = y;
  return [
    { kind: 'line',  geometry: { axis: 'x', value: L  }, priority: 2, ownerId: id, role: 'left-edge'   },
    { kind: 'line',  geometry: { axis: 'x', value: CX }, priority: 2, ownerId: id, role: 'center-x'    },
    { kind: 'line',  geometry: { axis: 'x', value: R  }, priority: 2, ownerId: id, role: 'right-edge'  },
    { kind: 'line',  geometry: { axis: 'y', value: T  }, priority: 2, ownerId: id, role: 'top-edge'    },
    { kind: 'line',  geometry: { axis: 'y', value: CY }, priority: 2, ownerId: id, role: 'center-y'    },
    { kind: 'line',  geometry: { axis: 'y', value: B  }, priority: 2, ownerId: id, role: 'bottom-edge' },
    { kind: 'point', geometry: { x: L,  y: T  }, priority: 2, ownerId: id, role: 'tl-corner' },
    { kind: 'point', geometry: { x: R,  y: T  }, priority: 2, ownerId: id, role: 'tr-corner' },
    { kind: 'point', geometry: { x: L,  y: B  }, priority: 2, ownerId: id, role: 'bl-corner' },
    { kind: 'point', geometry: { x: R,  y: B  }, priority: 2, ownerId: id, role: 'br-corner' },
    { kind: 'point', geometry: { x: CX, y: CY }, priority: 2, ownerId: id, role: 'center'    },
  ];
}

// ─── Snap resolver — the orchestrator ────────────────────────────────────────

export function snapResolve({ rawX, rawY, targets, radius = 0.025 }) {
  let bestXDist = Infinity, bestXTarget = null;
  let bestYDist = Infinity, bestYTarget = null;
  let bestPointDist = Infinity, bestPointTarget = null;

  for (const t of targets) {
    if (!t || !t.geometry) continue;
    if (t.kind === 'line') {
      if (t.geometry.axis === 'x') {
        const dx = Math.abs(rawX - t.geometry.value);
        if (dx < bestXDist) { bestXDist = dx; bestXTarget = t; }
      } else if (t.geometry.axis === 'y') {
        const dy = Math.abs(rawY - t.geometry.value);
        if (dy < bestYDist) { bestYDist = dy; bestYTarget = t; }
      }
    } else if (t.kind === 'point') {
      const pdx = rawX - t.geometry.x;
      const pdy = rawY - t.geometry.y;
      const d = Math.sqrt(pdx * pdx + pdy * pdy);
      if (d < bestPointDist) { bestPointDist = d; bestPointTarget = t; }
    }
  }

  let snappedX = rawX, snappedY = rawY;
  let didSnap = false, strength = 0;
  const activeGuides = [];

  // Point targets win if within radius — they pull both axes cleanly.
  if (bestPointTarget && bestPointDist <= radius) {
    snappedX = bestPointTarget.geometry.x;
    snappedY = bestPointTarget.geometry.y;
    didSnap = true;
    strength = 1 - (bestPointDist / radius);
    activeGuides.push(bestPointTarget);
  } else {
    if (bestXTarget && bestXDist <= radius) {
      snappedX = bestXTarget.geometry.value;
      didSnap = true;
      strength = Math.max(strength, 1 - (bestXDist / radius));
      activeGuides.push(bestXTarget);
    }
    if (bestYTarget && bestYDist <= radius) {
      snappedY = bestYTarget.geometry.value;
      didSnap = true;
      strength = Math.max(strength, 1 - (bestYDist / radius));
      activeGuides.push(bestYTarget);
    }
  }

  return { snappedX, snappedY, didSnap, strength, activeGuides };
}

// ─── Rotation cardinal snap (ported from Swift) ──────────────────────────────

export function rotationCardinalSnap({ angleDeg, threshold = 5 }) {
  const norm = (a) => {
    let x = a % 360;
    if (x < 0) x += 360;
    return x;
  };
  const cardinals = [0, 90, 180, 270, -90, -180, -270, 360, -360];
  for (const c of cardinals) {
    if (Math.abs(angleDeg - c) <= threshold) {
      return { snapped: norm(c), didSnap: true };
    }
  }
  return { snapped: norm(angleDeg), didSnap: false };
}

// ─── Runtime patch factories ─────────────────────────────────────────────────
//
// The runtime doesn't pass the patch spec into evaluate(), so we use
// factory functions to bake the target layer id into a closure. Each
// prototype has tiny per-layer wrapper files that import one of these and
// export the result as the patch's default.

export function createSceneSnapPatch({
  layerId,
  foundationType = 'golden',
  snapRadius = 0.025,
}) {
  return {
    evaluate({ inputs, outputs, state, layers }) {
      if (!state.initialized) {
        state.baseX = 0;
        state.baseY = 0;
        state.initialized = true;
      }

      const touch = inputs.touch;
      const dragged = layers[layerId];
      if (!dragged) {
        outputs.x = state.baseX;
        outputs.y = state.baseY;
        outputs.strength = 0;
        return;
      }

      const specX = dragged.spec.x;
      const specY = dragged.spec.y;

      if (touch && touch.active && (touch.phase === 'begin' || touch.phase === 'move')) {
        // Raw desired position = spec + committed base + live gesture delta
        const rawX = specX + state.baseX + (touch.deltaX ?? 0);
        const rawY = specY + state.baseY + (touch.deltaY ?? 0);

        // Collect targets: foundation first, then every non-self, non-static layer
        const foundationFn =
          (inputs.foundationType && Foundations[inputs.foundationType]) ||
          Foundations[foundationType] ||
          Foundations.golden;
        const foundationData = foundationFn();
        const targets = [...foundationData.targets];

        for (const id in layers) {
          if (id === layerId) continue;
          const L = layers[id];
          if (L.spec.nonSnap) continue; // static guide layers opt out
          const sibX = L.spec.x + (L.xPosition || 0);
          const sibY = L.spec.y + (L.yPosition || 0);
          targets.push(...bboxTargets({ id, x: sibX, y: sibY, w: L.spec.w, h: L.spec.h }));
        }

        const radius =
          typeof inputs.snapRadius === 'number' ? inputs.snapRadius : snapRadius;
        const result = snapResolve({ rawX, rawY, targets, radius });

        // Output the DELTA from spec position — this is what L.xPosition expects
        outputs.x = result.snappedX - specX;
        outputs.y = result.snappedY - specY;
        outputs.strength = result.strength;
        outputs.didSnap = result.didSnap;
      } else if (touch && touch.phase === 'end') {
        // Commit the current snapped offset as the new base
        state.baseX = outputs.x ?? state.baseX;
        state.baseY = outputs.y ?? state.baseY;
        outputs.x = state.baseX;
        outputs.y = state.baseY;
        outputs.strength = 0;
        outputs.didSnap = false;
      } else {
        // Idle — hold at committed base
        outputs.x = state.baseX;
        outputs.y = state.baseY;
        outputs.strength = 0;
        outputs.didSnap = false;
      }
    },
  };
}

export function createRotationSnapPatch({ layerId, threshold = 5 }) {
  return {
    evaluate({ inputs, outputs, state, layers }) {
      if (!state.initialized) {
        state.currentAngleDeg = 0;
        state.initialized = true;
      }
      const rot = inputs.rotate;
      const dragged = layers[layerId];
      if (!dragged) {
        outputs.rotation = state.currentAngleDeg;
        return;
      }
      if (rot && rot.active && rot.phase === 'move') {
        // Runtime's rotate gesture emits deltaRad per frame (from wheel).
        const deltaDeg = (rot.deltaRad || 0) * (180 / Math.PI);
        state.currentAngleDeg += deltaDeg;
      }
      const { snapped, didSnap } = rotationCardinalSnap({
        angleDeg: state.currentAngleDeg,
        threshold,
      });
      outputs.rotation = didSnap ? snapped : state.currentAngleDeg;
      outputs.didSnap = didSnap;
    },
  };
}
