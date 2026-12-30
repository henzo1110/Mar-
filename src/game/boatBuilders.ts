import * as THREE from 'three';
import { BoatLivery, BoatModelId } from './types';
import { ProceduralTextures } from './textures';

export interface BoatMaterialSet {
  hullMat: THREE.MeshPhysicalMaterial;
  deckMat: THREE.MeshStandardMaterial;
  stripeMat: THREE.MeshPhysicalMaterial;
  teakMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  vinylMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  rubberMat: THREE.MeshStandardMaterial;
  motorCowlingMat: THREE.MeshPhysicalMaterial;
  flameMat: THREE.MeshBasicMaterial;
  coneMat: THREE.MeshBasicMaterial;
}

export interface BuiltHullParts {
  propellers: THREE.Mesh[];
  outboards: THREE.Group[];
  flameMeshes: THREE.Mesh[];
  bowSpotLights: THREE.SpotLight[];
  beamCones: THREE.Mesh[];
}

export function createBoatMaterials(
  textures: ProceduralTextures,
  initialLivery: BoatLivery,
  isSoftwareGl: boolean,
  track: <T extends { dispose: () => void }>(item: T) => T,
): BoatMaterialSet {
  return {
    hullMat: track(
      new THREE.MeshPhysicalMaterial({
        color: initialLivery.hull,
        map: textures.hullGraphic,
        bumpMap: textures.hullBump,
        bumpScale: 0.04,
        roughness: 0.24,
        metalness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
      }),
    ),
    deckMat: track(
      new THREE.MeshStandardMaterial({
        color: initialLivery.deck,
        map: textures.deckDetail,
        roughness: 0.48,
        metalness: 0.22,
      }),
    ),
    stripeMat: track(
      new THREE.MeshPhysicalMaterial({
        color: initialLivery.stripe,
        roughness: 0.2,
        metalness: 0.45,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      }),
    ),
    teakMat: track(
      new THREE.MeshStandardMaterial({
        map: textures.teakDeck,
        roughness: 0.78,
        metalness: 0.02,
      }),
    ),
    chromeMat: track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.14,
        metalness: 0.94,
      }),
    ),
    brassMat: track(
      new THREE.MeshStandardMaterial({
        color: 0xd99b26,
        roughness: 0.26,
        metalness: 0.9,
      }),
    ),
    vinylMat: track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.82,
        metalness: 0.05,
      }),
    ),
    glassMat: track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0e2a42,
        roughness: 0.05,
        metalness: 0.15,
        clearcoat: 1.0,
        transparent: true,
        opacity: isSoftwareGl ? 0.62 : 0.54,
        depthWrite: false,
      }),
    ),
    rubberMat: track(
      new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.9,
        metalness: 0.02,
      }),
    ),
    motorCowlingMat: track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        roughness: 0.24,
        metalness: 0.55,
        clearcoat: 0.75,
      }),
    ),
    flameMat: track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
    coneMat: track(
      new THREE.MeshBasicMaterial({
        color: 0xe6f2ff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  };
}

function attachBowLights(
  hullGroup: THREE.Group,
  mats: BoatMaterialSet,
  track: <T extends { dispose: () => void }>(item: T) => T,
  positions: Array<[number, number, number]>,
  parts: BuiltHullParts,
): void {
  const podGeo = track(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 18));
  podGeo.rotateX(Math.PI / 2);
  const lensGeo = track(new THREE.CircleGeometry(0.068, 18));
  const lensMat = track(new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  const coneGeo = track(new THREE.ConeGeometry(4.2, 26, 24, 1, true));
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, -13);

  for (const [lx, ly, lz] of positions) {
    const pod = new THREE.Mesh(podGeo, mats.chromeMat);
    pod.position.set(lx, ly, lz);
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(lx, ly, lz - 0.085);
    lens.rotation.y = Math.PI;
    hullGroup.add(pod, lens);

    const cone = new THREE.Mesh(coneGeo, mats.coneMat);
    cone.position.set(lx, ly, lz - 0.08);
    cone.rotation.x = -0.05;
    hullGroup.add(cone);
    parts.beamCones.push(cone);
  }

  const mainSpot = new THREE.SpotLight(0xeef6ff, 0, 88, Math.PI / 5.2, 0.65, 1.25);
  mainSpot.position.set(0, 1.65, -2.2);
  mainSpot.target.position.set(0, -1.0, -32);
  hullGroup.add(mainSpot, mainSpot.target);
  parts.bowSpotLights.push(mainSpot);
}

function addOutboard(
  hullGroup: THREE.Group,
  mats: BoatMaterialSet,
  track: <T extends { dispose: () => void }>(item: T) => T,
  x: number,
  y: number,
  z: number,
  scale: number,
  parts: BuiltHullParts,
): void {
  const motor = new THREE.Group();
  motor.position.set(x, y, z);
  motor.scale.setScalar(scale);

  const cowl = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.62, 0.72)), mats.motorCowlingMat);
  cowl.position.set(0, 0.22, 0);
  cowl.castShadow = true;

  const cowlAccent = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 0.12, 0.56)), mats.stripeMat);
  cowlAccent.position.set(0, 0.36, 0.04);

  const lower = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.66, 0.36)), mats.chromeMat);
  lower.position.set(0, -0.35, -0.02);

  const propHubGeo = track(new THREE.CylinderGeometry(0.08, 0.06, 0.24, 18));
  propHubGeo.rotateX(Math.PI / 2);
  const propGroup = new THREE.Mesh(propHubGeo, mats.brassMat);
  propGroup.position.set(0, -0.55, 0.24);
  const bladeGeo = track(new THREE.BoxGeometry(0.32, 0.09, 0.03));
  const b1 = new THREE.Mesh(bladeGeo, mats.brassMat);
  const b2 = new THREE.Mesh(bladeGeo, mats.brassMat);
  b2.rotation.z = Math.PI / 2;
  propGroup.add(b1, b2);

  const flameGeo = track(new THREE.ConeGeometry(0.22, 1.9, 18));
  flameGeo.rotateX(Math.PI / 2);
  const flame = new THREE.Mesh(flameGeo, mats.flameMat);
  flame.position.set(0, 0.05, 1.25);

  motor.add(cowl, cowlAccent, lower, propGroup, flame);
  hullGroup.add(motor);
  parts.outboards.push(motor);
  parts.propellers.push(propGroup);
  parts.flameMeshes.push(flame);
}

function buildVesperaCatamaran(
  hullGroup: THREE.Group,
  mats: BoatMaterialSet,
  track: <T extends { dispose: () => void }>(item: T) => T,
  parts: BuiltHullParts,
): void {
  // Twin racing sponsons with open central air tunnel
  const sponsonShape = new THREE.Shape();
  sponsonShape.moveTo(0, -3.9);
  sponsonShape.quadraticCurveTo(0.46, -2.8, 0.52, -0.8);
  sponsonShape.lineTo(0.56, 2.75);
  sponsonShape.lineTo(-0.34, 2.75);
  sponsonShape.lineTo(-0.34, -0.8);
  sponsonShape.quadraticCurveTo(-0.28, -2.8, 0, -3.9);

  const sponsonGeo = track(
    new THREE.ExtrudeGeometry(sponsonShape, {
      depth: 0.62,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.07,
      bevelSegments: 5,
      curveSegments: 28,
    }),
  );
  sponsonGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const sponson = new THREE.Mesh(sponsonGeo, mats.hullMat);
    sponson.scale.x = side;
    sponson.position.set(side * 1.15, 0.68, 0);
    sponson.castShadow = true;
    sponson.receiveShadow = true;
    hullGroup.add(sponson);

    const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.08, 5.4)), mats.stripeMat);
    stripe.position.set(side * 1.18, 0.78, -0.15);
    hullGroup.add(stripe);
  }

  // Central aerodynamic deck bridge
  const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(1.85, 0.34, 4.1)), mats.deckMat);
  bridge.position.set(0, 0.86, 0.35);
  bridge.castShadow = true;
  hullGroup.add(bridge);

  // Forward canard splitter wing
  const canard = new THREE.Mesh(track(new THREE.BoxGeometry(2.65, 0.09, 0.52)), mats.stripeMat);
  canard.position.set(0, 0.84, -2.55);
  hullGroup.add(canard);

  // Jet-fighter teardrop canopy
  const canopyBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 0.36, 2.25)), mats.deckMat);
  canopyBase.position.set(0, 1.12, 0.2);
  hullGroup.add(canopyBase);

  const canopyGeo = track(new THREE.CapsuleGeometry(0.52, 1.28, 12, 24));
  canopyGeo.rotateX(Math.PI / 2);
  const canopy = new THREE.Mesh(canopyGeo, mats.glassMat);
  canopy.scale.set(0.92, 0.72, 1.18);
  canopy.position.set(0, 1.32, 0.15);
  hullGroup.add(canopy);

  // Central dorsal shark fin
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.75, 0);
  finShape.lineTo(1.4, 0.92);
  finShape.lineTo(0.25, 0.42);
  finShape.closePath();
  const finGeo = track(new THREE.ExtrudeGeometry(finShape, { depth: 0.08, bevelEnabled: false }));
  finGeo.rotateY(Math.PI / 2);
  const fin = new THREE.Mesh(finGeo, mats.stripeMat);
  fin.position.set(-0.04, 1.05, 0.85);
  hullGroup.add(fin);

  // Huge dual-post rear F1 wing
  const postGeo = track(new THREE.BoxGeometry(0.1, 0.95, 0.32));
  for (const px of [-0.96, 0.96]) {
    const p = new THREE.Mesh(postGeo, mats.chromeMat);
    p.position.set(px, 1.32, 2.28);
    hullGroup.add(p);
  }
  const wing = new THREE.Mesh(track(new THREE.BoxGeometry(2.85, 0.1, 0.62)), mats.stripeMat);
  wing.position.set(0, 1.82, 2.34);
  wing.rotation.x = 0.14;
  wing.castShadow = true;
  hullGroup.add(wing);

  // Wing endplates
  const plateGeo = track(new THREE.BoxGeometry(0.07, 0.42, 0.76));
  for (const px of [-1.42, 1.42]) {
    const ep = new THREE.Mesh(plateGeo, mats.deckMat);
    ep.position.set(px, 1.82, 2.34);
    hullGroup.add(ep);
  }

  // Triple racing outboard turbines!
  addOutboard(hullGroup, mats, track, -0.78, 0.82, 2.88, 0.88, parts);
  addOutboard(hullGroup, mats, track, 0, 0.86, 2.95, 0.96, parts);
  addOutboard(hullGroup, mats, track, 0.78, 0.82, 2.88, 0.88, parts);

  attachBowLights(hullGroup, mats, track, [[-1.12, 0.88, -2.9], [1.12, 0.88, -2.9]], parts);
}

function buildBastiaoRescue(
  hullGroup: THREE.Group,
  mats: BoatMaterialSet,
  track: <T extends { dispose: () => void }>(item: T) => T,
  parts: BuiltHullParts,
): void {
  // Heavy solid deep-V armored hull
  const shape = new THREE.Shape();
  shape.moveTo(0, -3.45);
  shape.bezierCurveTo(1.25, -2.4, 1.6, -0.6, 1.62, 1.4);
  shape.lineTo(1.52, 2.75);
  shape.lineTo(-1.52, 2.75);
  shape.lineTo(-1.62, 1.4);
  shape.bezierCurveTo(-1.6, -0.6, -1.25, -2.4, 0, -3.45);

  const hullGeo = track(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.95,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 5,
      curveSegments: 28,
    }),
  );
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, mats.hullMat);
  hull.position.y = 0.88;
  hull.castShadow = true;
  hull.receiveShadow = true;
  hullGroup.add(hull);

  // Heavy inflatable RIB pontoon collar wrapping perimeter
  const pts = shape.getPoints(36).map((p) => new THREE.Vector3(p.x * 1.07, 0.62, p.y));
  const collarGeo = track(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, 0.34, 18, true),
  );
  const collar = new THREE.Mesh(collarGeo, mats.rubberMat);
  collar.castShadow = true;
  hullGroup.add(collar);

  // Accent rescue bumper stripes along collar sides
  const bumpStripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.22, 3.3)), mats.stripeMat);
  bumpStripe.position.set(-1.82, 0.72, 0.35);
  const bumpStripeR = bumpStripe.clone();
  bumpStripeR.position.x = 1.82;
  hullGroup.add(bumpStripe, bumpStripeR);

  // Armored deck plate
  const deck = new THREE.Mesh(track(new THREE.BoxGeometry(2.55, 0.18, 4.7)), mats.deckMat);
  deck.position.set(0, 1.02, 0.35);
  hullGroup.add(deck);

  // Enclosed tactical pilothouse cabin
  const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.86, 1.05, 2.35)), mats.hullMat);
  cabin.position.set(0, 1.56, 0.22);
  cabin.castShadow = true;
  hullGroup.add(cabin);

  // Reverse-raked armored bridge windows
  const winFront = new THREE.Mesh(track(new THREE.BoxGeometry(1.62, 0.44, 0.12)), mats.glassMat);
  winFront.position.set(0, 1.72, -0.96);
  winFront.rotation.x = 0.2;
  const winSideL = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.4, 1.45)), mats.glassMat);
  winSideL.position.set(-0.92, 1.72, 0.18);
  const winSideR = winSideL.clone();
  winSideR.position.x = 0.92;
  hullGroup.add(winFront, winSideL, winSideR);

  // Cabin roof cap + radar dome + emergency lightbar
  const roof = new THREE.Mesh(track(new THREE.BoxGeometry(2.04, 0.16, 2.52)), mats.deckMat);
  roof.position.set(0, 2.12, 0.2);
  hullGroup.add(roof);

  const radar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.36, 0.38, 0.22, 24)), mats.hullMat);
  radar.position.set(0, 2.3, 0.55);
  hullGroup.add(radar);

  // Lightbar
  const barRed = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.46, 0.14, 0.22)),
    track(new THREE.MeshBasicMaterial({ color: 0xef4444 })),
  );
  barRed.position.set(-0.42, 2.26, -0.58);
  const barAmber = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.46, 0.14, 0.22)),
    track(new THREE.MeshBasicMaterial({ color: 0xfbbf24 })),
  );
  barAmber.position.set(0.42, 2.26, -0.58);
  hullGroup.add(barRed, barAmber);

  // Rear rescue tow arch + orange life buoy
  const archPts = [
    new THREE.Vector3(-1.35, 1.0, 2.2),
    new THREE.Vector3(-1.25, 2.05, 2.1),
    new THREE.Vector3(0, 2.2, 2.0),
    new THREE.Vector3(1.25, 2.05, 2.1),
    new THREE.Vector3(1.35, 1.0, 2.2),
  ];
  const arch = new THREE.Mesh(
    track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts), 36, 0.08, 16, false)),
    mats.chromeMat,
  );
  hullGroup.add(arch);

  const lifeRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.34, 0.09, 16, 32)),
    track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })),
  );
  lifeRing.position.set(0, 1.48, 2.28);
  hullGroup.add(lifeRing);

  // Twin heavy diesel outboards
  addOutboard(hullGroup, mats, track, -0.62, 0.86, 2.95, 1.08, parts);
  addOutboard(hullGroup, mats, track, 0.62, 0.86, 2.95, 1.08, parts);

  attachBowLights(hullGroup, mats, track, [[-0.65, 2.24, -0.95], [0.65, 2.24, -0.95]], parts);
}

function buildCicloneHydrofoil(
  hullGroup: THREE.Group,
  mats: BoatMaterialSet,
  track: <T extends { dispose: () => void }>(item: T) => T,
  parts: BuiltHullParts,
): void {
  const carbonMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.34, metalness: 0.62 }),
  );
  const glowTrimMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

  // Sleek elevated dart fuselage hovering above the chop
  const dartShape = new THREE.Shape();
  dartShape.moveTo(0, -4.0);
  dartShape.lineTo(0.88, -1.6);
  dartShape.lineTo(1.12, 1.3);
  dartShape.lineTo(0.76, 2.7);
  dartShape.lineTo(-0.76, 2.7);
  dartShape.lineTo(-1.12, 1.3);
  dartShape.lineTo(-0.88, -1.6);
  dartShape.closePath();

  const bodyGeo = track(
    new THREE.ExtrudeGeometry(dartShape, {
      depth: 0.54,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.08,
      bevelSegments: 5,
      curveSegments: 24,
    }),
  );
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, mats.hullMat);
  body.position.y = 1.48; // lifted cleanly on hydrofoils!
  body.castShadow = true;
  body.receiveShadow = true;
  hullGroup.add(body);

  // Side accent trim & aero winglets
  for (const side of [-1, 1]) {
    const glow = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.08, 4.1)), glowTrimMat);
    glow.position.set(side * 1.04, 1.25, 0.15);
    hullGroup.add(glow);

    const winglet = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.08, 1.1)), mats.stripeMat);
    winglet.position.set(side * 1.35, 1.28, 1.15);
    winglet.rotation.z = side * -0.18;
    hullGroup.add(winglet);
  }

  // Forward & rear vertical carbon hydrofoil struts + submerged wings
  const strutGeo = track(new THREE.BoxGeometry(0.14, 1.45, 0.58));
  const frontStrut = new THREE.Mesh(strutGeo, carbonMat);
  frontStrut.position.set(0, 0.45, -1.35);
  const frontFoil = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.08, 0.62)), carbonMat);
  frontFoil.position.set(0, -0.18, -1.35);
  hullGroup.add(frontStrut, frontFoil);

  for (const side of [-1, 1]) {
    const rStrut = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 1.45, 0.46)), carbonMat);
    rStrut.position.set(side * 0.85, 0.45, 1.75);
    const rFoil = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.08, 0.48)), carbonMat);
    rFoil.position.set(side * 0.95, -0.18, 1.75);
    hullGroup.add(rStrut, rFoil);
  }

  // Angular low-profile cockpit visor
  const deckStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.86, 0.16, 4.9)), mats.deckMat);
  deckStrip.position.set(0, 1.62, -0.2);
  hullGroup.add(deckStrip);

  const visor = new THREE.Mesh(track(new THREE.ConeGeometry(0.72, 2.55, 6)), mats.glassMat);
  visor.rotation.x = Math.PI / 2;
  visor.scale.set(1.05, 1.0, 0.52);
  visor.position.set(0, 1.82, -0.35);
  hullGroup.add(visor);

  // Dorsal twin angled V-tails
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.82, 0.78)), mats.stripeMat);
    tail.position.set(side * 0.48, 1.98, 2.05);
    tail.rotation.z = side * -0.45;
    hullGroup.add(tail);
  }

  // Twin vectored ducted jet pods
  for (const ox of [-0.46, 0.46]) {
    const pod = new THREE.Group();
    pod.position.set(ox, 1.32, 2.86);
    const shroud = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.32, 0.36, 0.76, 28)),
      mats.motorCowlingMat,
    );
    shroud.rotation.x = Math.PI / 2;
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.31, 0.04, 14, 32)), glowTrimMat);
    ring.position.z = 0.38;

    const propGeo = track(new THREE.CylinderGeometry(0.08, 0.06, 0.24, 18));
    propGeo.rotateX(Math.PI / 2);
    const prop = new THREE.Mesh(propGeo, mats.brassMat);
    prop.position.z = 0.28;
    const b1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.08, 0.03)), mats.brassMat);
    const b2 = b1.clone();
    b2.rotation.z = Math.PI / 2;
    prop.add(b1, b2);

    const flameGeo = track(new THREE.ConeGeometry(0.24, 2.1, 18));
    flameGeo.rotateX(Math.PI / 2);
    const flame = new THREE.Mesh(flameGeo, mats.flameMat);
    flame.position.set(0, 0, 1.25);

    pod.add(shroud, ring, prop, flame);
    hullGroup.add(pod);
    parts.outboards.push(pod);
    parts.propellers.push(prop);
    parts.flameMeshes.push(flame);
  }

  attachBowLights(hullGroup, mats, track, [[-0.44, 1.56, -2.55], [0.44, 1.56, -2.55]], parts);
}

function buildTubaraoGT(
  hullGroup: THREE.Group,
  mats: BoatMaterialSet,
  track: <T extends { dispose: () => void }>(item: T) => T,
  parts: BuiltHullParts,
): void {
  // Extra-long aggressive needle-nose muscle offshore hull
  const shape = new THREE.Shape();
  shape.moveTo(0, -4.45);
  shape.bezierCurveTo(0.85, -3.1, 1.48, -1.0, 1.46, 1.4);
  shape.lineTo(1.36, 2.9);
  shape.lineTo(-1.36, 2.9);
  shape.lineTo(-1.46, 1.4);
  shape.bezierCurveTo(-1.48, -1.0, -0.85, -3.1, 0, -4.45);

  const hullGeo = track(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.88,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.08,
      bevelSegments: 5,
      curveSegments: 28,
    }),
  );
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, mats.hullMat);
  hull.position.y = 0.82;
  hull.castShadow = true;
  hull.receiveShadow = true;
  hullGroup.add(hull);

  // Sculpted bow stripe & chrome deck rails
  const deck = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.12, 3.6)), mats.deckMat);
  deck.position.set(0, 0.98, -1.35);
  hullGroup.add(deck);

  const spear = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.07, 4.1)), mats.stripeMat);
  spear.position.set(0, 1.04, -1.9);
  hullGroup.add(spear);

  // Deep teak cockpit
  const teak = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.08, 1.7)), mats.teakMat);
  teak.position.set(0, 0.98, 0.72);
  hullGroup.add(teak);

  // Low aggressive blade windshield
  const blade = new THREE.Mesh(track(new THREE.BoxGeometry(2.18, 0.42, 0.12)), mats.glassMat);
  blade.position.set(0, 1.24, -0.18);
  blade.rotation.x = -0.58;
  hullGroup.add(blade);

  // Bulging sculpted V12 engine bay cover with twin scoops
  const cowling = new THREE.Mesh(track(new THREE.BoxGeometry(2.05, 0.44, 1.65)), mats.deckMat);
  cowling.position.set(0, 1.18, 2.0);
  cowling.castShadow = true;
  hullGroup.add(cowling);

  for (const sx of [-0.52, 0.52]) {
    const scoop = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.24, 1.1)), mats.stripeMat);
    scoop.position.set(sx, 1.46, 1.9);
    hullGroup.add(scoop);
  }

  // Quad chrome exhaust pipes roaring out the transom!
  const pipeGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.68, 20));
  pipeGeo.rotateX(Math.PI / 2);
  for (const px of [-0.72, -0.26, 0.26, 0.72]) {
    const pipe = new THREE.Mesh(pipeGeo, mats.chromeMat);
    pipe.position.set(px, 0.88, 3.05);
    hullGroup.add(pipe);
  }

  // Dual heavy supercharged outboards
  addOutboard(hullGroup, mats, track, -0.58, 0.88, 3.12, 1.06, parts);
  addOutboard(hullGroup, mats, track, 0.58, 0.88, 3.12, 1.06, parts);

  // Extra side accent bars
  for (const side of [-1, 1]) {
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.2, 4.4)), mats.stripeMat);
    bar.position.set(side * 1.42, 0.56, 0.45);
    hullGroup.add(bar);
  }

  attachBowLights(hullGroup, mats, track, [[-0.58, 1.06, -2.55], [0.58, 1.06, -2.55]], parts);
}

export function buildVariantHull(
  modelId: Exclude<BoatModelId, 'marlin'>,
  hullGroup: THREE.Group,
  mats: BoatMaterialSet,
  track: <T extends { dispose: () => void }>(item: T) => T,
  parts: BuiltHullParts,
): void {
  switch (modelId) {
    case 'vespera':
      buildVesperaCatamaran(hullGroup, mats, track, parts);
      return;
    case 'bastiao':
      buildBastiaoRescue(hullGroup, mats, track, parts);
      return;
    case 'ciclone':
      buildCicloneHydrofoil(hullGroup, mats, track, parts);
      return;
    case 'tubarao':
      buildTubaraoGT(hullGroup, mats, track, parts);
      return;
  }
}
