import * as THREE from 'three';
import { BoatLivery, BoatModelId } from './types';
import { ProceduralTextures } from './textures';
import { BuiltHullParts, buildVariantHull, createBoatMaterials } from './boatBuilders';
import { addComicInkLines } from './boatOutline';

export interface BoatRig {
  root: THREE.Group;
  hullGroup: THREE.Group;
  modelId: BoatModelId;
  propellers: THREE.Mesh[];
  outboards: THREE.Group[];
  flameMeshes: THREE.Mesh[];
  bowSpotLights: THREE.SpotLight[];
  beamCones: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  applyLivery: (livery: BoatLivery) => void;
  setSpotlightIntensity: (intensity: number) => void;
  setTurboVisual: (active: boolean, time: number) => void;
  setPropSpin: (dt: number, throttle: number, steer: number) => void;
  setDamageBlink: (visible: boolean) => void;
  dispose: () => void;
}

export function createBoatRig(
  textures: ProceduralTextures,
  initialLivery: BoatLivery,
  isSoftwareGl: boolean,
  modelId: BoatModelId = 'marlin',
): BoatRig {
  const root = new THREE.Group();
  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  if (modelId !== 'marlin') {
    const mats = createBoatMaterials(textures, initialLivery, isSoftwareGl, track);
    const parts: BuiltHullParts = {
      propellers: [],
      outboards: [],
      flameMeshes: [],
      bowSpotLights: [],
      beamCones: [],
    };
    buildVariantHull(modelId, hullGroup, mats, track, parts);
    addComicInkLines(hullGroup, track, { threshold: 24, color: 0x060f1d, opacity: 0.68 });

    const shadowGeo = track(new THREE.PlaneGeometry(4.8, 9.0));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = 0.08;
    root.add(contactShadow);

    return {
      root,
      hullGroup,
      modelId,
      propellers: parts.propellers,
      outboards: parts.outboards,
      flameMeshes: parts.flameMeshes,
      bowSpotLights: parts.bowSpotLights,
      beamCones: parts.beamCones,
      contactShadow,
      applyLivery(livery) {
        mats.hullMat.color.setHex(livery.hull);
        mats.deckMat.color.setHex(livery.deck);
        mats.stripeMat.color.setHex(livery.stripe);
      },
      setSpotlightIntensity(intensity) {
        const active = intensity > 0.1;
        for (const sl of parts.bowSpotLights) {
          sl.intensity = intensity * 14;
        }
        mats.coneMat.opacity = active ? Math.min(0.11, intensity * 0.016) : 0;
        for (const c of parts.beamCones) {
          c.visible = active;
        }
      },
      setTurboVisual(active, time) {
        const targetOpacity = active ? 0.72 + Math.sin(time * 42) * 0.16 : 0;
        mats.flameMat.opacity = THREE.MathUtils.lerp(mats.flameMat.opacity, targetOpacity, 0.28);
        const scaleZ = active ? 0.95 + Math.sin(time * 55) * 0.22 : 0.01;
        for (const f of parts.flameMeshes) {
          f.visible = mats.flameMat.opacity > 0.04;
          f.scale.set(1, 1, scaleZ);
        }
      },
      setPropSpin(dt, throttle, steer) {
        const spin = (8 + Math.abs(throttle) * 32) * dt;
        for (const p of parts.propellers) {
          p.rotation.z += spin;
        }
        const targetYaw = -steer * 0.34;
        for (const m of parts.outboards) {
          m.rotation.y = THREE.MathUtils.lerp(m.rotation.y, targetYaw, 0.2);
        }
      },
      setDamageBlink(visible) {
        hullGroup.visible = visible;
      },
      dispose() {
        for (const d of disposables) d.dispose();
      },
    };
  }

  // PBR Materials (varied roughness & metalness between adjacent parts)
  const hullMat = track(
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
  );

  const deckMat = track(
    new THREE.MeshStandardMaterial({
      color: initialLivery.deck,
      map: textures.deckDetail,
      roughness: 0.48,
      metalness: 0.22,
    }),
  );

  const stripeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: initialLivery.stripe,
      roughness: 0.2,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );

  const teakMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.teakDeck,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.14,
      metalness: 0.94,
    }),
  );

  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.26,
      metalness: 0.9,
    }),
  );

  const vinylMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e2a42,
      roughness: 0.05,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: isSoftwareGl ? 0.56 : 0.48,
      depthWrite: false,
    }),
  );

  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  const motorCowlingMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.24,
      metalness: 0.55,
      clearcoat: 0.75,
    }),
  );

  // 1. Primary Silhouette: Sculpted V-Hull extruded top-down then tapered underneath
  // Boat points along -Z (bow at z = -3.6, stern at z = +2.8)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -3.7); // sharp bow tip (mapped to -Z after rotateX)
  hullShape.bezierCurveTo(0.85, -2.5, 1.38, -0.7, 1.34, 1.2);
  hullShape.lineTo(1.22, 2.75);
  hullShape.lineTo(-1.22, 2.75);
  hullShape.lineTo(-1.34, 1.2);
  hullShape.bezierCurveTo(-1.38, -0.7, -0.85, -2.5, 0, -3.7);

  const hullGeo = track(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.82,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.09,
      bevelSegments: 5,
      curveSegments: 28,
    }),
  );
  // Rotate so shape Y maps to +Z and depth extrudes upward (+Y)
  hullGeo.rotateX(Math.PI / 2);
  // Shape V-keel by tapering lower vertices inward toward x = 0 and lifting bow
  const posAttr = hullGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    // y goes from ~0.16 down to ~-0.98
    const depthFrac = THREE.MathUtils.clamp((0.12 - y) / 1.1, 0, 1);
    const bowLift = z < -0.5 ? Math.pow((-z - 0.5) / 3.2, 1.65) * 0.42 * depthFrac : 0;
    const keelPinch = 1.0 - depthFrac * 0.58;
    const keelV = -Math.pow(1.0 - Math.min(1, Math.abs(x) / 1.38), 1.3) * 0.34 * depthFrac;
    posAttr.setXYZ(i, x * keelPinch, y + bowLift + keelV + 0.62, z);
  }
  hullGeo.computeVertexNormals();

  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  hullGroup.add(hullMesh);

  // 2. Rub-rail bumper skirt along hull perimeter
  const rubRailPts: THREE.Vector3[] = [];
  const sampledHull = hullShape.getPoints(44);
  for (const p of sampledHull) {
    rubRailPts.push(new THREE.Vector3(p.x * 1.03, 0.72, p.y));
  }
  const rubRailGeo = track(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rubRailPts, true), 64, 0.065, 14, true),
  );
  const rubRail = new THREE.Mesh(rubRailGeo, rubberMat);
  hullGroup.add(rubRail);

  // 3. Racing Accent Stripe Side Panels & Bow Fairing
  const deckGeo = track(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 4,
      curveSegments: 24,
    }),
  );
  deckGeo.rotateX(Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.scale.set(0.94, 1, 0.95);
  deckMesh.position.set(0, 0.92, -0.05);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  hullGroup.add(deckMesh);

  // Central bow racing stripe
  const stripeGeo = track(new THREE.BoxGeometry(0.46, 0.05, 2.75));
  const bowStripe = new THREE.Mesh(stripeGeo, stripeMat);
  bowStripe.position.set(0, 0.985, -1.75);
  hullGroup.add(bowStripe);

  // Side accent stripes (port and starboard)
  const sideStripeGeo = track(new THREE.BoxGeometry(0.08, 0.18, 3.6));
  const sideStripeL = new THREE.Mesh(sideStripeGeo, stripeMat);
  sideStripeL.position.set(-1.26, 0.56, 0.5);
  sideStripeL.rotation.y = 0.04;
  hullGroup.add(sideStripeL);
  const sideStripeR = new THREE.Mesh(sideStripeGeo, stripeMat);
  sideStripeR.position.set(1.26, 0.56, 0.5);
  sideStripeR.rotation.y = -0.04;
  hullGroup.add(sideStripeR);

  // 4. Teak Wood Cockpit Floor Inlay
  const teakGeo = track(new THREE.BoxGeometry(1.78, 0.06, 2.25));
  const teakMesh = new THREE.Mesh(teakGeo, teakMat);
  teakMesh.position.set(0, 0.96, 1.05);
  teakMesh.receiveShadow = true;
  hullGroup.add(teakMesh);

  // 5. Recessed Cockpit Coaming & Dashboard Console
  const consoleGeo = track(new THREE.BoxGeometry(1.76, 0.56, 0.72));
  const consoleMesh = new THREE.Mesh(consoleGeo, deckMat);
  consoleMesh.position.set(0, 1.12, -0.15);
  consoleMesh.castShadow = true;
  hullGroup.add(consoleMesh);

  // Illuminated dashboard panel
  const dashScreenGeo = track(new THREE.PlaneGeometry(0.75, 0.22));
  const dashScreenMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
    }),
  );
  const dashScreen = new THREE.Mesh(dashScreenGeo, dashScreenMat);
  dashScreen.position.set(0, 1.24, 0.22);
  hullGroup.add(dashScreen);

  // Steering wheel
  const wheelGeo = track(new THREE.TorusGeometry(0.16, 0.025, 14, 32));
  const wheelMesh = new THREE.Mesh(wheelGeo, chromeMat);
  wheelMesh.position.set(0.36, 1.22, 0.34);
  wheelMesh.rotation.x = -0.35;
  hullGroup.add(wheelMesh);

  // 6. Wrap-around Tinted Windshield
  const shieldPts: THREE.Vector3[] = [
    new THREE.Vector3(-0.92, 0, 0.35),
    new THREE.Vector3(-0.78, 0, -0.22),
    new THREE.Vector3(0, 0, -0.62),
    new THREE.Vector3(0.78, 0, -0.22),
    new THREE.Vector3(0.92, 0, 0.35),
  ];

  const windshieldCurve = new THREE.CatmullRomCurve3(shieldPts);
  const windFrameGeo = track(new THREE.TubeGeometry(windshieldCurve, 36, 0.032, 14, false));
  const windFrameTop = new THREE.Mesh(windFrameGeo, chromeMat);
  windFrameTop.position.set(0, 1.72, 0.08);
  hullGroup.add(windFrameTop);

  // Curved glass panels built via smooth segmented strip
  const glassVerts: number[] = [];
  const glassSamples = 32;
  for (let i = 0; i < glassSamples; i++) {
    const t0 = i / glassSamples;
    const t1 = (i + 1) / glassSamples;
    const p0 = windshieldCurve.getPoint(t0);
    const p1 = windshieldCurve.getPoint(t1);
    const b0y = 1.26;
    const b1y = 1.26;
    const ty = 1.72;
    const zOff = 0.08;
    glassVerts.push(
      p0.x, b0y, p0.z - 0.14 + zOff,
      p1.x, b1y, p1.z - 0.14 + zOff,
      p1.x, ty, p1.z + zOff,
      p0.x, b0y, p0.z - 0.14 + zOff,
      p1.x, ty, p1.z + zOff,
      p0.x, ty, p0.z + zOff,
    );
  }
  const glassGeo = track(new THREE.BufferGeometry());
  glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(glassVerts, 3));
  glassGeo.computeVertexNormals();
  glassMat.side = THREE.DoubleSide;
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.renderOrder = 3;
  hullGroup.add(glassMesh);

  // 7. Stainless Steel Bow Rails
  const makeBowRail = (side: number) => {
    const pts = [
      new THREE.Vector3(side * 0.96, 1.0, -0.8),
      new THREE.Vector3(side * 0.72, 1.18, -1.9),
      new THREE.Vector3(side * 0.34, 1.22, -2.9),
      new THREE.Vector3(side * 0.08, 1.18, -3.28),
    ];
    const geo = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.025, 12, false));
    const rail = new THREE.Mesh(geo, chromeMat);
    hullGroup.add(rail);
  };
  makeBowRail(-1);
  makeBowRail(1);

  // 8. Twin Racing Bucket Seats + Rear Bench
  const seatBaseGeo = track(new THREE.BoxGeometry(0.52, 0.18, 0.52));
  const seatBackGeo = track(new THREE.BoxGeometry(0.5, 0.62, 0.14));
  const seatAccentGeo = track(new THREE.BoxGeometry(0.32, 0.44, 0.04));

  for (const sx of [-0.42, 0.42]) {
    const seat = new THREE.Group();
    seat.position.set(sx, 1.08, 0.85);
    const base = new THREE.Mesh(seatBaseGeo, vinylMat);
    const back = new THREE.Mesh(seatBackGeo, vinylMat);
    back.position.set(0, 0.32, 0.22);
    back.rotation.x = 0.16;
    const accent = new THREE.Mesh(seatAccentGeo, stripeMat);
    accent.position.set(0, 0.32, 0.14);
    accent.rotation.x = 0.16;
    seat.add(base, back, accent);
    seat.castShadow = true;
    hullGroup.add(seat);
  }

  // Stylized driver silhouette for authentic scale
  const torsoGeo = track(new THREE.CapsuleGeometry(0.18, 0.32, 10, 18));
  const headGeo = track(new THREE.SphereGeometry(0.14, 20, 16));
  const suitMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 }));
  const helmetMat = track(new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.16, clearcoat: 1 }));
  const visorMat = track(new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.08, metalness: 0.85 }));

  const pilot = new THREE.Group();
  pilot.position.set(0.42, 1.25, 0.82);
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.position.y = 0.22;
  const head = new THREE.Mesh(headGeo, helmetMat);
  head.position.set(0, 0.62, -0.02);
  const visor = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.08, 0.12)), visorMat);
  visor.position.set(0, 0.63, -0.1);
  pilot.add(torso, head, visor);
  hullGroup.add(pilot);

  // Rear sun pad / engine transom bench
  const rearPadGeo = track(new THREE.BoxGeometry(1.9, 0.24, 0.65));
  const rearPad = new THREE.Mesh(rearPadGeo, vinylMat);
  rearPad.position.set(0, 1.06, 2.05);
  hullGroup.add(rearPad);

  // 9. Radar Arch / Spoiler with Navigation Lights
  const archPts = [
    new THREE.Vector3(-1.02, 1.0, 1.8),
    new THREE.Vector3(-0.92, 1.88, 1.6),
    new THREE.Vector3(0, 2.02, 1.48),
    new THREE.Vector3(0.92, 1.88, 1.6),
    new THREE.Vector3(1.02, 1.0, 1.8),
  ];
  const archGeo = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts), 36, 0.055, 14, false));
  const archMesh = new THREE.Mesh(archGeo, chromeMat);
  archMesh.castShadow = true;
  hullGroup.add(archMesh);

  const archWingGeo = track(new THREE.BoxGeometry(1.55, 0.08, 0.34));
  const archWing = new THREE.Mesh(archWingGeo, stripeMat);
  archWing.position.set(0, 2.02, 1.48);
  hullGroup.add(archWing);

  // Port (Red), Starboard (Green), Stern (White) navigation lights
  const navGeo = track(new THREE.SphereGeometry(0.065, 8, 8));
  const portLight = new THREE.Mesh(navGeo, track(new THREE.MeshBasicMaterial({ color: 0xef4444 })));
  portLight.position.set(-0.96, 1.86, 1.56);
  const starLight = new THREE.Mesh(navGeo, track(new THREE.MeshBasicMaterial({ color: 0x22c55e })));
  starLight.position.set(0.96, 1.86, 1.56);
  const sternLight = new THREE.Mesh(navGeo, track(new THREE.MeshBasicMaterial({ color: 0xffffff })));
  sternLight.position.set(0, 2.15, 1.5);
  hullGroup.add(portLight, starLight, sternLight);

  // 10. Twin Outboard V8 Engines with Spinning Brass Propellers & Turbo Exhaust
  const outboards: THREE.Group[] = [];
  const propellers: THREE.Mesh[] = [];
  const flameMeshes: THREE.Mesh[] = [];

  const cowlingGeo = track(new THREE.BoxGeometry(0.46, 0.62, 0.72));
  const cowlAccentGeo = track(new THREE.BoxGeometry(0.48, 0.12, 0.56));
  const lowerUnitGeo = track(new THREE.BoxGeometry(0.16, 0.66, 0.36));
  const propHubGeo = track(new THREE.CylinderGeometry(0.08, 0.06, 0.24, 18));
  propHubGeo.rotateX(Math.PI / 2);
  const bladeGeo = track(new THREE.BoxGeometry(0.32, 0.09, 0.03));

  const flameGeo = track(new THREE.ConeGeometry(0.22, 1.9, 18));
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  for (const ox of [-0.46, 0.46]) {
    const motor = new THREE.Group();
    motor.position.set(ox, 0.86, 2.95);

    const cowl = new THREE.Mesh(cowlingGeo, motorCowlingMat);
    cowl.position.set(0, 0.22, 0);
    cowl.castShadow = true;

    const cowlAccent = new THREE.Mesh(cowlAccentGeo, stripeMat);
    cowlAccent.position.set(0, 0.36, 0.04);

    const lower = new THREE.Mesh(lowerUnitGeo, chromeMat);
    lower.position.set(0, -0.35, -0.02);

    const propGroup = new THREE.Mesh(propHubGeo, brassMat);
    propGroup.position.set(0, -0.55, 0.24);
    const b1 = new THREE.Mesh(bladeGeo, brassMat);
    const b2 = new THREE.Mesh(bladeGeo, brassMat);
    b2.rotation.z = Math.PI / 2;
    propGroup.add(b1, b2);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(0, 0.05, 1.25);

    motor.add(cowl, cowlAccent, lower, propGroup, flame);
    hullGroup.add(motor);
    outboards.push(motor);
    propellers.push(propGroup);
    flameMeshes.push(flame);
  }

  // 11. Twin Bow Halogen Spotlights + Volumetric Light Cones (for Fog / Rain / Storm)
  const podGeo = track(new THREE.CylinderGeometry(0.08, 0.09, 0.16, 18));
  podGeo.rotateX(Math.PI / 2);
  const lensMat = track(new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  const coneGeo = track(new THREE.ConeGeometry(4.2, 26, 24, 1, true));
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, -13);
  const coneMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const bowSpotLights: THREE.SpotLight[] = [];
  const beamCones: THREE.Mesh[] = [];

  for (const lx of [-0.52, 0.52]) {
    const pod = new THREE.Mesh(podGeo, chromeMat);
    pod.position.set(lx, 1.05, -2.18);
    const lens = new THREE.Mesh(track(new THREE.CircleGeometry(0.068, 10)), lensMat);
    lens.position.set(lx, 1.05, -2.265);
    lens.rotation.y = Math.PI;
    hullGroup.add(pod, lens);

    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(lx, 1.05, -2.25);
    cone.rotation.x = -0.05;
    hullGroup.add(cone);
    beamCones.push(cone);
  }

  // Single real SpotLight at bow center for lighting waves/mines ahead without excessive shader cost
  const mainSpot = new THREE.SpotLight(0xeef6ff, 0, 88, Math.PI / 5.2, 0.65, 1.25);
  mainSpot.position.set(0, 1.55, -2.2);
  mainSpot.target.position.set(0, -1.0, -32);
  hullGroup.add(mainSpot, mainSpot.target);
  bowSpotLights.push(mainSpot);

  // 12. Soft Contact Shadow directly beneath hull (grounds boat in air or on calm water)
  const shadowGeo = track(new THREE.PlaneGeometry(4.4, 8.2));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.08;
  root.add(contactShadow);

  addComicInkLines(hullGroup, track, { threshold: 24, color: 0x060f1d, opacity: 0.68 });

  return {
    root,
    hullGroup,
    modelId,
    propellers,
    outboards,
    flameMeshes,
    bowSpotLights,
    beamCones,
    contactShadow,
    applyLivery(livery) {
      hullMat.color.setHex(livery.hull);
      deckMat.color.setHex(livery.deck);
      stripeMat.color.setHex(livery.stripe);
    },
    setSpotlightIntensity(intensity) {
      const active = intensity > 0.1;
      for (const sl of bowSpotLights) {
        sl.intensity = intensity * 14;
      }
      coneMat.opacity = active ? Math.min(0.11, intensity * 0.016) : 0;
      for (const c of beamCones) {
        c.visible = active;
      }
    },
    setTurboVisual(active, time) {
      const targetOpacity = active ? 0.72 + Math.sin(time * 42) * 0.16 : 0;
      flameMat.opacity = THREE.MathUtils.lerp(flameMat.opacity, targetOpacity, 0.28);
      const scaleZ = active ? 0.95 + Math.sin(time * 55) * 0.22 : 0.01;
      for (const f of flameMeshes) {
        f.visible = flameMat.opacity > 0.04;
        f.scale.set(1, 1, scaleZ);
      }
    },
    setPropSpin(dt, throttle, steer) {
      const spin = (8 + Math.abs(throttle) * 32) * dt;
      for (const p of propellers) {
        p.rotation.z += spin;
      }
      const targetYaw = -steer * 0.34;
      for (const m of outboards) {
        m.rotation.y = THREE.MathUtils.lerp(m.rotation.y, targetYaw, 0.2);
      }
    },
    setDamageBlink(visible) {
      hullGroup.visible = visible;
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
