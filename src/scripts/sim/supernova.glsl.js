// Cassiopeia A: a core-collapse supernova and the remnant it leaves behind.
//
// The page opens on the progenitor, a swollen blue supergiant. It collapses, flashes and
// throws out a blast wave. The white-hot ejecta cool into Cas A's clumpy shell: silicon and
// sulphur reds and oranges, a green knot field, purple wisps, a jet punching out of one
// side, and a thin blue forward shock where the blast meets interstellar gas.
export const SUPERNOVA_GLSL = `
uniform float uAge;   // seconds since core collapse; negative while the progenitor still shines
const int STEPS = 64;

vec3 sky(vec3 d) {
  return starfield(d) * 0.8 + galaxyBand(d, normalize(vec3(0.5, 1.0, -0.3))) * 0.5;
}

float shellRadius(float age) {
  return 0.03 + 0.97 * (1.0 - exp(-age / 2.2)) + 0.003 * age;
}

vec3 render(vec3 ro, vec3 rd) {
  vec3 bg = sky(rd);
  float age = uAge;
  float a = max(age, 0.0);

  // Closest approach of the ray to the centre (star / flash / neutron star).
  float tc = max(-dot(ro, rd), 0.0);
  vec3 cp = ro + rd * tc;
  float d2 = dot(cp, cp);

  vec3 core = vec3(0.0);
  if (age < 0.0) {
    // Progenitor: unstable, brightening as collapse approaches.
    float swell = 1.0 + 0.6 * exp(age * 1.5);
    float flicker = 0.85 + 0.15 * sin(uTime * 9.0) * sin(uTime * 5.3);
    core = blackbody(18000.0) * (exp(-d2 * 900.0 / swell) * 12.0 + exp(-d2 * 30.0) * 0.25) * swell * flicker;
  } else {
    float flash = exp(-a * 2.2);
    core = vec3(1.0, 0.97, 0.92) * (exp(-d2 * 150.0) * 40.0 + exp(-d2 * 6.0) * 3.0) * flash;
    core += vec3(0.6, 0.75, 1.0) * exp(-d2 * 20000.0) * 3.0 * smoothstep(1.0, 3.0, a); // neutron star
  }
  if (age < 0.0) return bg + core;

  float R = shellRadius(a);
  float heat = exp(-a / 1.6);
  mat3 orient = rotZ(-0.35) * rotX(0.2) * rotY(uTime * 0.01);
  vec2 hit = sphereHit(ro, rd, R * 1.75);
  if (hit.y < 0.0) return bg + core;

  float t0 = max(hit.x, 0.0), t1 = hit.y;
  float dt = (t1 - t0) / float(STEPS);
  float jitter = hash13(vec3(gl_FragCoord.xy, fract(uTime) * 53.0));
  vec3 jetDir = normalize(vec3(0.55, 0.75, 0.25));

  vec3 col = vec3(0.0);
  float trans = 1.0;
  float transAtCore = 1.0;
  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + jitter) * dt;
    vec3 s = orient * (ro + rd * t) / R;   // shell-normalised coordinates
    float rs = length(s);
    if (t < tc) transAtCore = trans;
    if (rs > 1.75) continue;

    vec4 wn = noise4(s * 1.6 + 3.0);
    vec3 sw = s + (wn.xyz - 0.5) * 0.3;

    // Forward shock: a thin, rippled sheet at the edge of the blast.
    float shockR = 1.0 + (wn.w - 0.5) * 0.14;
    float shock = exp(-pow((rs - shockR) / 0.025, 2.0)) * smoothstep(0.42, 0.68, fbm(sw * 4.0, 3));

    // Ejecta: a lumpy inner shell broken into knots.
    float bump = fbm(sw * 2.2, 3) - 0.5;
    float band = exp(-pow((rs - 0.72 - bump * 0.4) / 0.15, 2.0));
    float knots = smoothstep(0.54, 0.78, fbm(sw * 5.5 + 11.0, 4));
    float ej = band * knots;

    // The jet and a weaker counter-jet, made of streaming knots.
    float ca = dot(s / max(rs, 1e-3), jetDir);
    float jet = (smoothstep(0.93, 0.99, ca) + 0.45 * smoothstep(0.95, 0.995, -ca))
              * smoothstep(1.75, 0.8, rs) * smoothstep(0.5, 1.0, rs)
              * smoothstep(0.45, 0.68, fbm(sw * 7.0 + vec3(0.0, 0.0, -a * 0.05), 3));

    vec4 cn = noise4(sw * 1.25 + 5.0);
    vec3 c = mix(vec3(1.0, 0.2, 0.07), vec3(1.0, 0.6, 0.18), smoothstep(0.4, 0.66, cn.x));
    c = mix(c, vec3(0.3, 1.0, 0.35), smoothstep(0.6, 0.74, cn.y) * 0.85);
    c = mix(c, vec3(0.8, 0.28, 1.0), smoothstep(0.62, 0.78, cn.z) * 0.75);
    c = mix(c, vec3(1.0, 0.9, 0.78), smoothstep(0.8, 1.0, knots) * 0.25);
    vec3 shockCol = vec3(0.4, 0.68, 1.0);

    // Early on everything is white-hot and far brighter; it cools into colour.
    c = mix(c, vec3(1.0, 0.95, 0.88), heat);
    shockCol = mix(shockCol, vec3(1.0), heat);
    float fireball = exp(-rs * rs * 2.5) * heat * 3.0;
    float boost = 1.0 + heat * 10.0;

    vec3 emit = (c * (ej * 11.0 + jet * 6.0) + shockCol * shock * 1.3 + vec3(1.0, 0.9, 0.8) * fireball
              + vec3(0.35, 0.12, 0.5) * exp(-rs * rs * 3.0) * 0.03) * boost;
    float invR = 1.0 / R;   // the same matter in a smaller volume is denser and brighter
    col += trans * emit * dt * invR;
    trans *= exp(-ej * 3.0 * dt * invR);
  }
  return col + core * transAtCore + trans * bg;
}
`;
