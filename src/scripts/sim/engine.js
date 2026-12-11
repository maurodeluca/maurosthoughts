// Shared WebGL2 renderer for the simulation pages.
//
// Each simulation supplies a GLSL function `vec3 render(vec3 ro, vec3 rd)` returning HDR
// radiance for a camera ray. The engine handles the rest: an orbit camera (mouse, wheel,
// touch, pinch, inertia, idle auto-rotate), a tileable 3D noise texture, an HDR target,
// bloom, ACES tone mapping, grain and vignette, and dynamic resolution so phones stay smooth.

import { createNoiseVolume, NOISE_SIZE } from './noise.js';
import { COMMON_GLSL } from './common.glsl.js';

const FULLSCREEN_VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const SCENE_MAIN = `
in vec2 vUv;
out vec4 fragColor;
void main() {
  // The shorter screen side spans the field of view, so portrait phones see the whole subject.
  vec2 p = (vUv - 0.5) * uRes / min(uRes.x, uRes.y);
  vec3 rd = normalize(uCamMat * vec3(p * uFov, -1.0));
  vec3 col = render(uCamPos, rd);
  fragColor = vec4(max(col, 0.0) * uHdrScale, 1.0);
}`;

// Dual-filter (Kawase) bloom: cheap, wide and stable.
const DOWN_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThreshold; uniform float uFirst;
vec3 prefilter(vec3 c) {
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + 0.5, 0.0, 1.0);
  soft = soft * soft * 0.5;
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  return c * contrib;
}
void main() {
  vec2 o = uTexel * 0.5;
  vec3 c = texture(uTex, vUv).rgb * 4.0;
  c += texture(uTex, vUv + vec2(-o.x, -o.y)).rgb;
  c += texture(uTex, vUv + vec2( o.x, -o.y)).rgb;
  c += texture(uTex, vUv + vec2(-o.x,  o.y)).rgb;
  c += texture(uTex, vUv + vec2( o.x,  o.y)).rgb;
  c /= 8.0;
  if (uFirst > 0.5) c = prefilter(c);
  fragColor = vec4(c, 1.0);
}`;

const UP_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uTex; uniform vec2 uTexel;
void main() {
  vec2 o = uTexel * 0.5;
  vec3 c = vec3(0.0);
  c += texture(uTex, vUv + vec2(-o.x * 2.0, 0.0)).rgb;
  c += texture(uTex, vUv + vec2(-o.x, o.y)).rgb * 2.0;
  c += texture(uTex, vUv + vec2(0.0, o.y * 2.0)).rgb;
  c += texture(uTex, vUv + vec2(o.x, o.y)).rgb * 2.0;
  c += texture(uTex, vUv + vec2(o.x * 2.0, 0.0)).rgb;
  c += texture(uTex, vUv + vec2(o.x, -o.y)).rgb * 2.0;
  c += texture(uTex, vUv + vec2(0.0, -o.y * 2.0)).rgb;
  c += texture(uTex, vUv + vec2(-o.x, -o.y)).rgb * 2.0;
  fragColor = vec4(c / 12.0, 1.0);
}`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uScene; uniform sampler2D uBloom;
uniform float uExposure; uniform float uBloomStrength; uniform float uInvHdrScale;
uniform float uTime; uniform vec2 uRes; uniform float uAberration;

vec3 aces(vec3 x) {
  // Narkowicz fit of the ACES filmic curve.
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

void main() {
  vec2 d = vUv - 0.5;
  // Subtle lens chromatic aberration toward the edges.
  vec2 ca = d * dot(d, d) * uAberration;
  vec3 scene;
  scene.r = texture(uScene, vUv - ca).r;
  scene.g = texture(uScene, vUv).g;
  scene.b = texture(uScene, vUv + ca).b;
  vec3 col = (scene + texture(uBloom, vUv).rgb * uBloomStrength) * uInvHdrScale;
  col = aces(col * uExposure);
  col *= 1.0 - smoothstep(0.35, 1.05, length(d * vec2(uRes.x / uRes.y, 1.0)) * 0.9) * 0.55;
  col = pow(col, vec3(1.0 / 2.2));
  // Film grain also dithers away banding in dark gradients.
  col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) / 96.0;
  fragColor = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s) || 'shader compile failed');
  }
  return s;
}

function program(gl, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, FULLSCREEN_VS));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link failed');
  const cache = new Map();
  p.u = (name) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
    return cache.get(name);
  };
  return p;
}

function showUnsupported(canvas, message) {
  const note = document.createElement('div');
  note.textContent = message;
  note.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;'
    + 'padding:2rem;text-align:center;color:#c7b2b5;font:14px "Courier New",monospace;letter-spacing:.1em;';
  canvas.replaceWith(note);
}

/**
 * @param {object} opts
 * @param {HTMLCanvasElement} opts.canvas
 * @param {string} opts.shader  GLSL defining `vec3 render(vec3 ro, vec3 rd)` (may declare extra uniforms)
 * @param {object} [opts.camera] { distance, minDistance, maxDistance, theta, phi, minPhi, maxPhi, fov (deg), autoRotate, portraitDistance }
 * @param {object} [opts.post]   { exposure (number or fn(state)), bloom, threshold, aberration }
 * @param {(gl, prog, state) => void} [opts.uniforms]  set per-frame custom uniforms
 * @param {(state) => void} [opts.onTap]  tap/click without dragging
 */
export function createSimulation(opts) {
  const { canvas } = opts;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) {
    showUnsupported(canvas, 'this simulation needs WebGL 2, which this browser does not support.');
    return null;
  }

  // HDR render targets need float colour buffers; fall back to 8-bit with pre-scaled values.
  const hdr = !!gl.getExtension('EXT_color_buffer_float');
  const hdrScale = hdr ? 1.0 : 0.125;
  const internalFormat = hdr ? gl.RGBA16F : gl.RGBA8;
  const texType = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  let sceneProg, downProg, upProg, compProg;
  try {
    sceneProg = program(gl, COMMON_GLSL + opts.shader + SCENE_MAIN);
    downProg = program(gl, DOWN_FS);
    upProg = program(gl, UP_FS);
    compProg = program(gl, COMPOSITE_FS);
  } catch (err) {
    console.error(err);
    showUnsupported(canvas, 'this simulation could not start on this device.');
    return null;
  }

  // Fullscreen quad.
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // 3D noise volume (tileable), sampled with hardware trilinear filtering.
  const noiseTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, noiseTex);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, createNoiseVolume());
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, axis, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  function target(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, gl.RGBA, texType, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }
  function freeTarget(t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }

  // ── Sizing & dynamic resolution ──────────────────────────────────────────
  const BLOOM_LEVELS = 6;
  let scene = null, mips = [];
  let renderScale = matchMedia('(max-width: 768px)').matches ? 0.6 : 0.85;
  let sceneW = 0, sceneH = 0;

  function allocate() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    const base = Math.min(dpr, 1.5);
    const w = Math.max(64, Math.round(innerWidth * base * renderScale));
    const h = Math.max(64, Math.round(innerHeight * base * renderScale));
    if (w === sceneW && h === sceneH) return;
    sceneW = w; sceneH = h;
    if (scene) freeTarget(scene);
    mips.forEach(freeTarget);
    scene = target(w, h);
    mips = [];
    let mw = w, mh = h;
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
      mips.push(target(mw, mh));
    }
  }
  addEventListener('resize', allocate);
  allocate();

  // Adjust render scale to hold ~50–60fps, re-measuring every 40 frames. If a drop in
  // resolution doesn't speed things up, the frame rate is capped (e.g. iOS Low Power Mode
  // runs at 30fps), so undo it and stop going lower rather than blurring for nothing.
  let frameTimes = [];
  let floor = 0.35;
  let lastDrop = null;
  function adaptResolution(dt) {
    frameTimes.push(dt);
    if (frameTimes.length < 40) return;
    frameTimes.sort((a, b) => a - b);
    const median = frameTimes[frameTimes.length >> 1];
    frameTimes = [];
    let next = renderScale;
    if (median > 21) {
      if (lastDrop && median > lastDrop.median * 0.92) {
        next = lastDrop.scale;
        floor = next;
        lastDrop = null;
      } else if (renderScale > floor) {
        lastDrop = { scale: renderScale, median };
        next = renderScale * 0.85;
      }
    } else {
      lastDrop = null;
      if (median < 14) next = renderScale * 1.08;
    }
    next = Math.min(1, Math.max(floor, next));
    if (Math.abs(next - renderScale) / renderScale > 0.04) { renderScale = next; allocate(); }
  }

  // Touch screens pinch rather than scroll.
  const hint = document.getElementById('ui');
  if (hint && matchMedia('(pointer: coarse)').matches) hint.innerHTML = hint.innerHTML.replace(/scroll to zoom/i, 'Pinch to zoom');

  // ── Orbit camera ─────────────────────────────────────────────────────────
  const cam = Object.assign({
    distance: 4, minDistance: 1.5, maxDistance: 12, theta: 0.6, phi: 0.25,
    minPhi: -1.35, maxPhi: 1.35, fov: 50, autoRotate: 0.04, portraitDistance: 1,
  }, opts.camera);
  const portrait = () => innerWidth < innerHeight;
  const state = {
    theta: cam.theta, phi: cam.phi, distance: cam.distance * (portrait() ? cam.portraitDistance : 1),
    vTheta: 0, vPhi: 0, time: 0, lastInput: -1e9,
  };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let targetDistance = state.distance;
  const clampDistance = (d) => Math.min(cam.maxDistance, Math.max(cam.minDistance, d));

  const pointers = new Map();
  let pinchStart = 0, pinchDistance = 0, moved = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
      pinchDistance = targetDistance;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    prev.x = e.clientX; prev.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    state.lastInput = performance.now();
    if (pointers.size === 1) {
      state.vTheta = -dx * 0.005;
      state.vPhi = dy * 0.004;
      state.theta += state.vTheta;
      state.phi = Math.min(cam.maxPhi, Math.max(cam.minPhi, state.phi + state.vPhi));
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart > 0 && d > 0) targetDistance = clampDistance(pinchDistance * pinchStart / d);
    }
  });
  const release = (e) => {
    if (pointers.size === 1 && moved < 6 && opts.onTap) opts.onTap(state);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = 0;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); pinchStart = 0; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    state.lastInput = performance.now();
    targetDistance = clampDistance(targetDistance * Math.exp(e.deltaY * 0.0012));
  }, { passive: false });

  function cameraBasis() {
    const cp = Math.cos(state.phi), sp = Math.sin(state.phi);
    const pos = [state.distance * cp * Math.sin(state.theta), state.distance * sp, state.distance * cp * Math.cos(state.theta)];
    const len = Math.hypot(...pos);
    const back = pos.map((v) => v / len); // camera looks at the origin
    let right = [back[2], 0, -back[0]];
    const rl = Math.hypot(...right) || 1;
    right = right.map((v) => v / rl);
    const up = [
      back[1] * right[2] - back[2] * right[1],
      back[2] * right[0] - back[0] * right[2],
      back[0] * right[1] - back[1] * right[0],
    ];
    return { pos, mat: [...right, ...up, ...back] };
  }

  // ── Frame loop ───────────────────────────────────────────────────────────
  const post = Object.assign({ exposure: 1, bloom: 0.6, threshold: 1.0, aberration: 0.006 }, opts.post);
  let last = performance.now();
  let running = true;

  function draw(prog, dst, setup) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
    gl.viewport(0, 0, dst ? dst.w : canvas.width, dst ? dst.h : canvas.height);
    gl.useProgram(prog);
    setup(prog);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function bindTexture(prog, name, unit, tex, is3d = false) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(is3d ? gl.TEXTURE_3D : gl.TEXTURE_2D, tex);
    gl.uniform1i(prog.u(name), unit);
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(now - last, 100);
    last = now;
    adaptResolution(dt);

    const slow = reducedMotion.matches ? 0.25 : 1;
    state.time += (dt / 1000) * slow;

    // Inertia after release, then a slow drift once the user has been idle for a while.
    if (pointers.size === 0) {
      state.theta += state.vTheta;
      state.phi = Math.min(cam.maxPhi, Math.max(cam.minPhi, state.phi + state.vPhi));
      state.vTheta *= 0.93; state.vPhi *= 0.9;
      const idle = now - state.lastInput > 4000;
      if (idle && !reducedMotion.matches) state.theta += cam.autoRotate * (dt / 1000);
    }
    state.distance += (targetDistance - state.distance) * Math.min(1, dt / 120);

    const { pos, mat } = cameraBasis();
    gl.bindVertexArray(vao);

    draw(sceneProg, scene, (p) => {
      gl.uniform2f(p.u('uRes'), scene.w, scene.h);
      gl.uniform1f(p.u('uTime'), state.time);
      gl.uniform3f(p.u('uCamPos'), pos[0], pos[1], pos[2]);
      gl.uniformMatrix3fv(p.u('uCamMat'), false, mat);
      gl.uniform1f(p.u('uFov'), Math.tan((cam.fov * Math.PI) / 360) * 2);
      gl.uniform1f(p.u('uHdrScale'), hdrScale);
      bindTexture(p, 'uNoise', 0, noiseTex, true);
      if (opts.uniforms) opts.uniforms(gl, p, state);
    });

    // Bloom: progressive downsample, then upsample back up accumulating light.
    let src = scene;
    mips.forEach((m, i) => {
      draw(downProg, m, (p) => {
        bindTexture(p, 'uTex', 0, src.tex);
        gl.uniform2f(p.u('uTexel'), 1 / src.w, 1 / src.h);
        gl.uniform1f(p.u('uThreshold'), post.threshold * hdrScale);
        gl.uniform1f(p.u('uFirst'), i === 0 ? 1 : 0);
      });
      src = m;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = mips.length - 1; i > 0; i--) {
      const from = mips[i], to = mips[i - 1];
      draw(upProg, to, (p) => {
        bindTexture(p, 'uTex', 0, from.tex);
        gl.uniform2f(p.u('uTexel'), 1 / from.w, 1 / from.h);
      });
    }
    gl.disable(gl.BLEND);

    const exposure = typeof post.exposure === 'function' ? post.exposure(state) : post.exposure;
    draw(compProg, null, (p) => {
      bindTexture(p, 'uScene', 0, scene.tex);
      bindTexture(p, 'uBloom', 1, mips[0].tex);
      gl.uniform1f(p.u('uExposure'), exposure);
      gl.uniform1f(p.u('uBloomStrength'), post.bloom);
      gl.uniform1f(p.u('uInvHdrScale'), 1 / hdrScale);
      gl.uniform1f(p.u('uTime'), state.time);
      gl.uniform2f(p.u('uRes'), canvas.width, canvas.height);
      gl.uniform1f(p.u('uAberration'), post.aberration);
    });
  }

  // Pause entirely while the tab is hidden.
  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) { last = performance.now(); requestAnimationFrame(frame); }
  });
  requestAnimationFrame(frame);

  return { state, gl };
}
