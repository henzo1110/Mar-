import * as THREE from 'three';

export interface ProceduralTextures {
  teakDeck: THREE.CanvasTexture;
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

function createTeakTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c6b3f';
  ctx.fillRect(0, 0, 512, 512);
  const plankCount = 12;
  const pw = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const shade = (i % 3 === 0 ? 10 : i % 3 === 1 ? -8 : 0);
    ctx.fillStyle = `rgb(${156 + shade}, ${106 + Math.round(shade * 0.7)}, ${62 + Math.round(shade * 0.5)})`;
    ctx.fillRect(i * pw + 2.5, 0, pw - 5, 512);
    // Fine wood grain
    ctx.strokeStyle = 'rgba(72, 42, 18, 0.22)';
    ctx.lineWidth = 1.4;
    for (let g = 0; g < 8; g++) {
      const x = i * pw + 5 + g * ((pw - 10) / 8);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= 512; y += 32) {
        ctx.lineTo(x + Math.sin(y * 0.025 + i) * 2.2, y);
      }
      ctx.stroke();
    }
    // Crisp dark caulk seam
    ctx.fillStyle = '#1e1610';
    ctx.fillRect(i * pw, 0, 3.2, 512);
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

  ctx.fillStyle = '#53585e';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // Sedimentary cliff striations + cracks
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 64; i++) {
    const y = rand() * 512;
    const h = 6 + rand() * 24;
    const lum = 62 + Math.floor(rand() * 44);
    const warm = Math.floor(rand() * 14);
    ctx.fillStyle = `rgba(${lum + warm}, ${lum + Math.round(warm * 0.5)}, ${lum - 4}, 0.52)`;
    ctx.fillRect(0, y, 512, h);

    const bVal = 70 + Math.floor(rand() * 120);
    bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.58)`;
    bCtx.fillRect(0, y, 512, h);
  }

  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 5 + rand() * 22;
    const lum = 48 + Math.floor(rand() * 68);
    ctx.fillStyle = `rgba(${lum}, ${lum - 2}, ${lum - 5}, 0.24)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bVal = 40 + Math.floor(rand() * 180);
    bCtx.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.28)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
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
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 80, 256, 56);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 216, 256, 40);
  // Subtle salt weathering
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 64; i++) {
    ctx.fillRect((i * 37) % 256, (i * 61) % 256, 10, 4);
  }
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createRampTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 512);

  // Side amber hazard stripes
  ctx.fillStyle = '#f59e0b';
  for (let y = -64; y < 576; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(56, y - 32);
    ctx.lineTo(56, y);
    ctx.lineTo(0, y + 32);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(456, y - 32);
    ctx.lineTo(512, y);
    ctx.lineTo(512, y + 32);
    ctx.lineTo(456, y);
    ctx.fill();
  }

  // Forward launch chevrons
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 28;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const cy = 124 + i * 148;
    ctx.beginPath();
    ctx.moveTo(128, cy + 56);
    ctx.lineTo(256, cy - 40);
    ctx.lineTo(384, cy + 56);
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
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x * sq, y * sq, sq, sq);
    }
  }
  ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
  ctx.fillRect(280, 52, 464, 152);
  ctx.fillStyle = '#07111e';
  ctx.font = '800 88px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHEGADA', 512, 132);
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createCheckpointBannerTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, 1024, 32);
  ctx.fillRect(0, 224, 1024, 32);
  // Diagonal side bars
  ctx.fillStyle = '#f8fafc';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(40 + i * 40, 56, 20, 144);
    ctx.fillRect(824 + i * 40, 56, 20, 144);
  }
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 84px "Oxanium", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHECKPOINT', 512, 132);
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createLighthouseTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f1f5f9' : '#b91c1c';
    ctx.fillRect(0, (i * 256) / 6, 128, 256 / 6 + 1);
  }
  // Subtle masonry shading
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(0, y, 128, 2);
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

function createMineMetalTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#272c33';
  ctx.fillRect(0, 0, 128, 128);
  // Rust blotches
  for (let i = 0; i < 36; i++) {
    const x = (i * 37) % 128;
    const y = (i * 59) % 128;
    const r = 6 + (i % 9);
    ctx.fillStyle = 'rgba(138, 62, 28, 0.36)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, anisotropy, { srgb: true });
}

function createCargoContainerTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x, 4, 4, 120);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + 4, 4, 2, 120);
  }
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 122);
  return finalizeTexture(c, anisotropy, { srgb: true });
}

export function createProceduralTextures(anisotropy: number): ProceduralTextures {
  const rock = createRockTextures(anisotropy);
  const textures: ProceduralTextures = {
    teakDeck: createTeakTexture(anisotropy),
    rockAlbedo: rock.albedo,
    rockBump: rock.bump,
    buoyStripes: createBuoyTexture(anisotropy),
    rampDeck: createRampTexture(anisotropy),
    finishBanner: createFinishBannerTexture(anisotropy),
    checkpointBanner: createCheckpointBannerTexture(anisotropy),
    lighthouseStripes: createLighthouseTexture(anisotropy),
    sprayParticle: createSoftRadialTexture(128, [
      [0, 'rgba(255, 255, 255, 0.92)'],
      [0.45, 'rgba(226, 244, 255, 0.52)'],
      [1, 'rgba(200, 232, 255, 0.0)'],
    ]),
    contactShadow: createSoftRadialTexture(256, [
      [0, 'rgba(2, 10, 22, 0.58)'],
      [0.5, 'rgba(2, 10, 22, 0.24)'],
      [1, 'rgba(2, 10, 22, 0.0)'],
    ]),
    mineMetal: createMineMetalTexture(anisotropy),
    cargoContainer: createCargoContainerTexture(anisotropy),
    dispose() {
      this.teakDeck.dispose();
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
