import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bright daylight coastal airbase & terrain upgrade.
// Deterministic, self-contained, and tuned for 2GB/4GB Android performance.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function makeRand(seedInit) {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function mergeParts(parts) {
  const normalized = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    if (out.attributes.uv) out.deleteAttribute('uv');
    return out;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  for (const g of parts) g.dispose();
  merged.computeVertexNormals();
  return merged;
}

// Seamless multi-scale turf & soil detail texture (bright neutral albedo so vertexColors shine)
function makeTerrainTexture(anisotropy = 2) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeRand(91371);

  ctx.fillStyle = '#eceee6';
  ctx.fillRect(0, 0, size, size);

  // Soft seamless wrapping organic ground patches (light sunlit & rich grass tone variations)
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 44;
    const warm = rand() > 0.45;
    const col = warm ? 'rgba(255,252,232,0.09)' : 'rgba(182,196,168,0.09)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        const grad = ctx.createRadialGradient(x + ox, y + oy, 1, x + ox, y + oy, r);
        grad.addColorStop(0, col);
        grad.addColorStop(1, 'rgba(235,238,228,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine organic grass blades & micro turf strokes (wrapped seamlessly)
  ctx.lineCap = 'round';
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 5;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 1.3;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const shade = rand();
    ctx.strokeStyle =
      shade < 0.35
        ? 'rgba(196,208,176,0.22)'
        : shade < 0.72
          ? 'rgba(252,255,240,0.22)'
          : 'rgba(176,184,158,0.16)';
    ctx.lineWidth = 1 + rand() * 0.8;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -8 || x + ox > size + 8 || y + oy < -8 || y + oy > size + 8) continue;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + dx, y + oy + dy);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeRunwayTexture(anisotropy = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const rand = makeRand(88113);

  ctx.fillStyle = '#3f4443';
  ctx.fillRect(0, 0, 256, 512);

  // Concrete slab seams & weathered asphalt aggregate
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < 512; y += 32) ctx.fillRect(0, y, 256, 1);

  for (let i = 0; i < 2800; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const v = 50 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 1},0.34)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire touchdown rubber wear
  ctx.fillStyle = 'rgba(20,22,23,0.22)';
  ctx.fillRect(92, 42, 22, 428);
  ctx.fillRect(142, 42, 22, 428);

  // Crisp edge stripes & taxiway lead-off accent
  ctx.fillStyle = '#ece9d5';
  ctx.fillRect(10, 8, 5, 496);
  ctx.fillRect(241, 8, 5, 496);

  // Yellow blast-pad chevrons at ends
  ctx.fillStyle = '#d6b049';
  ctx.fillRect(16, 6, 224, 3);
  ctx.fillRect(16, 503, 224, 3);

  // Threshold piano keys & aiming point blocks
  ctx.fillStyle = '#f0ede0';
  for (let i = 0; i < 5; i++) {
    const x = 28 + i * 44;
    ctx.fillRect(x, 16, 20, 30);
    ctx.fillRect(x, 466, 20, 30);
  }
  ctx.fillRect(66, 114, 18, 28);
  ctx.fillRect(172, 114, 18, 28);
  ctx.fillRect(66, 370, 18, 28);
  ctx.fillRect(172, 370, 18, 28);

  // Centerline dashes
  for (let y = 92; y < 424; y += 34) {
    ctx.fillRect(124, y, 8, 20);
  }

  // Runway numbers
  ctx.fillStyle = 'rgba(242,240,224,0.92)';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('07', 128, 82);
  ctx.fillText('25', 128, 452);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeRoadTexture(anisotropy = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rand = makeRand(44197);

  ctx.fillStyle = '#474c4a';
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 900; i++) {
    const v = 56 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgba(${v},${v + 1},${v},0.3)`;
    ctx.fillRect(rand() * 128, rand() * 256, 2, 2);
  }

  // Concrete shoulder curbs & yellow centerline dashes
  ctx.fillStyle = '#9aa096';
  ctx.fillRect(0, 0, 7, 256);
  ctx.fillRect(121, 0, 7, 256);
  ctx.fillStyle = '#e0c05e';
  for (let y = 10; y < 256; y += 44) {
    ctx.fillRect(62, y, 4, 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeHelipadTexture(anisotropy = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rand = makeRand(77209);

  ctx.fillStyle = '#535953';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const v = 70 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgba(${v},${v + 2},${v},0.28)`;
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }

  // Slab grid & safety border
  ctx.strokeStyle = 'rgba(30,34,32,0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 248, 248);
  ctx.beginPath();
  ctx.moveTo(128, 4); ctx.lineTo(128, 252);
  ctx.moveTo(4, 128); ctx.lineTo(252, 128);
  ctx.stroke();

  // Yellow landing ring + crisp white H + corner brackets
  ctx.strokeStyle = '#e5c158';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 7;
  for (const [cx, cy, sx, sy] of [[20, 20, 1, 1], [236, 20, -1, 1], [20, 236, 1, -1], [236, 236, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 24, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * 24);
    ctx.stroke();
  }

  ctx.fillStyle = '#f2efe0';
  ctx.fillRect(92, 74, 16, 108);
  ctx.fillRect(148, 74, 16, 108);
  ctx.fillRect(92, 120, 72, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Multi-tier conifer crown geometry (organic layered pine silhouettes)
function createConiferCrownGeo() {
  const tier1 = new THREE.ConeGeometry(2.35, 3.6, 7);
  tier1.translate(0, 4.1, 0);
  const tier2 = new THREE.ConeGeometry(1.9, 3.2, 7);
  tier2.rotateY(0.45);
  tier2.translate(0, 5.75, 0);
  const tier3 = new THREE.ConeGeometry(1.3, 2.7, 7);
  tier3.rotateY(0.95);
  tier3.translate(0, 7.25, 0);
  return mergeParts([tier1, tier2, tier3]);
}

// Multi-lobe broadleaf canopy geometry
function createBroadleafCrownGeo() {
  const specs = [
    [0, 5.4, 0, 2.05, 1.55, 2.05],
    [-1.15, 4.65, 0.72, 1.35, 1.15, 1.35],
    [1.18, 4.75, -0.58, 1.4, 1.15, 1.32],
    [0.42, 4.8, 1.15, 1.25, 1.05, 1.25],
    [-0.45, 6.25, -0.35, 1.3, 1.12, 1.3],
  ];
  const parts = specs.map(([x, y, z, sx, sy, sz]) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    return g;
  });
  return mergeParts(parts);
}

// Curved tropical palm trunk + radiating frond canopy
function createPalmTrunkGeo() {
  const s1 = new THREE.CylinderGeometry(0.24, 0.36, 2.6, 5);
  s1.rotateZ(0.05);
  s1.translate(0.06, 1.3, 0);
  const s2 = new THREE.CylinderGeometry(0.18, 0.24, 2.8, 5);
  s2.rotateZ(-0.08);
  s2.translate(0.02, 3.85, 0);
  return mergeParts([s1, s2]);
}

function createPalmCrownGeo() {
  const parts = [];
  const cap = new THREE.IcosahedronGeometry(0.65, 0);
  cap.translate(-0.08, 5.2, 0);
  parts.push(cap);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const frond = new THREE.BoxGeometry(0.62, 0.09, 2.55);
    frond.rotateX(0.32);
    frond.translate(0, 0.1, 1.25);
    frond.rotateY(ang);
    frond.translate(-0.08, 5.25, 0);
    parts.push(frond);
  }
  return mergeParts(parts);
}

// Multi-lobe bush geometry
function createShrubGeo() {
  const specs = [
    [0, 0.42, 0, 1.05, 0.72, 1.0],
    [-0.65, 0.32, 0.35, 0.72, 0.54, 0.7],
    [0.62, 0.34, -0.28, 0.74, 0.56, 0.68],
  ];
  const parts = specs.map(([x, y, z, sx, sy, sz]) => {
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    return g;
  });
  return mergeParts(parts);
}

// Crossed solid grass tuft blades (zero alpha-overdraw cost on mobile GPUs)
function createGrassTuftGeo() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI + 0.25;
    const blade = new THREE.ConeGeometry(0.16, 0.95 + (i % 2) * 0.25, 3);
    blade.scale(1.0, 1.0, 0.22);
    blade.rotateX(0.24);
    blade.translate(0, 0.45, 0.14);
    blade.rotateY(ang);
    parts.push(blade);
  }
  return mergeParts(parts);
}

// Multi-puff sunlit cloud formation
function createCloudGeo() {
  const specs = [
    [0, 0, 0, 26, 7.5, 16],
    [-19, -1.5, 2, 16, 5.5, 12],
    [20, -1.2, -2, 17, 5.8, 12],
    [5, 3.2, 3, 14, 5.4, 10],
  ];
  const parts = specs.map(([x, y, z, sx, sy, sz]) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    return g;
  });
  return mergeParts(parts);
}

// Multi-peak distant horizon island ridge
function createDistantIslandGeo() {
  const c1 = new THREE.ConeGeometry(1.0, 1.0, 7);
  c1.translate(0, 0.5, 0);
  const c2 = new THREE.ConeGeometry(0.75, 0.72, 6);
  c2.translate(0.7, 0.36, 0.25);
  const c3 = new THREE.ConeGeometry(0.68, 0.6, 6);
  c3.translate(-0.72, 0.3, -0.2);
  return mergeParts([c1, c2, c3]);
}

export function buildWorld(scene, env, qualityPreset = null, maxAnisotropy = 2) {
  const segs = qualityPreset?.terrainSegments ?? 64;
  const vegFactor = qualityPreset?.vegFactor ?? 0.65;
  const envDustCount = qualityPreset?.envDust ?? 12;
  const aniso = Math.min(maxAnisotropy, qualityPreset?.anisotropy ?? 2);
  const shadowSize = qualityPreset?.shadowMapSize ?? 1024;
  const farDist = qualityPreset?.far ?? 980;

  const fogColor = new THREE.Color(env.fog || env.sky);
  scene.background = new THREE.Color(env.sky);
  scene.fog = new THREE.Fog(fogColor, farDist * 0.32, farDist * 0.96);

  // Atmospheric daylight gradient sky dome + subtle warm sun scatter (1 draw call)
  const skyGeo = new THREE.SphereGeometry(1420, 24, 14);
  const skyPos = skyGeo.attributes.position;
  const skyColors = new Float32Array(skyPos.count * 3);
  const cHorizon = new THREE.Color('#d7ecf6');
  const cLow = new THREE.Color('#97cdf0');
  const cMid = new THREE.Color('#5ca3db');
  const cZenith = new THREE.Color('#2b6eb4');
  const cSunHalo = new THREE.Color('#fff1cc');
  const sunDirNorm = new THREE.Vector3(140, 210, -90).normalize();
  const vDir = new THREE.Vector3();
  const cTmp = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    vDir.fromBufferAttribute(skyPos, i).normalize();
    const ny = clamp(vDir.y, 0, 1);
    if (ny < 0.14) cTmp.copy(cHorizon).lerp(cLow, ny / 0.14);
    else if (ny < 0.44) cTmp.copy(cLow).lerp(cMid, (ny - 0.14) / 0.3);
    else cTmp.copy(cMid).lerp(cZenith, (ny - 0.44) / 0.56);
    const sunDot = Math.max(0, vDir.dot(sunDirNorm));
    if (sunDot > 0.55) {
      cTmp.lerp(cSunHalo, Math.pow((sunDot - 0.55) / 0.45, 2.2) * 0.48);
    }
    skyColors[i * 3] = cTmp.r;
    skyColors[i * 3 + 1] = cTmp.g;
    skyColors[i * 3 + 2] = cTmp.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const skyDome = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  scene.add(skyDome);

  // High-altitude sunlit cloud puffs (1 instanced draw call, zero per-frame allocation drift)
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf7fbff, fog: false, transparent: true, opacity: 0.9 });
  const cloudMesh = new THREE.InstancedMesh(createCloudGeo(), cloudMat, 14);
  const dummy = new THREE.Object3D();
  const cloudRand = makeRand(51923);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + cloudRand() * 0.25;
    const dist = 470 + cloudRand() * 240;
    const s = 0.9 + cloudRand() * 0.85;
    dummy.position.set(Math.cos(a) * dist, 165 + cloudRand() * 55, Math.sin(a) * dist);
    dummy.scale.set(s, s * 0.85, s);
    dummy.rotation.set(0, a + Math.PI * 0.5, 0);
    dummy.updateMatrix();
    cloudMesh.setMatrixAt(i, dummy.matrix);
  }
  cloudMesh.computeBoundingSphere();
  cloudGroup.add(cloudMesh);
  scene.add(cloudGroup);

  // Daylight 3-light rig (bright sky hemisphere + warm sun + cool shadow-fill bounce)
  const hemi = new THREE.HemisphereLight(env.hemiSky, env.hemiGround, 1.08);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(env.sunColor, env.sunIntensity);
  sun.position.set(140, 210, -90);
  sun.castShadow = !!qualityPreset?.shadows;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const sc = sun.shadow.camera;
  sc.left = -115; sc.right = 115; sc.top = 115; sc.bottom = -115; sc.near = 20; sc.far = 480;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);

  const fillLight = new THREE.DirectionalLight(0xa3d4f7, 0.58);
  fillLight.position.set(-140, 85, 130);
  scene.add(fillLight);

  // Ocean: sunlit coastal water with crisp specular sheen & gentle waves
  const seaMaterial = new THREE.MeshStandardMaterial({
    color: env.sea,
    roughness: 0.18,
    metalness: 0.22,
    envMapIntensity: 0.55,
  });
  seaMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uSkyStrikeTime = { value: 0 };
    shader.vertexShader = 'uniform float uSkyStrikeTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
transformed.y += sin(position.x * 0.018 + uSkyStrikeTime * 0.72) * 0.22 + cos(position.y * 0.024 + uSkyStrikeTime * 0.54) * 0.14;`,
    );
    seaMaterial.userData.shader = shader;
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200, 18, 18), seaMaterial);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -1.2;
  sea.receiveShadow = false;
  scene.add(sea);

  // Shallow turquoise coastal reef + soft shoreline surf foam ring
  const shoal = new THREE.Mesh(
    new THREE.RingGeometry(142, 234, 64),
    new THREE.MeshStandardMaterial({
      color: 0x3db5bc,
      roughness: 0.22,
      metalness: 0.14,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  shoal.rotation.x = -Math.PI / 2;
  shoal.position.y = -1.04;
  scene.add(shoal);

  const surf = new THREE.Mesh(
    new THREE.RingGeometry(161, 173, 64),
    new THREE.MeshBasicMaterial({
      color: 0xe6f6f7,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  surf.rotation.x = -Math.PI / 2;
  surf.position.y = -0.96;
  scene.add(surf);

  // Multi-peak distant coastal islands for natural horizon depth (1 draw call)
  const distMat = new THREE.MeshStandardMaterial({ color: 0x5c7f6f, roughness: 0.94, metalness: 0, envMapIntensity: 0 });
  const distIslands = new THREE.InstancedMesh(createDistantIslandGeo(), distMat, 10);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.32;
    const dist = 540 + (i % 3) * 125;
    const h = 38 + (i % 4) * 18;
    const r = 82 + (i % 3) * 34;
    dummy.position.set(Math.cos(a) * dist, -2.5, Math.sin(a) * dist);
    dummy.scale.set(r, h, r * 0.78);
    dummy.rotation.set(0, a + i * 0.7, 0);
    dummy.updateMatrix();
    distIslands.setMatrixAt(i, dummy.matrix);
  }
  distIslands.computeBoundingSphere();
  scene.add(distIslands);

  // Island terrain heightfield shared by mesh and collision query (unchanged heights)
  const terrainHeight = (x, z) => {
    const r = Math.hypot(x, z);
    if (r >= 205) return -2.5;
    const plateau = 14;
    const coastDrop = 1 - smooth(156, 204, r);
    const beach = -1.6 + 15.6 * coastDrop;
    const baseBlend = smooth(88, 128, r);
    const ridgeA = 38 * Math.exp(-(((x - 112) / 42) ** 2 + ((z + 72) / 56) ** 2));
    const ridgeB = 28 * Math.exp(-(((x + 118) / 46) ** 2 + ((z - 90) / 52) ** 2));
    const ridgeC = 22 * Math.exp(-(((x - 86) / 34) ** 2 + ((z - 104) / 38) ** 2));
    const detail = (Math.sin(x * 0.07) * Math.cos(z * 0.065) * 2.2 + Math.sin((x + z) * 0.13) * 0.9) * baseBlend;
    const inland = plateau + ridgeA + ridgeB + ridgeC + detail;
    return r < 146 ? inland : beach + (inland - 14) * (1 - smooth(146, 198, r));
  };

  const terrainGeo = new THREE.PlaneGeometry(410, 410, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, terrainHeight(x, z));
  }
  terrainGeo.computeVertexNormals();

  // Bright natural daylight terrain vertex colors with meadow variation & warm limestone cliffs
  const norms = terrainGeo.attributes.normal;
  const colors = [];
  const cWetSand = new THREE.Color(0xb6a47d);
  const cBeach = new THREE.Color(0xe0cd9c);
  const cMeadow = new THREE.Color(0x6e9b47);
  const cLush = new THREE.Color(0x5a863c);
  const cSunGrass = new THREE.Color(0x82a753);
  const cBaseLawn = new THREE.Color(0x6d8e4a);
  const cRock = new THREE.Color(0x7c8276);
  const cPeakRock = new THREE.Color(0x95998c);
  const cWork = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const slope = 1 - clamp(norms.getY(i), 0, 1);

    if (y < 2.2) {
      cWork.copy(cWetSand).lerp(cBeach, clamp((y + 1.5) / 3.7, 0, 1));
    } else if (r > 150) {
      cWork.copy(cBeach).lerp(cMeadow, smooth(151, 177, r));
    } else {
      const patch = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.cos(z * 0.038) * 1.4);
      cWork.copy(cMeadow).lerp(cLush, clamp((y - 14) / 24, 0, 0.72));
      cWork.lerp(cSunGrass, patch * 0.42);
      if (x > -118 && x < 78 && z > -96 && z < 96) {
        cWork.lerp(cBaseLawn, 0.45);
      }
      if (slope > 0.16 || y > 30) {
        const rockMix = clamp(Math.max((slope - 0.16) * 2.9, (y - 30) / 18), 0, 0.9);
        cWork.lerp(cRock, rockMix);
        if (y > 38) cWork.lerp(cPeakRock, clamp((y - 38) / 14, 0, 0.65));
      }
    }
    const micro = 0.95 + 0.05 * Math.sin(x * 0.13) * Math.cos(z * 0.11);
    cWork.multiplyScalar(micro);
    colors.push(cWork.r, cWork.g, cWork.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const terrainTexture = makeTerrainTexture(aniso);
  const terrainMaterial = new THREE.MeshStandardMaterial({
    map: terrainTexture,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0,
    flatShading: false,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMaterial);
  terrain.receiveShadow = true;
  terrain.castShadow = false;
  scene.add(terrain);

  // Shared PBR military base materials (contrasting roughness/metalness, low GPU cost)
  const mat = (color, roughness = 0.86, metalness = 0.06) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.08 });
  const concrete = mat(0x9ca094, 0.88, 0.04);
  const concreteTrim = mat(0xb4b8ab, 0.84, 0.05);
  const apronMat = mat(0x7c8178, 0.9, 0.04);
  const darkConcrete = mat(0x3a403d, 0.86, 0.08);
  const warmWall = mat(0xc4b58f, 0.88, 0.03);
  const olive = mat(0x5d6d4b, 0.82, 0.08);
  const oliveDark = mat(0x434f38, 0.82, 0.1);
  const roof = mat(0x5c645c, 0.56, 0.34);
  const trimMetal = mat(0x464d47, 0.46, 0.45);
  const hazard = mat(0xdcb042, 0.66, 0.16);
  const warningRed = mat(0xb84836, 0.68, 0.14);
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x26596e,
    roughness: 0.12,
    metalness: 0.24,
    clearcoat: 0.9,
    envMapIntensity: 0.85,
  });

  // Shared unit primitives for building architectural details
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const addDetail = (geo, material, x, y, z, sx = 1, sy = 1, sz = 1, cast = false, receive = true) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = cast;
    m.receiveShadow = receive;
    scene.add(m);
    return m;
  };

  const boxes = [];
  const addBox = (w, h, d, x, z, material, base = 14) => {
    const m = new THREE.Mesh(unitBox, material);
    m.scale.set(w, h, d);
    m.position.set(x, base + h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    boxes.push({ x, z, hw: w / 2 + 2, hd: d / 2 + 2, top: base + h });
    return m;
  };

  // ---------- Airfield Surfaces (Runway, Concrete Apron, Taxiway, Roads, Helipad) ----------
  const runwayTex = makeRunwayTexture(aniso);
  const runwayMat = new THREE.MeshStandardMaterial({
    map: runwayTex,
    roughness: 0.84,
    metalness: 0.04,
    envMapIntensity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  // Concrete shoulders beneath runway
  const runwayShoulder = new THREE.Mesh(new THREE.BoxGeometry(33, 0.24, 180), concrete);
  runwayShoulder.position.set(-42, 14.08, 8);
  runwayShoulder.receiveShadow = true;
  scene.add(runwayShoulder);

  const runway = new THREE.Mesh(new THREE.BoxGeometry(28, 0.36, 174), runwayMat);
  runway.position.set(-42, 14.16, 8);
  runway.receiveShadow = true;
  scene.add(runway);

  // Instanced runway edge lights along left & right edges (2 draw calls for 24 fixtures)
  const lightBaseInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.3, 0.32, 6), trimMetal, 24);
  const lightBulbInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.18, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe49e }),
    24,
  );
  let rli = 0;
  for (let i = 0; i < 12; i++) {
    const z = -72 + i * 14.5;
    for (const x of [-56.6, -27.4]) {
      dummy.position.set(x, 14.28, z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      lightBaseInst.setMatrixAt(rli, dummy.matrix);
      dummy.position.y = 14.48;
      dummy.updateMatrix();
      lightBulbInst.setMatrixAt(rli, dummy.matrix);
      rli++;
    }
  }
  lightBaseInst.computeBoundingSphere();
  lightBulbInst.computeBoundingSphere();
  scene.add(lightBaseInst, lightBulbInst);

  // Connecting Taxiway + Hangar Concrete Apron (flush with ground via polygonOffset)
  const taxi = new THREE.Mesh(new THREE.BoxGeometry(14, 0.24, 82), apronMat);
  taxi.position.set(-14, 14.1, 28);
  taxi.receiveShadow = true;
  scene.add(taxi);

  const tarmacPlane = (w, d, x, z, material) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 14.07, z);
    p.receiveShadow = true;
    scene.add(p);
    return p;
  };
  const apronSurf = new THREE.MeshStandardMaterial({
    color: 0x84897f,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  tarmacPlane(52, 88, 13, 10, apronSurf); // Hangar & taxiway apron
  tarmacPlane(18, 12, -23, 28, apronSurf); // Runway-to-taxiway connector
  tarmacPlane(18, 12, -23, -22, apronSurf); // Runway-to-helipad connector

  // Base Service Road Network (flush PlaneGeometry with road texture, carefully clear of unit spawns)
  const roadTexBase = makeRoadTexture(aniso);
  const roadTextures = [roadTexBase];
  const addRoad = (len, width, x, z, rotY = 0) => {
    const tex = roadTexBase.clone();
    tex.repeat.set(1, Math.max(1, Math.round(len / 14)));
    tex.needsUpdate = true;
    roadTextures.push(tex);
    const roadMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, len), roadMat);
    m.rotation.set(-Math.PI / 2, 0, rotY);
    m.position.set(x, 14.09, z);
    m.receiveShadow = true;
    scene.add(m);
  };
  addRoad(132, 7.5, 42, 12, 0); // North-South main service road (HQ -> Tower -> Depot)
  addRoad(78, 7.2, 6, 56, Math.PI / 2); // North perimeter road (fuel farm -> HQ)
  addRoad(64, 7.0, -70, -68, Math.PI / 2); // South-West access road (clear of trucks at z=-48/-38)

  // Helipad Apron + Corner Beacon Markers
  const helipadTex = makeHelipadTexture(aniso);
  const helipad = new THREE.Mesh(
    new THREE.BoxGeometry(17, 0.28, 17),
    new THREE.MeshStandardMaterial({
      map: helipadTex,
      roughness: 0.84,
      metalness: 0.05,
      envMapIntensity: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  helipad.position.set(-14, 14.14, -22);
  helipad.receiveShadow = true;
  scene.add(helipad);
  for (const [hx, hz] of [[-22.2, -30.2], [-5.8, -30.2], [-22.2, -13.8], [-5.8, -13.8]]) {
    addDetail(unitBox, hazard, hx, 14.32, hz, 0.45, 0.24, 0.45, false, false);
  }

  // ---------- Detailed Architectural Military Base Buildings ----------
  // Hangars (preserved positions & box collision heights)
  const addHangar = (x, z) => {
    addBox(25, 10, 30, x, z, concrete);
    // Concrete foundation plinth & vertical wall pilasters
    addDetail(unitBox, concreteTrim, x, 14.55, z, 25.5, 1.1, 30.5, false, true);
    for (const pz of [-13.5, -4.5, 4.5, 13.5]) {
      for (const sx of [-1, 1]) {
        addDetail(unitBox, concreteTrim, x + sx * 12.6, 19.2, z + pz, 0.35, 9.6, 0.9, true, true);
      }
    }
    // Side clerestory window strips & personnel doors with canopies
    for (const sx of [-1, 1]) {
      addDetail(unitBox, trimMetal, x + sx * 12.56, 21.4, z, 0.16, 1.55, 22.0, false, true);
      addDetail(unitBox, glass, x + sx * 12.62, 21.4, z, 0.1, 1.15, 21.4, false, false);
      addDetail(unitBox, darkConcrete, x + sx * 12.58, 15.6, z + 6, 0.16, 2.7, 1.8, false, true);
      addDetail(unitBox, roof, x + sx * 13.05, 17.2, z + 6, 1.1, 0.22, 2.3, true, true);
    }
    // Front & rear recessed hangar bay + open sliding blast door leaves + hazard header
    for (const sz of [1, -1]) {
      addDetail(unitBox, darkConcrete, x, 17.85, z + sz * 15.02, 17.8, 7.6, 0.45, false, true);
      addDetail(unitBox, trimMetal, x - 9.6, 17.9, z + sz * 15.22, 2.6, 7.7, 0.36, true, true);
      addDetail(unitBox, trimMetal, x + 9.6, 17.9, z + sz * 15.22, 2.6, 7.7, 0.36, true, true);
      addDetail(unitBox, hazard, x, 22.05, z + sz * 15.25, 19.8, 0.5, 0.48, false, true);
    }
    // Overhanging eaves, corrugated barrel arch roof & external steel roof trusses
    addDetail(unitBox, roof, x, 24.7, z, 27.8, 1.0, 32.8, true, true);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.2, 31.6, 12, 1, false, 0, Math.PI), roof);
    arch.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    arch.scale.set(0.32, 1, 1);
    arch.position.set(x, 25.1, z);
    arch.castShadow = true;
    arch.receiveShadow = true;
    scene.add(arch);
    for (const rz of [-12, -4, 4, 12]) {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(13.55, 13.55, 0.55, 12, 1, false, 0, Math.PI), trimMetal);
      rib.rotation.set(Math.PI / 2, 0, Math.PI / 2);
      rib.scale.set(0.32, 1, 1);
      rib.position.set(x, 25.15, z + rz);
      scene.add(rib);
    }
    // Rooftop HVAC / exhaust vents
    addDetail(unitBox, trimMetal, x - 5.5, 25.6, z - 6, 2.2, 0.9, 2.2, true, true);
    addDetail(unitBox, trimMetal, x + 5.5, 25.6, z + 6, 2.2, 0.9, 2.2, true, true);
  };
  addHangar(20, 30);
  addHangar(20, -12);

  // Operations HQ (48, 62) - stepped parapet, windows, porch canopy & rooftop AC/comms
  addBox(14, 7, 15, 48, 62, warmWall);
  addDetail(unitBox, oliveDark, 48, 14.45, 62, 14.4, 0.9, 15.4, false, true);
  addDetail(unitBox, concreteTrim, 48, 21.15, 62, 14.8, 0.65, 15.8, true, true);
  for (const sz of [-1, 1]) {
    addDetail(unitBox, trimMetal, 48, 18.2, 62 + sz * 7.56, 10.6, 1.75, 0.16, false, true);
    addDetail(unitBox, glass, 48, 18.2, 62 + sz * 7.62, 10.0, 1.3, 0.1, false, false);
  }
  for (const sx of [-1, 1]) {
    addDetail(unitBox, trimMetal, 48 + sx * 7.06, 18.2, 62, 0.16, 1.75, 11.2, false, true);
    addDetail(unitBox, glass, 48 + sx * 7.12, 18.2, 62, 0.1, 1.3, 10.6, false, false);
  }
  // HQ entrance vestibule & canopy facing road (west side)
  addDetail(unitBox, darkConcrete, 40.9, 15.55, 62, 0.2, 2.8, 2.6, false, true);
  addDetail(unitBox, roof, 39.9, 17.2, 62, 2.2, 0.25, 4.2, true, true);
  addDetail(unitBox, trimMetal, 45.5, 22.0, 59.5, 2.4, 1.1, 2.0, true, true);
  addDetail(unitBox, trimMetal, 50.5, 22.0, 64.5, 1.8, 0.9, 1.8, true, true);

  // Air Traffic Control Tower (58, 20) - pilasters, balcony deck, glass cab mullions & beacon
  addBox(9, 19, 9, 58, 20, concrete);
  addDetail(unitBox, concreteTrim, 58, 14.55, 20, 9.8, 1.1, 9.8, false, true);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addDetail(unitBox, concreteTrim, 58 + sx * 4.45, 23.5, 20 + sz * 4.45, 0.9, 19.0, 0.9, true, true);
    }
  }
  // Horizontal floor bands & stairwell windows
  for (const fy of [19.5, 24.5, 29.5]) {
    addDetail(unitBox, concreteTrim, 58, fy, 20, 9.4, 0.45, 9.4, false, true);
  }
  addDetail(unitBox, glass, 53.45, 22.2, 20, 0.12, 10.5, 1.4, false, false);
  addDetail(unitBox, darkConcrete, 53.4, 15.5, 20, 0.2, 2.7, 2.1, false, true);
  addDetail(unitBox, roof, 52.6, 17.1, 20, 1.8, 0.22, 3.2, true, true);
  // Cantilevered observation balcony & safety railing
  addDetail(unitBox, concreteTrim, 58, 33.1, 20, 14.2, 0.65, 14.2, true, true);
  for (const sz of [-1, 1]) {
    addDetail(unitBox, trimMetal, 58, 34.2, 20 + sz * 6.95, 14.1, 0.14, 0.14, false, false);
  }
  for (const sx of [-1, 1]) {
    addDetail(unitBox, trimMetal, 58 + sx * 6.95, 34.2, 20, 0.14, 0.14, 14.1, false, false);
  }
  // Glass control cab with vertical steel corner & mid mullions
  const cab = new THREE.Mesh(new THREE.BoxGeometry(11.6, 4.4, 11.6), glass);
  cab.position.set(58, 35.6, 20);
  cab.castShadow = true;
  scene.add(cab);
  for (const mx of [-5.82, 0, 5.82]) {
    for (const mz of [-5.82, 0, 5.82]) {
      if (mx === 0 && mz === 0) continue;
      addDetail(unitBox, trimMetal, 58 + mx, 35.6, 20 + mz, 0.28, 4.5, 0.28, false, false);
    }
  }
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.85, 13.8), roof);
  cabRoof.position.set(58, 38.2, 20);
  cabRoof.castShadow = true;
  scene.add(cabRoof);
  addDetail(unitBox, trimMetal, 56, 39.1, 18.5, 2.2, 0.9, 2.0, true, true);
  addDetail(unitCyl, concreteTrim, 60.5, 39.5, 21.5, 1.1, 1.5, 1.1, true, true);
  const towerMast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 5.2, 6), trimMetal);
  towerMast.position.set(58, 41.2, 20);
  scene.add(towerMast);
  const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.36, 7, 6), new THREE.MeshBasicMaterial({ color: 0xff5b42 }));
  towerBeacon.position.set(58, 43.9, 20);
  scene.add(towerBeacon);

  // Barracks (-80, -60) & Reinforced Bunker (-104, -42)
  addBox(18, 5, 12, -80, -60, olive);
  addDetail(unitBox, concreteTrim, -80, 14.35, -60, 18.4, 0.7, 12.4, false, true);
  addDetail(unitBox, roof, -80, 19.35, -60, 19.6, 0.75, 13.6, true, true);
  addDetail(unitBox, trimMetal, -80, 17.5, -53.92, 13.6, 1.35, 0.16, false, true);
  addDetail(unitBox, glass, -80, 17.5, -53.88, 13.0, 0.95, 0.1, false, false);
  addDetail(unitBox, darkConcrete, -86, 15.4, -53.9, 1.8, 2.5, 0.2, false, true);
  addDetail(unitBox, trimMetal, -76, 20.1, -60, 2.0, 0.85, 1.8, true, true);

  addBox(12, 4, 10, -104, -42, warmWall);
  addDetail(unitBox, concrete, -104, 18.25, -42, 12.8, 0.65, 10.8, true, true);
  addDetail(unitBox, darkConcrete, -104, 16.6, -36.92, 8.2, 0.65, 0.2, false, true);
  addDetail(unitBox, darkConcrete, -97.92, 15.3, -42, 0.2, 2.4, 1.8, false, true);
  addDetail(unitCyl, trimMetal, -106.5, 19.2, -44, 0.35, 1.4, 0.35, true, true);

  // Radar Compound Pad at (0, 40) - clean low plinth supporting mission target radar_dish_1 + nearby comms shelter
  const radarPad = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.4, 0.62, 12), concrete);
  radarPad.position.set(0, 14.31, 40);
  radarPad.receiveShadow = true;
  scene.add(radarPad);
  const radarRing = new THREE.Mesh(new THREE.RingGeometry(5.1, 5.55, 24), hazard);
  radarRing.rotation.x = -Math.PI / 2;
  radarRing.position.set(0, 14.63, 40);
  scene.add(radarRing);
  // Armored radar power & comms shelter beside the pad
  addDetail(unitBox, oliveDark, 10.2, 15.45, 40, 4.2, 2.9, 5.2, true, true);
  addDetail(unitBox, roof, 10.2, 17.05, 40, 4.6, 0.35, 5.6, true, true);
  addDetail(unitBox, trimMetal, 8.05, 15.2, 40, 0.16, 2.1, 1.3, false, true);
  addDetail(unitCyl, trimMetal, 11.4, 17.7, 38.4, 0.22, 1.1, 0.22, true, true);

  // Fuel Depot: containment berms, banded tanks, domes & manifold piping
  const tankMat = mat(0x889387, 0.52, 0.35);
  for (const [x, z] of [[-5, 78], [8, 78], [72, 54], [-76, 18]]) {
    addDetail(unitBox, concrete, x, 14.22, z, 8.2, 0.44, 8.2, false, true);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 6.8, 12), tankMat);
    tank.position.set(x, 17.75, z);
    tank.castShadow = true;
    tank.receiveShadow = true;
    scene.add(tank);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(3.06, 3.06, 0.55, 12), warningRed);
    band.position.set(x, 18.8, z);
    scene.add(band);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.12, 3.12, 0.38, 12), hazard);
    cap.position.set(x, 21.25, z);
    scene.add(cap);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.4), concreteTrim);
    dome.position.set(x, 21.3, z);
    scene.add(dome);
  }
  // Connecting overhead pipe bridge between main fuel tanks
  const pipeBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 13, 8), trimMetal);
  pipeBridge.rotation.z = Math.PI / 2;
  pipeBridge.position.set(1.5, 20.1, 78);
  scene.add(pipeBridge);

  // Supply Yard Containers & Crates (75, -35)
  addDetail(unitBox, olive, 75, 15.35, -35, 6.0, 2.7, 2.6, true, true);
  addDetail(unitBox, oliveDark, 82.2, 15.35, -35, 6.0, 2.7, 2.6, true, true);
  addDetail(unitBox, warmWall, 75, 18.0, -35, 5.8, 2.5, 2.5, true, true);
  for (let i = 0; i < 4; i++) {
    addDetail(unitBox, i % 2 === 0 ? warmWall : hazard, 73.5 + i * 3.2, 14.9, -29.8, 2.2, 1.8, 2.0, true, true);
  }

  // Instanced Perimeter Concrete Jersey Barriers (1 draw call)
  const barrierPositions = [];
  for (let z = -76; z <= 76; z += 14) {
    barrierPositions.push([68, z, 0]);
    if (Math.abs(z) > 18) barrierPositions.push([-112, z, 0]);
  }
  for (let x = -98; x <= 60; x += 14) {
    barrierPositions.push([x, 86, Math.PI / 2]);
    if (x < -12 || x > 28) barrierPositions.push([x, -86, Math.PI / 2]);
  }
  const barrierInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 1.1, 4.6), concreteTrim, barrierPositions.length);
  barrierPositions.forEach(([bx, bz, rot], idx) => {
    dummy.position.set(bx, 14.55, bz);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, rot, 0);
    dummy.updateMatrix();
    barrierInst.setMatrixAt(idx, dummy.matrix);
  });
  barrierInst.computeBoundingSphere();
  scene.add(barrierInst);

  // ---------- Varied Procedural Vegetation (Conifers, Broadleaf, Palms, Shrubs, Grass, Rocks) ----------
  const rand = makeRand(24681357);
  const totalTrees = Math.max(42, Math.round(176 * vegFactor));
  const coniferCap = Math.max(18, Math.round(totalTrees * 0.45));
  const broadCap = Math.max(16, Math.round(totalTrees * 0.38));
  const palmCap = Math.max(8, totalTrees - coniferCap - broadCap);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.94, metalness: 0, envMapIntensity: 0 });
  const palmBarkMat = new THREE.MeshStandardMaterial({ color: 0x735b40, roughness: 0.92, metalness: 0, envMapIntensity: 0 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0, envMapIntensity: 0 });
  const palmFrondMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0 });

  const stdTrunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 3.0, 5);
  stdTrunkGeo.translate(0, 1.5, 0);

  const coniferTrunks = new THREE.InstancedMesh(stdTrunkGeo, barkMat, coniferCap);
  const coniferCrowns = new THREE.InstancedMesh(createConiferCrownGeo(), foliageMat, coniferCap);
  const broadTrunks = new THREE.InstancedMesh(stdTrunkGeo, barkMat, broadCap);
  const broadCrowns = new THREE.InstancedMesh(createBroadleafCrownGeo(), foliageMat, broadCap);
  const palmTrunks = new THREE.InstancedMesh(createPalmTrunkGeo(), palmBarkMat, palmCap);
  const palmCrowns = new THREE.InstancedMesh(createPalmCrownGeo(), palmFrondMat, palmCap);

  const cLeaf = new THREE.Color();
  let cCount = 0, bCount = 0, pCount = 0;

  for (let i = 0; i < totalTrees * 3 && cCount + bCount + pCount < totalTrees; i++) {
    const a = rand() * Math.PI * 2;
    const r = 82 + rand() * 72;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if ((x > -120 && x < 84 && z > -94 && z < 94) || Math.hypot(x, z) > 156) continue;
    const y = terrainHeight(x, z);
    if (y < 4.5) continue;

    const s = 0.74 + rand() * 0.76;
    dummy.position.set(x, y - 0.15, z);
    dummy.scale.set(s * (0.9 + rand() * 0.2), s * (0.88 + rand() * 0.24), s * (0.9 + rand() * 0.2));
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.updateMatrix();

    // Favor palms at lower coastal elevations, conifers & broadleafs higher inland
    const coastalBias = y < 14.5 ? 0.45 : 0.12;
    const roll = rand();
    if (roll < coastalBias && pCount < palmCap) {
      palmTrunks.setMatrixAt(pCount, dummy.matrix);
      palmCrowns.setMatrixAt(pCount, dummy.matrix);
      cLeaf.setHSL(0.24 + (rand() - 0.5) * 0.04, 0.46 + rand() * 0.14, 0.34 + rand() * 0.1);
      palmCrowns.setColorAt(pCount, cLeaf);
      pCount++;
    } else if (roll < 0.55 && cCount < coniferCap) {
      coniferTrunks.setMatrixAt(cCount, dummy.matrix);
      coniferCrowns.setMatrixAt(cCount, dummy.matrix);
      cLeaf.setHSL(0.30 + (rand() - 0.5) * 0.05, 0.40 + rand() * 0.14, 0.28 + rand() * 0.1);
      coniferCrowns.setColorAt(cCount, cLeaf);
      cCount++;
    } else if (bCount < broadCap) {
      broadTrunks.setMatrixAt(bCount, dummy.matrix);
      broadCrowns.setMatrixAt(bCount, dummy.matrix);
      cLeaf.setHSL(0.26 + (rand() - 0.5) * 0.05, 0.44 + rand() * 0.14, 0.32 + rand() * 0.11);
      broadCrowns.setColorAt(bCount, cLeaf);
      bCount++;
    } else if (cCount < coniferCap) {
      coniferTrunks.setMatrixAt(cCount, dummy.matrix);
      coniferCrowns.setMatrixAt(cCount, dummy.matrix);
      cLeaf.setHSL(0.30 + (rand() - 0.5) * 0.05, 0.40 + rand() * 0.14, 0.28 + rand() * 0.1);
      coniferCrowns.setColorAt(cCount, cLeaf);
      cCount++;
    }
  }

  const finalizeTreeLayer = (trunksInst, crownsInst, count) => {
    trunksInst.count = count;
    crownsInst.count = count;
    trunksInst.castShadow = false;
    crownsInst.castShadow = false;
    crownsInst.receiveShadow = true;
    if (crownsInst.instanceColor) crownsInst.instanceColor.needsUpdate = true;
    trunksInst.computeBoundingSphere();
    crownsInst.computeBoundingSphere();
    scene.add(trunksInst, crownsInst);
  };
  finalizeTreeLayer(coniferTrunks, coniferCrowns, cCount);
  finalizeTreeLayer(broadTrunks, broadCrowns, bCount);
  finalizeTreeLayer(palmTrunks, palmCrowns, pCount);

  // Multi-lobe bushes & shrubs
  const maxShrubs = Math.max(48, Math.round(210 * vegFactor));
  const shrubs = new THREE.InstancedMesh(createShrubGeo(), foliageMat, maxShrubs);
  let shrubCount = 0;
  for (let i = 0; i < maxShrubs * 2 && shrubCount < maxShrubs; i++) {
    const a = rand() * Math.PI * 2;
    const r = 84 + rand() * 64;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if ((x > -120 && x < 84 && z > -94 && z < 94) || Math.hypot(x, z) > 152) continue;
    const y = terrainHeight(x, z);
    if (y < 4) continue;
    const scale = 0.55 + rand() * 0.72;
    dummy.position.set(x, y - 0.05, z);
    dummy.scale.set(scale * 1.15, scale * 0.85, scale);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.updateMatrix();
    shrubs.setMatrixAt(shrubCount, dummy.matrix);
    cLeaf.setHSL(0.26 + (rand() - 0.5) * 0.06, 0.38 + rand() * 0.14, 0.32 + rand() * 0.12);
    shrubs.setColorAt(shrubCount, cLeaf);
    shrubCount++;
  }
  shrubs.count = shrubCount;
  shrubs.castShadow = false;
  shrubs.receiveShadow = true;
  if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
  shrubs.computeBoundingSphere();
  scene.add(shrubs);

  // Lightweight instanced grass tuft clusters (1 draw call)
  const maxGrass = Math.max(56, Math.round(180 * vegFactor));
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0,
    side: THREE.DoubleSide,
    envMapIntensity: 0,
  });
  const grassTufts = new THREE.InstancedMesh(createGrassTuftGeo(), grassMat, maxGrass);
  let grassCount = 0;
  for (let i = 0; i < maxGrass * 2 && grassCount < maxGrass; i++) {
    const a = rand() * Math.PI * 2;
    const r = 64 + rand() * 88;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if ((x > -64 && x < 64 && z > -86 && z < 86) || Math.hypot(x, z) > 152) continue;
    const y = terrainHeight(x, z);
    if (y < 5) continue;
    const gs = 0.9 + rand() * 0.9;
    dummy.position.set(x, y - 0.08, z);
    dummy.scale.set(gs, gs * (0.85 + rand() * 0.45), gs);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.updateMatrix();
    grassTufts.setMatrixAt(grassCount, dummy.matrix);
    cLeaf.setHSL(0.25 + (rand() - 0.5) * 0.05, 0.44 + rand() * 0.12, 0.38 + rand() * 0.12);
    grassTufts.setColorAt(grassCount, cLeaf);
    grassCount++;
  }
  grassTufts.count = grassCount;
  grassTufts.castShadow = false;
  grassTufts.receiveShadow = false;
  if (grassTufts.instanceColor) grassTufts.instanceColor.needsUpdate = true;
  grassTufts.computeBoundingSphere();
  scene.add(grassTufts);

  // Scattered hillside/coastal rocks (1 instanced draw call) + large ridge outcrops
  const maxRocks = Math.max(16, Math.round(48 * vegFactor));
  const boulderMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.04, envMapIntensity: 0 });
  const boulders = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.4, 0), boulderMat, maxRocks);
  let rockCount = 0;
  for (let i = 0; i < maxRocks * 2 && rockCount < maxRocks; i++) {
    const a = rand() * Math.PI * 2;
    const r = 92 + rand() * 76;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if ((x > -120 && x < 84 && z > -94 && z < 94) || Math.hypot(x, z) > 176) continue;
    const y = terrainHeight(x, z);
    if (y < 0.2) continue;
    const rs = 0.7 + rand() * 1.45;
    dummy.position.set(x, y + 0.25 * rs, z);
    dummy.scale.set(rs * 1.3, rs * 0.72, rs * (0.85 + rand() * 0.45));
    dummy.rotation.set(rand() * 0.3, rand() * Math.PI * 2, rand() * 0.3);
    dummy.updateMatrix();
    boulders.setMatrixAt(rockCount, dummy.matrix);
    cLeaf.setHSL(0.11, 0.08 + rand() * 0.05, 0.42 + rand() * 0.14);
    boulders.setColorAt(rockCount, cLeaf);
    rockCount++;
  }
  boulders.count = rockCount;
  boulders.castShadow = false;
  boulders.receiveShadow = true;
  if (boulders.instanceColor) boulders.instanceColor.needsUpdate = true;
  boulders.computeBoundingSphere();
  scene.add(boulders);

  const rockMat = mat(0x7c8075, 0.94, 0.04);
  for (const [x, z, s] of [[-132, 100, 1], [122, -92, 1.2], [110, 108, 0.9], [-120, -110, 0.85], [168, 22, 0.7], [-168, -28, 0.75]]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(14 * s, 0), rockMat);
    rock.position.set(x, terrainHeight(x, z) + 5.2 * s, z);
    rock.scale.set(1.4, 0.75, 1.05);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }

  // Lightweight atmospheric dust motes (single Points draw call on MEDIUM/HIGH)
  let dustPoints = null;
  let dustBase = null;
  if (envDustCount > 0) {
    const dustPos = new Float32Array(envDustCount * 3);
    dustBase = new Float32Array(envDustCount * 3);
    for (let i = 0; i < envDustCount; i++) {
      const x = (rand() - 0.5) * 240;
      const y = 16 + rand() * 34;
      const z = (rand() - 0.5) * 240;
      dustPos[i * 3] = dustBase[i * 3] = x;
      dustPos[i * 3 + 1] = dustBase[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = dustBase[i * 3 + 2] = z;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ color: 0xfff4d8, size: 1.3, transparent: true, opacity: 0.25, depthWrite: false }),
    );
    scene.add(dustPoints);
  }

  // Collision height includes terrain and building roofs; sea remains at zero.
  const heightAt = (x, z) => {
    let h = Math.max(0, terrainHeight(x, z));
    for (const b of boxes) if (Math.abs(x - b.x) < b.hw && Math.abs(z - b.z) < b.hd && b.top > h) h = b.top;
    return h;
  };

  const update = (time) => {
    const shader = seaMaterial.userData.shader;
    if (shader) shader.uniforms.uSkyStrikeTime.value = time;
    cloudGroup.rotation.y = time * 0.0025;
    towerBeacon.visible = Math.sin(time * 4.2) > 0;
    if (dustPoints && dustBase) {
      const attr = dustPoints.geometry.attributes.position;
      for (let i = 0; i < envDustCount; i++) {
        attr.setX(i, dustBase[i * 3] + Math.sin(time * 0.35 + i) * 6);
        attr.setY(i, dustBase[i * 3 + 1] + Math.cos(time * 0.28 + i * 1.3) * 1.8);
      }
      attr.needsUpdate = true;
    }
  };

  const setQuality = (preset, maxAniso = 2) => {
    if (!preset) return;
    const a = Math.min(maxAniso, preset.anisotropy ?? 2);
    for (const tex of [terrainTexture, runwayTex, helipadTex, ...roadTextures]) {
      if (tex.anisotropy !== a) {
        tex.anisotropy = a;
        tex.needsUpdate = true;
      }
    }
    if (scene.fog) {
      scene.fog.near = preset.far * 0.32;
      scene.fog.far = preset.far * 0.96;
    }
    if (sun.shadow) {
      const sz = preset.shadowMapSize ?? 1024;
      if (sun.shadow.mapSize.x !== sz) {
        sun.shadow.mapSize.set(sz, sz);
        sun.shadow.map?.dispose?.();
        sun.shadow.map = null;
      }
    }
    sun.castShadow = !!preset.shadows;
  };

  return { sun, heightAt, update, setQuality, sea, terrain, trees: coniferCrowns, shrubs };
}
