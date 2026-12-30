import * as THREE from 'three';
import { WeatherConfig } from './types';

/**
 * Exact CPU mirror of the ocean vertex wave function so the boat, buoys,
 * ramps, mines, and barges ride flush on the visible waves.
 */
export function sampleWaveHeight(
  x: number,
  z: number,
  time: number,
  amp: number,
  freq: number,
  speed: number,
  chop: number,
): number {
  const t = time * speed;
  const w1 = Math.sin(x * (freq * 0.72) + z * (freq * 0.96) + t * 1.15);
  const w2 = Math.sin(x * (-freq * 0.85) + z * (freq * 0.61) + t * 1.48);
  const w3 = Math.sin(x * (freq * 1.55) - z * (freq * 1.12) + t * 2.05);
  const w4 = Math.cos(x * (freq * 0.38) + z * (freq * 1.65) - t * 1.32);

  // Sharpen crests when chop is higher
  const base = w1 * 0.42 + w2 * 0.28 + w3 * 0.16 + w4 * 0.14;
  const crest = Math.pow(Math.max(0, base * 0.5 + 0.5), 1.0 + chop * 1.25) * 2.0 - 1.0;
  return (base * (1.0 - chop * 0.42) + crest * (chop * 0.42)) * amp;
}

export function sampleWaveNormal(
  x: number,
  z: number,
  time: number,
  amp: number,
  freq: number,
  speed: number,
  chop: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const eps = 0.65;
  const hL = sampleWaveHeight(x - eps, z, time, amp, freq, speed, chop);
  const hR = sampleWaveHeight(x + eps, z, time, amp, freq, speed, chop);
  const hD = sampleWaveHeight(x, z - eps, time, amp, freq, speed, chop);
  const hU = sampleWaveHeight(x, z + eps, time, amp, freq, speed, chop);
  out.set(hL - hR, 2 * eps, hD - hU).normalize();
  return out;
}

export interface OceanSystem {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  update: (time: number, focusX: number, focusZ: number, boatX: number, boatZ: number, boatSpeed: number, lightningBoost: number) => void;
  applyWeather: (weather: WeatherConfig) => void;
  dispose: () => void;
}

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;
  uniform float uWaveFreq;
  uniform float uWaveSpeed;
  uniform float uWaveChop;
  uniform vec2 uCenterOffset;

  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying float vDist;

  float waveSample(float x, float z) {
    float t = uTime * uWaveSpeed;
    float w1 = sin(x * (uWaveFreq * 0.72) + z * (uWaveFreq * 0.96) + t * 1.15);
    float w2 = sin(x * (-uWaveFreq * 0.85) + z * (uWaveFreq * 0.61) + t * 1.48);
    float w3 = sin(x * (uWaveFreq * 1.55) - z * (uWaveFreq * 1.12) + t * 2.05);
    float w4 = cos(x * (uWaveFreq * 0.38) + z * (uWaveFreq * 1.65) - t * 1.32);

    float base = w1 * 0.42 + w2 * 0.28 + w3 * 0.16 + w4 * 0.14;
    float crest = pow(max(0.0, base * 0.5 + 0.5), 1.0 + uWaveChop * 1.25) * 2.0 - 1.0;
    return (base * (1.0 - uWaveChop * 0.42) + crest * (uWaveChop * 0.42)) * uWaveAmp;
  }

  void main() {
    vec3 worldPos = position + vec3(uCenterOffset.x, 0.0, uCenterOffset.y);
    float h = waveSample(worldPos.x, worldPos.z);
    worldPos.y = h;
    vWorldPos = worldPos;
    vWaveHeight = h;
    vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
    vDist = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;
  uniform float uWaveFreq;
  uniform float uWaveSpeed;
  uniform float uWaveChop;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uReflectColor;
  uniform vec3 uFoamColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec2 uBoatPos;
  uniform float uBoatSpeed;
  uniform float uLightning;

  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying float vDist;

  float waveSample(float x, float z) {
    float t = uTime * uWaveSpeed;
    float w1 = sin(x * (uWaveFreq * 0.72) + z * (uWaveFreq * 0.96) + t * 1.15);
    float w2 = sin(x * (-uWaveFreq * 0.85) + z * (uWaveFreq * 0.61) + t * 1.48);
    float w3 = sin(x * (uWaveFreq * 1.55) - z * (uWaveFreq * 1.12) + t * 2.05);
    float w4 = cos(x * (uWaveFreq * 0.38) + z * (uWaveFreq * 1.65) - t * 1.32);

    float base = w1 * 0.42 + w2 * 0.28 + w3 * 0.16 + w4 * 0.14;
    float crest = pow(max(0.0, base * 0.5 + 0.5), 1.0 + uWaveChop * 1.25) * 2.0 - 1.0;
    return (base * (1.0 - uWaveChop * 0.42) + crest * (uWaveChop * 0.42)) * uWaveAmp;
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    // High-frequency analytical normal perturbation for crisp liquid sparkle
    float eps = 0.55;
    float hL = waveSample(vWorldPos.x - eps, vWorldPos.z);
    float hR = waveSample(vWorldPos.x + eps, vWorldPos.z);
    float hD = waveSample(vWorldPos.x, vWorldPos.z - eps);
    float hU = waveSample(vWorldPos.x, vWorldPos.z + eps);
    vec3 N = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

    // Fine capillary ripples fading with distance to eliminate aliasing
    float detailFade = 1.0 - smoothstep(45.0, 260.0, vDist);
    vec2 uv1 = vWorldPos.xz * 0.22 + vec2(uTime * 0.45, uTime * 0.32);
    vec2 uv2 = vWorldPos.xz * 0.47 - vec2(uTime * 0.38, -uTime * 0.52);
    float n1 = vnoise(uv1) - 0.5;
    float n2 = vnoise(uv2) - 0.5;
    N.x += (n1 * 0.14 + n2 * 0.08) * detailFade;
    N.z += (n2 * 0.14 - n1 * 0.08) * detailFade;
    N = normalize(N);

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // Fresnel sky reflection
    float NdotV = max(dot(N, V), 0.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 4.2);

    // Subsurface turquoise/blue glow on backlit wave crests
    float heightNorm = clamp((vWaveHeight / max(0.25, uWaveAmp)) * 0.5 + 0.5, 0.0, 1.0);
    float sss = pow(max(0.0, dot(V, -L)), 3.0) * pow(heightNorm, 2.0) * 0.55;
    vec3 waterCol = mix(uDeepColor, uShallowColor, heightNorm * 0.65 + sss);

    // Sky reflection blend
    vec3 reflectCol = uReflectColor * (1.0 + uLightning * 1.15);
    vec3 col = mix(waterCol, reflectCol, clamp(fresnel * 0.88, 0.0, 0.86));

    // Crisp sun specular glitter path
    vec3 H = normalize(L + V);
    float specTight = pow(max(dot(N, H), 0.0), 210.0);
    float specBroad = pow(max(dot(N, H), 0.0), 24.0);
    col += uSunColor * (specTight * 2.1 + specBroad * 0.22);

    // Lightning flash sheen
    if (uLightning > 0.01) {
      col += vec3(0.55, 0.72, 1.0) * (fresnel * uLightning * 0.9 + specBroad * uLightning * 0.45);
    }

    // Natural wave crest whitecap foam
    float foamNoise = vnoise(vWorldPos.xz * 0.45 + vec2(uTime * 0.6, -uTime * 0.4));
    float crestMask = smoothstep(0.58 - uWaveChop * 0.2, 0.96, heightNorm + foamNoise * 0.28);
    float slopeFoam = smoothstep(0.26, 0.58, 1.0 - N.y) * foamNoise;
    float foam = clamp(crestMask * 0.65 + slopeFoam * 0.5, 0.0, 0.88);

    // Dynamic V-wake foam behind the player boat
    vec2 rel = vWorldPos.xz - uBoatPos;
    if (rel.y > 0.5 && rel.y < 52.0 && uBoatSpeed > 2.0) {
      float speedNorm = clamp(uBoatSpeed / 36.0, 0.0, 1.2);
      float wakeSpread = 1.6 + rel.y * 0.28;
      float edgeDist = abs(abs(rel.x) - wakeSpread);
      float vEdge = smoothstep(1.9, 0.25, edgeDist) * (1.0 - rel.y / 52.0);
      float centerTrail = smoothstep(2.2 + rel.y * 0.05, 0.0, abs(rel.x)) * (1.0 - rel.y / 38.0);
      float wakeNoise = 0.6 + 0.4 * vnoise(vWorldPos.xz * 0.8 + vec2(0.0, uTime * 3.5));
      float wakeFoam = (vEdge * 0.72 + centerTrail * 0.62) * speedNorm * wakeNoise;
      foam = max(foam, clamp(wakeFoam, 0.0, 0.86));
    }

    col = mix(col, uFoamColor * (0.95 + uLightning * 0.5), foam);

    // Exponential squared fog matching scene.fog
    float fogFactor = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createOceanSystem(initialWeather: WeatherConfig, isSoftwareGl: boolean): OceanSystem {
  // Plane centered around player focus; dense enough near camera, extending past fog horizon
  const size = 760;
  const segments = isSoftwareGl ? 96 : 150;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms: {
      uTime: { value: 0 },
      uWaveAmp: { value: initialWeather.waveAmp },
      uWaveFreq: { value: initialWeather.waveFreq },
      uWaveSpeed: { value: initialWeather.waveSpeed },
      uWaveChop: { value: initialWeather.waveChop },
      uCenterOffset: { value: new THREE.Vector2(0, 0) },
      uDeepColor: { value: new THREE.Color(initialWeather.waterDeep) },
      uShallowColor: { value: new THREE.Color(initialWeather.waterShallow) },
      uReflectColor: { value: new THREE.Color(initialWeather.waterReflect) },
      uFoamColor: { value: new THREE.Color(initialWeather.waterFoam) },
      uSunColor: { value: new THREE.Color(initialWeather.sunColor) },
      uSunDir: { value: new THREE.Vector3(...initialWeather.sunDirection).normalize() },
      uFogColor: { value: new THREE.Color(initialWeather.fogColor) },
      uFogDensity: { value: initialWeather.fogDensity },
      uBoatPos: { value: new THREE.Vector2(0, 0) },
      uBoatSpeed: { value: 0 },
      uLightning: { value: 0 },
    },
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; // displaced dynamically around focus
  mesh.receiveShadow = false;

  const snapStep = size / segments;

  return {
    mesh,
    material,
    update(time, focusX, focusZ, boatX, boatZ, boatSpeed, lightningBoost) {
      // Snap world offset to vertex grid step to eliminate swimming vertices
      const sx = Math.round(focusX / snapStep) * snapStep;
      const sz = Math.round(focusZ / snapStep) * snapStep;
      material.uniforms.uTime.value = time;
      material.uniforms.uCenterOffset.value.set(sx, sz);
      material.uniforms.uBoatPos.value.set(boatX, boatZ);
      material.uniforms.uBoatSpeed.value = boatSpeed;
      material.uniforms.uLightning.value = lightningBoost;
    },
    applyWeather(weather) {
      material.uniforms.uWaveAmp.value = weather.waveAmp;
      material.uniforms.uWaveFreq.value = weather.waveFreq;
      material.uniforms.uWaveSpeed.value = weather.waveSpeed;
      material.uniforms.uWaveChop.value = weather.waveChop;
      material.uniforms.uDeepColor.value.setHex(weather.waterDeep);
      material.uniforms.uShallowColor.value.setHex(weather.waterShallow);
      material.uniforms.uReflectColor.value.setHex(weather.waterReflect);
      material.uniforms.uFoamColor.value.setHex(weather.waterFoam);
      material.uniforms.uSunColor.value.setHex(weather.sunColor);
      material.uniforms.uSunDir.value.set(...weather.sunDirection).normalize();
      material.uniforms.uFogColor.value.setHex(weather.fogColor);
      material.uniforms.uFogDensity.value = weather.fogDensity;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
