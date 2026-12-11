// Schwarzschild black hole with a thin accretion disk.
//
// Units: the Schwarzschild radius is 1. Light rays are integrated along true null geodesics
// (x'' = -3/2 h² x / r⁵), so lensing, the photon ring and the disk image wrapping over and
// under the shadow all emerge from the physics rather than being painted on. The disk emits
// as a blackbody with a Novikov–Thorne-like temperature profile, Doppler-beamed and
// gravitationally redshifted.
export const BLACKHOLE_GLSL = `
const float R_ISCO = 3.0;   // innermost stable circular orbit (3 r_s)
const float R_OUT = 14.0;
const int STEPS = 260;

vec3 sky(vec3 d) {
  vec3 bandNormal = normalize(vec3(0.25, 1.0, 0.45));
  return starfield(d) + galaxyBand(d, bandNormal) + vec3(0.0006, 0.0005, 0.001);
}

// Emission and opacity of the disk at a crossing point, seen along photon direction 'dir'.
vec4 diskSample(vec3 p, vec3 dir) {
  float r = length(p.xz);
  if (r < R_ISCO || r > R_OUT) return vec4(0.0);

  // Keplerian orbital speed (as a fraction of c) and the resulting Doppler factor.
  float beta = sqrt(0.5 / (r - 1.0));
  float gamma = 1.0 / sqrt(1.0 - beta * beta);
  vec3 vel = normalize(vec3(-p.z, 0.0, p.x));
  float cosTheta = dot(vel, -normalize(dir));           // toward the observer is positive
  float doppler = 1.0 / (gamma * (1.0 - beta * cosTheta));
  float g = doppler * sqrt(1.0 - 1.0 / r);              // plus gravitational redshift

  // Temperature: zero at the ISCO, peaks just outside it, falls as r^-3/4.
  float x = r / R_ISCO;
  float profile = pow(x, -0.75) * pow(max(1.0 - sqrt(1.0 / x), 0.0), 0.25) / 0.488; // peak = 1
  float temp = 5200.0 * profile;

  // Turbulent gas, sheared by differential rotation (inner orbits are faster).
  float omega = beta / r;
  float ang = atan(p.z, p.x) - uTime * omega * 6.0;
  vec3 q = vec3(cos(ang) * r, sin(ang) * r, r * 0.35);
  float gas = fbm(q * 0.9, 5);
  float streaks = fbm(vec3(r * 2.2, cos(ang) * 1.5, sin(ang) * 1.5), 3);
  float rings = 0.65 + 0.35 * noise(vec3(r * 3.0, 0.5, 2.0));
  float density = smoothstep(R_ISCO, R_ISCO + 0.6, r) * smoothstep(R_OUT, R_OUT * 0.55, r);
  density *= rings * (0.25 + 1.4 * gas * gas) * (0.6 + 0.8 * streaks);

  // Observed colour shifts with g; beamed intensity goes as g^4 (softened to g^3 for looks).
  vec3 color = blackbody(temp * g);
  float intensity = (0.15 + pow(profile, 3.0)) * pow(g, 2.3) * 2.2;
  float alpha = clamp(density * 1.4, 0.0, 1.0);
  return vec4(color * intensity * density, alpha);
}

vec3 render(vec3 ro, vec3 rd) {
  vec3 pos = ro;
  vec3 vel = rd;
  vec3 h = cross(pos, vel);
  float h2 = dot(h, h);

  vec3 col = vec3(0.0);
  float trans = 1.0;
  bool captured = false;

  for (int i = 0; i < STEPS; i++) {
    float r = length(pos);
    if (r < 1.0) { captured = true; break; }
    if (r > 40.0 && dot(pos, vel) > 0.0) break;

    // Small steps near the photon sphere (r = 1.5), large ones far away.
    float dt = clamp(0.08 * (r - 1.0), 0.015, 1.2);
    vec3 accel = -1.5 * h2 * pos / pow(r, 5.0);
    vec3 nvel = vel + accel * dt;
    vec3 npos = pos + nvel * dt;

    // Did this step cross the disk plane?
    if (pos.y * npos.y < 0.0) {
      float t = pos.y / (pos.y - npos.y);
      vec3 hit = mix(pos, npos, t);
      vec4 d = diskSample(hit, nvel);
      col += trans * d.rgb;
      trans *= 1.0 - d.a;
      if (trans < 0.01) break;
    }
    pos = npos;
    vel = nvel;
  }

  if (!captured) col += trans * sky(normalize(vel));
  return col;
}
`;
