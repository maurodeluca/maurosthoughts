import { createSimulation } from './sim/engine.js';
import { BLACKHOLE_GLSL } from './sim/blackhole.glsl.js';

createSimulation({
  canvas: document.querySelector('canvas'),
  shader: BLACKHOLE_GLSL,
  camera: { distance: 26, minDistance: 7, maxDistance: 60, theta: 0.4, phi: 0.11, minPhi: -1.3, maxPhi: 1.3, fov: 46, autoRotate: 0.025, portraitDistance: 1.3 },
  post: { exposure: 0.95, bloom: 0.7, threshold: 0.9 },
});
