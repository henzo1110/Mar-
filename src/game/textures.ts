import * as THREE from 'three';

export interface ProceduralTextures {
  teakDeck: THREE.CanvasTexture;
  hullGraphic: THREE.CanvasTexture;
  hullBump: THREE.CanvasTexture;
  deckDetail: THREE.CanvasTexture;
  barkAlbedo: THREE.CanvasTexture;
  rockAlbedo: THREE.CanvasTexture;
  rockBump: THREE.CanvasTexture;
  buoyStripes: THREE.CanvasTexture;
  rampDeck: THREE.CanvasTexture;
  finishBanner: THREE.CanvasTexture;
  checkpointBanner: THREE.CanvasTexture;
  lighthouseStripes: THREE.CanvasTexture;
  sprayParticle: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  mineMetal: THREE.CanvasTexture;
  cargoContainer: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  options?: { srgb?: boolean; repeat?: [number, number] },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(1, anisotropy));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (options?.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeat[0], options.repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Neutral white/ivory base with crisp hand-inked racing stripes, panel seams,
 * rivets, and subtle painted shading so Three.js material color tints vibrantly
 * across every boat livery while adding bold comic-realism surface detail.
 */
function createHullGraphicTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle painted cel-band tonal gradient across hull panel
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#eef2f6');
  grad.addColorStop(0.56, '#dce4ee');
  grad.addColorStop(1, '#c2cedb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle diagonal speed-slash racing graphics (neutral cool ink tones)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.moveTo(0, 320);
  ctx.lineTo(size, 150);
  ctx.lineTo(size, 198);
  ctx.lineTo(0, 368);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.moveTo(0, 296);
  ctx.lineTo(size, 126);
  ctx.lineTo(size, 146);
  ctx.lineTo(0, 316);
  ctx.closePath();
  ctx.fill();

  // Hand-drawn comic hatching along lower hull shadow edge
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.lineWidth = 2;
  for (let x = -120; x < size + 120; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, size);
    ctx.lineTo(x + 48, size - 78);
    ctx.stroke();
  }

  // Crisp inked panel seam grid
  const drawSeam = (x1: number, y1: number, x2: number, y2: number, lw = 2.6) => {
    ctx.strokeStyle = 'rgba(10, 18, 32, 0.55)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    bCtx.strokeStyle = '#383838';
    bCtx.lineWidth = lw + 1;
    bCtx.beginPath();
    bCtx.moveTo(x1, y1);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();
  };

  drawSeam(0, 128, size, 128, 2.4);
  drawSeam(0, 384, size, 384, 3.0);
  drawSeam(128, 0, 128, size, 2.0);
  drawSeam(256, 0, 256, size, 2.0);
  drawSeam(384, 0, 384, size, 2.0);

  // Rivets flanking seams
  for (let i = 16; i < size; i += 32) {
    for (const ry of [118, 138, 374, 394]) {
      ctx.fillStyle = 'rgba(12, 22, 38, 0.45)';
      ctx.beginPath();
      ctx.arc(i, ry, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(i - 0.8, ry - 0.8, 1.1, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#c8c8c8';
      bCtx.beginPath();
      bCtx.arc(i, ry, 2.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  return {
    albedo: finalizeTexture(c, anisotropy, { srgb: true, repeat: [0.32, 0.32] }),
    bump: finalizeTexture(b, anisotropy, { srgb: false, repeat: [0.32, 0.32] }),
  };
}

function createDeckDetailTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, size, size);

  // Crisp subtle anti-slip diamond grip
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  for (let y = 16; y < size; y += 32) {
    for (let x = 16; x < size; x += 32) {
      ctx.save();
      ctx.translate(x + (y % 64 === 0 ? 16 : 0), y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    }
  }

  // Inked panel outline border + corner rivets
  ctx.strokeStyle = 'rgba(9, 17, 30, 0.48)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, size - 36, size - 36);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size / 2, 18);
  ctx.lineTo(size / 2, size - 18);
  ctx.stroke();

  return finalizeTexture(c, anisotropy, { srgb: true, repeat: [0.45, 0.45] });
}

function createTeakTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a46b38';
  ctx.fillRect(0, 0, 512, 512);
  const plankCount = 10;
  const pw = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const shade = i % 3 === 0 ? 14 : i % 3 === 1 ? -10 : 2;
    ctx.fillStyle = `rgb(${164 + shade}, ${108 + Math.round(shade * 0.72)}, ${56 + Math.round(shade * 0.45)})`;
    ctx.fillRect(i * pw + 3, 0, pw - 6, 512);

    // Subtle sunlit varnish strip down center of each plank
    ctx.fillStyle = 'rgba(255, 226, 176, 0.14)';
    ctx.fillRect(i * pw + 8, 0, pw * 0.35, 512);

    // Hand-inked wood grain lines
    ctx.strokeStyle = 'rgba(54, 28, 10, 0.32)';
    ctx.lineWidth = 1.6;
    for (let g = 0; g < 7; g++) {
      const x = i * pw + 6 + g * ((pw - 12) / 7);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= 512; y += 24) {
        ctx.lineTo(x + Math.sin(y * 0.028 + i * 1.3 + g * 0.4) * 2.8, y);
      }
      ctx.stroke();
    }

    // Inked plank knot
    const ky = (i * 113 + 70) % 440 + 36;
    ctx.strokeStyle = 'rgba(48, 24, 8, 0.38)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(i * pw + pw * 0.52, ky, 6, 14, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Thick comic-ink caulk seam
    ctx.fillStyle = '#120d08';
    ctx.fillRect(i * pw, 0, 4.2, 512);

    // Butt joint + twin brass rivets
    const jy = (i % 2 === 0 ? 170 : 340);
    ctx.fillStyle = '#120d08';
    ctx.fillRect(i * pw, jy, pw, 3.5);
    for (const dy of [-10, 12]) {
      for (const dx of [12, pw - 12]) {
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(i * pw + dx, jy + dy, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1a120a';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
  return finalizeTexture(c, anisotropy, { srgb: true, repeat: [1, 2] });
}

function createBarkTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5c4028';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 77;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 60; i++) {
    const x = rand() * 512;
    const w = 8 + rand() * 20;
    const lum = Math.floor(rand() * 28) - 14;
    ctx.fillStyle = `rgb(${92 + lum}, ${64 + Math.round(lum * 0.7)}, ${40 + Math.round(lum * 0.5)})`;
    ctx.fillRect(x, 0, w, 512);

    // Inked bark fissure
    ctx.strokeStyle = 'rgba(20, 12, 6, 0.55)';
    ctx.lineWidth = 2 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 32) {
      ctx.lineTo(x + (rand() - 0.5) * 10, y);
    }
    ctx.stroke();
  }

  // Painted emerald moss patches along ridges
  for (let i = 0; i < 26; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = 'rgba(74, 124, 52, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y, 16 + rand() * 24, 8 + rand() * 14, rand() * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, anisotropy, { srgb: true, repeat: [1, 2] });
}

function createRockTextures(anisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bCtx = b.getContext('2d')!;

  ctx.fillStyle = '#5c6066';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Stylized painted cliff strata bands with crisp inked ledge shadows
  for (let i = 0; i < 28; i++) {
    const y = rand() * 512;
    const h = 14 + rand() * 34;
    const lum = 76 + Math.floor(rand() * 48);
    const warm = Math.floor(rand() * 18);
    ctx.fillStyle = `rgb(${lum + warm}, ${lum + Math.round(warm * 0.5)}, ${lum - 4})`;
    ctx.fillRect(0, y, 512, h);

    // Highlight upper lip
    ctx.fillStyle = 'rgba(255, 248, 224, 0.16)';
    ctx.fillRect(0, y, 512, 3.5);

    // Hand-inked shadow line underneath ledge
    ctx.strokeStyle = 'rgba(18, 20, 26, 0.62)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, y + h);
    for (let x = 0; x <= 512; x += 32) {
      ctx.lineTo(x, y + h + (rand() - 0.5) * 7);
    }
    ctx.stroke();

    const bVal = 70 + Math.floor(rand() * 130);
    bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.72)`;
    bCtx.fillRect(0, y, 512, h);
  }

  // Inked angled fracture cracks & comic cross-hatching
  for (let i = 0; i < 42; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const dx = (rand() - 0.5) * 44;
    const dy = 24 + rand() * 76;
    ctx.strokeStyle = 'rgba(16, 18, 24, 0.58)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * 0.5 + (rand() - 0.5) * 14, y + dy * 0.5);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();

    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = 3.2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + dx, y + dy);
    bCtx.stroke();
  }

  // Subtle green moss tufts along upper cracks
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = 'rgba(84, 128, 56, 0.28)';
    ctx.beginPath();
    ctx.ellipse(rand() * 512, rand() * 512, 18 + rand() * 24, 6 + rand() * 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    albedo: finalizeTexture(c, anisotropy, { srgb: true, repeat: [2, 2] }),
    bump: finalizeTexture(b, anisotropy, { srgb: false, repeat: [2, 2] }),
  };
}

function createBuoyTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(0, 0, 256, 256);

  // Cream center band
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(0, 78, 256, 62);

  // Dark red bottom hull band
  ctx.fillStyle = '#881337';
  ctx.fillRect(0, 208, 256, 48);

  // Inked band dividers & rivets
  ctx.fillStyle = '#0f172a';
  for (const sy of [76, 140, 206]) {
    ctx.fillRect(0, sy, 256, 5);
  }
  for (let x = 16; x < 256; x += 32) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, 68, 3, 0, Math.PI * 2);
    ctx.arc(x, 152, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Painted chevron stripes on white band
  ctx.fillStyle = '#f59e0b';
  for (let x = -32; x < 288; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 140);
    ctx.lineTo(x + 18, 109);
    ctx.lineTo(x, 78);
    ctx.lineTo(x + 14, 78);
    ctx.lineTo(x + 32, 109);
    ctx.lineTo(x + 14, 140);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createRampTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b2838';
  ctx.fillRect(0, 0, 512, 512);

  // Inked steel deck plates + subtle wear sheen
  ctx.fillStyle = 'rgba(148, 163, 184, 0.1)';
  ctx.fillRect(58, 0, 396, 512);
  ctx.strokeStyle = '#090f1a';
  ctx.lineWidth = 4;
  for (let y = 0; y <= 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Side amber hazard stripes with crisp ink border
  ctx.fillStyle = '#f59e0b';
  for (let y = -64; y < 576; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(58, y - 34);
    ctx.lineTo(58, y);
    ctx.lineTo(0, y + 34);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(454, y - 34);
    ctx.lineTo(512, y);
    ctx.lineTo(512, y + 34);
    ctx.lineTo(454, y);
    ctx.fill();
  }
  ctx.fillStyle = '#070c14';
  ctx.fillRect(56, 0, 6, 512);
  ctx.fillRect(450, 0, 6, 512);

  // Forward launch chevrons with bold comic ink outline + bright core
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const cy = 124 + i * 148;
    ctx.strokeStyle = '#070c14';
    ctx.lineWidth = 42;
    ctx.beginPath();
    ctx.moveTo(124, cy + 56);
    ctx.lineTo(256, cy - 42);
    ctx.lineTo(388, cy + 56);
    ctx.stroke();

    ctx.strokeStyle = i === 0 ? '#fde047' : '#f59e0b';
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(124, cy + 56);
    ctx.lineTo(256, cy - 42);
    ctx.lineTo(388, cy + 56);
    ctx.stroke();

    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(132, cy + 50);
    ctx.lineTo(256, cy - 42);
    ctx.lineTo(380, cy + 50);
    ctx.stroke();
  }

  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createFinishBannerTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const sq = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#fffbeb' : '#09111f';
      ctx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  // Bold inked center plate with hard drop shadow
  ctx.fillStyle = '#060c16';
  ctx.fillRect(256, 46, 524, 172);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(248, 38, 524, 172);
  ctx.strokeStyle = '#060c16';
  ctx.lineWidth = 10;
  ctx.strokeRect(248, 38, 524, 172);

  // Inner cream stripe accents
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(262, 50, 496, 12);

  ctx.font = '800 90px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#060c16';
  ctx.fillText('CHEGADA', 514, 134);
  ctx.fillStyle = '#fffbeb';
  ctx.strokeStyle = '#060c16';
  ctx.lineWidth = 10;
  ctx.strokeText('CHEGADA', 510, 128);
  ctx.fillText('CHEGADA', 510, 128);
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createCheckpointBannerTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#091526';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, 1024, 34);
  ctx.fillRect(0, 222, 1024, 34);
  ctx.fillStyle = '#040912';
  ctx.fillRect(0, 34, 1024, 8);
  ctx.fillRect(0, 214, 1024, 8);

  // Angled comic speed bars
  ctx.fillStyle = '#f8fafc';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(46 + i * 38, 196);
    ctx.lineTo(70 + i * 38, 60);
    ctx.lineTo(90 + i * 38, 60);
    ctx.lineTo(66 + i * 38, 196);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(816 + i * 38, 196);
    ctx.lineTo(840 + i * 38, 60);
    ctx.lineTo(860 + i * 38, 60);
    ctx.lineTo(836 + i * 38, 196);
    ctx.closePath();
    ctx.fill();
  }

  ctx.font = '800 84px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#040912';
  ctx.lineWidth = 10;
  ctx.strokeText('CHECKPOINT', 512, 132);
  ctx.fillStyle = '#fef3c7';
  ctx.fillText('CHECKPOINT', 512, 132);
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createLighthouseTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#fffbeb' : '#c81e1e';
    ctx.fillRect(0, (i * 512) / 6, 256, 512 / 6 + 2);
    // Crisp inked band line
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, (i * 512) / 6, 256, 4);
  }
  // Masonry stone courses
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  // Drawn arched lighthouse windows
  for (const wy of [120, 260, 388]) {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.roundRect(114, wy, 28, 42, [14, 14, 2, 2]);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.roundRect(119, wy + 5, 18, 32, [9, 9, 1, 1]);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.fillRect(127, wy + 5, 2, 32);
    ctx.fillRect(119, wy + 21, 18, 2);
  }
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createSoftRadialTexture(
  size: number,
  stops: Array<[number, string]>,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFoamClusterTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  // Crisp comic-inked sea foam puff cluster (soft enough for natural spray, crisp enough to look drawn!)
  const puffs = [
    [64, 64, 42],
    [42, 72, 28],
    [86, 70, 26],
    [54, 44, 26],
    [80, 48, 22],
  ];
  ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
  for (const [x, y, r] of puffs) {
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  for (const [x, y, r] of puffs) {
    ctx.beginPath();
    ctx.arc(x, y, r - 2, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMineMetalTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d333b';
  ctx.fillRect(0, 0, 256, 256);
  // Inked naval seam plates + rivets
  ctx.strokeStyle = '#090d14';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.strokeRect(4, 132, 248, 120);
  for (let x = 24; x < 256; x += 40) {
    ctx.fillStyle = '#0d1117';
    ctx.beginPath();
    ctx.arc(x, 18, 4, 0, Math.PI * 2);
    ctx.arc(x, 114, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rust blotches
  for (let i = 0; i < 32; i++) {
    const x = (i * 53) % 256;
    const y = (i * 89) % 256;
    const r = 10 + (i % 14);
    ctx.fillStyle = 'rgba(154, 68, 28, 0.42)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createCargoContainerTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c2590e';
  ctx.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 22) {
    ctx.fillStyle = 'rgba(9, 13, 20, 0.25)';
    ctx.fillRect(x, 10, 7, 236);
    ctx.fillStyle = 'rgba(255, 237, 213, 0.14)';
    ctx.fillRect(x + 7, 10, 4, 236);
  }
  // Bold inked outer frame + corner castings
  ctx.strokeStyle = '#120a04';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 246);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(42, 40, 120, 14);
  ctx.fillRect(42, 62, 76, 8);
  return finalizeTexture(c, anisotropy, { srgb: true });
}

export function createProceduralTextures(anisotropy: number): ProceduralTextures {
  const hull = createHullGraphicTextures(anisotropy);
  const rock = createRockTextures(anisotropy);
  const textures: ProceduralTextures = {
    teakDeck: createTeakTexture(anisotropy),
    hullGraphic: hull.albedo,
    hullBump: hull.bump,
    deckDetail: createDeckDetailTexture(anisotropy),
    barkAlbedo: createBarkTexture(anisotropy),
    rockAlbedo: rock.albedo,
    rockBump: rock.bump,
    buoyStripes: createBuoyTexture(anisotropy),
    rampDeck: createRampTexture(anisotropy),
    finishBanner: createFinishBannerTexture(anisotropy),
    checkpointBanner: createCheckpointBannerTexture(anisotropy),
    lighthouseStripes: createLighthouseTexture(anisotropy),
    sprayParticle: createFoamClusterTexture(),
    contactShadow: createSoftRadialTexture(256, [
      [0, 'rgba(2, 10, 22, 0.62)'],
      [0.5, 'rgba(2, 10, 22, 0.26)'],
      [1, 'rgba(2, 10, 22, 0.0)'],
    ]),
    mineMetal: createMineMetalTexture(anisotropy),
    cargoContainer: createCargoContainerTexture(anisotropy),
    dispose() {
      this.teakDeck.dispose();
      this.hullGraphic.dispose();
      this.hullBump.dispose();
      this.deckDetail.dispose();
      this.barkAlbedo.dispose();
      this.rockAlbedo.dispose();
      this.rockBump.dispose();
      this.buoyStripes.dispose();
      this.rampDeck.dispose();
      this.finishBanner.dispose();
      this.checkpointBanner.dispose();
      this.lighthouseStripes.dispose();
      this.sprayParticle.dispose();
      this.contactShadow.dispose();
      this.mineMetal.dispose();
      this.cargoContainer.dispose();
    },
  };
  return textures;
}
