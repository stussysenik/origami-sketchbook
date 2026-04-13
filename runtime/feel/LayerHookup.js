// runtime/feel/LayerHookup.js
//
// Ported from ~/Desktop/origami/Origami Plugin/Code Export/Suffix.js
// in facebookarchive/origami (MIT-licensed). See ATTRIBUTION.md.
//
// This is the helper Origami Studio emits when you Code Export a
// prototype. The transform() shape is the exact CSS string Origami
// targets for iOS / Android / JS viewers, and the layer walker is the
// same read-positions-then-write-styles pattern Studio uses on every
// tick.

export function transform(el, xlatX, xlatY, scale, rot) {
  xlatX = typeof xlatX === 'undefined' ? 0 : xlatX;
  xlatY = typeof xlatY === 'undefined' ? 0 : xlatY;
  scale = typeof scale === 'undefined' ? 1 : scale;
  rot = typeof rot === 'undefined' ? 0 : rot;
  const xfrm =
    'translate3d(' +
    xlatX +
    'px, ' +
    xlatY +
    'px, 0px) scale3d(' +
    scale +
    ', ' +
    scale +
    ', 1) rotate(' +
    rot +
    'deg)';
  el.style.transform = xfrm;
}

export function updateLayers(layers) {
  for (const name in layers) {
    const layer = layers[name];
    const el = layer.domElement;
    if (!el) continue;
    if (layer.width != null) el.style.width = layer.width + 'px';
    if (layer.height != null) el.style.height = layer.height + 'px';
    if (layer.opacity != null) el.style.opacity = layer.opacity;
    transform(el, layer.xPosition, layer.yPosition, layer.scale, layer.zRotation);
  }
}
