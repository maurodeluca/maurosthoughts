// Tileable 3D gradient (Perlin) noise baked into a 64³ RGBA volume: four independent
// channels, each repeating every PERIOD lattice cells. Shaders sample it with hardware
// trilinear filtering, which is far cheaper than evaluating noise per raymarch step.

export const NOISE_SIZE = 64;
const PERIOD = 8; // lattice cells across the texture; shaders use texture(uNoise, p / 8.0)

const GRADS = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

// Small deterministic PRNG so the noise (and every page load) looks the same.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

function channel(seed) {
  const rand = mulberry32(seed);
  const cells = PERIOD * PERIOD * PERIOD;
  const grad = new Uint8Array(cells);
  for (let i = 0; i < cells; i++) grad[i] = Math.floor(rand() * GRADS.length);
  const g = (x, y, z) => GRADS[grad[((x % PERIOD) * PERIOD + (y % PERIOD)) * PERIOD + (z % PERIOD)]];
  const dot = (gr, x, y, z) => gr[0] * x + gr[1] * y + gr[2] * z;

  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = fade(xf), v = fade(yf), w = fade(zf);
    const n000 = dot(g(xi, yi, zi), xf, yf, zf);
    const n100 = dot(g(xi + 1, yi, zi), xf - 1, yf, zf);
    const n010 = dot(g(xi, yi + 1, zi), xf, yf - 1, zf);
    const n110 = dot(g(xi + 1, yi + 1, zi), xf - 1, yf - 1, zf);
    const n001 = dot(g(xi, yi, zi + 1), xf, yf, zf - 1);
    const n101 = dot(g(xi + 1, yi, zi + 1), xf - 1, yf, zf - 1);
    const n011 = dot(g(xi, yi + 1, zi + 1), xf, yf - 1, zf - 1);
    const n111 = dot(g(xi + 1, yi + 1, zi + 1), xf - 1, yf - 1, zf - 1);
    return lerp(
      lerp(lerp(n000, n100, u), lerp(n010, n110, u), v),
      lerp(lerp(n001, n101, u), lerp(n011, n111, u), v),
      w,
    );
  };
}

export function createNoiseVolume() {
  const n = NOISE_SIZE;
  const data = new Uint8Array(n * n * n * 4);
  const noises = [channel(1337), channel(4242), channel(9001), channel(271828)];
  const scale = PERIOD / n;
  let i = 0;
  for (let z = 0; z < n; z++) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        for (let c = 0; c < 4; c++) {
          // Perlin output is roughly ±0.9; map to 0..255 around 0.5.
          const v = noises[c](x * scale, y * scale, z * scale) * 0.6 + 0.5;
          data[i++] = Math.max(0, Math.min(255, Math.round(v * 255)));
        }
      }
    }
  }
  return data;
}
