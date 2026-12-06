import * as THREE from 'three';

// Phase 22: Upgraded procedural Viper attack-helicopter model.
// Forward is +Z. Lightweight shared geometries for 2GB/4GB Android devices.
export function createPlaceholderHeli() {
  const root = new THREE.Group();
  root.name = 'Skystrike_Viper_Attack_Helicopter';

  const paint = new THREE.MeshStandardMaterial({ color: 0x6e8058, roughness: 0.58, metalness: 0.18, envMapIntensity: 0.72 });
  const paintTrim = new THREE.MeshStandardMaterial({ color: 0x455040, roughness: 0.54, metalness: 0.26, envMapIntensity: 0.68 });
  const paintDark = new THREE.MeshStandardMaterial({ color: 0x2b332c, roughness: 0.68, metalness: 0.28, envMapIntensity: 0.55 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x1e2520, roughness: 0.56, metalness: 0.36, envMapIntensity: 0.65 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x235970,
    roughness: 0.1,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.45,
    transparent: true,
    opacity: 0.85,
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x181b18, roughness: 0.94, metalness: 0.04, envMapIntensity: 0.2 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xa1aba1, roughness: 0.32, metalness: 0.84, envMapIntensity: 1.0 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x232924, roughness: 0.52, metalness: 0.34, envMapIntensity: 0.6, side: THREE.DoubleSide });
  const warning = new THREE.MeshStandardMaterial({ color: 0xe6b438, roughness: 0.52, metalness: 0.18, envMapIntensity: 0.6 });
  const warhead = new THREE.MeshStandardMaterial({ color: 0xc24c2b, roughness: 0.56, metalness: 0.22, envMapIntensity: 0.55 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xd0d8cf, roughness: 0.42, metalness: 0.15, envMapIntensity: 0.5 });

  const sphereGeo = new THREE.SphereGeometry(1, 12, 8);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);

  const addMesh = (geo, mat, parent = root, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(...rot);
    m.castShadow = true;
    m.receiveShadow = false;
    parent.add(m);
    return m;
  };
  const ellipsoid = (mat, pos, scale, rot) => addMesh(sphereGeo, mat, root, pos, scale, rot);
  const beam = (mat, a, b, radiusA, radiusB = radiusA, segments = 8, parent = root) => {
    const vA = new THREE.Vector3(...a);
    const vB = new THREE.Vector3(...b);
    const dir = new THREE.Vector3().subVectors(vB, vA);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusB, radiusA, dir.length(), segments), mat);
    mesh.position.copy(vA).add(vB).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Armoured fuselage, dorsal engine spine & tapered nose
  ellipsoid(paint, [0, 0, -0.35], [1.06, 1.04, 2.38]);
  ellipsoid(paintTrim, [0, 0.56, -0.65], [0.74, 0.44, 1.65]);
  ellipsoid(paint, [0, -0.12, 1.45], [0.82, 0.72, 1.56], [-0.12, 0, 0]);
  ellipsoid(paintDark, [0, -0.35, 2.42], [0.66, 0.48, 0.68]);

  // Cockpit interior pilot silhouettes, helmets & high-clarity glazing
  addMesh(boxGeo, edge, root, [0, 0.38, 1.08], [0.46, 0.38, 0.46]);
  addMesh(boxGeo, edge, root, [0, 0.31, 1.66], [0.4, 0.34, 0.42]);
  ellipsoid(helmetMat, [0, 0.68, 1.1], [0.16, 0.17, 0.18]);
  ellipsoid(helmetMat, [0, 0.58, 1.66], [0.15, 0.16, 0.17]);
  ellipsoid(glass, [0, 0.58, 1.42], [0.79, 0.52, 1.02], [-0.13, 0, 0]);
  const frame = new THREE.MeshStandardMaterial({ color: 0x2a332d, roughness: 0.5, metalness: 0.34, envMapIntensity: 0.6 });
  beam(frame, [0, 1.03, 0.62], [0, 0.92, 2.16], 0.046, 0.036, 6);
  beam(frame, [-0.73, 0.58, 1.42], [0.73, 0.58, 1.42], 0.036, 0.036, 6);
  beam(frame, [-0.62, 0.52, 0.96], [0.62, 0.52, 0.96], 0.03, 0.03, 6);

  // Side cockpit glazing, intake shrouds, exhaust nozzles & armour sponsons
  for (const s of [-1, 1]) {
    ellipsoid(glass, [s * 0.91, 0.28, -0.05], [0.11, 0.43, 0.78], [0, 0, s * -0.08]);
    addMesh(boxGeo, paintDark, root, [s * 1.015, -0.12, -0.62], [0.06, 0.95, 1.25]);
    addMesh(boxGeo, paintTrim, root, [s * 1.03, 0.24, -0.15], [0.12, 0.24, 0.85]);
    addMesh(boxGeo, edge, root, [s * 1.052, -0.1, -0.62], [0.025, 0.045, 0.14]);
    // Turbine intake & exhausts
    ellipsoid(edge, [s * 0.68, 0.68, -1.12], [0.27, 0.23, 0.64], [0.1, 0, s * 0.16]);
    ellipsoid(metal, [s * 0.72, 0.72, -1.48], [0.18, 0.15, 0.14]);
    ellipsoid(rubber, [s * 0.72, 0.72, -1.56], [0.12, 0.1, 0.06]);
    addMesh(boxGeo, paintDark, root, [s * 0.98, -0.28, -1.05], [0.12, 0.58, 0.7]);
  }

  // Tail boom, dorsal fin & horizontal tailplane
  beam(paint, [0, 0.18, -1.75], [0, 0.52, -7.25], 0.63, 0.16, 12);
  addMesh(boxGeo, paintTrim, root, [0, 0.56, -4.4], [0.18, 0.22, 3.6]);
  addMesh(boxGeo, paintDark, root, [0, 0.94, -7.05], [0.22, 1.38, 0.74], [-0.14, 0, 0]);
  addMesh(boxGeo, warning, root, [0, 1.56, -7.12], [0.23, 0.12, 0.68], [-0.14, 0, 0]);
  addMesh(boxGeo, paint, root, [0, 0.48, -6.35], [3.05, 0.12, 0.58]);
  addMesh(boxGeo, edge, root, [0, 0.48, -6.35], [1.2, 0.15, 0.64]);

  // Stub wings, pylons, multi-tube rocket pods & finned guided missiles
  for (const s of [-1, 1]) {
    addMesh(boxGeo, paintDark, root, [s * 1.55, -0.28, -0.2], [2.25, 0.2, 0.72], [0, 0, s * -0.035]);
    addMesh(boxGeo, paintTrim, root, [s * 2.38, -0.28, -0.2], [0.32, 0.25, 0.88]);
    addMesh(boxGeo, warning, root, [s * 2.54, -0.28, -0.2], [0.06, 0.26, 0.86]);
    for (const z of [-0.42, 0.22]) {
      addMesh(boxGeo, edge, root, [s * 1.72, -0.62, z], [0.18, 0.55, 0.2]);
    }
    // Rocket pod with metallic front launcher collar
    addMesh(cylGeo, paintDark, root, [s * 1.85, -0.96, -0.43], [0.29, 1.48, 0.29], [Math.PI / 2, 0, 0]);
    addMesh(cylGeo, metal, root, [s * 1.85, -0.96, 0.31], [0.27, 0.09, 0.27], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 2; i++) {
      const mz = 0.02 + i * 0.58;
      addMesh(cylGeo, metal, root, [s * 2.45, -0.82, mz], [0.12, 0.9, 0.12], [Math.PI / 2, 0, 0]);
      addMesh(cylGeo, warhead, root, [s * 2.45, -0.82, mz + 0.38], [0.125, 0.18, 0.125], [Math.PI / 2, 0, 0]);
      addMesh(cylGeo, paintDark, root, [s * 2.45, -0.82, mz + 0.52], [0.15, 0.16, 0.15], [Math.PI / 2, 0, 0]);
      addMesh(boxGeo, edge, root, [s * 2.45, -0.82, mz - 0.3], [0.34, 0.04, 0.18]);
    }
  }

  // Landing gear: struts, shock collars & wheels
  for (const s of [-1, 1]) {
    beam(metal, [s * 0.72, -0.55, 0.65], [s * 1.05, -1.42, 0.55], 0.075, 0.055, 7);
    beam(metal, [s * 0.72, -0.55, -1.15], [s * 1.02, -1.38, -1.35], 0.075, 0.055, 7);
    addMesh(cylGeo, rubber, root, [s * 1.05, -1.47, 0.55], [0.18, 0.18, 0.22], [0, 0, Math.PI / 2]);
    addMesh(cylGeo, metal, root, [s * 1.05, -1.47, 0.55], [0.09, 0.2, 0.09], [0, 0, Math.PI / 2]);
    addMesh(cylGeo, rubber, root, [s * 1.02, -1.43, -1.35], [0.18, 0.18, 0.22], [0, 0, Math.PI / 2]);
    addMesh(cylGeo, metal, root, [s * 1.02, -1.43, -1.35], [0.09, 0.2, 0.09], [0, 0, Math.PI / 2]);
  }
  beam(metal, [0, -0.7, 2.25], [0, -1.38, 2.55], 0.06, 0.05, 7);
  addMesh(cylGeo, rubber, root, [0, -1.43, 2.58], [0.16, 0.16, 0.2], [0, 0, Math.PI / 2]);

  // Procedural jagged muzzle-flash flame & radial starburst textures (zero external assets)
  const makeFlameTexture = () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 64);

    // Outer irregular orange-yellow flame silhouette fading cleanly to black/transparent
    const outerGrad = ctx.createLinearGradient(0, 32, 124, 32);
    outerGrad.addColorStop(0.0, 'rgba(255, 248, 200, 0.98)');
    outerGrad.addColorStop(0.22, 'rgba(255, 205, 72, 0.95)');
    outerGrad.addColorStop(0.55, 'rgba(255, 122, 24, 0.72)');
    outerGrad.addColorStop(0.85, 'rgba(235, 68, 8, 0.28)');
    outerGrad.addColorStop(1.0, 'rgba(180, 35, 0, 0)');
    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(24, 10);
    ctx.lineTo(44, 20);
    ctx.lineTo(74, 8);
    ctx.lineTo(94, 22);
    ctx.lineTo(126, 31);
    ctx.lineTo(96, 40);
    ctx.lineTo(72, 54);
    ctx.lineTo(42, 43);
    ctx.lineTo(22, 53);
    ctx.lineTo(0, 38);
    ctx.closePath();
    ctx.fill();

    // Inner white-yellow incandescent core & supersonic shock-diamond tongue
    const coreGrad = ctx.createLinearGradient(0, 32, 82, 32);
    coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
    coreGrad.addColorStop(0.38, 'rgba(255, 246, 175, 0.95)');
    coreGrad.addColorStop(0.78, 'rgba(255, 195, 75, 0.45)');
    coreGrad.addColorStop(1.0, 'rgba(255, 140, 30, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.moveTo(0, 28);
    ctx.lineTo(18, 21);
    ctx.lineTo(46, 26);
    ctx.lineTo(84, 32);
    ctx.lineTo(46, 38);
    ctx.lineTo(18, 43);
    ctx.lineTo(0, 36);
    ctx.closePath();
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const makeStarburstTexture = () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    const cx = 64;
    const cy = 64;

    const radGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 60);
    radGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
    radGrad.addColorStop(0.22, 'rgba(255, 240, 155, 0.92)');
    radGrad.addColorStop(0.5, 'rgba(255, 156, 40, 0.62)');
    radGrad.addColorStop(0.82, 'rgba(240, 78, 10, 0.18)');
    radGrad.addColorStop(1.0, 'rgba(180, 30, 0, 0)');
    ctx.fillStyle = radGrad;

    // 7 irregular sharp muzzle-brake gas spikes
    const spikes = [
      [0.0, 58], [0.82, 46], [1.62, 54], [2.48, 42],
      [3.35, 56], [4.25, 44], [5.18, 52],
    ];
    ctx.beginPath();
    for (let i = 0; i < spikes.length; i++) {
      const [a, len] = spikes[i];
      const nextA = (spikes[(i + 1) % spikes.length][0] + (i === spikes.length - 1 ? Math.PI * 2 : 0));
      const midA = (a + nextA) * 0.5;
      const sx = cx + Math.cos(a) * len;
      const sy = cy + Math.sin(a) * len;
      const vx = cx + Math.cos(midA) * 14;
      const vy = cy + Math.sin(midA) * 14;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
      ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();

    // Hot center glow
    const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, 22);
    core.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
    core.addColorStop(0.55, 'rgba(255, 245, 180, 0.85)');
    core.addColorStop(1.0, 'rgba(255, 180, 60, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // Nose FLIR turret + articulated recoiling 20mm cannon barrel
  ellipsoid(edge, [0, -0.65, 2.12], [0.35, 0.31, 0.35]);
  ellipsoid(glass, [0, -0.68, 2.39], [0.19, 0.18, 0.19]);
  const cannonTurret = new THREE.Group();
  cannonTurret.position.set(0, -0.72, 2.5);
  root.add(cannonTurret);
  const cannonGroup = new THREE.Group();
  cannonTurret.add(cannonGroup);
  beam(metal, [0, 0, 0], [0, 0, 0.88], 0.075, 0.055, 8, cannonGroup);
  addMesh(cylGeo, edge, cannonGroup, [0, 0, 0.86], [0.078, 0.14, 0.078], [Math.PI / 2, 0, 0]);
  ellipsoid(warning, [0.18, 0.93, -0.82], [0.045, 0.045, 0.045]);

  // Layered directional muzzle flash attached at exact barrel tip (hidden unless firing)
  const flameTex = makeFlameTexture();
  const starTex = makeStarburstTexture();
  const flameMat = new THREE.MeshBasicMaterial({
    map: flameTex,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    map: flameTex,
    color: 0xfff8d6,
    transparent: true,
    opacity: 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const starMat = new THREE.MeshBasicMaterial({
    map: starTex,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  // Plane oriented so u=0 sits at barrel tip (z=0) and flame shoots forward along +Z
  const flamePlaneGeo = new THREE.PlaneGeometry(1.75, 0.72);
  flamePlaneGeo.rotateY(-Math.PI / 2);
  flamePlaneGeo.translate(0, 0, 0.86);

  const corePlaneGeo = new THREE.PlaneGeometry(0.92, 0.34);
  corePlaneGeo.rotateY(-Math.PI / 2);
  corePlaneGeo.translate(0, 0, 0.44);

  const starPlaneGeo = new THREE.PlaneGeometry(0.95, 0.95);

  const cannonFlash = new THREE.Group();
  cannonFlash.position.set(0, 0, 0.94);
  cannonFlash.visible = false;

  const flamePlanes = [];
  for (const rz of [0, 1.05, 2.12]) {
    const fp = new THREE.Mesh(flamePlaneGeo, flameMat);
    fp.rotation.z = rz;
    cannonFlash.add(fp);
    flamePlanes.push(fp);
  }
  for (const rz of [0.35, 1.92]) {
    const cp = new THREE.Mesh(corePlaneGeo, coreMat);
    cp.rotation.z = rz;
    cannonFlash.add(cp);
  }
  const starA = new THREE.Mesh(starPlaneGeo, starMat);
  starA.position.z = 0.08;
  const starB = new THREE.Mesh(starPlaneGeo, starMat);
  starB.position.z = 0.22;
  starB.scale.setScalar(0.72);
  starB.rotation.set(0.18, -0.15, 0.9);
  cannonFlash.add(starA, starB);
  cannonGroup.add(cannonFlash);

  // Brief local light pulse at the muzzle (compiled once at startup, intensity=0 when idle)
  const muzzleLight = new THREE.PointLight(0xffcf6e, 0, 11, 2);
  muzzleLight.position.set(0, 0, 0.28);
  muzzleLight.castShadow = false;
  cannonFlash.add(muzzleLight);

  const makePodFlash = () => {
    const g = new THREE.Group();
    g.visible = false;
    for (const rz of [0.2, 1.75]) {
      const fp = new THREE.Mesh(flamePlaneGeo, flameMat);
      fp.rotation.z = rz;
      fp.scale.set(1.15, 1.15, 1.15);
      g.add(fp);
    }
    const sb = new THREE.Mesh(starPlaneGeo, starMat);
    sb.position.z = 0.08;
    sb.scale.setScalar(1.15);
    g.add(sb);
    root.add(g);
    return g;
  };
  const podFlashLeft = makePodFlash();
  const podFlashRight = makePodFlash();
  let cannonFlashTimer = 0;
  let cannonFlashDur = 0.046;
  let podLeftTimer = 0;
  let podRightTimer = 0;
  let podLightTimer = 0;
  const podLight = new THREE.PointLight(0xffb44c, 0, 10, 2);
  podLight.castShadow = false;
  root.add(podLight);

  const _invQuat = new THREE.Quaternion();
  const _localAim = new THREE.Vector3();

  // Main rotor mast, swashplate hub & four blades with gold safety tip stripes
  beam(metal, [0, 0.82, -0.25], [0, 1.72, -0.25], 0.13, 0.1, 8);
  addMesh(cylGeo, edge, root, [0, 1.38, -0.25], [0.24, 0.14, 0.24]);
  const rotorHub = new THREE.Group();
  rotorHub.position.set(0, 1.78, -0.25);
  root.add(rotorHub);
  addMesh(cylGeo, metal, rotorHub, [0, 0, 0], [0.27, 0.14, 0.27]);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.y = (i * Math.PI) / 2;
    addMesh(boxGeo, rotorMat, blade, [0, 0, 3.05], [0.25, 0.055, 5.7], [0, 0, -0.018]);
    addMesh(boxGeo, warning, blade, [0, 0.004, 5.75], [0.26, 0.058, 0.36], [0, 0, -0.022]);
    addMesh(boxGeo, edge, blade, [0, 0, 6.02], [0.27, 0.06, 0.22], [0, 0, -0.025]);
    rotorHub.add(blade);
  }

  const rotorBlur = new THREE.Mesh(
    new THREE.CircleGeometry(5.85, 32),
    new THREE.MeshBasicMaterial({
      color: 0x3b4236,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  rotorBlur.rotation.x = -Math.PI / 2;
  rotorBlur.position.set(0, 1.83, -0.25);
  root.add(rotorBlur);

  // High-visibility tail rotor with safety tips
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-0.22, 0.82, -7.08);
  root.add(tailRotor);
  addMesh(cylGeo, metal, tailRotor, [0, 0, 0], [0.11, 0.14, 0.11], [0, 0, Math.PI / 2]);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.x = (i * Math.PI) / 2;
    addMesh(boxGeo, rotorMat, blade, [0, 0.45, 0], [0.055, 0.72, 0.17]);
    addMesh(boxGeo, warning, blade, [0, 0.84, 0], [0.06, 0.14, 0.18]);
    tailRotor.add(blade);
  }

  // Antennae & navigation lights
  beam(edge, [0, 1.02, -2.1], [0, 1.48, -2.45], 0.025, 0.018, 5);
  ellipsoid(new THREE.MeshBasicMaterial({ color: 0xff5a48 }), [-1.55, -0.18, -0.2], [0.075, 0.055, 0.075]);
  ellipsoid(new THREE.MeshBasicMaterial({ color: 0x52c4ff }), [1.55, -0.18, -0.2], [0.075, 0.055, 0.075]);

  root.traverse((o) => {
    if (o.isMesh) {
      const isMinorDetail =
        o.material === glass ||
        o.material === warning ||
        o.material === rotorBlur.material ||
        o.material === flameMat ||
        o.material === coreMat ||
        o.material === starMat;
      o.castShadow = !isMinorDetail;
      o.receiveShadow = false;
    }
  });

  return {
    group: root,
    aimCannon(worldAimDir = null) {
      if (!worldAimDir) {
        cannonTurret.rotation.set(0, 0, 0);
        return;
      }
      root.getWorldQuaternion(_invQuat).invert();
      _localAim.copy(worldAimDir).applyQuaternion(_invQuat).normalize();
      if (_localAim.z > 0.1) {
        const yaw = THREE.MathUtils.clamp(Math.atan2(_localAim.x, _localAim.z), -0.56, 0.56);
        const pitch = THREE.MathUtils.clamp(-Math.asin(THREE.MathUtils.clamp(_localAim.y, -0.95, 0.95)), -0.32, 0.45);
        cannonTurret.rotation.set(pitch, yaw, 0, 'YXZ');
      }
    },
    getMuzzleWorldPos(out = new THREE.Vector3()) {
      cannonTurret.updateMatrixWorld(true);
      return cannonGroup.localToWorld(out.set(0, 0, 0.94));
    },
    triggerFlash(kind = 'gun', side = 1) {
      if (kind === 'gun') {
        cannonFlashDur = 0.046;
        cannonFlashTimer = cannonFlashDur;
        cannonFlash.visible = true;
        cannonFlash.rotation.z = Math.random() * Math.PI * 2;
        const lenVar = 0.85 + Math.random() * 0.48;
        const radVar = 0.82 + Math.random() * 0.36;
        cannonFlash.scale.set(radVar, radVar * (0.85 + Math.random() * 0.3), lenVar);
        for (let i = 0; i < flamePlanes.length; i++) {
          flamePlanes[i].scale.set(1, Math.random() > 0.5 ? 1 : -1, 0.85 + Math.random() * 0.32);
        }
        starA.rotation.z = Math.random() * Math.PI * 2;
        muzzleLight.intensity = 4.2 + Math.random() * 1.8;
      } else {
        const isMissile = kind === 'missile';
        const px = side * (isMissile ? 2.45 : 1.85);
        const py = isMissile ? -0.82 : -0.96;
        const pz = isMissile ? 0.88 : 0.42;
        const targetPod = side < 0 ? podFlashLeft : podFlashRight;
        targetPod.position.set(px, py, pz);
        targetPod.rotation.z = Math.random() * Math.PI * 2;
        const s = isMissile ? 1.15 : 0.95;
        targetPod.scale.set(s, s, s * (0.9 + Math.random() * 0.3));
        targetPod.visible = true;
        if (side < 0) podLeftTimer = 0.072;
        else podRightTimer = 0.072;
        podLight.position.set(px, py, pz + 0.3);
        podLight.intensity = isMissile ? 3.8 : 3.0;
        podLightTimer = 0.072;
      }
    },
    setRecoil(amount = 0) {
      cannonGroup.position.z = -THREE.MathUtils.clamp(amount, 0, 1) * 0.22;
    },
    update(dt, power = 1) {
      const p = THREE.MathUtils.clamp(power, 0, 1.4);
      const rotorSpeed = 28 + 16 * p;
      rotorHub.rotation.y += dt * rotorSpeed;
      tailRotor.rotation.z += dt * rotorSpeed * 1.55;
      rotorBlur.material.opacity = 0.05 + 0.065 * p;

      if (cannonFlashTimer > 0) {
        cannonFlashTimer = Math.max(0, cannonFlashTimer - dt);
        if (cannonFlashTimer <= 0) {
          cannonFlash.visible = false;
          muzzleLight.intensity = 0;
        } else {
          const k = cannonFlashTimer / cannonFlashDur;
          flameMat.opacity = 0.55 + 0.42 * k;
          coreMat.opacity = 0.65 + 0.35 * k;
          starMat.opacity = 0.5 + 0.45 * k;
          muzzleLight.intensity = (3.6 + Math.random() * 1.2) * k;
        }
      }
      if (podLeftTimer > 0) {
        podLeftTimer = Math.max(0, podLeftTimer - dt);
        if (podLeftTimer <= 0) podFlashLeft.visible = false;
      }
      if (podRightTimer > 0) {
        podRightTimer = Math.max(0, podRightTimer - dt);
        if (podRightTimer <= 0) podFlashRight.visible = false;
      }
      if (podLightTimer > 0) {
        podLightTimer = Math.max(0, podLightTimer - dt);
        if (podLightTimer <= 0) podLight.intensity = 0;
        else podLight.intensity *= 0.85;
      }
    },
  };
}
