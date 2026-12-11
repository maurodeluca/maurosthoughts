import { createSimulation } from './sim/engine.js';
import { SUPERNOVA_GLSL } from './sim/supernova.glsl.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Open on the progenitor star for a few seconds before it goes; reduced motion skips the flash.
let detonateAt = reducedMotion ? -60 : 3;

createSimulation({
  canvas: document.querySelector('canvas'),
  shader: SUPERNOVA_GLSL,
  camera: { distance: 3.3, minDistance: 1.3, maxDistance: 9, theta: -0.4, phi: 0.18, fov: 50, autoRotate: 0.04 },
  // The flash briefly dazzles, then exposure settles.
  post: {
    exposure: (s) => 1.0 / (1.0 + 2.5 * Math.exp(-Math.max(s.time - detonateAt, 0) * 0.9) * (s.time > detonateAt ? 1 : 0)),
    bloom: 0.65,
    threshold: 0.8,
  },
  uniforms: (gl, p, s) => gl.uniform1f(p.u('uAge'), s.time - detonateAt),
  // Tap or click to watch it go again.
  onTap: (s) => { if (!reducedMotion) detonateAt = s.time + 1.5; },
});
