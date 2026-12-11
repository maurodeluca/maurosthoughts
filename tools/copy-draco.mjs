// Copies the Draco decoder that matches the installed three.js version into public/,
// so DRACOLoader can fetch it from /vendor/draco/ (the decoder is loaded at runtime, not bundled).
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../node_modules/three/examples/jsm/libs/draco/', import.meta.url));
const dest = new URL('../public/vendor/draco/', import.meta.url);

mkdirSync(dest, { recursive: true });
for (const file of ['draco_decoder.wasm', 'draco_wasm_wrapper.js', 'draco_decoder.js']) {
  cpSync(join(src, file), new URL(file, dest));
}
