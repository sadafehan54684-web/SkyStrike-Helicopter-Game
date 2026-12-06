import * as THREE from 'three';

// Phase 22: Upgraded procedural Viper attack-helicopter model.
// Forward is +Z. Lightweight shared geometries for 2GB/4GB Android devices.
export function createPlaceholderHeli() {
  const root = new THREE.Group();
  root.name = 'Skystrike_Viper_Attack_Helicopter';

  const paint = new THREE.MeshStandardMaterial({ color: 0x5d6949, roughness: 0.72, metalness: 0.16 });
  const paintTrim = new THREE.MeshStandardMaterial({ color: 0x414a39, roughness: 0.68, metalness: 0.22 });
  const paintDark = new THREE.MeshStandardMaterial({ color: 0x2b322a, roughness: 0.82, metalness: 0.24 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x1e241f, roughness: 0.64, metalness: 0.34 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x163442,
    roughness: 0.11,
    metalness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
    transparent: true,
    opacity: 0.9,
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x171916, roughness: 0.96 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x848b80, roughness: 0.42, metalness: 0.78 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x1e231e, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
  const warning = new THREE.MeshStandardMaterial({ color: 0xd4a437, roughness: 0.65, metalness: 0.15 });
  const warhead = new THREE.MeshStandardMaterial({ color: 0x9b4b2b, roughness: 0.65, metalness: 0.2 });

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

  // Cockpit interior pilot silhouettes & high-clarity glazing
  addMesh(boxGeo, edge, root, [0, 0.42, 1.1], [0.46, 0.42, 0.48]);
  addMesh(boxGeo, edge, root, [0, 0.34, 1.68], [0.4, 0.36, 0.42]);
  ellipsoid(glass, [0, 0.58, 1.42], [0.79, 0.52, 1.02], [-0.13, 0, 0]);
  const frame = new THREE.MeshStandardMaterial({ color: 0x252c27, roughness: 0.56, metalness: 0.3 });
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
    for (const z of [-0.42, 0.22]) {
      addMesh(boxGeo, edge, root, [s * 1.72, -0.62, z], [0.18, 0.55, 0.2]);
    }
    // Rocket pod with front launcher collar
    addMesh(cylGeo, paintDark, root, [s * 1.85, -0.96, -0.43], [0.29, 1.48, 0.29], [Math.PI / 2, 0, 0]);
    addMesh(cylGeo, edge, root, [s * 1.85, -0.96, 0.31], [0.26, 0.08, 0.26], [Math.PI / 2, 0, 0]);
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

  // Nose FLIR turret + recoiling 20mm cannon barrel
  ellipsoid(edge, [0, -0.65, 2.12], [0.35, 0.31, 0.35]);
  ellipsoid(glass, [0, -0.68, 2.39], [0.19, 0.18, 0.19]);
  const cannonGroup = new THREE.Group();
  cannonGroup.position.set(0, -0.72, 2.5);
  root.add(cannonGroup);
  beam(metal, [0, 0, 0], [0, 0, 0.88], 0.075, 0.055, 8, cannonGroup);
  addMesh(cylGeo, edge, cannonGroup, [0, 0, 0.86], [0.075, 0.14, 0.075], [Math.PI / 2, 0, 0]);
  ellipsoid(warning, [0.18, 0.93, -0.82], [0.045, 0.045, 0.045]);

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
      const isMinorDetail = o.material === glass || o.material === warning || o.material === rotorBlur.material;
      o.castShadow = !isMinorDetail;
      o.receiveShadow = false;
    }
  });

  return {
    group: root,
    setRecoil(amount = 0) {
      cannonGroup.position.z = 2.5 - THREE.MathUtils.clamp(amount, 0, 1) * 0.24;
    },
    update(dt, power = 1) {
      const p = THREE.MathUtils.clamp(power, 0, 1.4);
      const rotorSpeed = 28 + 16 * p;
      rotorHub.rotation.y += dt * rotorSpeed;
      tailRotor.rotation.z += dt * rotorSpeed * 1.55;
      rotorBlur.material.opacity = 0.05 + 0.065 * p;
    },
  };
}
