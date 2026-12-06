import * as THREE from 'three';
import { createPlaceholderHeli } from '../entities/heli.js';

const HELI_POS = new THREE.Vector3(2.4, 1.65, 1.8);
const HELI_YAW = -0.54;

export const HANGAR_CAMERA_PRESETS = {
  home: {
    pos: new THREE.Vector3(-9.8, 5.1, 13.4),
    look: new THREE.Vector3(-1.3, 1.85, 1.1),
    fov: 46,
    label: '3/4 HERO',
  },
  hangar: {
    pos: new THREE.Vector3(-8.4, 4.3, 11.8),
    look: new THREE.Vector3(1.5, 1.65, 1.4),
    fov: 44,
    label: 'HANGAR',
  },
  cockpit: {
    pos: new THREE.Vector3(4.8, 2.95, 9.4),
    look: new THREE.Vector3(2.1, 1.75, 2.8),
    fov: 40,
    label: 'COCKPIT & NOSE',
  },
  ordnance: {
    pos: new THREE.Vector3(-4.6, 2.25, 6.2),
    look: new THREE.Vector3(2.0, 1.35, 1.5),
    fov: 42,
    label: 'ORDNANCE',
  },
  rotor: {
    pos: new THREE.Vector3(10.4, 7.2, -6.8),
    look: new THREE.Vector3(1.9, 2.15, 0.2),
    fov: 45,
    label: 'ROTOR & TAIL',
  },
};

const INSPECT_ORDER = ['home', 'cockpit', 'ordnance', 'rotor'];

function makeDeckTexture(maxAnisotropy) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Non-slip dark gunmetal deck asphalt
  ctx.fillStyle = '#2b312f';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle steel deck plating grid
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Fine deterministic grain
  let seed = 42197;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 3600; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    const v = 35 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgba(${v},${v + 2},${v},0.35)`;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Port & starboard deck safety foul lines (gold-amber & white)
  ctx.fillStyle = '#c8a64b';
  ctx.fillRect(28, 0, 6, 512);
  ctx.fillRect(466, 0, 6, 512);

  ctx.fillStyle = 'rgba(232,230,214,0.65)';
  ctx.fillRect(42, 0, 3, 512);

  // Dashed runway center strip
  ctx.fillStyle = 'rgba(236,232,212,0.82)';
  for (let y = 16; y < 512; y += 44) {
    ctx.fillRect(204, y, 7, 24);
  }

  // Deck number "07" toward bow
  ctx.save();
  ctx.fillStyle = 'rgba(232,228,208,0.78)';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('07', 208, 108);
  ctx.restore();

  // Helipad landing circle & "H" under hero spot
  const hx = 286;
  const hy = 342;
  ctx.save();
  ctx.strokeStyle = '#d4b556';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(hx, hy, 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(235,232,216,0.78)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(hx, hy, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Tactical "H"
  ctx.fillStyle = 'rgba(235,232,216,0.85)';
  ctx.fillRect(hx - 18, hy - 22, 7, 44);
  ctx.fillRect(hx + 11, hy - 22, 7, 44);
  ctx.fillRect(hx - 18, hy - 4, 36, 8);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

function makeContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6,8,7,0.72)');
  grad.addColorStop(0.55, 'rgba(6,8,7,0.34)');
  grad.addColorStop(1, 'rgba(6,8,7,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHangarScene(renderer, camera, envMap, onInspectHeli = null) {
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color('#7f7c62');
  scene.background = fogColor;
  scene.fog = new THREE.Fog(fogColor, 165, 760);
  if (envMap) scene.environment = envMap;

  const disposables = [];
  const trackGeo = (g) => { disposables.push(g); return g; };
  const trackMat = (m) => { disposables.push(m); return m; };
  const trackTex = (t) => { disposables.push(t); return t; };

  // Atmospheric gradient sky dome (1 draw call)
  const skyGeo = trackGeo(new THREE.SphereGeometry(820, 16, 10));
  const skyPos = skyGeo.attributes.position;
  const skyColors = new Float32Array(skyPos.count * 3);
  const cHorizon = new THREE.Color('#958c69');
  const cMid = new THREE.Color('#5b675c');
  const cZenith = new THREE.Color('#23323b');
  const cTmp = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    const ny = THREE.MathUtils.clamp(skyPos.getY(i) / 820, 0, 1);
    if (ny < 0.35) cTmp.copy(cHorizon).lerp(cMid, ny / 0.35);
    else cTmp.copy(cMid).lerp(cZenith, (ny - 0.35) / 0.65);
    skyColors[i * 3] = cTmp.r;
    skyColors[i * 3 + 1] = cTmp.g;
    skyColors[i * 3 + 2] = cTmp.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
  const skyMat = trackMat(new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  }));
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Lighting rig (1 shadow-casting directional sun + hemisphere + cool rim)
  const hemi = new THREE.HemisphereLight(0xa4b7c2, 0x3b3e33, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe0ad, 2.35);
  sun.position.set(-28, 36, 24);
  sun.target.position.copy(HELI_POS);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);

  const rim = new THREE.DirectionalLight(0x88b0c4, 0.65);
  rim.position.set(22, 14, -26);
  scene.add(rim);

  // Ocean surface with lightweight wave shader
  const seaMaterial = trackMat(new THREE.MeshStandardMaterial({
    color: 0x263934,
    roughness: 0.27,
    metalness: 0.18,
    envMapIntensity: 0.45,
  }));
  seaMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uSkyStrikeTime = { value: 0 };
    shader.vertexShader = 'uniform float uSkyStrikeTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
transformed.y += sin(position.x * 0.025 + uSkyStrikeTime * 0.75) * 0.28 + cos(position.y * 0.03 + uSkyStrikeTime * 0.55) * 0.18;`,
    );
    seaMaterial.userData.shader = shader;
  };
  const sea = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2400, 2400, 24, 24)), seaMaterial);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -5.4;
  sea.receiveShadow = false;
  scene.add(sea);

  // Distant coastal mountains framing the horizon
  const ridgeGeo = trackGeo(new THREE.ConeGeometry(1, 1, 6));
  const ridgeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x454e43, roughness: 0.96, metalness: 0.02 }));
  const ridgeInst = new THREE.InstancedMesh(ridgeGeo, ridgeMat, 18);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.15;
    const dist = 360 + (i % 3) * 55;
    const h = 34 + ((i * 19) % 42);
    const w = 75 + ((i * 29) % 55);
    dummy.position.set(Math.cos(a) * dist, -6 + h * 0.45, Math.sin(a) * dist);
    dummy.scale.set(w, h, w * 0.72);
    dummy.rotation.y = a + 0.6;
    dummy.updateMatrix();
    ridgeInst.setMatrixAt(i, dummy.matrix);
  }
  ridgeInst.computeBoundingSphere();
  scene.add(ridgeInst);

  // Aircraft Carrier Platform ("CVN-07")
  const carrier = new THREE.Group();
  scene.add(carrier);

  const hullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x262d2c, roughness: 0.82, metalness: 0.25 }));
  const superMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x39403b, roughness: 0.76, metalness: 0.22 }));
  const darkMetal = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e2321, roughness: 0.7, metalness: 0.35 }));
  const goldAccent = trackMat(new THREE.MeshStandardMaterial({ color: 0xc29f46, roughness: 0.55, metalness: 0.3 }));
  const bridgeGlass = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0x1a333c,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 0.8,
  }));
  const bayLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf0c96e }));
  const beaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff5a42 }));

  const addPart = (geo, mat, pos, rot = null, cast = true, receive = true, parent = carrier) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  };

  // Main hull body & tapered bow
  addPart(trackGeo(new THREE.BoxGeometry(32, 6.2, 108)), hullMat, [0, -3.15, -24], null, false, true);
  addPart(trackGeo(new THREE.BoxGeometry(22, 5.4, 24)), hullMat, [-2.5, -3.55, -86], [0, 0.08, 0], false, false);
  // Waterline red-oxide boot-topping stripe
  const bootMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d2822, roughness: 0.85, metalness: 0.1 }));
  addPart(trackGeo(new THREE.BoxGeometry(32.4, 1.1, 108.4)), bootMat, [0, -5.0, -24], null, false, false);

  // Flight deck top with procedural markings texture
  const deckTex = trackTex(makeDeckTexture(renderer.capabilities.getMaxAnisotropy()));
  const deckMat = trackMat(new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.88,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  addPart(trackGeo(new THREE.BoxGeometry(36, 0.5, 114)), deckMat, [0, -0.25, -24], null, false, true);

  // Port & stern deck edge catwalks + safety stanchions (single instanced mesh)
  addPart(trackGeo(new THREE.BoxGeometry(1.4, 0.6, 112)), darkMetal, [-18.5, -0.35, -24], null, false, true);
  addPart(trackGeo(new THREE.BoxGeometry(36, 0.6, 1.4)), darkMetal, [0, -0.35, 33.4], null, false, true);
  const postGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.1, 0.14));
  const postInst = new THREE.InstancedMesh(postGeo, darkMetal, 28);
  for (let i = 0; i < 28; i++) {
    dummy.position.set(-18.6, 0.55, 28 - i * 4);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
  }
  postInst.computeBoundingSphere();
  carrier.add(postInst);

  // Carrier Island & Hangar Structure (starboard side: x = +13.5, z = -20..-2)
  addPart(trackGeo(new THREE.BoxGeometry(9.5, 7.2, 28)), superMat, [14.2, 3.6, -15]);
  // Hangar bay blast doors & recessed deck opening facing flight deck
  addPart(trackGeo(new THREE.BoxGeometry(0.6, 5.0, 14)), darkMetal, [9.4, 2.5, -10]);
  addPart(trackGeo(new THREE.BoxGeometry(0.3, 0.35, 13.5)), bayLightMat, [9.35, 5.2, -10], null, false, false);
  // Upper bridge tier + tinted bridge windows
  addPart(trackGeo(new THREE.BoxGeometry(8.2, 3.8, 16)), superMat, [14.6, 9.1, -18]);
  addPart(trackGeo(new THREE.BoxGeometry(8.45, 1.45, 13.2)), bridgeGlass, [14.6, 9.6, -18], null, false, false);
  addPart(trackGeo(new THREE.BoxGeometry(9.2, 0.7, 17.2)), darkMetal, [14.6, 11.3, -18]);

  // Mast, rotating search radar, and obstruction beacon
  addPart(trackGeo(new THREE.CylinderGeometry(0.45, 0.85, 8.5, 8)), darkMetal, [15.0, 15.7, -20]);
  const radarGroup = new THREE.Group();
  radarGroup.position.set(15.0, 20.1, -20);
  carrier.add(radarGroup);
  addPart(trackGeo(new THREE.BoxGeometry(4.4, 0.65, 0.35)), goldAccent, [0, 0, 0], null, false, false, radarGroup);
  addPart(trackGeo(new THREE.SphereGeometry(0.22, 6, 5)), beaconMat, [15.0, 20.7, -20], null, false, false);

  // Deck floodlight towers along starboard perimeter
  for (const lz of [8, -32]) {
    addPart(trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 6.2, 6)), darkMetal, [16.4, 3.1, lz]);
    addPart(trackGeo(new THREE.BoxGeometry(1.1, 0.5, 0.7)), bayLightMat, [16.0, 6.2, lz], [0, 0, 0.25], false, false);
  }

  // Deck ordnance / tow cart parked to port-aft of carrier island
  addPart(trackGeo(new THREE.BoxGeometry(2.1, 1.05, 3.4)), goldAccent, [10.4, 0.55, 2.2]);
  addPart(trackGeo(new THREE.BoxGeometry(1.6, 0.7, 1.8)), darkMetal, [10.4, 0.9, 0.8]);

  // Wheel chocks flanking hero helicopter landing gear
  addPart(trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.28)), goldAccent, [HELI_POS.x + 1.15, 0.08, HELI_POS.z + 0.65], [0, HELI_YAW, 0], false, false);
  addPart(trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.28)), goldAccent, [HELI_POS.x - 1.15, 0.08, HELI_POS.z + 0.2], [0, HELI_YAW, 0], false, false);

  // Distant parked support helicopter silhouette on forward bow (shown on MEDIUM/HIGH)
  const escortHeli = new THREE.Group();
  escortHeli.position.set(-7.5, 1.2, -52);
  escortHeli.rotation.y = 0.42;
  addPart(trackGeo(new THREE.BoxGeometry(1.6, 1.4, 4.4)), superMat, [0, 0, 0], null, false, false, escortHeli);
  addPart(trackGeo(new THREE.BoxGeometry(0.5, 0.6, 5.5)), superMat, [0, 0.3, -4.5], null, false, false, escortHeli);
  addPart(trackGeo(new THREE.BoxGeometry(8.5, 0.08, 0.25)), darkMetal, [0, 1.1, 0], [0, 0.4, 0], false, false, escortHeli);
  addPart(trackGeo(new THREE.BoxGeometry(0.25, 0.08, 8.5)), darkMetal, [0, 1.1, 0], [0, 0.4, 0], false, false, escortHeli);
  carrier.add(escortHeli);

  // Hero helicopter (reuses existing SkyStrike Viper procedural model)
  const heli = createPlaceholderHeli();
  heli.group.position.copy(HELI_POS);
  heli.group.rotation.order = 'YXZ';
  heli.group.rotation.y = HELI_YAW;
  scene.add(heli.group);

  // Soft contact shadow directly under hero helicopter
  const shadowTex = trackTex(makeContactShadowTexture());
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(11.5, 14.5)),
    trackMat(new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.rotation.z = HELI_YAW;
  contactShadow.position.set(HELI_POS.x, 0.03, HELI_POS.z - 0.5);
  scene.add(contactShadow);

  // Camera state (zero allocations during update)
  let currentPreset = 'home';
  const camPos = HANGAR_CAMERA_PRESETS.home.pos.clone();
  const camLook = HANGAR_CAMERA_PRESETS.home.look.clone();
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const offsetVec = new THREE.Vector3();
  let currentFov = HANGAR_CAMERA_PRESETS.home.fov;
  let orbitYaw = 0;
  let orbitPitch = 0;
  let targetOrbitYaw = 0;
  let targetOrbitPitch = 0;
  let inspectPulse = 0;

  // Interactive tap raycasting & drag-orbit on the canvas
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const canvas = renderer.domElement;
  let dragging = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let totalDrag = 0;

  const setPreset = (name) => {
    if (!HANGAR_CAMERA_PRESETS[name]) return;
    currentPreset = name;
    targetOrbitYaw = 0;
    targetOrbitPitch = 0;
  };

  const snapPreset = (name = currentPreset) => {
    const p = HANGAR_CAMERA_PRESETS[name] || HANGAR_CAMERA_PRESETS.home;
    currentPreset = name;
    camPos.copy(p.pos);
    camLook.copy(p.look);
    currentFov = p.fov;
    orbitYaw = 0;
    orbitPitch = 0;
    targetOrbitYaw = 0;
    targetOrbitPitch = 0;
    camera.position.copy(camPos);
    camera.fov = currentFov;
    camera.up.set(0, 1, 0);
    camera.lookAt(camLook);
    camera.updateProjectionMatrix();
  };

  const onPointerDown = (e) => {
    if (e.target !== canvas) return;
    dragging = true;
    pointerId = e.pointerId;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    totalDrag = 0;
  };

  const onPointerMove = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    totalDrag += Math.hypot(dx, dy);
    targetOrbitYaw = THREE.MathUtils.clamp(targetOrbitYaw - dx * 0.0048, -0.95, 0.95);
    targetOrbitPitch = THREE.MathUtils.clamp(targetOrbitPitch + dy * 0.0032, -0.22, 0.42);
  };

  const onPointerUp = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    if (totalDrag < 8 && Math.hypot(e.clientX - startX, e.clientY - startY) < 8) {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(heli.group, true);
      if (hits.length > 0) {
        const idx = INSPECT_ORDER.indexOf(currentPreset);
        const nextPreset = INSPECT_ORDER[(idx + 1) % INSPECT_ORDER.length];
        setPreset(nextPreset);
        inspectPulse = 1;
        onInspectHeli?.(nextPreset);
      }
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  snapPreset('home');

  return {
    scene,
    get preset() { return currentPreset; },
    setPreset,
    snapPreset,
    applyQuality(qualityName, preset) {
      camera.far = Math.max(880, preset.far);
      camera.updateProjectionMatrix();
      sun.castShadow = !!preset.shadows;
      if (sun.shadow) {
        const sz = qualityName === 'HIGH' ? 1280 : (qualityName === 'MEDIUM' ? 768 : 512);
        sun.shadow.mapSize.set(sz, sz);
        sun.shadow.needsUpdate = true;
      }
      escortHeli.visible = qualityName !== 'LOW';
      scene.traverse((o) => {
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => (m.needsUpdate = true));
        }
      });
    },
    update(dt, elapsed) {
      // Smooth rotor idle animation & subtle turbine settle
      heli.update(dt, 0.22);
      if (inspectPulse > 0) inspectPulse = Math.max(0, inspectPulse - dt * 2.2);
      heli.group.position.y = HELI_POS.y + Math.sin(elapsed * 2.4) * 0.014 + Math.sin(inspectPulse * Math.PI) * 0.08;
      heli.group.rotation.z = Math.sin(elapsed * 1.1) * 0.006;
      heli.group.rotation.x = Math.cos(elapsed * 0.9) * 0.005;

      // Carrier search radar rotation & ocean waves
      radarGroup.rotation.y += dt * 0.75;
      beaconMat.color.setHex(Math.sin(elapsed * 3.6) > 0.2 ? 0xff6b4a : 0x5c1f16);
      const shader = seaMaterial.userData.shader;
      if (shader) shader.uniforms.uSkyStrikeTime.value = elapsed;

      // Exponentially damped camera movement with gentle idle cinematic breathing
      const p = HANGAR_CAMERA_PRESETS[currentPreset] || HANGAR_CAMERA_PRESETS.home;
      const damp = 1 - Math.exp(-4.6 * dt);
      orbitYaw = THREE.MathUtils.lerp(orbitYaw, targetOrbitYaw, damp);
      orbitPitch = THREE.MathUtils.lerp(orbitPitch, targetOrbitPitch, damp);

      const swayYaw = Math.sin(elapsed * 0.34) * 0.045;
      const swayY = Math.cos(elapsed * 0.48) * 0.12;

      desiredLook.copy(p.look);
      offsetVec.subVectors(p.pos, p.look);
      const radius = offsetVec.length();
      const baseYaw = Math.atan2(offsetVec.x, offsetVec.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(offsetVec.y / Math.max(0.01, radius), -0.95, 0.95));

      const finalYaw = baseYaw + orbitYaw + swayYaw;
      const finalPitch = THREE.MathUtils.clamp(basePitch + orbitPitch, 0.06, 0.92);

      desiredPos.set(
        desiredLook.x + Math.sin(finalYaw) * Math.cos(finalPitch) * radius,
        Math.max(1.2, desiredLook.y + Math.sin(finalPitch) * radius + swayY),
        desiredLook.z + Math.cos(finalYaw) * Math.cos(finalPitch) * radius,
      );

      camPos.lerp(desiredPos, damp);
      camLook.lerp(desiredLook, damp);
      currentFov = THREE.MathUtils.lerp(currentFov, p.fov, damp);

      camera.position.copy(camPos);
      camera.up.set(0, 1, 0);
      camera.lookAt(camLook);
      if (Math.abs(camera.fov - currentFov) > 0.03) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }
    },
    dispose() {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose?.();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => m.dispose?.());
        }
      });
      for (const d of disposables) d.dispose?.();
    },
  };
}
