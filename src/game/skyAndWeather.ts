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
  spawnSpray: (x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, kind?: 'spray' | 'wake' | 'burst') => void;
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
  uniform vec3 uTopColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uLightning;
  uniform float uSunDiscStrength;

  varying vec3 vLocalPos;

  void main() {
    vec3 dir = normalize(vLocalPos);
    float h = clamp(dir.y, 0.0, 1.0);

    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
    col = mix(col, uTopColor, smoothstep(0.22, 0.92, h));

    // Sun halo & soft disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float glow = pow(sunDot, 12.0) * 0.35 * uSunDiscStrength;
    float disc = smoothstep(0.9965, 0.9992, sunDot) * 1.45 * uSunDiscStrength;
    col += uSunColor * (glow + disc);

    // Subtle lightning sky sheet flash
    col += vec3(0.65, 0.78, 1.0) * uLightning * (0.55 + (1.0 - h) * 0.35);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSkyAndWeather(
  initialWeather: WeatherConfig,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): SkyAndWeatherSystem {
  // Sky dome centered on camera
  const skyGeo = new THREE.SphereGeometry(420, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(initialWeather.skyTop) },
      uMidColor: { value: new THREE.Color(initialWeather.skyMid) },
      uHorizonColor: { value: new THREE.Color(initialWeather.skyHorizon) },
      uSunColor: { value: new THREE.Color(initialWeather.sunColor) },
      uSunDir: { value: new THREE.Vector3(...initialWeather.sunDirection).normalize() },
      uLightning: { value: 0 },
      uSunDiscStrength: { value: 1.0 },
    },
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;

  // Rain streaks (LineSegments for razor-sharp fast angled drops)
  const rainCount = isSoftwareGl ? 320 : 850;
  const rainPositions = new Float32Array(rainCount * 6);
  const rainOffsets = new Float32Array(rainCount * 3);
  const rainSpeeds = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    rainOffsets[i * 3] = (Math.random() - 0.5) * 84;
    rainOffsets[i * 3 + 1] = Math.random() * 44;
    rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 90;
    rainSpeeds[i] = 36 + Math.random() * 18;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xcbe4ff,
    transparent: true,
    opacity: initialWeather.rainIntensity * 0.55,
    depthWrite: false,
  });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.visible = initialWeather.rainIntensity > 0.02;

  let activeRainIntensity = initialWeather.rainIntensity;

  // Pooled water spray / wake / explosion particle system
  const MAX_PARTICLES = isSoftwareGl ? 140 : 280;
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
    size: 2.35,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.78,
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
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 4 + Math.random() * 11;
      spawnSpray(
        x,
        y + 0.4,
        z,
        Math.cos(ang) * spd,
        4.5 + Math.random() * 10,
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
      weather.kind === 'clear' ? 1.0 : weather.kind === 'sunset' ? 1.35 : weather.kind === 'fog' ? 0.35 : 0.15;
    activeRainIntensity = weather.rainIntensity;
    rainMesh.visible = weather.rainIntensity > 0.02;
    rainMat.opacity = Math.min(0.62, weather.rainIntensity * 0.52);
  }

  return {
    skyMesh,
    rainMesh,
    sprayPoints,
    update(dt, _time, focusX, focusY, focusZ, windX) {
      skyMesh.position.set(focusX, 0, focusZ);

      // Update rain streaks
      if (rainMesh.visible) {
        const posArr = (rainGeo.attributes.position as THREE.BufferAttribute).array as Float32Array;
        const activeCount = Math.floor(rainCount * Math.min(1, activeRainIntensity));
        const streakLen = 1.9 + activeRainIntensity * 1.4;
        for (let i = 0; i < rainCount; i++) {
          if (i >= activeCount) {
            posArr[i * 6 + 1] = -999;
            posArr[i * 6 + 4] = -999;
            continue;
          }
          let rx = rainOffsets[i * 3];
          let ry = rainOffsets[i * 3 + 1] - rainSpeeds[i] * dt;
          let rz = rainOffsets[i * 3 + 2] + 6.5 * dt;
          rx += windX * 2.1 * dt;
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
          posArr[i * 6 + 3] = wx - windX * 0.22;
          posArr[i * 6 + 4] = wy + streakLen;
          posArr[i * 6 + 5] = wz - 0.32;
        }
        (rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      // Update spray & burst particles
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
          p.vy -= 13.5 * dt;
        } else {
          p.vx *= 0.96;
          p.vz *= 0.96;
        }

        const fade = 1 - p.age / p.life;
        pPos[i * 3] = p.x;
        pPos[i * 3 + 1] = p.y;
        pPos[i * 3 + 2] = p.z;

        if (p.kind === 'burst') {
          pColor[i * 3] = 1.0 * fade + 0.15;
          pColor[i * 3 + 1] = 0.45 * fade;
          pColor[i * 3 + 2] = 0.1 * fade;
        } else {
          pColor[i * 3] = 0.88 * fade + 0.12;
          pColor[i * 3 + 1] = 0.95 * fade + 0.05;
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
