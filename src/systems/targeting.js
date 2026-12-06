import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Detailed procedural enemy vehicle models, radar targeting, and pooled destruction/removal.
export class TargetingSystem {
  constructor(scene, mission, unitDefs) {
    this.scene = scene;
    this.targets = [];
    this.selectedIndex = -1;
    this.lock = 0;
    this.lockDuration = 1.15;
    this.maxLockRange = 900;
    this.maxLockAngle = 0.42;
    this.radarRange = 1000;
    this.tmp = new THREE.Vector3();
    this.aimForward = new THREE.Vector3();
    this.activeDestructionFx = [];

    // Shared primitive geometries & shared accent materials (no per-frame geometry allocation)
    this.sharedGeos = {
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
      sphere: new THREE.SphereGeometry(1, 10, 8),
      wheel: new THREE.CylinderGeometry(1, 1, 1, 12),
      cone: new THREE.ConeGeometry(1, 1, 4),
      dish: new THREE.SphereGeometry(3.0, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      dishRim: new THREE.TorusGeometry(3.0, 0.14, 5, 16),
      rotorDisc: new THREE.CircleGeometry(4.8, 24),
    };
    this.sharedMats = {
      darkSteel: new THREE.MeshStandardMaterial({ color: 0x262b28, roughness: 0.72, metalness: 0.34 }),
      gunmetal: new THREE.MeshStandardMaterial({ color: 0x5c645e, roughness: 0.44, metalness: 0.68 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x171917, roughness: 0.94, metalness: 0.04 }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0x1e4d63,
        roughness: 0.12,
        metalness: 0.24,
        clearcoat: 0.9,
        envMapIntensity: 1.1,
      }),
      canvas: new THREE.MeshStandardMaterial({ color: 0x626b49, roughness: 0.88, metalness: 0.04 }),
      headlight: new THREE.MeshBasicMaterial({ color: 0xfff0be }),
      warning: new THREE.MeshStandardMaterial({ color: 0xd9a638, roughness: 0.56, metalness: 0.2 }),
      rotorBlade: new THREE.MeshStandardMaterial({ color: 0x202521, roughness: 0.56, metalness: 0.32, side: THREE.DoubleSide }),
      rotorDisc: new THREE.MeshBasicMaterial({ color: 0x3b4238, transparent: true, opacity: 0.11, depthWrite: false, side: THREE.DoubleSide }),
      beacon: new THREE.MeshBasicMaterial({ color: 0xff5a42 }),
    };

    // Pooled destruction particle slots (fireballs, smoke plumes, shockwave rings, debris chunks)
    this.fxSphereGeo = new THREE.SphereGeometry(1, 7, 5);
    this.fxRingGeo = new THREE.TorusGeometry(1, 0.1, 4, 14);
    this.fxDebrisGeo = new THREE.BoxGeometry(1, 1, 1);

    this.fxSpheres = [];
    for (let i = 0; i < 30; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.fxSphereGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.fxSpheres.push({ mesh, mat, active: false });
    }
    this.fxRings = [];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffc870, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.fxRingGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.fxRings.push({ mesh, mat, active: false });
    }
    this.fxDebris = [];
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x363a37, transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.fxDebrisGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.fxDebris.push({ mesh, mat, active: false });
    }

    for (const spec of mission.units) {
      const def = unitDefs[spec.unit];
      if (!def) continue;
      const target = this.buildUnit(spec, def);
      this.scene.add(target.group);
      this.targets.push(target);
    }

    this.createRadar();
  }

  buildUnit(spec, def) {
    const group = new THREE.Group();
    const baseY = def.category === 'ship' ? 0.4 : (spec.y ?? 14);
    group.position.set(spec.x, baseY, spec.z);

    // Per-unit primary hull material so progressive damage never darkens sibling enemies
    const hullColor =
      def.category === 'air'
        ? 0x455644
        : def.category === 'ship'
          ? 0x5c6870
          : def.category === 'vehicle'
            ? 0x626f4c
            : def.category === 'structure'
              ? 0x878d83
              : 0x5d644d;
    const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.74, metalness: 0.18 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b4239, roughness: 0.68, metalness: 0.24 });

    const add = (geo, mat, parent, pos, scale = [1, 1, 1], rot = null) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      m.scale.set(...scale);
      if (rot) m.rotation.set(...rot);
      parent.add(m);
      return m;
    };

    let turret = null;
    let mainRotor = null;
    let tailRotor = null;
    let radarBar = null;
    let dishPivot = null;
    let muzzleAnchor = null;

    if (def.category === 'ground') {
      // Main Battle Tank (+Z forward: glacis front, side skirts, 10 road wheels, rotating turret + 120mm cannon)
      add(this.sharedGeos.box, hullMat, group, [0, 0.95, 0], [4.6, 1.15, 7.6]);
      add(this.sharedGeos.box, hullMat, group, [0, 0.92, 4.05], [4.4, 0.95, 1.35], [0.42, 0, 0]);
      add(this.sharedGeos.box, trimMat, group, [0, 1.48, -2.55], [3.8, 0.36, 2.35]);
      // Side armored track skirts + track runs + road wheels
      for (const s of [-1, 1]) {
        add(this.sharedGeos.box, this.sharedMats.rubber, group, [s * 2.55, 0.72, 0.1], [0.78, 1.12, 7.8]);
        add(this.sharedGeos.box, trimMat, group, [s * 2.66, 1.16, 0.1], [0.88, 0.42, 8.05]);
        for (let z = -2.6; z <= 2.7; z += 1.3) {
          add(this.sharedGeos.wheel, this.sharedMats.gunmetal, group, [s * 2.95, 0.62, z], [0.48, 0.2, 0.48], [0, 0, Math.PI / 2]);
        }
      }
      // Rotating Turret Group (all turret parts + barrel rotate together toward player!)
      turret = new THREE.Group();
      turret.name = 'turret';
      turret.position.set(0, 1.85, -0.1);
      group.add(turret);
      add(this.sharedGeos.box, hullMat, turret, [0, 0.15, -0.15], [3.0, 0.95, 3.6]);
      add(this.sharedGeos.box, trimMat, turret, [0, 0.18, 1.78], [2.4, 0.72, 0.7], [-0.25, 0, 0]);
      add(this.sharedGeos.box, trimMat, turret, [0, 0.25, -2.18], [2.5, 0.56, 0.65]);
      add(this.sharedGeos.cyl, trimMat, turret, [0.68, 0.74, -0.45], [0.55, 0.3, 0.55]);
      add(this.sharedGeos.cyl, this.sharedMats.darkSteel, turret, [-0.95, 1.15, -1.5], [0.03, 1.4, 0.03]);
      // Main 120mm cannon barrel (+Z forward) with bore evacuator & muzzle brake
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, turret, [0, 0.14, 3.15], [0.16, 4.1, 0.16], [Math.PI / 2, 0, 0]);
      add(this.sharedGeos.cyl, trimMat, turret, [0, 0.14, 2.85], [0.23, 0.7, 0.23], [Math.PI / 2, 0, 0]);
      add(this.sharedGeos.box, this.sharedMats.darkSteel, turret, [0, 0.14, 5.15], [0.34, 0.28, 0.36]);
      muzzleAnchor = new THREE.Object3D();
      muzzleAnchor.position.set(0, 0.14, 5.4);
      turret.add(muzzleAnchor);
    } else if (def.category === 'vehicle') {
      // 6x6 Military Cargo Truck (+Z forward: bull-bar, headlights, armored cab, arched canvas bed, pintle MG)
      add(this.sharedGeos.box, this.sharedMats.darkSteel, group, [0, 0.85, 0], [2.6, 0.38, 7.6]);
      add(this.sharedGeos.box, this.sharedMats.darkSteel, group, [0, 0.92, 3.92], [2.95, 0.45, 0.36]);
      // Hood & armored cab
      add(this.sharedGeos.box, hullMat, group, [0, 1.65, 2.8], [2.55, 1.18, 1.85]);
      add(this.sharedGeos.box, trimMat, group, [0, 1.65, 3.74], [1.9, 0.72, 0.08]);
      add(this.sharedGeos.box, this.sharedMats.headlight, group, [-0.95, 1.42, 3.75], [0.26, 0.18, 0.08]);
      add(this.sharedGeos.box, this.sharedMats.headlight, group, [0.95, 1.42, 3.75], [0.26, 0.18, 0.08]);
      add(this.sharedGeos.box, hullMat, group, [0, 2.15, 1.28], [2.75, 1.75, 1.65]);
      add(this.sharedGeos.box, this.sharedMats.glass, group, [0, 2.42, 2.12], [2.35, 0.68, 0.12], [-0.14, 0, 0]);
      // Vertical exhaust stack
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, group, [-1.45, 2.35, 0.55], [0.09, 1.9, 0.09]);
      // Cargo bed + arched canvas cover + tailgate
      add(this.sharedGeos.box, trimMat, group, [0, 1.32, -1.65], [2.85, 0.55, 4.3]);
      add(this.sharedGeos.box, this.sharedMats.canvas, group, [0, 2.25, -1.65], [2.78, 1.4, 4.15]);
      add(this.sharedGeos.cyl, this.sharedMats.canvas, group, [0, 2.92, -1.65], [1.38, 4.12, 0.72], [Math.PI / 2, 0, 0]);
      // 6 off-road wheels + metallic rims + spare tire
      for (const s of [-1, 1]) {
        for (const z of [2.5, -0.7, -2.65]) {
          add(this.sharedGeos.wheel, this.sharedMats.rubber, group, [s * 1.48, 0.68, z], [0.68, 0.42, 0.68], [0, 0, Math.PI / 2]);
          add(this.sharedGeos.wheel, this.sharedMats.gunmetal, group, [s * 1.66, 0.68, z], [0.34, 0.12, 0.34], [0, 0, Math.PI / 2]);
        }
      }
      // Roof pintle-mounted heavy MG turret
      turret = new THREE.Group();
      turret.name = 'turret';
      turret.position.set(0, 3.12, 1.25);
      group.add(turret);
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, turret, [0, 0.15, 0], [0.14, 0.38, 0.14]);
      add(this.sharedGeos.box, this.sharedMats.darkSteel, turret, [0, 0.38, 0.25], [0.22, 0.22, 0.75]);
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, turret, [0, 0.38, 0.92], [0.055, 0.9, 0.055], [Math.PI / 2, 0, 0]);
      muzzleAnchor = new THREE.Object3D();
      muzzleAnchor.position.set(0, 0.38, 1.42);
      turret.add(muzzleAnchor);
    } else if (def.category === 'air') {
      // Hostile Gunship Helicopter (+Z forward: streamlined fuselage, canopy, stub wings/pods, skids, dual rotors)
      add(this.sharedGeos.sphere, hullMat, group, [0, 0.1, 0], [1.05, 0.95, 2.7]);
      add(this.sharedGeos.sphere, hullMat, group, [0, -0.08, 1.85], [0.76, 0.64, 1.45], [-0.14, 0, 0]);
      add(this.sharedGeos.sphere, this.sharedMats.glass, group, [0, 0.56, 1.55], [0.7, 0.48, 1.05], [-0.15, 0, 0]);
      add(this.sharedGeos.box, trimMat, group, [0, 0.85, -0.6], [1.15, 0.45, 2.2]);
      for (const s of [-1, 1]) {
        add(this.sharedGeos.cyl, this.sharedMats.gunmetal, group, [s * 0.62, 0.86, -1.75], [0.18, 0.45, 0.18], [Math.PI / 2, 0, 0]);
        // Stub wings + rocket pods
        add(this.sharedGeos.box, trimMat, group, [s * 1.7, -0.05, -0.1], [1.85, 0.18, 0.75], [0, 0, s * -0.04]);
        add(this.sharedGeos.cyl, this.sharedMats.darkSteel, group, [s * 2.0, -0.45, 0.05], [0.24, 1.35, 0.24], [Math.PI / 2, 0, 0]);
        add(this.sharedGeos.box, this.sharedMats.warning, group, [s * 2.6, -0.05, -0.1], [0.08, 0.2, 0.76]);
        // Tubular landing skids
        add(this.sharedGeos.cyl, this.sharedMats.gunmetal, group, [s * 0.95, -1.15, 0.1], [0.065, 3.2, 0.065], [Math.PI / 2, 0, 0]);
        add(this.sharedGeos.cyl, this.sharedMats.gunmetal, group, [s * 0.82, -0.78, 0.95], [0.05, 0.82, 0.05], [0, 0, s * -0.25]);
        add(this.sharedGeos.cyl, this.sharedMats.gunmetal, group, [s * 0.82, -0.78, -0.75], [0.05, 0.82, 0.05], [0, 0, s * -0.25]);
      }
      // Tail boom + swept fin + stabilizer
      add(this.sharedGeos.cyl, hullMat, group, [0, 0.36, -3.7], [0.2, 4.9, 0.48], [Math.PI / 2, 0, 0]);
      add(this.sharedGeos.box, trimMat, group, [0, 1.15, -6.05], [0.22, 1.45, 0.82], [-0.2, 0, 0]);
      add(this.sharedGeos.box, this.sharedMats.warning, group, [0, 1.82, -6.2], [0.24, 0.18, 0.76], [-0.2, 0, 0]);
      add(this.sharedGeos.box, hullMat, group, [0, 0.45, -5.4], [2.5, 0.12, 0.56]);
      // Nose chin turret + barrel
      add(this.sharedGeos.sphere, this.sharedMats.darkSteel, group, [0, -0.55, 2.55], [0.3, 0.26, 0.3]);
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, group, [0, -0.58, 3.05], [0.055, 0.85, 0.055], [Math.PI / 2, 0, 0]);
      muzzleAnchor = new THREE.Object3D();
      muzzleAnchor.position.set(0, -0.58, 3.52);
      group.add(muzzleAnchor);
      // Main rotor hub + 4 blades + faint disc
      mainRotor = new THREE.Group();
      mainRotor.position.set(0, 1.52, -0.2);
      group.add(mainRotor);
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, mainRotor, [0, -0.18, 0], [0.14, 0.55, 0.14]);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Group();
        b.rotation.y = (i * Math.PI) / 2;
        add(this.sharedGeos.box, this.sharedMats.rotorBlade, b, [0, 0, 2.55], [0.24, 0.05, 4.9]);
        add(this.sharedGeos.box, this.sharedMats.warning, b, [0, 0.004, 4.85], [0.25, 0.055, 0.34]);
        mainRotor.add(b);
      }
      add(this.sharedGeos.rotorDisc, this.sharedMats.rotorDisc, group, [0, 1.54, -0.2], [1, 1, 1], [-Math.PI / 2, 0, 0]);
      // Tail rotor
      tailRotor = new THREE.Group();
      tailRotor.position.set(-0.22, 1.25, -6.15);
      group.add(tailRotor);
      for (let i = 0; i < 2; i++) {
        const tb = new THREE.Group();
        tb.rotation.x = (i * Math.PI) / 2;
        add(this.sharedGeos.box, this.sharedMats.rotorBlade, tb, [0, 0, 0], [0.05, 1.55, 0.14]);
        tailRotor.add(tb);
      }
    } else if (def.category === 'ship') {
      // Coastal Patrol Warship (+Z bow forward: tapered prow, bridge, radar mast, rotating bow turret)
      add(this.sharedGeos.box, this.sharedMats.darkSteel, group, [0, 0.9, -2.5], [10.4, 1.9, 31]);
      add(this.sharedGeos.box, hullMat, group, [0, 2.1, -2.0], [9.6, 1.15, 29]);
      // Tapered armored bow prow
      add(this.sharedGeos.cone, this.sharedMats.darkSteel, group, [0, 0.9, 16.5], [7.2, 9.0, 1.35], [Math.PI / 2, Math.PI / 4, 0]);
      add(this.sharedGeos.cone, hullMat, group, [0, 2.1, 16.2], [6.6, 8.6, 0.82], [Math.PI / 2, Math.PI / 4, 0]);
      // Multi-tier bridge superstructure + tinted bridge windows + funnel
      add(this.sharedGeos.box, hullMat, group, [0, 3.8, -2.5], [6.4, 2.6, 11.0]);
      add(this.sharedGeos.box, trimMat, group, [0, 5.75, -0.5], [5.2, 1.75, 5.4]);
      add(this.sharedGeos.box, this.sharedMats.glass, group, [0, 5.95, 2.24], [4.6, 0.65, 0.16]);
      add(this.sharedGeos.box, trimMat, group, [0, 4.6, -7.2], [2.4, 2.8, 3.0]);
      add(this.sharedGeos.box, this.sharedMats.darkSteel, group, [0, 6.1, -7.2], [2.5, 0.45, 3.1]);
      // Radar mast + rotating radar bar
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, group, [0, 8.1, -1.6], [0.25, 3.6, 0.25]);
      radarBar = new THREE.Group();
      radarBar.position.set(0, 9.8, -1.6);
      add(this.sharedGeos.box, this.sharedMats.warning, radarBar, [0, 0, 0], [3.2, 0.28, 0.42]);
      group.add(radarBar);
      // Stern helideck marking + bow naval gun turret
      add(this.sharedGeos.box, this.sharedMats.darkSteel, group, [0, 2.7, -13.5], [7.2, 0.08, 7.2]);
      add(this.sharedGeos.box, this.sharedMats.warning, group, [0, 2.75, -13.5], [2.4, 0.06, 0.35]);
      turret = new THREE.Group();
      turret.name = 'turret';
      turret.position.set(0, 3.15, 9.5);
      group.add(turret);
      add(this.sharedGeos.box, trimMat, turret, [0, 0.2, 0], [2.3, 1.15, 2.6]);
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, turret, [0, 0.25, 2.3], [0.16, 3.2, 0.16], [Math.PI / 2, 0, 0]);
      muzzleAnchor = new THREE.Object3D();
      muzzleAnchor.position.set(0, 0.25, 3.95);
      turret.add(muzzleAnchor);
    } else {
      // Radar Installation Structure (octagonal plinth, control cabinet, lattice tower, rotating parabolic dish + feedhorn)
      add(this.sharedGeos.cyl, trimMat, group, [0, 0.9, 0], [2.4, 1.8, 2.4]);
      add(this.sharedGeos.box, hullMat, group, [1.5, 1.2, 0], [1.4, 1.8, 2.0]);
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, group, [0, 4.8, 0], [0.46, 6.6, 0.46]);
      dishPivot = new THREE.Group();
      dishPivot.position.set(0, 8.4, 0);
      group.add(dishPivot);
      add(this.sharedGeos.dish, hullMat, dishPivot, [0, 0.4, 0], [1, 1, 1], [-0.45, 0, 0]);
      add(this.sharedGeos.dishRim, trimMat, dishPivot, [0, 0.4, 0], [1, 1, 1], [Math.PI / 2 - 0.45, 0, 0]);
      add(this.sharedGeos.cyl, this.sharedMats.gunmetal, dishPivot, [0, 1.25, 1.15], [0.1, 2.0, 0.1], [-0.45, 0, 0]);
      add(this.sharedGeos.sphere, this.sharedMats.beacon, dishPivot, [0, 2.15, 1.6], [0.22, 0.22, 0.22]);
    }

    group.traverse((o) => {
      if (o.isMesh) {
        const isUnlit =
          o.material === this.sharedMats.rotorDisc ||
          o.material === this.sharedMats.headlight ||
          o.material === this.sharedMats.beacon;
        o.castShadow = !isUnlit;
        o.receiveShadow = !isUnlit;
      }
    });

    return {
      id: `${spec.unit}_${this.targets.length + 1}`,
      name: def.name,
      category: def.category,
      group,
      hullMat,
      trimMat,
      turret,
      mainRotor,
      tailRotor,
      radarBar,
      dishPivot,
      muzzleAnchor,
      hp: def.hp,
      maxHp: def.hp,
      alive: true,
      destroyed: false,
      dying: false,
      removed: false,
      deathTimer: 0,
      deathDuration: def.category === 'ship' ? 1.1 : (def.category === 'air' ? 0.95 : 0.78),
      deathSmokeTimer: 0,
      def,
      damageStage: 0,
    };
  }

  createRadar() {
    const el = document.createElement('div');
    el.id = 'radarPanel';
    el.innerHTML = '<div class="radarTitle">RADAR <span id="radarRange">1.0 KM</span></div><canvas id="radarCanvas" width="112" height="112"></canvas>';
    document.body.appendChild(el);
    const panel = document.createElement('div');
    panel.id = 'targetPanel';
    panel.innerHTML =
      '<div class="targetTop"><span>TARGET</span><span id="lockState">SEARCHING</span></div><div id="targetName">NO TARGET</div><div class="targetBar"><i id="targetHealth"></i></div><div class="targetMeta"><span id="targetDistance">-- m</span><div id="lockBar"><i id="lockFill"></i></div></div><div class="targetActions"><button type="button" id="cycleTarget">NEXT</button><button type="button" id="lockTarget">LOCK</button></div>';
    document.body.appendChild(panel);
    const c = document.getElementById('radarCanvas');
    this.ctx = c.getContext('2d');
    this.radarCanvas = c;
    this.uiTimer = 0;
    this.radarRangeEl = document.getElementById('radarRange');
    this.targetNameEl = document.getElementById('targetName');
    this.targetHealthEl = document.getElementById('targetHealth');
    this.targetDistanceEl = document.getElementById('targetDistance');
    this.lockStateEl = document.getElementById('lockState');
    this.lockFillEl = document.getElementById('lockFill');
    document.getElementById('cycleTarget').addEventListener('click', () => { this.nextTarget(); this.uiTimer = 1; });
    document.getElementById('lockTarget').addEventListener('click', () => { this.manualLock = true; this.uiTimer = 1; });
  }

  get selected() { return this.targets[this.selectedIndex] || null; }

  nextTarget() {
    const alive = this.targets.map((t, i) => (t.alive ? i : -1)).filter((i) => i >= 0);
    if (!alive.length) {
      this.selectedIndex = -1;
      return;
    }
    const at = alive.indexOf(this.selectedIndex);
    this.selectedIndex = alive[(at + 1) % alive.length];
    this.lock = 0;
    this.manualLock = true;
  }

  chooseNearest(pos, forward) {
    let best = -1;
    let score = Infinity;
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (!t.alive) continue;
      const d = pos.distanceTo(t.group.position);
      if (d > this.maxLockRange) continue;
      this.tmp.subVectors(t.group.position, pos).normalize();
      const dot = this.tmp.dot(forward);
      if (dot < Math.cos(this.maxLockAngle)) continue;
      const s = d + (1 - dot) * 300;
      if (s < score) {
        score = s;
        best = i;
      }
    }
    if (best >= 0 && this.selectedIndex < 0) this.selectedIndex = best;
  }

  update(dt, pos, yaw, heli, aimDir = null) {
    if (aimDir) this.aimForward.copy(aimDir).normalize();
    else this.aimForward.set(Math.sin(yaw), 0, Math.cos(yaw));

    const forward = this.aimForward;
    this.chooseNearest(pos, forward);
    let t = this.selected;
    if (t && !t.alive) {
      this.selectedIndex = -1;
      this.lock = 0;
      t = null;
    }

    let inCone = false;
    let dist = 0;
    if (t && t.alive) {
      dist = pos.distanceTo(t.group.position);
      this.tmp.subVectors(t.group.position, pos).normalize();
      inCone = this.tmp.dot(forward) > Math.cos(this.maxLockAngle) && dist <= this.maxLockRange;
    }
    if (t && t.alive && inCone) this.lock = Math.min(1, this.lock + dt / this.lockDuration);
    else this.lock = Math.max(0, this.lock - dt * 1.6);

    this.manualLock = false;
    this.uiTimer += dt;
    if (this.uiTimer >= 0.065) {
      this.uiTimer = 0;
      this.drawRadar(pos, yaw);
      this.updatePanel(pos, t, dist);
    }
  }

  updatePanel(pos, t, d) {
    this.targetNameEl.textContent = t && t.alive ? t.name.toUpperCase() : 'NO TARGET';
    this.targetHealthEl.style.width = t && t.alive ? `${(100 * t.hp) / t.maxHp}%` : '0%';
    this.targetDistanceEl.textContent = t && t.alive ? `${Math.round(d)} m` : '-- m';
    this.lockFillEl.style.width = `${this.lock * 100}%`;
    this.lockStateEl.textContent = this.lock >= 1 ? 'LOCKED' : t && t.alive ? 'LOCKING' : 'SCAN';
    this.lockStateEl.classList.toggle('locked', this.lock >= 1);
  }

  drawRadar(pos, yaw) {
    const c = this.ctx;
    const w = c.width;
    const h = c.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = 46;
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(3,18,15,.9)';
    c.beginPath();
    c.arc(cx, cy, r + 5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(110,190,145,.5)';
    c.lineWidth = 1;
    for (const f of [0.35, 0.7, 1]) {
      c.beginPath();
      c.arc(cx, cy, r * f, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(cx - r, cy);
    c.lineTo(cx + r, cy);
    c.moveTo(cx, cy - r);
    c.lineTo(cx, cy + r);
    c.stroke();

    const co = Math.cos(-yaw);
    const si = Math.sin(-yaw);
    for (const t of this.targets) {
      if (!t.alive) continue;
      const dx = t.group.position.x - pos.x;
      const dz = t.group.position.z - pos.z;
      const rx = dx * co - dz * si;
      const rz = dx * si + dz * co;
      const scale = r / this.radarRange;
      const x = cx + rx * scale;
      const y = cy - rz * scale;
      if (Math.hypot(x - cx, y - cy) > r) continue;
      c.fillStyle = t === this.selected ? '#ffd45c' : '#ff6255';
      c.beginPath();
      c.arc(x, y, t === this.selected ? 3.2 : 2.4, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#72e6a0';
    c.beginPath();
    c.moveTo(cx, cy - 5);
    c.lineTo(cx - 3.5, cy + 4);
    c.lineTo(cx + 3.5, cy + 4);
    c.closePath();
    c.fill();
  }

  acquireFx(pool) {
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) return pool[i];
    }
    return null;
  }

  spawnFxSphere(pos, color, opacity, life, kind, baseScale) {
    const slot = this.acquireFx(this.fxSpheres);
    if (!slot) return;
    slot.active = true;
    slot.mat.color.setHex(color);
    slot.mat.opacity = opacity;
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(baseScale);
    slot.mesh.visible = true;
    this.activeDestructionFx.push({ slot, kind, life, max: life, baseScale, baseOpacity: opacity });
  }

  spawnFxRing(pos, color, opacity, life, baseScale) {
    const slot = this.acquireFx(this.fxRings);
    if (!slot) return;
    slot.active = true;
    slot.mat.color.setHex(color);
    slot.mat.opacity = opacity;
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(baseScale);
    slot.mesh.visible = true;
    this.activeDestructionFx.push({ slot, kind: 'ring', life, max: life, baseScale, baseOpacity: opacity });
  }

  spawnFxDebris(pos, color, life, scale, speedMult = 1) {
    const slot = this.acquireFx(this.fxDebris);
    if (!slot) return;
    slot.active = true;
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.95;
    slot.mesh.position.copy(pos);
    slot.mesh.scale.set(scale, scale * 0.65, scale * 1.35);
    slot.mesh.rotation.set(Math.random() * 4, Math.random() * 4, Math.random() * 4);
    slot.mesh.visible = true;
    this.activeDestructionFx.push({
      slot,
      kind: 'debris',
      life,
      max: life,
      baseScale: scale,
      baseOpacity: 0.95,
      vx: (Math.random() - 0.5) * 14 * speedMult,
      vy: (4 + Math.random() * 8) * speedMult,
      vz: (Math.random() - 0.5) * 14 * speedMult,
      gravity: 11.5,
    });
  }

  damage(target, amount) {
    if (!target || !target.alive) return false;
    target.hp = Math.max(0, target.hp - amount);
    const ratio = target.hp / target.maxHp;
    const stage = ratio <= 0.01 ? 3 : ratio <= 0.35 ? 2 : ratio <= 0.7 ? 1 : 0;
    if (stage > target.damageStage) {
      target.damageStage = stage;
      this.applyDamageVisual(target, stage);
    }
    if (target.hp === 0) {
      target.alive = false;
      target.destroyed = true;
      target.dying = true;
      target.deathTimer = 0;
      if (target === this.selected) {
        this.selectedIndex = -1;
        this.lock = 0;
      }
      this.uiTimer = 1; // Immediately refresh radar & target panel
      this.triggerDestructionExplosion(target);
      return true;
    }
    return false;
  }

  applyDamageVisual(target, stage) {
    const tint = new THREE.Color(stage === 1 ? 0x5c5346 : 0x2d302c);
    target.hullMat.color.lerp(tint, stage === 1 ? 0.22 : 0.42);
    target.trimMat.color.lerp(tint, stage === 1 ? 0.18 : 0.35);
  }

  triggerDestructionExplosion(target) {
    const p = target.group.position.clone();
    const scale = target.category === 'ship' ? 3.2 : target.category === 'structure' ? 2.4 : target.category === 'air' ? 2.0 : 1.75;
    if (target.category !== 'air') p.y += 1.6;

    // Multi-layer explosion: bright flash core, outer fireball, expanding shockwave, rising smoke plume, debris chunks
    this.spawnFxSphere(p, 0xfff5c8, 0.98, 0.28, 'core', 0.9 * scale);
    this.spawnFxSphere(p, 0xff6e24, 0.9, 0.65, 'blast', 1.35 * scale);
    this.spawnFxSphere(p.clone().setY(p.y + 0.8), 0x3b3f3c, 0.65, 1.05, 'plume', 1.0 * scale);
    this.spawnFxRing(p.clone().setY(p.y - 0.8), 0xffc96b, 0.85, 0.56, 1.15 * scale);

    const debrisCount = target.category === 'ship' ? 10 : 7;
    for (let i = 0; i < debrisCount; i++) {
      this.spawnFxDebris(p, i % 2 === 0 ? 0x3a3e3b : 0xff8c38, 0.55 + Math.random() * 0.45, 0.28 + Math.random() * 0.24, Math.min(1.6, scale * 0.65));
    }

    target.hullMat.color.setHex(0x282523);
    target.trimMat.color.setHex(0x1f1d1b);
  }

  updateWreckEffects(dt) {
    // Rotate live radar dishes & warship radar bars
    for (const t of this.targets) {
      if (t.alive) {
        if (t.dishPivot) t.dishPivot.rotation.y += dt * 0.85;
        if (t.radarBar) t.radarBar.rotation.y += dt * 2.4;
        continue;
      }

      // Short-lived collapse sequence before complete removal from world
      if (t.dying && !t.removed) {
        t.deathTimer += dt;
        const frac = clamp(t.deathTimer / t.deathDuration, 0, 1);

        if (t.category === 'air') {
          t.group.rotation.z += dt * 2.2;
          t.group.rotation.x += dt * 0.95;
          t.group.position.y = Math.max(14.2, t.group.position.y - dt * 11);
        } else if (t.category === 'ship') {
          t.group.rotation.z += dt * 0.28;
          t.group.position.y -= dt * 2.4;
        } else {
          t.group.rotation.z += dt * 0.18;
          t.group.position.y -= dt * 0.55;
        }

        t.deathSmokeTimer -= dt;
        if (t.deathSmokeTimer <= 0 && frac < 0.72) {
          t.deathSmokeTimer = 0.16;
          const sp = t.group.position.clone();
          sp.y += t.category === 'air' ? 0.2 : 1.5;
          this.spawnFxSphere(sp, 0x454845, 0.55, 0.65, 'plume', t.category === 'ship' ? 2.2 : 1.3);
        }

        if (t.deathTimer >= t.deathDuration) {
          t.group.visible = false;
          this.scene.remove(t.group);
          t.dying = false;
          t.removed = true;
        }
      }
    }

    // Animate & recycle pooled destruction particles
    for (let i = this.activeDestructionFx.length - 1; i >= 0; i--) {
      const e = this.activeDestructionFx[i];
      e.life -= dt;
      const t = clamp(e.life / e.max, 0, 1);
      const age = 1 - t;
      const m = e.slot.mesh;
      const mat = e.slot.mat;

      if (e.kind === 'core') {
        m.scale.setScalar(e.baseScale * (0.45 + age * 1.9));
        mat.opacity = e.baseOpacity * t;
      } else if (e.kind === 'blast') {
        m.scale.setScalar(e.baseScale * (0.45 + age * 2.8));
        mat.opacity = e.baseOpacity * t;
      } else if (e.kind === 'plume') {
        m.scale.setScalar(e.baseScale * (0.8 + age * 2.5));
        mat.opacity = e.baseOpacity * t;
        m.position.y += dt * 3.2;
      } else if (e.kind === 'ring') {
        m.scale.setScalar(e.baseScale * (0.6 + age * 3.1));
        mat.opacity = e.baseOpacity * t;
      } else if (e.kind === 'debris') {
        m.position.x += e.vx * dt;
        m.position.y += e.vy * dt;
        m.position.z += e.vz * dt;
        e.vy -= e.gravity * dt;
        m.rotation.x += dt * 8;
        m.rotation.y += dt * 6;
        mat.opacity = e.baseOpacity * t;
      }

      if (e.life <= 0) {
        e.slot.active = false;
        m.visible = false;
        this.activeDestructionFx.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const t of this.targets) {
      if (!t.removed) this.scene.remove(t.group);
      t.hullMat.dispose();
      t.trimMat.dispose();
    }
    this.activeDestructionFx.length = 0;
    for (const s of [...this.fxSpheres, ...this.fxRings, ...this.fxDebris]) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    Object.values(this.sharedGeos).forEach((g) => g.dispose());
    Object.values(this.sharedMats).forEach((m) => m.dispose());
    this.fxSphereGeo.dispose();
    this.fxRingGeo.dispose();
    this.fxDebrisGeo.dispose();
    document.getElementById('radarPanel')?.remove();
    document.getElementById('targetPanel')?.remove();
  }
}
