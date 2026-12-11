// three.js, configured to look like r128, which DEAD_PIXEL was designed against.
//
// Since r152/r155 three.js manages colour spaces and uses physically based light units by
// default. The game's palette and lighting were tuned for the old behaviour, so this module
// restores it: no colour management, legacy light intensities (×π), and the legacy
// distance attenuation for point lights. The rest of the game imports THREE from here.
import * as THREE_NS from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

THREE_NS.ColorManagement.enabled = false;

// Legacy point-light falloff: linear-to-the-power-of-decay fade out to the light's distance.
const physicalPointLights = THREE_NS.ShaderChunk.lights_pars_begin;
THREE_NS.ShaderChunk.lights_pars_begin = physicalPointLights.replace(
  /float getDistanceAttenuation\([\s\S]*?\n}\n/,
  `float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	if ( cutoffDistance > 0.0 && decayExponent > 0.0 ) {
		return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );
	}
	return 1.0;
}
`,
);
if (THREE_NS.ShaderChunk.lights_pars_begin === physicalPointLights) {
  console.warn('[dead-pixel] three.js light chunk changed; legacy point-light falloff not applied');
}

// Legacy light units: the renderer sees intensity × π, the game reads and writes the old values.
function legacyIntensity(Base) {
  return class extends Base {
    get intensity() { return this._legacyIntensity * Math.PI; }
    set intensity(v) { this._legacyIntensity = v; }
  };
}
class PointLight extends legacyIntensity(THREE_NS.PointLight) {
  constructor(color, intensity = 1, distance = 0, decay = 1) { super(color, intensity, distance, decay); }
}
const AmbientLight = legacyIntensity(THREE_NS.AmbientLight);
const DirectionalLight = legacyIntensity(THREE_NS.DirectionalLight);

// THREE.Clock is deprecated; the game only needs getDelta().
class Clock {
  constructor() { this.last = performance.now(); }
  getDelta() { const now = performance.now(); const d = (now - this.last) / 1000; this.last = now; return d; }
}

export const THREE = {
  ...THREE_NS,
  PointLight,
  AmbientLight,
  DirectionalLight,
  Clock,
  BufferGeometryUtils: { mergeBufferGeometries: mergeGeometries },
};

export function createRenderer(params) {
  const renderer = new THREE_NS.WebGLRenderer(params);
  renderer.outputColorSpace = THREE_NS.LinearSRGBColorSpace;
  return renderer;
}
