// GLSL shared by every simulation: uniforms, noise helpers, a procedural star field,
// blackbody colours and small geometry helpers.
export const COMMON_GLSL = `#version 300 es
precision highp float;
precision highp sampler3D;

uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos;
uniform mat3 uCamMat;
uniform float uFov;
uniform float uHdrScale;
uniform sampler3D uNoise;

#define PI 3.14159265359
#define TAU 6.28318530718

// Noise volume: 4 independent channels in [0,1], period 8 in every axis.
vec4 noise4(vec3 p) { return texture(uNoise, p * 0.125); }
float noise(vec3 p) { return texture(uNoise, p * 0.125).r; }

float fbm(vec3 p, int octaves) {
  float v = 0.0, a = 0.5, norm = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    v += a * noise(p);
    norm += a;
    p = p * 2.03 + vec3(1.7, 9.2, 3.4);
    a *= 0.5;
  }
  return v / norm;
}

// Sharp ridges where the noise crosses its midpoint: good for filaments and sheets.
float ridged(vec3 p, int octaves) {
  float v = 0.0, a = 0.5, norm = 0.0, prev = 1.0;
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    // The baked noise sits in roughly [0.2, 0.8]; stretch it so ridges are thin.
    float n = 1.0 - clamp(abs(noise(p) - 0.5) * 3.2, 0.0, 1.0);
    n *= n;
    v += n * a * prev;
    prev = n;
    norm += a;
    p = p * 2.07 + vec3(4.1, 2.3, 7.7);
    a *= 0.5;
  }
  return v / norm;
}

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

// Approximate blackbody colour (linear RGB, max channel 1) for a temperature in kelvin.
vec3 blackbody(float t) {
  t = clamp(t, 1000.0, 40000.0) / 100.0;
  vec3 c;
  c.r = t <= 66.0 ? 1.0 : clamp(1.29294 * pow(t - 60.0, -0.1332), 0.0, 1.0);
  c.g = t <= 66.0 ? clamp(0.39008 * log(t) - 0.63184, 0.0, 1.0) : clamp(1.12989 * pow(t - 60.0, -0.0755), 0.0, 1.0);
  c.b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : clamp(0.54321 * log(t - 10.0) - 1.19625, 0.0, 1.0));
  return pow(c, vec3(2.2));
}

// Star field on the celestial sphere: one star per jittered cell, two layers for depth.
// Stars are sized in screen terms so they stay pin-sharp at any render resolution.
vec3 starLayer(vec3 d, float scale, float density, float seed) {
  vec3 p = d * scale;
  vec3 cell = floor(p);
  vec3 h = hash33(cell + seed);
  if (h.x > density) return vec3(0.0);
  vec3 star = cell + 0.25 + 0.5 * hash33(cell + seed + 7.1);
  float dist = length(p - star) / scale;           // angular distance (radians)
  float px = uFov / min(uRes.x, uRes.y);           // radians per pixel
  float size = px * (0.7 + 1.6 * h.y * h.y);
  float core = exp(-dist * dist / (size * size));
  float mag = pow(h.z, 10.0) * 3.0 + 0.06;
  float temp = mix(3200.0, 14000.0, pow(hash13(cell + seed * 3.3), 1.6));
  float twinkle = 0.85 + 0.15 * sin(uTime * (1.5 + h.y * 3.0) + h.z * 40.0);
  return blackbody(temp) * core * mag * twinkle;
}

vec3 starfield(vec3 d) {
  return starLayer(d, 90.0, 0.14, 0.0) + starLayer(d, 220.0, 0.07, 19.0) * 0.5;
}

// Faint band of unresolved stars and dust, like the plane of the Milky Way.
vec3 galaxyBand(vec3 d, vec3 normal) {
  float lat = dot(d, normal);
  float band = exp(-lat * lat * 18.0);
  float dust = fbm(d * 3.0 + 4.0, 4);
  float lanes = smoothstep(0.35, 0.75, fbm(d * 6.0 + 11.0, 3));
  vec3 glow = mix(vec3(0.55, 0.5, 0.75), vec3(1.0, 0.78, 0.55), dust);
  return glow * band * (0.25 + dust) * (1.0 - 0.7 * lanes * band) * 0.06;
}

vec2 sphereHit(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
`;
