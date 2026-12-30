import * as THREE from 'three';
import { WeatherConfig } from './types';
import { ProceduralTextures } from './textures';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  kind: 'spray' | 'wake' | 'burst';
}

export interface SkyAndWeatherSystem {
  skyMesh: THREE.Mesh;
  rainMesh: THREE.LineSegments;
  sprayPoints: THREE.Points;
  update: (
    dt: number,
    time: number,
    focusX: number,
    focusY: number,
    focusZ: number,
    windX: number,
  ) => void;
  spawnSpray: (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    kind?: 'spray' | 'wake' | 'burst',
  ) => void;
  spawnExplosion: (x: number, y: number, z: number) => void;
  applyWeather: (weather: WeatherConfig) => void;
  setLightning: (amount: number) => void;
  dispose: () => void;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uLightning;
  uniform float uSunDiscStrength;
  uniform float uCloudDensity;

  varying vec3 vLocalPos;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Fast 3-octave cloud fBM (single lookup per sky pixel)
  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = rot * p * 2.05 + vec2(5.2, 1.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vLocalPos);
    float h = clamp(dir.y, 0.0, 1.0);

    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
    col = mix(col, uTopColor, smoothstep(0.22, 0.90, h));

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunDot, 6.0) * 0.36 * uSunDiscStrength;
    float corona = pow(sunDot, 42.0) * 0.55 * uSunDiscStrength;
    float disc = smoothstep(0.9964, 0.9988, sunDot) * 1.65 * uSunDiscStrength;

    // Stylized diagonal crepuscular sun-ray shafts fanning from sun (visible in Clear / Sunset)
    vec3 sunRight = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(uSunDir) + vec3(0.001, 0.0, 0.0)));
    vec3 sunUp = normalize(cross(normalize(uSunDir), sunRight));
    float rayAngle = atan(dot(dir, sunUp), dot(dir, sunRight));
    float rays = pow(max(0.0, sin(rayAngle * 7.0 + uTime * 0.08) * 0.5 + 0.5), 3.0);
    float rayMask = pow(sunDot, 2.6) * smoothstep(0.0, 0.25, h) * 0.16 * uSunDiscStrength;
    col += uSunColor * (halo + corona + disc + rays * rayMask);

    if (h > 0.03) {
      vec2 cloudUv = (dir.xz / (h + 0.15)) * 1.24 + vec2(uTime * 0.014, uTime * 0.008);
      float cBase = fbm3(cloudUv);
      float cRim = fbm3(cloudUv + normalize(uSunDir).xz * 0.08);
      float cover = smoothstep(0.56 - uCloudDensity * 0.34, 0.68 - uCloudDensity * 0.22, cBase);
      float edgeFade = smoothstep(0.03, 0.22, h);

      // Stepped painterly cumulus cloud shading (cool underside -> warm mid -> cream-gold rim)
      vec3 cloudShadow = mix(uTopColor * 0.68, uMidColor * 0.78, 0.5);
      vec3 cloudMid = mix(uHorizonColor * 1.05, vec3(0.98, 0.95, 0.88), 0.45);
      vec3 cloudBright = mix(vec3(1.0, 0.97, 0.88), uSunColor * 1.12, 0.48 + uSunDiscStrength * 0.18);

      float litRaw = clamp((cBase - cRim) * 2.2 + 0.52 + sunDot * 0.32, 0.0, 1.0);
      float litMid = smoothstep(0.30, 0.54, litRaw);
      float litHigh = smoothstep(0.68, 0.84, litRaw);
      vec3 cloudCol = mix(cloudShadow, cloudMid, litMid);
      cloudCol = mix(cloudCol, cloudBright, litHigh);

      // Crisp subtle comic-ink cloud underside line
      float rimLine = smoothstep(0.53 - uCloudDensity * 0.34, 0.58 - uCloudDensity * 0.34, cBase)
        * (1.0 - smoothstep(0.60 - uCloudDensity * 0.34, 0.67 - uCloudDensity * 0.34, cBase));
      cloudCol *= (1.0 - rimLine * (1.0 - litMid) * 0.28);

      cloudCol += vec3(0.65, 0.80, 1.0) * uLightning * 0.92;
      col = mix(col, cloudCol, cover * edgeFade * (0.76 + uCloudDensity * 0.2));
    }

    col += vec3(0.62, 0.78, 1.0) * uLightning * (0.48 + (1.0 - h) * 0.35);
    // Subtle dithering prevents 8-bit banding across smooth sky gradients
    col += (hash21(gl_FragCoord.xy) - 0.5) * 0.0045;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSkyAndWeather(
  initialWeather: WeatherConfig,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
  isMobile = false,
): SkyAndWeatherSystem {
  const getCloudDensity = (kind: WeatherConfig['kind']): number => {
    switch (kind) {
      case 'clear':
        return 0.28;
      case 'sunset':
        return 0.46;
      case 'fog':
        return 0.76;
      case 'rain':
        return 0.88;
      case 'storm':
        return 0.98;
    }
  };

  const skyGeo = new THREE.SphereGeometry(420, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color(initialWeather.skyTop) },
      uMidColor: { value: new THREE.Color(initialWeather.skyMid) },
      uHorizonColor: { value: new THREE.Color(initialWeather.skyHorizon) },
      uSunColor: { value: new THREE.Color(initialWeather.sunColor) },
      uSunDir: { value: new THREE.Vector3(...initialWeather.sunDirection).normalize() },
      uLightning: { value: 0 },
      uSunDiscStrength: { value: 1.0 },
      uCloudDensity: { value: getCloudDensity(initialWeather.kind) },
    },
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;

  const rainCount = isSoftwareGl ? 240 : isMobile ? 420 : 720;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainOffsets = new Float32Array(rainCount * 3);
  const rainSpeeds = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    rainOffsets[i * 3] = (Math.random() - 0.5) * 84;
    rainOffsets[i * 3 + 1] = Math.random() * 44;
    rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 90;
    rainSpeeds[i] = 38 + Math.random() * 20;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xd8ecff,
    transparent: true,
    opacity: initialWeather.rainIntensity * 0.55,
    depthWrite: false,
  });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.visible = initialWeather.rainIntensity > 0.02;

  let activeRainIntensity = initialWeather.rainIntensity;

  const MAX_PARTICLES = isSoftwareGl ? 120 : isMobile ? 180 : 280;
  const particles: Particle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 1,
      size: 1,
      kind: 'spray',
    });
  }
  const pPos = new Float32Array(MAX_PARTICLES * 3);
  const pColor = new Float32Array(MAX_PARTICLES * 3);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pPos[i * 3 + 1] = -999;
    pColor[i * 3] = 1;
    pColor[i * 3 + 1] = 1;
    pColor[i * 3 + 2] = 1;
  }

  const sprayGeo = new THREE.BufferGeometry();
  const pPosAttr = new THREE.BufferAttribute(pPos, 3);
  const pColAttr = new THREE.BufferAttribute(pColor, 3);
  sprayGeo.setAttribute('position', pPosAttr);
  sprayGeo.setAttribute('color', pColAttr);

  const sprayMat = new THREE.PointsMaterial({
    map: textures.sprayParticle,
    size: 2.55,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.72,
    vertexColors: true,
    depthWrite: false,
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  sprayPoints.frustumCulled = false;

  let spawnCursor = 0;

  function spawnSpray(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    kind: 'spray' | 'wake' | 'burst' = 'spray',
  ) {
    const p = particles[spawnCursor];
    spawnCursor = (spawnCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = life;
    p.size = size;
    p.kind = kind;
  }

  function spawnExplosion(x: number, y: number, z: number) {
    const count = isMobile ? 18 : 26;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 4 + Math.random() * 12;
      spawnSpray(
        x,
        y + 0.4,
        z,
        Math.cos(ang) * spd,
        4.5 + Math.random() * 11,
        Math.sin(ang) * spd,
        2.5,
        0.55 + Math.random() * 0.4,
        'burst',
      );
    }
  }

  function applyWeather(weather: WeatherConfig) {
    skyMat.uniforms.uTopColor.value.setHex(weather.skyTop);
    skyMat.uniforms.uMidColor.value.setHex(weather.skyMid);
    skyMat.uniforms.uHorizonColor.value.setHex(weather.skyHorizon);
    skyMat.uniforms.uSunColor.value.setHex(weather.sunColor);
    skyMat.uniforms.uSunDir.value.set(...weather.sunDirection).normalize();
    skyMat.uniforms.uSunDiscStrength.value =
      weather.kind === 'clear' ? 1.05 : weather.kind === 'sunset' ? 1.4 : weather.kind === 'fog' ? 0.3 : 0.14;
    skyMat.uniforms.uCloudDensity.value = getCloudDensity(weather.kind);
    activeRainIntensity = weather.rainIntensity;
    rainMesh.visible = weather.rainIntensity > 0.02;
    rainMat.opacity = Math.min(0.62, weather.rainIntensity * 0.54);
  }

  return {
    skyMesh,
    rainMesh,
    sprayPoints,
    update(dt, time, focusX, focusY, focusZ, windX) {
      skyMesh.position.set(focusX, 0, focusZ);
      skyMat.uniforms.uTime.value = time;

      if (rainMesh.visible) {
        const posArr = (rainGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
        const activeCount = Math.floor(rainCount * Math.min(1, activeRainIntensity));
        const streakLen = 2.0 + activeRainIntensity * 1.5;
        for (let i = 0; i < rainCount; i++) {
          if (i >= activeCount) {
            posArr[i * 6 + 1] = -999;
            posArr[i * 6 + 4] = -999;
            continue;
          }
          let rx = rainOffsets[i * 3];
          let ry = rainOffsets[i * 3 + 1] - rainSpeeds[i] * dt;
          let rz = rainOffsets[i * 3 + 2] + 7.2 * dt;
          rx += windX * 2.2 * dt;
          if (ry < -1) {
            ry += 44;
            rx = (Math.random() - 0.5) * 84;
            rz = (Math.random() - 0.5) * 90;
          }
          if (rx > 42) rx -= 84;
          if (rx < -42) rx += 84;
          if (rz > 45) rz -= 90;
          if (rz < -45) rz += 90;
          rainOffsets[i * 3] = rx;
          rainOffsets[i * 3 + 1] = ry;
          rainOffsets[i * 3 + 2] = rz;

          const wx = focusX + rx;
          const wy = focusY + ry;
          const wz = focusZ + rz - 18;
          posArr[i * 6] = wx;
          posArr[i * 6 + 1] = wy;
          posArr[i * 6 + 2] = wz;
          posArr[i * 6 + 3] = wx - windX * 0.24;
          posArr[i * 6 + 4] = wy + streakLen;
          posArr[i * 6 + 5] = wz - 0.34;
        }
        (rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          pPos[i * 3 + 1] = -999;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.kind !== 'wake') {
          p.vy -= 14.0 * dt;
        } else {
          p.vx *= 0.95;
          p.vz *= 0.95;
        }

        const fade = 1 - p.age / p.life;
        pPos[i * 3] = p.x;
        pPos[i * 3 + 1] = p.y;
        pPos[i * 3 + 2] = p.z;

        if (p.kind === 'burst') {
          pColor[i * 3] = 1.0 * fade + 0.15;
          pColor[i * 3 + 1] = 0.48 * fade;
          pColor[i * 3 + 2] = 0.14 * fade;
        } else {
          pColor[i * 3] = 0.9 * fade + 0.1;
          pColor[i * 3 + 1] = 0.96 * fade + 0.04;
          pColor[i * 3 + 2] = 1.0;
        }
      }
      pPosAttr.needsUpdate = true;
      pColAttr.needsUpdate = true;
    },
    spawnSpray,
    spawnExplosion,
    applyWeather,
    setLightning(amount) {
      skyMat.uniforms.uLightning.value = amount;
    },
    dispose() {
      skyGeo.dispose();
      skyMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      sprayGeo.dispose();
      sprayMat.dispose();
    },
  };
}
