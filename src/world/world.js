import * as THREE from 'three';

// Phase 22: Upgraded procedural coastal airbase & terrain.
// Deterministic, self-contained, and tuned for 2GB/4GB Android performance.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function makeRunwayTexture(anisotropy = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#313634';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle asphalt grain & tire wear
  let seed = 88113;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const v = 38 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgba(${v},${v + 2},${v},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = 'rgba(18,20,20,0.22)';
  ctx.fillRect(92, 36, 24, 440);
  ctx.fillRect(140, 36, 24, 440);

  // Edge stripes
  ctx.fillStyle = '#dddac3';
  ctx.fillRect(10, 10, 5, 492);
  ctx.fillRect(241, 10, 5, 492);

  // Threshold piano keys (both ends)
  for (let i = 0; i < 5; i++) {
    const x = 28 + i * 44;
    ctx.fillRect(x, 16, 20, 32);
    ctx.fillRect(x, 464, 20, 32);
  }

  // Centerline dashes
  for (let y = 78; y < 436; y += 38) {
    ctx.fillRect(124, y, 8, 22);
  }

  // Runway number
  ctx.fillStyle = 'rgba(232,229,205,0.85)';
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

function makeHelipadTexture(anisotropy = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3d423e';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#d9bc5b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e5e2cc';
  ctx.fillRect(46, 38, 8, 52);
  ctx.fillRect(74, 38, 8, 52);
  ctx.fillRect(46, 60, 36, 8);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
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
  scene.fog = new THREE.Fog(fogColor, farDist * 0.28, farDist * 0.94);

  // Atmospheric gradient sky dome (single draw call)
  const skyGeo = new THREE.SphereGeometry(1420, 16, 10);
  const skyPos = skyGeo.attributes.position;
  const skyColors = new Float32Array(skyPos.count * 3);
  const cHorizon = new THREE.Color('#c8d9df');
  const cMid = new THREE.Color('#70a2c7');
  const cZenith = new THREE.Color('#2b5d88');
  const cTmp = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    const ny = clamp(skyPos.getY(i) / 1420, 0, 1);
    if (ny < 0.32) cTmp.copy(cHorizon).lerp(cMid, ny / 0.32);
    else cTmp.copy(cMid).lerp(cZenith, (ny - 0.32) / 0.68);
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

  // Daylight 3-point atmospheric lighting rig
  const hemi = new THREE.HemisphereLight(env.hemiSky, env.hemiGround, 0.98);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(env.sunColor, env.sunIntensity);
  sun.position.set(140, 210, -90);
  sun.castShadow = !!qualityPreset?.shadows;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const sc = sun.shadow.camera;
  sc.left = -110; sc.right = 110; sc.top = 110; sc.bottom = -110; sc.near = 20; sc.far = 480;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);

  const fillLight = new THREE.DirectionalLight(0x91b8d8, 0.45);
  fillLight.position.set(-140, 75, 130);
  scene.add(fillLight);

  // Ocean: sunlit coastal water with animated waves & specular sheen
  const seaMaterial = new THREE.MeshStandardMaterial({
    color: env.sea,
    roughness: 0.24,
    metalness: 0.2,
    envMapIntensity: 0.35,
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

  // Shallow translucent coastal water halo around the island shoreline
  const shoal = new THREE.Mesh(
    new THREE.RingGeometry(144, 224, 48),
    new THREE.MeshStandardMaterial({
      color: 0x3b8b8e,
      roughness: 0.28,
      metalness: 0.12,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  shoal.rotation.x = -Math.PI / 2;
  shoal.position.y = -1.04;
  scene.add(shoal);

  // Distant coastal islands for horizon depth
  const distGeo = new THREE.ConeGeometry(1, 1, 7);
  const distMat = new THREE.MeshStandardMaterial({ color: 0x56695d, roughness: 0.95, metalness: 0, envMapIntensity: 0 });
  const distIslands = new THREE.InstancedMesh(distGeo, distMat, 8);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.35;
    const dist = 540 + (i % 3) * 120;
    const h = 36 + (i % 4) * 18;
    const r = 85 + (i % 3) * 35;
    dummy.position.set(Math.cos(a) * dist, -2 + h * 0.42, Math.sin(a) * dist);
    dummy.scale.set(r, h, r * 0.8);
    dummy.rotation.y = a;
    dummy.updateMatrix();
    distIslands.setMatrixAt(i, dummy.matrix);
  }
  distIslands.computeBoundingSphere();
  scene.add(distIslands);

  // Island terrain heightfield shared by mesh and collision query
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

  // Elevation & slope-aware natural vertex coloring
  const norms = terrainGeo.attributes.normal;
  const colors = [];
  const cWetSand = new THREE.Color(0x9a8967);
  const cBeach = new THREE.Color(0xc5b289);
  const cGrass = new THREE.Color(0x567040);
  const cScrub = new THREE.Color(0x465836);
  const cRock = new THREE.Color(0x63665c);
  const cWork = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const slope = 1 - clamp(norms.getY(i), 0, 1);

    if (y < 1.8) {
      cWork.copy(cWetSand).lerp(cBeach, clamp((y + 1.5) / 3.3, 0, 1));
    } else if (r > 152) {
      cWork.copy(cBeach).lerp(cGrass, smooth(154, 178, r));
    } else {
      cWork.copy(cGrass).lerp(cScrub, clamp((y - 14) / 26, 0, 0.85));
      if (slope > 0.18 || y > 32) {
        const rockMix = clamp(Math.max((slope - 0.18) * 2.8, (y - 32) / 18), 0, 0.88);
        cWork.lerp(cRock, rockMix);
      }
    }
    const micro = 0.94 + 0.06 * Math.sin(x * 0.14) * Math.cos(z * 0.12);
    cWork.multiplyScalar(micro);
    colors.push(cWork.r, cWork.g, cWork.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  // Crisp 512x512 multi-octave terrain texture with anisotropic filtering (no harsh salt-and-pepper aliasing)
  const texSize = 512;
  const texData = new Uint8Array(texSize * texSize * 4);
  let texSeed = 91371;
  const texRand = () => {
    texSeed = (texSeed * 1664525 + 1013904223) >>> 0;
    return texSeed / 4294967296;
  };
  for (let y = 0; y < texSize; y++) {
    for (let x = 0; x < texSize; x++) {
      const idx = (y * texSize + x) * 4;
      const u = (x / texSize) * Math.PI * 2;
      const v = (y / texSize) * Math.PI * 2;
      const patch = 0.91 + 0.06 * Math.sin(u * 3 + Math.cos(v * 2)) + 0.03 * Math.cos(v * 6 - u * 4);
      const strata = 0.97 + 0.03 * Math.sin(u * 14 + v * 10);
      const grain = 0.94 + texRand() * 0.1;
      const val = Math.min(255, Math.round(218 * patch * strata * grain));
      texData[idx] = val;
      texData[idx + 1] = val;
      texData[idx + 2] = Math.min(255, Math.round(val * 0.96));
      texData[idx + 3] = 255;
    }
  }
  const terrainTexture = new THREE.DataTexture(texData, texSize, texSize, THREE.RGBAFormat);
  terrainTexture.wrapS = terrainTexture.wrapT = THREE.RepeatWrapping;
  terrainTexture.repeat.set(20, 20);
  terrainTexture.magFilter = THREE.LinearFilter;
  terrainTexture.minFilter = THREE.LinearMipmapLinearFilter;
  terrainTexture.generateMipmaps = true;
  terrainTexture.anisotropy = aniso;
  terrainTexture.colorSpace = THREE.SRGBColorSpace;
  terrainTexture.needsUpdate = true;

  const terrainMaterial = new THREE.MeshStandardMaterial({
    map: terrainTexture,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0,
    flatShading: false,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMaterial);
  terrain.receiveShadow = true;
  terrain.castShadow = false; // Avoid costly self-shadow pass over 12k+ terrain tris
  scene.add(terrain);

  // Military base materials & structures (skip PMREM IBL on matte concrete/ground for GPU speed)
  const mat = (color, roughness = 0.88, metalness = 0.05) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0 });
  const concrete = mat(0x7c8077, 0.9, 0.04);
  const darkConcrete = mat(0x3a3f3c, 0.88, 0.06);
  const sand = mat(0xaf9f78, 0.92, 0.02);
  const olive = mat(0x4a563e, 0.85, 0.06);
  const roof = mat(0x525951, 0.72, 0.22);
  const hazard = mat(0xc79e3b, 0.72, 0.14);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x254854, roughness: 0.16, metalness: 0.24, clearcoat: 0.85 });

  const boxes = [];
  const addBox = (w, h, d, x, z, material, base = 14) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, base + h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    boxes.push({ x, z, hw: w / 2 + 2, hd: d / 2 + 2, top: base + h });
    return m;
  };

  // Main Runway with procedural markings + Taxiway + Helipad Apron
  const runwayTex = makeRunwayTexture(aniso);
  const runwayMat = new THREE.MeshStandardMaterial({
    map: runwayTex,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const runway = new THREE.Mesh(new THREE.BoxGeometry(28, 0.42, 174), runwayMat);
  runway.position.set(-42, 14.16, 8);
  runway.receiveShadow = true;
  scene.add(runway);

  const taxi = new THREE.Mesh(new THREE.BoxGeometry(14, 0.28, 78), concrete);
  taxi.position.set(-14, 14.13, 30);
  taxi.receiveShadow = true;
  scene.add(taxi);

  const helipadTex = makeHelipadTexture(aniso);
  const helipad = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.3, 16),
    new THREE.MeshStandardMaterial({ map: helipadTex, roughness: 0.86, metalness: 0.05, envMapIntensity: 0 }),
  );
  helipad.position.set(-14, 14.18, -22);
  helipad.receiveShadow = true;
  scene.add(helipad);

  // Improved Hangars with bay frame, interior shadow depth & roof ribs
  const addHangar = (x, z) => {
    addBox(25, 10, 30, x, z, concrete);
    const opening = new THREE.Mesh(new THREE.BoxGeometry(18.5, 7.6, 0.4), darkConcrete);
    opening.position.set(x, 17.8, z + 15.1);
    scene.add(opening);
    const r = new THREE.Mesh(new THREE.BoxGeometry(27.4, 1.3, 32.4), roof);
    r.position.set(x, 24.8, z);
    r.castShadow = true;
    r.receiveShadow = true;
    scene.add(r);
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 31.4, 10, 1, false, 0, Math.PI), roof);
    arch.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    arch.scale.set(0.32, 1, 1);
    arch.position.set(x, 25.3, z);
    arch.castShadow = true;
    scene.add(arch);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.42, 0.45), hazard);
    trim.position.set(x, 22.1, z + 15.25);
    scene.add(trim);
  };
  addHangar(20, 30);
  addHangar(20, -12);

  // Operations & Control Tower
  addBox(14, 7, 15, 48, 62, sand);
  addBox(9, 19, 9, 58, 20, concrete);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(12.6, 5.2, 12.6), glass);
  cab.position.set(58, 28.6, 20);
  cab.castShadow = true;
  scene.add(cab);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.9, 13.8), roof);
  cabRoof.position.set(58, 31.6, 20);
  scene.add(cabRoof);
  const towerMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 5.5, 6), roof);
  towerMast.position.set(58, 34.8, 20);
  scene.add(towerMast);
  const towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff6248 }));
  towerBeacon.position.set(58, 37.6, 20);
  scene.add(towerBeacon);

  addBox(18, 5, 12, -80, -60, olive);
  addBox(12, 4, 10, -104, -42, sand);

  // Radar installation (Mission landmark)
  const radarBase = new THREE.Mesh(new THREE.CylinderGeometry(5, 6.2, 2.2, 12), concrete);
  radarBase.position.set(0, 15.1, 40);
  radarBase.castShadow = true;
  scene.add(radarBase);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 8, 8), roof);
  mast.position.set(0, 20, 40);
  scene.add(mast);
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    mat(0xa0a496, 0.5, 0.35),
  );
  dish.position.set(0, 25, 40);
  dish.rotation.x = Math.PI;
  dish.castShadow = true;
  scene.add(dish);
  const dishRim = new THREE.Mesh(new THREE.TorusGeometry(4, 0.18, 5, 18), roof);
  dishRim.position.set(0, 25, 40);
  dishRim.rotation.x = Math.PI / 2;
  scene.add(dishRim);

  // Fuel tanks, perimeter revetments & supply crates
  for (const [x, z] of [[-5, 78], [8, 78], [72, 54], [-76, 18]]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 7, 10), mat(0x6b766c, 0.65, 0.28));
    tank.position.set(x, 17.5, z);
    tank.castShadow = true;
    scene.add(tank);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.35, 10), hazard);
    cap.position.set(x, 21.1, z);
    scene.add(cap);
  }
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 2), sand);
    b.position.set(75 + (i % 3) * 4.5, 15, -35 + Math.floor(i / 3) * 5);
    scene.add(b);
  }

  // Deterministic quality-scaled vegetation (trees with trunks + tinted foliage canopies, shrubs, rocks)
  let seed = 24681357;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const maxTrees = Math.max(36, Math.round(160 * vegFactor));
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.8, 5);
  trunkGeo.translate(0, 1.4, 0);
  const trunkMat = mat(0x4f3e2d, 0.95, 0);
  const treeGeo = new THREE.ConeGeometry(2.35, 7.2, 6);
  treeGeo.translate(0, 5.2, 0);
  const treeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, envMapIntensity: 0 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, maxTrees);
  const cTree = new THREE.Color();
  let count = 0;
  for (let i = 0; i < maxTrees * 2 && count < maxTrees; i++) {
    const a = rand() * Math.PI * 2;
    const r = 82 + rand() * 68;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if ((x > -118 && x < 76 && z > -94 && z < 94) || Math.hypot(x, z) > 152) continue;
    const y = terrainHeight(x, z);
    if (y < 5) continue;
    const s = 0.72 + rand() * 0.78;
    dummy.position.set(x, y, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(count, dummy.matrix);
    trees.setMatrixAt(count, dummy.matrix);
    cTree.setHSL(0.28 + (rand() - 0.5) * 0.05, 0.32 + rand() * 0.14, 0.22 + rand() * 0.1);
    trees.setColorAt(count, cTree);
    count++;
  }
  trunks.count = count;
  trees.count = count;
  trunks.castShadow = false;
  trees.castShadow = false;
  trees.receiveShadow = true;
  if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  trees.computeBoundingSphere();
  scene.add(trunks, trees);

  const maxShrubs = Math.max(48, Math.round(220 * vegFactor));
  const shrubGeo = new THREE.IcosahedronGeometry(1.25, 0);
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, envMapIntensity: 0 });
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, maxShrubs);
  let shrubCount = 0;
  for (let i = 0; i < maxShrubs * 2 && shrubCount < maxShrubs; i++) {
    const a = rand() * Math.PI * 2;
    const r = 88 + rand() * 58;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if ((x > -118 && x < 76 && z > -94 && z < 94) || Math.hypot(x, z) > 150) continue;
    const y = terrainHeight(x, z);
    if (y < 4) continue;
    const scale = 0.45 + rand() * 0.6;
    dummy.position.set(x, y + 0.4, z);
    dummy.scale.set(scale * 1.25, scale * 0.65, scale);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.updateMatrix();
    shrubs.setMatrixAt(shrubCount, dummy.matrix);
    cTree.setHSL(0.26 + (rand() - 0.5) * 0.06, 0.28 + rand() * 0.12, 0.26 + rand() * 0.1);
    shrubs.setColorAt(shrubCount, cTree);
    shrubCount++;
  }
  shrubs.count = shrubCount;
  shrubs.castShadow = false;
  shrubs.receiveShadow = true;
  if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
  shrubs.computeBoundingSphere();
  scene.add(shrubs);

  // Coastal and ridge rock outcrops
  const rockMat = mat(0x5e6055, 0.95, 0.04);
  for (const [x, z, s] of [[-132, 100, 1], [122, -92, 1.2], [110, 108, 0.9], [-120, -110, 0.85], [168, 22, 0.7], [-168, -28, 0.75]]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(14 * s, 0), rockMat);
    rock.position.set(x, terrainHeight(x, z) + 5.5 * s, z);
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
      new THREE.PointsMaterial({ color: 0xe8dec2, size: 1.4, transparent: true, opacity: 0.28, depthWrite: false }),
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
    if (terrainTexture.anisotropy !== a) {
      terrainTexture.anisotropy = a;
      terrainTexture.needsUpdate = true;
    }
    if (runwayTex.anisotropy !== a) {
      runwayTex.anisotropy = a;
      runwayTex.needsUpdate = true;
    }
    if (helipadTex.anisotropy !== a) {
      helipadTex.anisotropy = a;
      helipadTex.needsUpdate = true;
    }
    if (scene.fog) {
      scene.fog.near = preset.far * 0.28;
      scene.fog.far = preset.far * 0.94;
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

  return { sun, heightAt, update, setQuality, sea, terrain, trees, shrubs };
}
