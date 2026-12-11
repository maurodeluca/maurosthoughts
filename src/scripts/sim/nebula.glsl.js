// The Crab Nebula (M1): a pulsar wind nebula, raymarched as a volume.
//
// An egg-shaped cage of glowing filaments (hydrogen-alpha reds, sulphur oranges, a little
// oxygen green near the edge) wraps a diffuse blue synchrotron glow. At the centre the Crab
// pulsar flashes, driving ripples ("wisps") out through its equatorial plane and faint jets
// along its spin axis.
export const NEBULA_GLSL = `
const vec3 AXES = vec3(1.0, 0.7, 0.78);
const int STEPS = 72;

vec3 sky(vec3 d) {
  return starfield(d) * 0.8 + galaxyBand(d, normalize(vec3(-0.4, 1.0, 0.2))) * 0.5;
}

vec3 render(vec3 ro, vec3 rd) {
  vec3 bg = sky(rd);
  mat3 orient = rotZ(0.5) * rotX(0.3);
  vec2 hit = sphereHit(ro, rd, 1.3);

  // The pulsar: a point at the origin, flashing.
  float tc = max(-dot(ro, rd), 0.0);
  vec3 cp = ro + rd * tc;
  float d2 = dot(cp, cp);
  float pulse = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(uTime * TAU * 0.8), 14.0);
  vec3 pulsar = vec3(0.75, 0.85, 1.0) * (exp(-d2 * 4000.0) * 30.0 + exp(-d2 * 90.0) * 0.5) * pulse;

  if (hit.y < 0.0) return bg;

  float t0 = max(hit.x, 0.0), t1 = hit.y;
  float dt = (t1 - t0) / float(STEPS);
  float jitter = hash13(vec3(gl_FragCoord.xy, fract(uTime) * 61.0));

  vec3 col = vec3(0.0);
  float trans = 1.0;
  float transAtPulsar = 1.0;
  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + jitter) * dt;
    vec3 q = orient * (ro + rd * t);
    // Gentle domain warp so the filaments curl, drifting very slowly. The w channel
    // roughens the outline so the nebula isn't a perfect egg.
    vec4 warp = noise4(q * 1.3 + vec3(0.0, 0.0, uTime * 0.008));
    vec3 w = warp.xyz - 0.5;
    float rq = length(q / AXES) + (warp.w - 0.5) * 0.45;
    if (rq > 1.06) { if (t < tc) transAtPulsar = trans; continue; }

    vec3 qw = q + w * 0.38;

    float fil = smoothstep(0.35, 0.9, ridged(qw * 3.0 + 2.0, 4));
    fil *= fil;
    float shell = smoothstep(1.02, 0.8, rq) * smoothstep(0.22, 0.72, rq);
    float filD = fil * shell;

    vec4 cn = noise4(qw * 1.05 + 7.0);
    vec3 filCol = mix(vec3(1.0, 0.16, 0.06), vec3(1.0, 0.55, 0.18), smoothstep(0.38, 0.68, cn.y));
    filCol = mix(filCol, vec3(0.25, 1.0, 0.55), smoothstep(0.6, 0.78, cn.z) * smoothstep(0.65, 1.0, rq) * 0.8);
    filCol = mix(filCol, vec3(1.0, 0.88, 0.7), smoothstep(0.55, 0.85, fil));

    // Synchrotron glow from electrons spiralling in the pulsar's magnetic field.
    float sync = exp(-rq * rq * 2.4) * (0.35 + 1.1 * fbm(q * 2.6 - uTime * 0.015, 3));
    vec3 syncCol = mix(vec3(0.22, 0.38, 1.0), vec3(0.7, 0.8, 1.0), exp(-rq * rq * 8.0));

    // Wisps: ripples racing outward in the equatorial plane; jets along the spin axis.
    float rho = length(q.xz);
    float wave = fract(rho * 5.0 - uTime * 0.22);
    float wisps = exp(-q.y * q.y * 90.0) * smoothstep(0.5, 0.04, rho) * pow(wave, 8.0) * 2.2;
    float jet = exp(-rho * rho * 600.0) * smoothstep(0.55, 0.02, abs(q.y)) * 1.2;

    vec3 emit = filCol * filD * 9.0 + syncCol * sync * 0.45 + vec3(0.55, 0.75, 1.0) * (wisps + jet);
    col += trans * emit * dt;
    trans *= exp(-filD * 9.0 * dt);   // dusty filaments dim what lies behind them
    if (t < tc) transAtPulsar = trans;
  }
  return col + pulsar * transAtPulsar + trans * bg;
}
`;
