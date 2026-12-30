import * as THREE from 'three';
import { WeatherConfig } from './types';

/**
 * Shared 5-wave directional Gerstner parameters.
 * Mirrored verbatim in the vertex/fragment shaders so the boat, buoys,
 * ramps, mines, and barges ride flush on the exact visible wave geometry.
 */
const WAVE_DIRS: ReadonlyArray<[number, number, number, number, number]> = [
  // [dirX, dirZ, freqScale, ampScale, speedScale]
  [0.34, 0.94, 0.78, 0.40, 1.05],
  [-0.56, 0.83, 1.12, 0.24, 1.32],
  [0.84, 0.54, 1.65, 0.16, 1.68],
  [-0.88, -0.47, 2.18, 0.11, 2.02],
  [0.14, -0.99, 2.85, 0.09, 2.38],
];

export function sampleWaveHeight(
  x: number,
  z: number,
  time: number,
  amp: number,
  freq: number,
  speed: number,
  chop: number,
): number {
  let y = 0;
  const steep = 0.22 + chop * 0.52;
  const t = time * speed;
  for (let i = 0; i < WAVE_DIRS.length; i++) {
    const [dx, dz, fS, aS, sS] = WAVE_DIRS[i];
    const k = freq * fS;
    const phase = (dx * x + dz * z) * k + t * sS;
    const s = Math.sin(phase);
    // Trochoidal sharpening: broad troughs, sharper rolling crests
    const trochoid = s + steep * 0.24 * (s * s - 0.5) * 2.0;
    y += trochoid * amp * aS;
  }
  return y;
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
  const eps = 0.6;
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
  update: (
    time: number,
    focusX: number,
    focusZ: number,
    boatX: number,
    boatZ: number,
    boatSpeed: number,
    boatYaw: number,
    lightningBoost: number,
  ) => void;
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
  varying float vCrestFactor;
  varying float vDist;

  vec3 gerstnerWave(vec2 dir, float k, float a, float s, vec2 xz, float t, float steep) {
    float phase = dot(dir, xz) * k + t * s;
    float c = cos(phase);
    float sn = sin(phase);
    float trochoid = sn + steep * 0.24 * (sn * sn - 0.5) * 2.0;
    // Horizontal trochoidal pinch sharpens visible crests without altering y lookup
    float dispH = -c * a * steep * 0.58;
    return vec3(dir.x * dispH, trochoid * a, dir.y * dispH);
  }

  void main() {
    vec2 baseXZ = position.xz + uCenterOffset;
    float t = uTime * uWaveSpeed;
    float steep = 0.22 + uWaveChop * 0.52;

    // Smoothly attenuate horizontal pinch in the far distance to prevent fold-over
    float distFromFocus = length(position.xz);
    float pinchFade = 1.0 - smoothstep(90.0, 260.0, distFromFocus);

    vec3 disp = vec3(0.0);
    disp += gerstnerWave(vec2( 0.34,  0.94), uWaveFreq * 0.78, uWaveAmp * 0.40, 1.05, baseXZ, t, steep);
    disp += gerstnerWave(vec2(-0.56,  0.83), uWaveFreq * 1.12, uWaveAmp * 0.24, 1.32, baseXZ, t, steep);
    disp += gerstnerWave(vec2( 0.84,  0.54), uWaveFreq * 1.65, uWaveAmp * 0.16, 1.68, baseXZ, t, steep);
    disp += gerstnerWave(vec2(-0.88, -0.47), uWaveFreq * 2.18, uWaveAmp * 0.11, 2.02, baseXZ, t, steep);
    disp += gerstnerWave(vec2( 0.14, -0.99), uWaveFreq * 2.85, uWaveAmp * 0.09, 2.38, baseXZ, t, steep);

    vec3 worldPos = vec3(
      baseXZ.x + disp.x * pinchFade,
      disp.y,
      baseXZ.y + disp.z * pinchFade
    );

    vWorldPos = worldPos;
    vWaveHeight = disp.y;
    vCrestFactor = clamp((disp.y / max(0.25, uWaveAmp)) * 0.5 + 0.5, 0.0, 1.0);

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
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uFoamColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec2 uBoatPos;
  uniform float uBoatSpeed;
  uniform float uBoatYaw;
  uniform float uSpotIntensity;
  uniform float uLightning;

  varying vec3 vWorldPos;
  varying float vWaveHeight;
  varying float vCrestFactor;
  varying float vDist;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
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

  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.05 + vec2(11.3, 7.1);
      a *= 0.5;
    }
    return v;
  }

  float sampleWaveH(vec2 xz) {
    float t = uTime * uWaveSpeed;
    float steep = 0.22 + uWaveChop * 0.52;
    float y = 0.0;
    float p; float s;

    p = dot(vec2( 0.34,  0.94), xz) * (uWaveFreq * 0.78) + t * 1.05;
    s = sin(p); y += (s + steep * 0.24 * (s * s - 0.5) * 2.0) * (uWaveAmp * 0.40);

    p = dot(vec2(-0.56,  0.83), xz) * (uWaveFreq * 1.12) + t * 1.32;
    s = sin(p); y += (s + steep * 0.24 * (s * s - 0.5) * 2.0) * (uWaveAmp * 0.24);

    p = dot(vec2( 0.84,  0.54), xz) * (uWaveFreq * 1.65) + t * 1.68;
    s = sin(p); y += (s + steep * 0.24 * (s * s - 0.5) * 2.0) * (uWaveAmp * 0.16);

    p = dot(vec2(-0.88, -0.47), xz) * (uWaveFreq * 2.18) + t * 2.02;
    s = sin(p); y += (s + steep * 0.24 * (s * s - 0.5) * 2.0) * (uWaveAmp * 0.11);

    p = dot(vec2( 0.14, -0.99), xz) * (uWaveFreq * 2.85) + t * 2.38;
    s = sin(p); y += (s + steep * 0.24 * (s * s - 0.5) * 2.0) * (uWaveAmp * 0.09);

    return y;
  }

  void main() {
    // High-precision analytical surface normal from the 5-wave field
    float eps = 0.42;
    float hL = sampleWaveH(vWorldPos.xz - vec2(eps, 0.0));
    float hR = sampleWaveH(vWorldPos.xz + vec2(eps, 0.0));
    float hD = sampleWaveH(vWorldPos.xz - vec2(0.0, eps));
    float hU = sampleWaveH(vWorldPos.xz + vec2(0.0, eps));
    vec3 N = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));

    // Domain-warped 3-octave capillary micro-normals for crisp liquid shimmer
    float detailFade = 1.0 - smoothstep(32.0, 230.0, vDist);
    vec2 flow1 = vWorldPos.xz * 0.18 + vec2(uTime * 0.36, uTime * 0.24);
    vec2 flow2 = vWorldPos.xz * 0.42 - vec2(uTime * 0.28, -uTime * 0.44);
    float microC = fbm3(flow1) * 0.6 + fbm3(flow2) * 0.4;
    float microX = fbm3(flow1 + vec2(0.18, 0.0)) * 0.6 + fbm3(flow2 + vec2(0.24, 0.0)) * 0.4;
    float microZ = fbm3(flow1 + vec2(0.0, 0.18)) * 0.6 + fbm3(flow2 + vec2(0.0, 0.24)) * 0.4;
    float microStrength = (1.15 + uWaveChop * 0.55) * detailFade;
    N = normalize(vec3(
      N.x + (microC - microX) * microStrength,
      N.y,
      N.z + (microC - microZ) * microStrength
    ));

    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);
    vec3 R = reflect(-V, N);

    // Schlick Fresnel tuned for real seawater (IOR 1.333 -> F0 = 0.02)
    float NdotV = max(dot(N, V), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 4.6);

    // Physical sky dome reflection (zenith to horizon + soft cloud sheen)
    float skyElev = clamp(R.y, 0.0, 1.0);
    vec3 skyRefl = mix(uSkyHorizon, uSkyTop, pow(skyElev, 0.62));
    float reflCloud = smoothstep(0.42, 0.84, fbm3(R.xz / max(0.18, R.y + 0.25) * 1.4 + uTime * 0.02));
    skyRefl = mix(skyRefl, uSkyHorizon * 1.12, reflCloud * 0.22 * (1.0 - uLightning * 0.4));
    skyRefl *= (1.0 + uLightning * 1.25);

    // Beer-Lambert-inspired deep trough vs sunlit turquoise subsurface crest scattering
    float sunWrap = pow(max(0.0, dot(V, -L)), 2.6);
    float slopeLight = max(dot(N, L), 0.0);
    float sss = (sunWrap * 0.85 + 0.25) * pow(vCrestFactor, 1.75) * (0.45 + uWaveChop * 0.35);
    vec3 waterBody = mix(uDeepColor, uShallowColor, clamp(vCrestFactor * 0.48 + sss * 0.68, 0.0, 1.0));
    // Trough ambient occlusion darkens deep valleys for crisp wave volume
    waterBody *= (0.72 + vCrestFactor * 0.42);
    waterBody += uShallowColor * slopeLight * 0.16;

    // Combine refracted body with Fresnel sky reflection
    vec3 col = mix(waterBody, skyRefl, clamp(fresnel * 0.92, 0.0, 0.88));

    // Dual-lobe sun specular sparkle (sharp diamond glitter + wide golden/silver path)
    vec3 H = normalize(L + V);
    float NdotH = max(dot(N, H), 0.0);
    float specSharp = pow(NdotH, 420.0);
    float specMid = pow(NdotH, 68.0);
    float specWide = pow(NdotH, 14.0);
    col += uSunColor * (specSharp * 3.1 + specMid * 0.55 + specWide * 0.09);

    // Boat bow spotlight pool on dark water (Fog / Rain / Storm realism)
    vec2 rel = vWorldPos.xz - uBoatPos;
    if (uSpotIntensity > 0.1 && rel.y < 0.0 && rel.y > -62.0) {
      float fwd = -rel.y;
      float beamHalf = 2.6 + fwd * 0.34;
      float lateral = abs(rel.x - sin(uBoatYaw) * fwd * 0.12);
      float cone = smoothstep(beamHalf, beamHalf * 0.15, lateral) * (1.0 - fwd / 62.0);
      float pool = cone * clamp(uSpotIntensity * 0.13, 0.0, 0.62);
      col += vec3(0.85, 0.93, 1.0) * pool * (0.55 + slopeLight * 0.45 + specWide * 1.4);
    }

    // Lightning flash sheen
    if (uLightning > 0.01) {
      col += vec3(0.58, 0.76, 1.0) * (fresnel * uLightning * 0.95 + specMid * uLightning * 0.85);
    }

    // Lacy multi-scale whitecap foam on steep crests & breaking slopes
    float foamWeb1 = fbm3(vWorldPos.xz * 0.36 + vec2(uTime * 0.48, -uTime * 0.34));
    float foamWeb2 = vnoise(vWorldPos.xz * 1.35 - vec2(uTime * 0.55, uTime * 0.42));
    float lacy = smoothstep(0.32, 0.74, foamWeb1 * 0.72 + foamWeb2 * 0.38);

    float steepness = 1.0 - N.y;
    float crestFoam = smoothstep(0.56 - uWaveChop * 0.22, 0.92, vCrestFactor + foamWeb1 * 0.26) * lacy;
    float slopeFoam = smoothstep(0.16, 0.48, steepness) * lacy * (0.55 + uWaveChop * 0.5);
    float foam = clamp(crestFoam * 0.88 + slopeFoam * 0.65, 0.0, 0.92);

    // Kelvin V-wake + churning propeller trail behind the boat
    if (rel.y > -2.5 && rel.y < 68.0 && uBoatSpeed > 2.0) {
      float speedNorm = clamp(uBoatSpeed / 36.0, 0.0, 1.25);
      float back = max(0.0, rel.y + 1.8);
      float wakeShift = rel.x + sin(uBoatYaw) * back * 0.08;
      float armOffset = 1.2 + back * 0.27;
      float armDist = abs(abs(wakeShift) - armOffset);

      float wakeTex = smoothstep(0.24, 0.78, fbm3(vec2(wakeShift * 0.62, back * 0.24 - uTime * 2.8)));
      float kelvinArm = smoothstep(1.35 + back * 0.045, 0.1, armDist) * (1.0 - back / 68.0) * (0.45 + 0.55 * wakeTex);
      float propWash = smoothstep(1.6 + back * 0.07, 0.0, abs(wakeShift)) * (1.0 - back / 46.0) * (0.55 + 0.45 * wakeTex);
      // Hull contact foam collar
      float collar = smoothstep(3.2, 1.1, length(vec2(rel.x * 1.45, rel.y * 0.75))) * (0.65 + 0.35 * foamWeb2);
      float wakeFoam = max(collar * 0.82, (kelvinArm * 0.82 + propWash * 0.78)) * speedNorm;
      foam = max(foam, clamp(wakeFoam, 0.0, 0.94));
    }

    vec3 foamLit = uFoamColor * (0.76 + slopeLight * 0.28 + uLightning * 0.6);
    col = mix(col, foamLit, foam);

    // Exponential squared horizon fog matching scene.fog
    float fogFactor = 1.0 - exp(-pow(vDist * uFogDensity, 2.0));
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Builds a radially-graded ocean grid: ultra-dense vertices right around the boat
 * for razor-sharp close-up Gerstner crests, smoothly expanding toward the horizon.
 */
function createGradedOceanGeometry(halfSize: number, segments: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(2, 2, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i); // -1..1
    const v = pos.getZ(i); // -1..1
    // Non-linear distribution keeps crisp density near the player & stretches to horizon
    const wx = Math.sign(u) * Math.pow(Math.abs(u), 1.65) * halfSize;
    const wz = Math.sign(v) * Math.pow(Math.abs(v), 1.65) * halfSize;
    pos.setXYZ(i, wx, 0, wz);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createOceanSystem(initialWeather: WeatherConfig, isSoftwareGl: boolean): OceanSystem {
  const halfSize = 420;
  const segments = isSoftwareGl ? 110 : 185;
  const geometry = createGradedOceanGeometry(halfSize, segments);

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
      uSkyTop: { value: new THREE.Color(initialWeather.skyTop) },
      uSkyHorizon: { value: new THREE.Color(initialWeather.skyHorizon) },
      uFoamColor: { value: new THREE.Color(initialWeather.waterFoam) },
      uSunColor: { value: new THREE.Color(initialWeather.sunColor) },
      uSunDir: { value: new THREE.Vector3(...initialWeather.sunDirection).normalize() },
      uFogColor: { value: new THREE.Color(initialWeather.fogColor) },
      uFogDensity: { value: initialWeather.fogDensity },
      uBoatPos: { value: new THREE.Vector2(0, 0) },
      uBoatSpeed: { value: 0 },
      uBoatYaw: { value: 0 },
      uSpotIntensity: { value: initialWeather.boatLightIntensity },
      uLightning: { value: 0 },
    },
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;

  // Fine grid snap eliminates shimmering vertices as the boat moves
  const snapStep = 2.0;

  return {
    mesh,
    material,
    update(time, focusX, focusZ, boatX, boatZ, boatSpeed, boatYaw, lightningBoost) {
      const sx = Math.round(focusX / snapStep) * snapStep;
      const sz = Math.round(focusZ / snapStep) * snapStep;
      material.uniforms.uTime.value = time;
      material.uniforms.uCenterOffset.value.set(sx, sz);
      material.uniforms.uBoatPos.value.set(boatX, boatZ);
      material.uniforms.uBoatSpeed.value = boatSpeed;
      material.uniforms.uBoatYaw.value = boatYaw;
      material.uniforms.uLightning.value = lightningBoost;
    },
    applyWeather(weather) {
      material.uniforms.uWaveAmp.value = weather.waveAmp;
      material.uniforms.uWaveFreq.value = weather.waveFreq;
      material.uniforms.uWaveSpeed.value = weather.waveSpeed;
      material.uniforms.uWaveChop.value = weather.waveChop;
      material.uniforms.uDeepColor.value.setHex(weather.waterDeep);
      material.uniforms.uShallowColor.value.setHex(weather.waterShallow);
      material.uniforms.uSkyTop.value.setHex(weather.skyTop);
      material.uniforms.uSkyHorizon.value.setHex(weather.skyHorizon);
      material.uniforms.uFoamColor.value.setHex(weather.waterFoam);
      material.uniforms.uSunColor.value.setHex(weather.sunColor);
      material.uniforms.uSunDir.value.set(...weather.sunDirection).normalize();
      material.uniforms.uFogColor.value.setHex(weather.fogColor);
      material.uniforms.uFogDensity.value = weather.fogDensity;
      material.uniforms.uSpotIntensity.value = weather.boatLightIntensity;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
