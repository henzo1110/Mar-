import * as THREE from 'three';
import { StageDefinition } from './types';
import { sampleCourseCenterX, sampleCourseSlope } from './levels';
import { ProceduralTextures } from './textures';

export interface ActiveBuoy {
  mesh: THREE.Group;
  x: number;
  z: number;
  beaconMat: THREE.MeshBasicMaterial;
  phase: number;
}

export interface ActiveMine {
  mesh: THREE.Group;
  x: number;
  z: number;
  radius: number;
  active: boolean;
  phase: number;
}

export interface ActiveRamp {
  mesh: THREE.Group;
  x: number;
  z: number;
  width: number;
  length: number;
  yaw: number;
}

export interface ActiveRing {
  mesh: THREE.Group;
  innerRing: THREE.Mesh;
  x: number;
  yOffset: number;
  z: number;
  collected: boolean;
  phase: number;
}

export interface ActiveBarge {
  mesh: THREE.Group;
  baseX: number;
  x: number;
  z: number;
  patrolAmp: number;
  patrolSpeed: number;
  phase: number;
  length: number;
  width: number;
}

export interface ActiveCheckpoint {
  mesh: THREE.Group;
  z: number;
  centerX: number;
  halfWidth: number;
  passed: boolean;
  isFinish: boolean;
}

export interface ActiveLighthouse {
  beamGroup: THREE.Group;
  speed: number;
}

export interface ActiveCoin {
  mesh: THREE.Group;
  x: number;
  z: number;
  yOffset: number;
  collected: boolean;
  phase: number;
  value: number;
}

export interface StageWorld {
  group: THREE.Group;
  buoys: ActiveBuoy[];
  mines: ActiveMine[];
  ramps: ActiveRamp[];
  rings: ActiveRing[];
  coins: ActiveCoin[];
  barges: ActiveBarge[];
  checkpoints: ActiveCheckpoint[];
  lighthouses: ActiveLighthouse[];
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildStageWorld(
  stage: StageDefinition,
  textures: ProceduralTextures,
): StageWorld {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const rand = seededRand(stage.id * 9973);

  // Shared materials
  const rockMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.rockAlbedo,
      bumpMap: textures.rockBump,
      bumpScale: 0.4,
      roughness: 0.92,
      metalness: 0.04,
      color: stage.weather.kind === 'sunset' ? 0xc29e8a : stage.weather.kind === 'clear' ? 0xa3a39b : 0x737d87,
    }),
  );

  const foliageMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );

  const buoyBodyMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.buoyStripes,
      roughness: 0.48,
      metalness: 0.2,
    }),
  );

  const buoySteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.78,
    }),
  );

  const mineMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.mineMetal,
      roughness: 0.62,
      metalness: 0.72,
    }),
  );

  const mineWarningMat = track(
    new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  );

  const rampDeckMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.rampDeck,
      roughness: 0.56,
      metalness: 0.18,
    }),
  );

  const pontoonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.55,
      metalness: 0.45,
    }),
  );

  const ringOuterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.85,
    }),
  );

  const ringInnerMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const bargeHullMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.68,
      metalness: 0.35,
    }),
  );

  const bargeDeckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.8,
      metalness: 0.2,
    }),
  );

  const cargoMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.cargoContainer,
      roughness: 0.6,
      metalness: 0.28,
    }),
  );

  const cargoBlueMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.cargoContainer,
      color: 0x38bdf8,
      roughness: 0.6,
      metalness: 0.28,
    }),
  );

  const lighthouseMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.lighthouseStripes,
      roughness: 0.65,
      metalness: 0.08,
    }),
  );

  const pylonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.68,
    }),
  );

  // Shared smooth high-detail geometries
  const buoyFloatGeo = track(new THREE.CylinderGeometry(0.95, 1.15, 0.9, 24));
  const buoyConeGeo = track(new THREE.ConeGeometry(0.75, 1.45, 24));
  const buoyCageGeo = track(new THREE.CylinderGeometry(0.28, 0.45, 0.85, 12));
  const buoyBeaconGeo = track(new THREE.SphereGeometry(0.2, 16, 12));

  const mineSphereGeo = track(new THREE.SphereGeometry(1.18, 24, 18));
  const mineSpikeGeo = track(new THREE.ConeGeometry(0.14, 0.72, 12));

  const ringOuterGeo = track(new THREE.TorusGeometry(3.2, 0.34, 20, 48));
  const ringInnerGeo = track(new THREE.TorusGeometry(2.62, 0.14, 12, 40));

  // 1. Channel Boundary Buoys (Left = red, Right = green/emerald beacon)
  const buoyGreenMat = track(
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45, metalness: 0.2 }),
  );
  const buoys: ActiveBuoy[] = [];
  const buoySpacing = 58;
  for (let z = -20; z >= -stage.courseLength - 40; z -= buoySpacing) {
    const cx = sampleCourseCenterX(z, stage.curve);
    for (const side of [-1, 1]) {
      const bx = cx + side * stage.channelHalfWidth;
      const buoyGroup = new THREE.Group();
      const base = new THREE.Mesh(buoyFloatGeo, buoyBodyMat);
      base.position.y = 0.25;
      const cone = new THREE.Mesh(buoyConeGeo, side === -1 ? buoyBodyMat : buoyGreenMat);
      cone.position.y = 1.35;
      const cage = new THREE.Mesh(buoyCageGeo, buoySteelMat);
      cage.position.y = 2.3;
      const beaconMat = track(
        new THREE.MeshBasicMaterial({ color: side === -1 ? 0xef4444 : 0x34d399 }),
      );
      const beacon = new THREE.Mesh(buoyBeaconGeo, beaconMat);
      beacon.position.y = 2.85;
      buoyGroup.add(base, cone, cage, beacon);
      buoyGroup.position.set(bx, 0, z);
      group.add(buoyGroup);
      buoys.push({
        mesh: buoyGroup,
        x: bx,
        z,
        beaconMat,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  // 2. Natural Coastal Islands & Sea Stacks flanking the corridor + Instanced Trees
  const rockGeoBase = track(new THREE.DodecahedronGeometry(1, 2));
  const treePositions: THREE.Matrix4[] = [];
  const treeColors: THREE.Color[] = [];
  const tempMat = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempScale = new THREE.Vector3();
  const euler = new THREE.Euler();

  const islandStep = 86;
  for (let z = 60; z >= -stage.courseLength - 260; z -= islandStep) {
    const cx = sampleCourseCenterX(z, stage.curve);
    for (const side of [-1, 1]) {
      const distOut = stage.channelHalfWidth + 24 + rand() * 36;
      const ix = cx + side * distOut;
      const radiusX = 14 + rand() * 20;
      const height = 10 + rand() * (stage.weather.kind === 'fog' ? 38 : 22);
      const radiusZ = 18 + rand() * 24;

      const cliff = new THREE.Mesh(rockGeoBase, rockMat);
      cliff.scale.set(radiusX, height, radiusZ);
      cliff.position.set(ix, height * 0.22 - 4, z + (rand() - 0.5) * 28);
      cliff.rotation.set(rand() * 0.12, rand() * Math.PI, rand() * 0.12);
      cliff.castShadow = false;
      cliff.receiveShadow = true;
      group.add(cliff);

      // Add a secondary ridge for rich layered silhouettes
      if (rand() > 0.3) {
        const sub = new THREE.Mesh(rockGeoBase, rockMat);
        sub.scale.set(radiusX * 0.68, height * 0.62, radiusZ * 0.65);
        sub.position.set(
          cliff.position.x + side * radiusX * 0.55,
          height * 0.1 - 3,
          cliff.position.z + (rand() - 0.5) * 14,
        );
        sub.rotation.y = rand() * Math.PI;
        group.add(sub);
      }

      // Coastal pines perched on the island top
      const treesHere = stage.weather.kind === 'storm' ? 2 : 4;
      for (let t = 0; t < treesHere; t++) {
        const ang = rand() * Math.PI * 2;
        const tr = rand() * radiusX * 0.45;
        const tx = cliff.position.x + Math.cos(ang) * tr;
        const tz = cliff.position.z + Math.sin(ang) * tr * 0.7;
        const ty = cliff.position.y + height * 0.65;
        const sc = 0.85 + rand() * 0.55;
        euler.set(0, rand() * Math.PI * 2, 0);
        tempQuat.setFromEuler(euler);
        tempPos.set(tx, ty, tz);
        tempScale.set(sc, sc * (0.9 + rand() * 0.35), sc);
        tempMat.compose(tempPos, tempQuat, tempScale);
        treePositions.push(tempMat.clone());

        const greenShift = stage.weather.kind === 'clear' ? 0.08 : stage.weather.kind === 'sunset' ? -0.05 : -0.14;
        treeColors.push(
          new THREE.Color().setHSL(
            0.33 + (rand() - 0.5) * 0.06,
            0.38 + rand() * 0.15,
            Math.max(0.12, 0.24 + greenShift + rand() * 0.06),
          ),
        );
      }
    }
  }

  // Far backdrop cliff wall past finish so horizon always feels coastal
  const farCliffGeo = track(new THREE.DodecahedronGeometry(1, 1));
  for (let i = -3; i <= 3; i++) {
    const fz = -stage.courseLength - 180 - Math.abs(i) * 28;
    const fx = sampleCourseCenterX(-stage.courseLength, stage.curve) + i * 68;
    const m = new THREE.Mesh(farCliffGeo, rockMat);
    m.scale.set(34 + Math.abs(i) * 6, 22 + (3 - Math.abs(i)) * 9, 26);
    m.position.set(fx, 4, fz);
    group.add(m);
  }

  // Instanced coastal pine crowns
  if (treePositions.length > 0) {
    const treeGeo = track(new THREE.ConeGeometry(2.6, 8.8, 7));
    treeGeo.translate(0, 4.4, 0);
    const treeInst = new THREE.InstancedMesh(treeGeo, foliageMat, treePositions.length);
    for (let i = 0; i < treePositions.length; i++) {
      treeInst.setMatrixAt(i, treePositions[i]);
      treeInst.setColorAt(i, treeColors[i]);
    }
    treeInst.instanceMatrix.needsUpdate = true;
    if (treeInst.instanceColor) treeInst.instanceColor.needsUpdate = true;
    treeInst.computeBoundingSphere();
    group.add(treeInst);
  }

  // 3. Landmark Lighthouses with Rotating Sweeping Beams
  const lighthouses: ActiveLighthouse[] = [];
  const lhSpots = [
    { frac: 0.32, side: 1 },
    { frac: 0.72, side: -1 },
    { frac: 1.0, side: 1 },
  ];
  const lhBaseGeo = track(new THREE.CylinderGeometry(5.5, 7.2, 6, 20));
  const lhTowerGeo = track(new THREE.CylinderGeometry(2.2, 3.6, 24, 28));
  const lhGalleryGeo = track(new THREE.CylinderGeometry(3.2, 3.0, 1.0, 28));
  const lhLanternGeo = track(new THREE.CylinderGeometry(1.9, 1.9, 3.2, 24));
  const lhRoofGeo = track(new THREE.ConeGeometry(2.5, 2.8, 24));
  const lhBeamGeo = track(new THREE.ConeGeometry(8.5, 72, 24, 1, true));
  lhBeamGeo.rotateX(Math.PI / 2);
  lhBeamGeo.translate(0, 0, 36);
  const lhLanternMat = track(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
  const lhBeamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: stage.weather.kind === 'clear' ? 0.04 : stage.weather.kind === 'sunset' ? 0.09 : 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  for (const spot of lhSpots) {
    const lz = -stage.courseLength * spot.frac;
    const lx = sampleCourseCenterX(lz, stage.curve) + spot.side * (stage.channelHalfWidth + 22);
    const lh = new THREE.Group();
    lh.position.set(lx, 0, lz);
    const base = new THREE.Mesh(lhBaseGeo, rockMat);
    base.position.y = 2;
    const tower = new THREE.Mesh(lhTowerGeo, lighthouseMat);
    tower.position.y = 16;
    const gallery = new THREE.Mesh(lhGalleryGeo, pylonMat);
    gallery.position.y = 28.2;
    const lantern = new THREE.Mesh(lhLanternGeo, lhLanternMat);
    lantern.position.y = 30.2;
    const roof = new THREE.Mesh(lhRoofGeo, pylonMat);
    roof.position.y = 33.1;

    const beamGroup = new THREE.Group();
    beamGroup.position.y = 30.2;
    const beam1 = new THREE.Mesh(lhBeamGeo, lhBeamMat);
    const beam2 = new THREE.Mesh(lhBeamGeo, lhBeamMat);
    beam2.rotation.y = Math.PI;
    beamGroup.add(beam1, beam2);
    beamGroup.rotation.y = rand() * Math.PI * 2;

    lh.add(base, tower, gallery, lantern, roof, beamGroup);
    group.add(lh);
    lighthouses.push({ beamGroup, speed: 0.75 + rand() * 0.35 });
  }

  // 4. Sea Mines
  const mines: ActiveMine[] = [];
  const spikeDirs = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0],
    [0, 0.7, 0.7], [0, 0.7, -0.7],
  ];
  for (const m of stage.mines) {
    const cx = sampleCourseCenterX(m.z, stage.curve);
    const mx = cx + m.lateralOffset;
    const mineGroup = new THREE.Group();
    const core = new THREE.Mesh(mineSphereGeo, mineMat);
    core.castShadow = true;
    mineGroup.add(core);
    for (const [dx, dy, dz] of spikeDirs) {
      const sp = new THREE.Mesh(mineSpikeGeo, mineMat);
      sp.position.set(dx * 1.32, dy * 1.32, dz * 1.32);
      sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
      mineGroup.add(sp);
    }
    const warnCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 8, 8)), mineWarningMat);
    warnCap.position.y = 1.45;
    mineGroup.add(warnCap);
    mineGroup.position.set(mx, 0, m.z);
    group.add(mineGroup);
    mines.push({
      mesh: mineGroup,
      x: mx,
      z: m.z,
      radius: m.radius,
      active: true,
      phase: rand() * Math.PI * 2,
    });
  }

  // 5. Launch Ramps
  const ramps: ActiveRamp[] = [];
  for (const r of stage.ramps) {
    const cx = sampleCourseCenterX(r.z, stage.curve);
    const slope = sampleCourseSlope(r.z, stage.curve);
    const yaw = Math.atan2(-slope, -1); // align toward course tangent (-Z)
    const rx = cx + r.lateralOffset;

    const rampGroup = new THREE.Group();
    // Sloped deck box
    const deckGeo = track(new THREE.BoxGeometry(r.width, 0.65, r.length));
    const deck = new THREE.Mesh(deckGeo, rampDeckMat);
    deck.rotation.x = 0.24; // rises toward -Z
    deck.position.y = 1.15;
    deck.receiveShadow = true;
    deck.castShadow = true;
    rampGroup.add(deck);

    // Side pontoons
    const pontoonGeo = track(new THREE.CylinderGeometry(0.58, 0.58, r.length + 0.8, 20));
    pontoonGeo.rotateX(Math.PI / 2);
    for (const px of [-r.width / 2 - 0.15, r.width / 2 + 0.15]) {
      const p = new THREE.Mesh(pontoonGeo, pontoonMat);
      p.position.set(px, 0.18, 0);
      rampGroup.add(p);
    }

    // Rear support truss frame
    const strutGeo = track(new THREE.BoxGeometry(0.42, 2.9, 0.42));
    for (const px of [-r.width / 2 + 0.35, r.width / 2 - 0.35]) {
      const s = new THREE.Mesh(strutGeo, pontoonMat);
      s.position.set(px, 1.4, -r.length / 2 + 1.0);
      rampGroup.add(s);
    }

    rampGroup.position.set(rx, 0, r.z);
    rampGroup.rotation.y = -Math.atan(slope);
    group.add(rampGroup);

    ramps.push({
      mesh: rampGroup,
      x: rx,
      z: r.z,
      width: r.width,
      length: r.length,
      yaw,
    });
  }

  // 6. Boost Rings
  const rings: ActiveRing[] = [];
  for (const rg of stage.rings) {
    const cx = sampleCourseCenterX(rg.z, stage.curve);
    const rx = cx + rg.lateralOffset;
    const rgGroup = new THREE.Group();
    const outer = new THREE.Mesh(ringOuterGeo, ringOuterMat);
    const inner = new THREE.Mesh(ringInnerGeo, ringInnerMat);
    rgGroup.add(outer, inner);
    rgGroup.position.set(rx, rg.yOffset, rg.z);
    group.add(rgGroup);
    rings.push({
      mesh: rgGroup,
      innerRing: inner,
      x: rx,
      yOffset: rg.yOffset,
      z: rg.z,
      collected: false,
      phase: rand() * Math.PI * 2,
    });
  }

  // 7. Moving Cargo Barges
  const barges: ActiveBarge[] = [];
  const wheelhouseMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 }));
  const bargeLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));

  for (const b of stage.barges) {
    const cx = sampleCourseCenterX(b.z, stage.curve);
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(track(new THREE.BoxGeometry(b.length, 2.2, b.width)), bargeHullMat);
    hull.position.y = 0.85;
    hull.castShadow = true;
    hull.receiveShadow = true;
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(b.length - 0.8, 0.25, b.width - 0.6)), bargeDeckMat);
    deck.position.y = 2.02;
    const c1 = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 2.1, 3.2)), cargoMat);
    c1.position.set(-3.2, 3.1, 0);
    const c2 = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 2.1, 3.2)), cargoBlueMat);
    c2.position.set(1.8, 3.1, 0);
    const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 2.8, 3.5)), wheelhouseMat);
    bridge.position.set(5.6, 3.5, 0);
    const mastLight = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 8, 8)), bargeLightMat);
    mastLight.position.set(5.6, 5.4, 0);
    bg.add(hull, deck, c1, c2, bridge, mastLight);
    const startX = cx + b.baseOffset;
    bg.position.set(startX, 0, b.z);
    group.add(bg);

    barges.push({
      mesh: bg,
      baseX: startX,
      x: startX,
      z: b.z,
      patrolAmp: b.patrolAmp,
      patrolSpeed: b.patrolSpeed,
      phase: b.phase,
      length: b.length,
      width: b.width,
    });
  }

  // 8. Checkpoints & Finish Arch
  const checkpoints: ActiveCheckpoint[] = [];
  const cpSpacing = stage.courseLength / (stage.checkpointCount + 1);
  const cpBannerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.checkpointBanner,
      roughness: 0.45,
      emissive: 0x064e3b,
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
    }),
  );
  const finishBannerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.finishBanner,
      roughness: 0.4,
      emissive: 0x78350f,
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
    }),
  );

  for (let i = 1; i <= stage.checkpointCount + 1; i++) {
    const isFinish = i === stage.checkpointCount + 1;
    const cz = isFinish ? -stage.courseLength : -(i * cpSpacing);
    const cx = sampleCourseCenterX(cz, stage.curve);
    const halfW = stage.channelHalfWidth * 0.78;
    const archGroup = new THREE.Group();
    const archH = isFinish ? 14 : 11.5;

    const pylonGeo = track(new THREE.CylinderGeometry(0.55, 0.85, archH, 20));
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pylonGeo, pylonMat);
      p.position.set(side * halfW, archH / 2 - 1.5, 0);
      archGroup.add(p);

      const lamp = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.58, 16, 12)),
        track(new THREE.MeshBasicMaterial({ color: isFinish ? 0xfbbf24 : 0x34d399 })),
      );
      lamp.position.set(side * halfW, archH - 1.2, 0);
      archGroup.add(lamp);
    }

    const bannerGeo = track(new THREE.PlaneGeometry(halfW * 1.92, isFinish ? 3.8 : 2.8));
    const banner = new THREE.Mesh(bannerGeo, isFinish ? finishBannerMat : cpBannerMat);
    banner.position.set(0, archH - 3.2, 0);
    archGroup.add(banner);

    archGroup.position.set(cx, 0, cz);
    group.add(archGroup);
    checkpoints.push({
      mesh: archGroup,
      z: cz,
      centerX: cx,
      halfWidth: halfW,
      passed: false,
      isFinish,
    });
  }

  // 9. Collectible 3D Gold Coins placed in curved racing-line arcs
  const coins: ActiveCoin[] = [];
  const coinBodyGeo = track(new THREE.CylinderGeometry(0.92, 0.92, 0.18, 24));
  coinBodyGeo.rotateX(Math.PI / 2);
  const coinRimGeo = track(new THREE.TorusGeometry(0.92, 0.08, 12, 24));
  const coinEmblemGeo = track(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 6));
  coinEmblemGeo.rotateX(Math.PI / 2);

  const coinGoldMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.92,
    }),
  );
  const coinRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.16,
      metalness: 0.96,
    }),
  );

  const isNearMine = (cx: number, cz: number): boolean => {
    for (const m of mines) {
      const dx = cx - m.x;
      const dz = cz - m.z;
      if (dx * dx + dz * dz < 6.2 * 6.2) return true;
    }
    return false;
  };

  const addCoin = (x: number, z: number, yOffset: number, phaseOffset: number, value = 1) => {
    const cg = new THREE.Group();
    const disc = new THREE.Mesh(coinBodyGeo, coinGoldMat);
    const rim = new THREE.Mesh(coinRimGeo, coinRimMat);
    const emblem = new THREE.Mesh(coinEmblemGeo, coinRimMat);
    cg.add(disc, rim, emblem);
    cg.position.set(x, yOffset, z);
    group.add(cg);
    coins.push({
      mesh: cg,
      x,
      z,
      yOffset,
      collected: false,
      phase: phaseOffset,
      value,
    });
  };

  // Curved trail lines along the channel
  const clusterCount = Math.max(7, Math.floor(stage.courseLength / 155));
  const laneMax = stage.channelHalfWidth * 0.56;
  for (let c = 0; c < clusterCount; c++) {
    const startZ = -65 - c * ((stage.courseLength - 135) / clusterCount);
    const laneSign = (c + stage.id) % 3 === 0 ? 0 : (c % 2 === 0 ? -1 : 1);
    const baseLane = laneSign * laneMax * (0.52 + rand() * 0.32);
    const count = 4 + (c % 2);
    for (let k = 0; k < count; k++) {
      const cz = startZ - k * 14;
      if (cz <= -stage.courseLength + 45) break;
      const cx = sampleCourseCenterX(cz, stage.curve) + baseLane * Math.cos(k * 0.16);
      if (isNearMine(cx, cz)) continue;
      addCoin(cx, cz, 1.35, (c * 5 + k) * 0.55, 1);
    }
  }

  // Bonus floating coin arcs right after launch ramps
  for (const r of ramps) {
    for (let k = 1; k <= 3; k++) {
      const cz = r.z - r.length * 0.5 - k * 10;
      if (cz <= -stage.courseLength + 30) break;
      const cx = sampleCourseCenterX(cz, stage.curve) + (r.x - sampleCourseCenterX(r.z, stage.curve));
      const arcY = 2.6 + (k === 2 ? 1.85 : 0.9);
      if (isNearMine(cx, cz)) continue;
      addCoin(cx, cz, arcY, k * 0.7, 2);
    }
  }

  return {
    group,
    buoys,
    mines,
    ramps,
    rings,
    coins,
    barges,
    checkpoints,
    lighthouses,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
