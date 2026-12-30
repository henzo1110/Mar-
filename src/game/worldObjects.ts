import * as THREE from 'three';
import { StageDefinition } from './types';
import { sampleCourseCenterX, sampleCourseSlope } from './levels';
import { ProceduralTextures } from './textures';
import { addComicInkLines } from './boatOutline';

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
  const isAmazon = stage.biome === 'amazon';

  // Shared materials
  const rockMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.rockAlbedo,
      bumpMap: textures.rockBump,
      bumpScale: 0.4,
      roughness: 0.92,
      metalness: 0.04,
      color: isAmazon
        ? 0x3b3526
        : stage.weather.kind === 'sunset'
          ? 0xc29e8a
          : stage.weather.kind === 'clear'
            ? 0xa3a39b
            : 0x737d87,
    }),
  );

  // Amazon-specific organic materials
  const barkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb99a7b,
      map: textures.barkAlbedo,
      bumpMap: textures.rockBump,
      bumpScale: 0.32,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const mossBarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8fa365,
      map: textures.barkAlbedo,
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const timberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2986d,
      map: textures.teakDeck,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const thatchMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8f7443,
      roughness: 0.94,
      metalness: 0.01,
    }),
  );
  const lilyPadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e6b34,
      roughness: 0.62,
      metalness: 0.04,
    }),
  );
  const lilyRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3f8f48,
      roughness: 0.68,
      metalness: 0.02,
    }),
  );
  const lotusMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfce7f3,
      emissive: 0xf472b6,
      emissiveIntensity: 0.22,
      roughness: 0.48,
    }),
  );
  const muddyBankMat = track(
    new THREE.MeshStandardMaterial({
      color: stage.weather.kind === 'sunset' ? 0x3e4d29 : 0x2d4423,
      bumpMap: textures.rockBump,
      bumpScale: 0.35,
      roughness: 0.94,
      metalness: 0.01,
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

  // 1. Channel Boundary Markers (Ocean: steel buoys | Amazon: wooden lantern stakes)
  const buoyGreenMat = track(
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45, metalness: 0.2 }),
  );
  const postGeo = track(new THREE.CylinderGeometry(0.18, 0.26, 3.8, 10));
  const ropeRingGeo = track(new THREE.TorusGeometry(0.28, 0.06, 8, 14));
  ropeRingGeo.rotateX(Math.PI / 2);
  const buoys: ActiveBuoy[] = [];
  const buoySpacing = isAmazon ? 50 : 58;
  for (let z = -20; z >= -stage.courseLength - 40; z -= buoySpacing) {
    const cx = sampleCourseCenterX(z, stage.curve);
    for (const side of [-1, 1]) {
      const bx = cx + side * stage.channelHalfWidth;
      const buoyGroup = new THREE.Group();
      const beaconMat = track(
        new THREE.MeshBasicMaterial({
          color: isAmazon
            ? side === -1
              ? 0xf59e0b
              : 0x4ade80
            : side === -1
              ? 0xef4444
              : 0x34d399,
        }),
      );
      if (isAmazon) {
        const stake = new THREE.Mesh(postGeo, timberMat);
        stake.position.y = 1.2;
        stake.rotation.z = (rand() - 0.5) * 0.14;
        const rope = new THREE.Mesh(ropeRingGeo, thatchMat);
        rope.position.y = 2.45;
        const lantern = new THREE.Mesh(buoyBeaconGeo, beaconMat);
        lantern.position.y = 3.15;
        lantern.scale.setScalar(1.35);
        buoyGroup.add(stake, rope, lantern);
      } else {
        const base = new THREE.Mesh(buoyFloatGeo, buoyBodyMat);
        base.position.y = 0.25;
        const cone = new THREE.Mesh(buoyConeGeo, side === -1 ? buoyBodyMat : buoyGreenMat);
        cone.position.y = 1.35;
        const cage = new THREE.Mesh(buoyCageGeo, buoySteelMat);
        cage.position.y = 2.3;
        const beacon = new THREE.Mesh(buoyBeaconGeo, beaconMat);
        beacon.position.y = 2.85;
        buoyGroup.add(base, cone, cage, beacon);
      }
      addComicInkLines(buoyGroup, track, { threshold: 26, color: 0x07101f, opacity: 0.55 });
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

  // 2. Terrain Flanking the Course (Ocean: cliffs & pines | Amazon: lush rainforest banks, canopy & stilt huts)
  const rockGeoBase = track(new THREE.DodecahedronGeometry(1, 2));
  const treePositions: THREE.Matrix4[] = [];
  const treeColors: THREE.Color[] = [];
  const tempMat = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempScale = new THREE.Vector3();
  const euler = new THREE.Euler();

  if (isAmazon) {
    const bankGeo = track(new THREE.BoxGeometry(1, 1, 1));
    const trunkGeo = track(new THREE.CylinderGeometry(0.32, 0.55, 11, 8));
    trunkGeo.translate(0, 5.5, 0);
    const frondGeo = track(new THREE.ConeGeometry(3.8, 2.2, 6));
    const stiltGeo = track(new THREE.CylinderGeometry(0.22, 0.24, 5.2, 6));
    const cabinGeo = track(new THREE.BoxGeometry(5.6, 3.1, 4.4));
    const roofGeo = track(new THREE.ConeGeometry(4.6, 2.8, 4));
    roofGeo.rotateY(Math.PI / 4);

    const bankStep = 64;
    for (let z = 60; z >= -stage.courseLength - 240; z -= bankStep) {
      const cx = sampleCourseCenterX(z, stage.curve);
      for (const side of [-1, 1]) {
        const edgeX = cx + side * (stage.channelHalfWidth + 14);
        // Muddy/grassy low embankment along both shores
        const bank = new THREE.Mesh(bankGeo, muddyBankMat);
        bank.scale.set(28, 3.4 + rand() * 1.4, bankStep + 14);
        bank.position.set(edgeX + side * 10, -0.4, z);
        bank.receiveShadow = true;
        group.add(bank);

        // Elevated distant jungle hill ridge behind the riverbank
        if (rand() > 0.25) {
          const ridge = new THREE.Mesh(rockGeoBase, muddyBankMat);
          ridge.scale.set(24 + rand() * 20, 12 + rand() * 14, 34 + rand() * 22);
          ridge.position.set(edgeX + side * (26 + rand() * 18), 2.5, z + (rand() - 0.5) * 24);
          group.add(ridge);
        }

        // Dense layered rainforest canopy crowns (instanced!)
        const crownsHere = 10;
        for (let t = 0; t < crownsHere; t++) {
          const tx = edgeX + side * (2 + rand() * 34);
          const tz = z + (rand() - 0.5) * bankStep * 1.05;
          const baseH = 3.2 + rand() * 7.5;
          const sc = 4.6 + rand() * 5.2;
          euler.set(rand() * 0.2, rand() * Math.PI * 2, rand() * 0.2);
          tempQuat.setFromEuler(euler);
          tempPos.set(tx, baseH, tz);
          tempScale.set(sc * (0.9 + rand() * 0.3), sc * (0.68 + rand() * 0.28), sc * (0.9 + rand() * 0.3));
          tempMat.compose(tempPos, tempQuat, tempScale);
          treePositions.push(tempMat.clone());

          const lightShift =
            stage.weather.kind === 'storm'
              ? -0.1
              : stage.weather.kind === 'rain'
                ? -0.06
                : stage.weather.kind === 'sunset'
                  ? -0.03
                  : 0.04;
          treeColors.push(
            new THREE.Color().setHSL(
              0.27 + (rand() - 0.5) * 0.09,
              0.42 + rand() * 0.2,
              Math.max(0.11, 0.22 + lightShift + rand() * 0.09),
            ),
          );
        }

        // Occasional tall Amazonian palm trees rising above the bank
        if (rand() > 0.32) {
          const px = edgeX + side * (3 + rand() * 11);
          const pz = z + (rand() - 0.5) * 32;
          const palm = new THREE.Group();
          const tr = new THREE.Mesh(trunkGeo, barkMat);
          tr.rotation.z = -side * (0.12 + rand() * 0.14);
          const crown = new THREE.Mesh(frondGeo, lilyRimMat);
          crown.position.set(-side * 1.6, 10.6, 0);
          palm.add(tr, crown);
          palm.position.set(px, 0.5, pz);
          palm.scale.setScalar(0.85 + rand() * 0.55);
          group.add(palm);
        }

        // Occasional traditional stilt hut ("palafita ribeirinha")
        if (Math.abs(z) > 120 && rand() > 0.8) {
          const hut = new THREE.Group();
          for (const sx of [-2.2, 2.2]) {
            for (const sz of [-1.6, 1.6]) {
              const s = new THREE.Mesh(stiltGeo, barkMat);
              s.position.set(sx, 1.2, sz);
              hut.add(s);
            }
          }
          const body = new THREE.Mesh(cabinGeo, timberMat);
          body.position.y = 4.5;
          const roof = new THREE.Mesh(roofGeo, thatchMat);
          roof.position.y = 7.45;
          const porchLamp = new THREE.Mesh(
            buoyBeaconGeo,
            track(new THREE.MeshBasicMaterial({ color: 0xfde68a })),
          );
          porchLamp.position.set(-side * 2.9, 4.1, 0);
          hut.add(body, roof, porchLamp);
          hut.position.set(edgeX - side * 2.2, 0, z + (rand() - 0.5) * 18);
          group.add(hut);
        }
      }
    }

    // Distant lush jungle curtain past finish line
    const farCanopyGeo = track(new THREE.DodecahedronGeometry(1, 1));
    for (let i = -4; i <= 4; i++) {
      const fz = -stage.courseLength - 140 - Math.abs(i) * 18;
      const fx = sampleCourseCenterX(-stage.courseLength, stage.curve) + i * 48;
      const m = new THREE.Mesh(farCanopyGeo, muddyBankMat);
      m.scale.set(34 + Math.abs(i) * 5, 18 + (4 - Math.abs(i)) * 4, 24);
      m.position.set(fx, 4, fz);
      group.add(m);
    }

    if (treePositions.length > 0) {
      const canopyGeo = track(new THREE.IcosahedronGeometry(1, 1));
      const treeInst = new THREE.InstancedMesh(canopyGeo, foliageMat, treePositions.length);
      for (let i = 0; i < treePositions.length; i++) {
        treeInst.setMatrixAt(i, treePositions[i]);
        treeInst.setColorAt(i, treeColors[i]);
      }
      treeInst.instanceMatrix.needsUpdate = true;
      if (treeInst.instanceColor) treeInst.instanceColor.needsUpdate = true;
      treeInst.computeBoundingSphere();
      group.add(treeInst);
    }
  } else {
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

    const farCliffGeo = track(new THREE.DodecahedronGeometry(1, 1));
    for (let i = -3; i <= 3; i++) {
      const fz = -stage.courseLength - 180 - Math.abs(i) * 28;
      const fx = sampleCourseCenterX(-stage.courseLength, stage.curve) + i * 68;
      const m = new THREE.Mesh(farCliffGeo, rockMat);
      m.scale.set(34 + Math.abs(i) * 6, 22 + (3 - Math.abs(i)) * 9, 26);
      m.position.set(fx, 4, fz);
      group.add(m);
    }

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
  }

  // 3. Landmarks (Ocean: striped lighthouses | Amazon: rustic wooden river watchtowers)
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
      color: isAmazon ? 0xfde68a : 0xfef3c7,
      transparent: true,
      opacity: stage.weather.kind === 'clear' ? 0.04 : stage.weather.kind === 'sunset' ? 0.09 : 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const watchLegGeo = track(new THREE.CylinderGeometry(0.42, 0.56, 22, 8));
  const watchDeckGeo = track(new THREE.BoxGeometry(6.8, 0.7, 6.8));
  const watchRoofGeo = track(new THREE.ConeGeometry(5.8, 3.8, 4));
  watchRoofGeo.rotateY(Math.PI / 4);

  for (const spot of lhSpots) {
    const lz = -stage.courseLength * spot.frac;
    const lx = sampleCourseCenterX(lz, stage.curve) + spot.side * (stage.channelHalfWidth + (isAmazon ? 16 : 22));
    const lh = new THREE.Group();
    lh.position.set(lx, 0, lz);
    const beamGroup = new THREE.Group();

    if (isAmazon) {
      for (const sx of [-2.2, 2.2]) {
        for (const sz of [-2.2, 2.2]) {
          const leg = new THREE.Mesh(watchLegGeo, barkMat);
          leg.position.set(sx, 10.5, sz);
          lh.add(leg);
        }
      }
      const deck = new THREE.Mesh(watchDeckGeo, timberMat);
      deck.position.y = 21.2;
      const lantern = new THREE.Mesh(lhLanternGeo, lhLanternMat);
      lantern.scale.setScalar(0.85);
      lantern.position.y = 23.0;
      const roof = new THREE.Mesh(watchRoofGeo, thatchMat);
      roof.position.y = 26.2;
      beamGroup.position.y = 23.0;
      lh.add(deck, lantern, roof);
    } else {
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
      beamGroup.position.y = 30.2;
      lh.add(base, tower, gallery, lantern, roof);
    }

    const beam1 = new THREE.Mesh(lhBeamGeo, lhBeamMat);
    const beam2 = new THREE.Mesh(lhBeamGeo, lhBeamMat);
    beam2.rotation.y = Math.PI;
    beamGroup.add(beam1, beam2);
    beamGroup.rotation.y = rand() * Math.PI * 2;
    lh.add(beamGroup);
    addComicInkLines(lh, track, { threshold: 28, color: 0x07101f, opacity: 0.52 });
    group.add(lh);
    lighthouses.push({ beamGroup, speed: 0.72 + rand() * 0.35 });
  }

  // 4. Hazards (Ocean: sea mines | Amazon: floating tree logs & giant lily-pad snags)
  const mines: ActiveMine[] = [];
  const logMainGeo = track(new THREE.CylinderGeometry(0.68, 0.84, 5.2, 12));
  logMainGeo.rotateZ(Math.PI / 2);
  const logBranchGeo = track(new THREE.CylinderGeometry(0.14, 0.28, 2.2, 8));
  const padDiscGeo = track(new THREE.CylinderGeometry(1.95, 1.95, 0.22, 22));
  const padRimGeo = track(new THREE.TorusGeometry(1.92, 0.14, 8, 24));
  padRimGeo.rotateX(Math.PI / 2);
  const snagGeo = track(new THREE.ConeGeometry(0.32, 2.5, 8));
  const lotusGeo = track(new THREE.DodecahedronGeometry(0.45, 0));

  const spikeDirs = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0],
    [0, 0.7, 0.7], [0, 0.7, -0.7],
  ];
  for (let idx = 0; idx < stage.mines.length; idx++) {
    const m = stage.mines[idx];
    const cx = sampleCourseCenterX(m.z, stage.curve);
    const mx = cx + m.lateralOffset;
    const mineGroup = new THREE.Group();

    if (isAmazon) {
      if (idx % 2 === 0) {
        // Floating fallen river log with mossy branches
        const log = new THREE.Mesh(logMainGeo, idx % 4 === 0 ? barkMat : mossBarkMat);
        log.position.y = 0.22;
        log.rotation.y = (rand() - 0.5) * 0.9;
        log.castShadow = true;
        const b1 = new THREE.Mesh(logBranchGeo, barkMat);
        b1.position.set(1.1, 0.85, 0.2);
        b1.rotation.set(0.35, 0, -0.55);
        const b2 = new THREE.Mesh(logBranchGeo, mossBarkMat);
        b2.position.set(-1.3, 0.75, -0.25);
        b2.rotation.set(-0.3, 0, 0.65);
        mineGroup.add(log, b1, b2);
      } else {
        // Giant Vitória-Régia lily pad cluster with lotus flower & submerged root snag
        const pad = new THREE.Mesh(padDiscGeo, lilyPadMat);
        pad.position.y = 0.14;
        const rim = new THREE.Mesh(padRimGeo, lilyRimMat);
        rim.position.y = 0.24;
        const flower = new THREE.Mesh(lotusGeo, lotusMat);
        flower.position.set(0.65, 0.52, -0.45);
        const snag = new THREE.Mesh(snagGeo, barkMat);
        snag.position.set(-0.35, 1.05, 0.25);
        snag.rotation.set(0.18, 0.4, -0.25);
        mineGroup.add(pad, rim, flower, snag);
      }
    } else {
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
    }

    mineGroup.position.set(mx, 0, m.z);
    group.add(mineGroup);
    mines.push({
      mesh: mineGroup,
      x: mx,
      z: m.z,
      radius: isAmazon ? m.radius + 0.3 : m.radius,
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

    addComicInkLines(rampGroup, track, { threshold: 24, color: 0x060d18, opacity: 0.65 });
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

  // 7. Moving Vessels (Ocean: steel cargo barges | Amazon: timber log rafts & river canoes)
  const barges: ActiveBarge[] = [];
  const wheelhouseMat = track(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 }));
  const bargeLightMat = track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
  const raftLogGeo = track(new THREE.CylinderGeometry(0.68, 0.72, 1, 10));
  raftLogGeo.rotateZ(Math.PI / 2);

  for (const b of stage.barges) {
    const cx = sampleCourseCenterX(b.z, stage.curve);
    const bg = new THREE.Group();

    if (isAmazon) {
      // Log-hauling timber raft barge with thatched river canopy
      const hull = new THREE.Mesh(track(new THREE.BoxGeometry(b.length, 1.35, b.width)), barkMat);
      hull.position.y = 0.5;
      hull.castShadow = true;
      bg.add(hull);
      for (const rowY of [1.45, 2.35]) {
        for (const zOff of [-1.2, 0, 1.2]) {
          const stackLog = new THREE.Mesh(raftLogGeo, rowY > 2 ? mossBarkMat : timberMat);
          stackLog.scale.set(b.length * 0.62, 1, 1);
          stackLog.position.set(-1.6, rowY, zOff);
          bg.add(stackLog);
        }
      }
      const canopy = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 2.1, 3.0)), thatchMat);
      canopy.position.set(b.length * 0.34, 2.4, 0);
      const lamp = new THREE.Mesh(track(new THREE.SphereGeometry(0.34, 10, 10)), bargeLightMat);
      lamp.position.set(b.length * 0.34, 3.9, 0);
      bg.add(canopy, lamp);
    } else {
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
    }

    addComicInkLines(bg, track, { threshold: 25, color: 0x060d18, opacity: 0.6 });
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
      const p = new THREE.Mesh(pylonGeo, isAmazon ? barkMat : pylonMat);
      p.position.set(side * halfW, archH / 2 - 1.5, 0);
      archGroup.add(p);

      const lamp = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.58, 16, 12)),
        track(new THREE.MeshBasicMaterial({ color: isFinish ? 0xfbbf24 : isAmazon ? 0x4ade80 : 0x34d399 })),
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
