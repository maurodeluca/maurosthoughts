import { createSimulation } from './sim/engine.js';
import { NEBULA_GLSL } from './sim/nebula.glsl.js';

createSimulation({
  canvas: document.querySelector('canvas'),
  shader: NEBULA_GLSL,
  camera: { distance: 3.1, minDistance: 1.2, maxDistance: 8, theta: 0.3, phi: 0.2, fov: 50, autoRotate: 0.05 },
  post: { exposure: 1.0, bloom: 0.55, threshold: 0.8 },
});
