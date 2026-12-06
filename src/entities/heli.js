import * as THREE from 'three';

// Phase 3: original procedural attack-helicopter model.
// Forward is +Z. Geometry is deliberately shared/lightweight for 2GB Android devices.
export function createPlaceholderHeli() {
  const root = new THREE.Group();
  root.name = 'Skystrike_Viper_Attack_Helicopter';

  const paint = new THREE.MeshStandardMaterial({ color: 0x596044, roughness: 0.82, metalness: 0.12 });
  const paintDark = new THREE.MeshStandardMaterial({ color: 0x30372d, roughness: 0.88, metalness: 0.18 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x202720, roughness: 0.72, metalness: 0.28 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x142b36, roughness: 0.16, metalness: 0.32, clearcoat: 0.8, transparent: true, opacity: 0.94 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x171916, roughness: 0.96 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x777b70, roughness: 0.48, metalness: 0.72 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x20251f, roughness: 0.68, metalness: 0.25, side: THREE.DoubleSide });
  const warning = new THREE.MeshStandardMaterial({ color: 0xb68a32, roughness: 0.8 });

  const sphereGeo = new THREE.SphereGeometry(1, 12, 8);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const addMesh = (geo, mat, parent = root, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos); m.scale.set(...scale); m.rotation.set(...rot);
    m.castShadow = true; m.receiveShadow = false; parent.add(m); return m;
  };
  const ellipsoid = (mat, pos, scale, rot) => addMesh(sphereGeo, mat, root, pos, scale, rot);
  const beam = (mat, a, b, radiusA, radiusB = radiusA, segments = 8) => {
    const vA = new THREE.Vector3(...a), vB = new THREE.Vector3(...b);
    const dir = new THREE.Vector3().subVectors(vB, vA);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusB, radiusA, dir.length(), segments), mat);
    mesh.position.copy(vA).add(vB).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true; root.add(mesh); return mesh;
  };

  // Armoured fuselage and tapered nose.
  ellipsoid(paint, [0, 0, -0.35], [1.05, 1.05, 2.35]);
  ellipsoid(paint, [0, -0.12, 1.45], [0.82, 0.72, 1.55], [-0.12, 0, 0]);
  ellipsoid(paintDark, [0, -0.35, 2.42], [0.66, 0.48, 0.68]);
  // Angular cockpit glazing: separate panels make the cockpit read clearly at game distance.
  ellipsoid(glass, [0, 0.58, 1.42], [0.79, 0.52, 1.0], [-0.13, 0, 0]);
  const frame = new THREE.MeshStandardMaterial({ color: 0x252c27, roughness: 0.6, metalness: 0.25 });
  beam(frame, [-0.02, 1.03, 0.62], [-0.02, 0.92, 2.15], 0.045, 0.035, 6);
  beam(frame, [-0.73, 0.58, 1.42], [0.73, 0.58, 1.42], 0.035, 0.035, 6);
  // Side cockpit windows and cabin door inset details.
  for (const s of [-1, 1]) {
    ellipsoid(glass, [s * 0.91, 0.28, -0.05], [0.11, 0.43, 0.78], [0, 0, s * -0.08]);
    addMesh(boxGeo, paintDark, root, [s * 1.015, -0.12, -0.62], [0.055, 0.95, 1.25]);
    addMesh(boxGeo, edge, root, [s * 1.048, -0.1, -0.62], [0.025, 0.045, 0.12]);
    // Exhausts and side armour plates.
    ellipsoid(edge, [s * 0.68, 0.68, -1.12], [0.26, 0.22, 0.62], [0.1, 0, s * 0.16]);
    ellipsoid(metal, [s * 0.72, 0.72, -1.48], [0.18, 0.15, 0.13]);
    addMesh(boxGeo, paintDark, root, [s * 0.98, -0.28, -1.05], [0.12, 0.58, 0.7]);
  }

  // Tail boom, vertical fin and tailplane.
  beam(paint, [0, 0.18, -1.75], [0, 0.52, -7.25], 0.63, 0.16, 12);
  addMesh(boxGeo, paintDark, root, [0, 0.92, -7.05], [0.22, 1.35, 0.72], [-0.12, 0, 0]);
  addMesh(boxGeo, paint, root, [0, 0.48, -6.35], [3.0, 0.12, 0.58]);
  addMesh(boxGeo, edge, root, [0, 0.48, -6.35], [1.2, 0.15, 0.64]);

  // Stub wings and weapon pylons.
  for (const s of [-1, 1]) {
    addMesh(boxGeo, paintDark, root, [s * 1.55, -0.28, -0.2], [2.25, 0.2, 0.72], [0, 0, s * -0.035]);
    addMesh(boxGeo, paint, root, [s * 2.35, -0.28, -0.2], [0.3, 0.24, 0.85]);
    // Two pylons per side.
    for (const z of [-0.42, 0.22]) {
      addMesh(boxGeo, edge, root, [s * 1.72, -0.62, z], [0.18, 0.55, 0.2]);
    }
    // Compact rocket pod and two missile bodies.
    const pod = addMesh(cylGeo, paintDark, root, [s * 1.85, -0.96, -0.43], [0.29, 1.48, 0.29], [Math.PI / 2, 0, 0]);
    pod.rotation.x = Math.PI / 2;
    for (let i = 0; i < 2; i++) {
      const mz = 0.02 + i * 0.58;
      addMesh(cylGeo, metal, root, [s * 2.45, -0.82, mz], [0.12, 0.9, 0.12], [Math.PI / 2, 0, 0]);
      addMesh(cylGeo, paintDark, root, [s * 2.45, -0.82, mz + 0.5], [0.16, 0.18, 0.16], [Math.PI / 2, 0, 0]);
    }
  }

  // Landing gear: struts, cross braces and wheels.
  for (const s of [-1, 1]) {
    beam(metal, [s * 0.72, -0.55, 0.65], [s * 1.05, -1.42, 0.55], 0.075, 0.055, 7);
    beam(metal, [s * 0.72, -0.55, -1.15], [s * 1.02, -1.38, -1.35], 0.075, 0.055, 7);
    addMesh(cylGeo, rubber, root, [s * 1.05, -1.47, 0.55], [0.18, 0.18, 0.22], [0, 0, Math.PI / 2]);
    addMesh(cylGeo, rubber, root, [s * 1.02, -1.43, -1.35], [0.18, 0.18, 0.22], [0, 0, Math.PI / 2]);
  }
  beam(metal, [0, -0.7, 2.25], [0, -1.38, 2.55], 0.06, 0.05, 7);
  addMesh(cylGeo, rubber, root, [0, -1.43, 2.58], [0.16, 0.16, 0.2], [0, 0, Math.PI / 2]);

  // Nose chin turret / sensor ball and forward cannon.
  ellipsoid(edge, [0, -0.65, 2.12], [0.34, 0.3, 0.34]);
  ellipsoid(glass, [0, -0.68, 2.38], [0.19, 0.18, 0.19]);
  beam(metal, [0, -0.72, 2.5], [0, -0.72, 3.35], 0.075, 0.055, 8);
  ellipsoid(warning, [0.18, 0.93, -0.82], [0.045, 0.045, 0.045]);

  // Main rotor mast, hub and four aerodynamic blades.
  beam(metal, [0, 0.82, -0.25], [0, 1.72, -0.25], 0.12, 0.1, 8);
  const rotorHub = new THREE.Group(); rotorHub.position.set(0, 1.78, -0.25); root.add(rotorHub);
  ellipsoid(metal, [0, 1.78, -0.25], [0.25, 0.13, 0.25]);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group(); blade.rotation.y = i * Math.PI / 2;
    addMesh(boxGeo, rotorMat, blade, [0, 0, 3.15], [0.24, 0.055, 5.9], [0, 0, -0.018]);
    addMesh(boxGeo, edge, blade, [0, 0, 5.85], [0.28, 0.06, 0.42], [0, 0, -0.025]);
    rotorHub.add(blade);
  }
  // Rotor blur disc is subtle and only becomes visually apparent at speed.
  const rotorBlur = new THREE.Mesh(new THREE.CircleGeometry(5.65, 32), new THREE.MeshBasicMaterial({
    color: 0x343a30, transparent: true, opacity: 0.095, depthWrite: false, side: THREE.DoubleSide,
  }));
  rotorBlur.rotation.x = -Math.PI / 2; rotorBlur.position.set(0, 1.83, -0.25); root.add(rotorBlur);

  // Tail rotor on port side, with four blades.
  const tailRotor = new THREE.Group(); tailRotor.position.set(-0.22, 0.82, -7.08); root.add(tailRotor);
  ellipsoid(metal, [-0.22, 0.82, -7.08], [0.12, 0.12, 0.12]);
  for (let i = 0; i < 4; i++) {
    const blade = addMesh(boxGeo, rotorMat, tailRotor, [-0.22, 0.82, -7.08], [0.055, 1.0, 0.18]);
    blade.rotation.x = i * Math.PI / 2;
  }

  // Small antennae and navigation lights.
  beam(edge, [0, 1.02, -2.1], [0, 1.48, -2.45], 0.025, 0.018, 5);
  ellipsoid(warning, [-1.55, -0.18, -0.2], [0.075, 0.055, 0.075]);
  ellipsoid(new THREE.MeshBasicMaterial({ color: 0x4b9fff }), [1.55, -0.18, -0.2], [0.075, 0.055, 0.075]);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return {
    group: root,
    update(dt, power = 1) {
      const rotorSpeed = 28 + 16 * THREE.MathUtils.clamp(power, 0, 1.4);
      rotorHub.rotation.y += dt * rotorSpeed;
      tailRotor.rotation.z += dt * rotorSpeed * 1.55;
      rotorBlur.material.opacity = 0.045 + 0.055 * THREE.MathUtils.clamp(power, 0, 1.4);
    },
  };
}
