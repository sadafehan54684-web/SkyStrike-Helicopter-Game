import * as THREE from 'three';

// Phase 10: lightweight procedural island airbase. All geometry is original,
// deterministic and generated locally; no external models or textures required.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x-a)/(b-a), 0, 1); return t*t*(3-2*t); };

export function buildWorld(scene, env) {
  const sky = new THREE.Color(env.sky);
  scene.background = sky;
  scene.fog = new THREE.Fog(new THREE.Color(env.fog || env.sky), 230, 1050);
  scene.background = sky;

  const hemi = new THREE.HemisphereLight(env.hemiSky, env.hemiGround, 0.92);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(env.sunColor, env.sunIntensity);
  sun.position.set(120, 180, -80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -210; sun.shadow.camera.right = 210;
  sun.shadow.camera.top = 210; sun.shadow.camera.bottom = -210;
  sun.shadow.normalBias = 0.035;
  const sc = sun.shadow.camera;
  sc.left = -190; sc.right = 190; sc.top = 190; sc.bottom = -190; sc.near = 10; sc.far = 650;
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);

  // Ocean: large single plane with subtle specular response.
  const seaMaterial = new THREE.MeshStandardMaterial({ color: env.sea, roughness: 0.28, metalness: 0.12, envMapIntensity: 0.35 });
  seaMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uSkyStrikeTime = { value: 0 };
    shader.vertexShader = 'uniform float uSkyStrikeTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.y += sin(position.x * 0.018 + uSkyStrikeTime * 0.65) * 0.20 + cos(position.y * 0.022 + uSkyStrikeTime * 0.48) * 0.13;`);
    seaMaterial.userData.shader = shader;
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), seaMaterial);
  sea.rotation.x = -Math.PI / 2; sea.position.y = -1.2; sea.receiveShadow = true; scene.add(sea);

  // Island terrain height is shared by rendered mesh and flight collision query.
  const terrainHeight = (x, z) => {
    const r = Math.hypot(x, z);
    if (r >= 190) return -2;
    const plateau = 14;
    const beach = 2.0 + 12 * (1 - smooth(158, 190, r));
    const hillA = 34 * Math.exp(-(((x-105)/43)**2 + ((z+70)/58)**2));
    const hillB = 24 * Math.exp(-(((x+112)/48)**2 + ((z-88)/54)**2));
    const inland = plateau + hillA + hillB;
    return r < 145 ? inland : (r < 190 ? beach + (inland-2)* (1-smooth(145,190,r)) : -2);
  };

  const terrainGeo = new THREE.PlaneGeometry(380, 380, 90, 90);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  const colors = [];
  const cLow = new THREE.Color(0x8a7652), cGrass = new THREE.Color(0x52633b), cHill = new THREE.Color(0x46513a), cBeach = new THREE.Color(0xb5a078);
  for (let i=0; i<pos.count; i++) {
    const x=pos.getX(i), z=pos.getZ(i), h=terrainHeight(x,z);
    pos.setY(i,h);
    const r=Math.hypot(x,z);
    let c = r>153 ? cBeach.clone().lerp(cGrass, smooth(157,181,r)) : cGrass.clone().lerp(cHill, clamp((h-14)/42,0,0.7));
    const variation = 0.96 + 0.04*Math.sin(x*0.13)*Math.cos(z*0.11);
    c.multiplyScalar(variation); colors.push(c.r,c.g,c.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  terrainGeo.computeVertexNormals();
  // Tiny deterministic albedo texture adds soil/grass breakup without external assets.
  const texSize = 128, texData = new Uint8Array(texSize * texSize * 4);
  let texSeed = 91371;
  const texRand = () => { texSeed = (texSeed * 1664525 + 1013904223) >>> 0; return texSeed / 4294967296; };
  for (let i = 0; i < texSize * texSize; i++) {
    const n = 0.78 + texRand() * 0.38;
    const patch = texRand() > 0.91 ? 1.18 : 1;
    texData[i * 4] = Math.min(255, 190 * n * patch);
    texData[i * 4 + 1] = Math.min(255, 190 * n * patch);
    texData[i * 4 + 2] = Math.min(255, 190 * n * patch);
    texData[i * 4 + 3] = 255;
  }
  const terrainTexture = new THREE.DataTexture(texData, texSize, texSize, THREE.RGBAFormat);
  terrainTexture.wrapS = terrainTexture.wrapT = THREE.RepeatWrapping;
  terrainTexture.repeat.set(9, 9);
  terrainTexture.magFilter = THREE.LinearFilter;
  terrainTexture.minFilter = THREE.LinearMipmapLinearFilter;
  terrainTexture.generateMipmaps = true;
  terrainTexture.colorSpace = THREE.SRGBColorSpace;
  terrainTexture.needsUpdate = true;
  const terrainMaterial = new THREE.MeshStandardMaterial({ map: terrainTexture, vertexColors:true, roughness:1, metalness:0, flatShading:false });
  const terrain = new THREE.Mesh(terrainGeo, terrainMaterial);
  terrain.receiveShadow=true; terrain.castShadow=true; scene.add(terrain);

  const mat = (color, roughness=0.9, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
  const concrete=mat(0x777970), darkConcrete=mat(0x393d3a), sand=mat(0xa99a72), olive=mat(0x46503a), roof=mat(0x555b52), glass= new THREE.MeshStandardMaterial({color:0x9ab0ad,roughness:0.28,metalness:0.25});
  const boxes=[];
  const addBox=(w,h,d,x,z,material,base=14)=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material); m.position.set(x,base+h/2,z); m.castShadow=true; m.receiveShadow=true; scene.add(m);
    boxes.push({x,z,hw:w/2+2,hd:d/2+2,top:base+h}); return m;
  };
  // Main runway, taxiway and runway edge/center markings.
  const runway=new THREE.Mesh(new THREE.BoxGeometry(28,0.38,170),darkConcrete); runway.position.set(-42,14.15,8); runway.receiveShadow=true; scene.add(runway);
  const stripeMat=mat(0xd8d5b9,1);
  for(let z=-68; z<88; z+=18){ const s=new THREE.Mesh(new THREE.BoxGeometry(0.65,0.12,8),stripeMat); s.position.set(-42,14.4,z); scene.add(s); }
  for(const x of [-55.2,-28.8]) { const edge=new THREE.Mesh(new THREE.BoxGeometry(0.45,0.1,160),stripeMat); edge.position.set(x,14.38,8); scene.add(edge); }
  const taxi=new THREE.Mesh(new THREE.BoxGeometry(12,0.25,75),concrete); taxi.position.set(-14,14.12,30); scene.add(taxi);

  // Hangars with simple roof, front opening and side walls.
  const addHangar=(x,z)=>{
    addBox(25,10,30,x,z,concrete);
    const opening=new THREE.Mesh(new THREE.BoxGeometry(18,7.5,0.25),darkConcrete); opening.position.set(x,17.8,z+15.12); scene.add(opening);
    const r=new THREE.Mesh(new THREE.BoxGeometry(27,1.2,32),roof); r.position.set(x,24.8,z); r.castShadow=true; scene.add(r);
    const trim=new THREE.Mesh(new THREE.BoxGeometry(19,0.35,0.4),sand); trim.position.set(x,22.2,z+15.3); scene.add(trim);
  };
  addHangar(20,30); addHangar(20,-12);
  addBox(13,7,14,48,62,sand); // operations building
  addBox(9,19,9,58,20,concrete); // control tower shaft
  const cab=new THREE.Mesh(new THREE.BoxGeometry(12,5,12),glass); cab.position.set(58,28.5,20); cab.castShadow=true; scene.add(cab);
  const cabRoof=new THREE.Mesh(new THREE.BoxGeometry(13,0.8,13),roof); cabRoof.position.set(58,31.4,20); scene.add(cabRoof);
  addBox(18,5,12,-80,-60,olive); // barracks
  addBox(12,4,10,-104,-42,sand); // utility building

  // Radar installation: visible landmark and target location near the mission objective.
  const radarBase=new THREE.Mesh(new THREE.CylinderGeometry(5,6,2,12),concrete); radarBase.position.set(0,15,40); radarBase.castShadow=true; scene.add(radarBase);
  const mast=new THREE.Mesh(new THREE.CylinderGeometry(0.45,0.7,8,8),roof); mast.position.set(0,20,40); scene.add(mast);
  const dish=new THREE.Mesh(new THREE.SphereGeometry(4,14,8,0,Math.PI*2,0,Math.PI/2),mat(0x9a9b8c,0.55,0.35));
  dish.position.set(0,25,40); dish.rotation.x=Math.PI; dish.castShadow=true; scene.add(dish);
  const dishRim=new THREE.Mesh(new THREE.TorusGeometry(4,0.18,5,18),roof); dishRim.position.set(0,25,40); dishRim.rotation.x=Math.PI/2; scene.add(dishRim);

  // Small fuel tanks, crates and perimeter barriers add base scale without heavy meshes.
  for(const [x,z] of [[-5,78],[8,78],[72,54],[-76,18]]){
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(3,3,7,10),mat(0x68736b)); tank.position.set(x,17.5,z); tank.castShadow=true; scene.add(tank);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(3,3,0.35,10),roof); cap.position.set(x,21.1,z); scene.add(cap);
  }
  for(let i=0;i<10;i++){
    const b=new THREE.Mesh(new THREE.BoxGeometry(3,2,2),sand); b.position.set(75+(i%5)*4,15, -35+Math.floor(i/5)*5); b.castShadow=true; scene.add(b);
  }

  // Deterministic low-count vegetation with InstancedMesh for draw-call efficiency.
  let seed=24681357; const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const treeGeo=new THREE.ConeGeometry(2.2,8,5); treeGeo.translate(0,4,0);
  const treeMat=mat(0x344b32,1);
  const trees=new THREE.InstancedMesh(treeGeo,treeMat,150); const dummy=new THREE.Object3D(); let count=0;
  for(let i=0;i<150;i++){
    const a=rand()*Math.PI*2, r=82+rand()*62, x=Math.cos(a)*r, z=Math.sin(a)*r;
    // Keep the airbase/runway corridor open and uncluttered.
    if((x>-115&&x<72&&z>-90&&z<92) || Math.hypot(x,z)>148) continue;
    dummy.position.set(x,terrainHeight(x,z),z); const s=0.75+rand()*0.8; dummy.scale.set(s,s,s); dummy.rotation.y=rand()*Math.PI*2; dummy.updateMatrix(); trees.setMatrixAt(count++,dummy.matrix);
  }
  trees.count=count; trees.castShadow=false; trees.receiveShadow=true; scene.add(trees);
  // Low-poly ground shrubs, batched into one draw call for mobile efficiency.
  const shrubGeo = new THREE.IcosahedronGeometry(1.25, 0);
  const shrubMat = mat(0x405438, 1);
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, 260);
  let shrubCount = 0;
  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2, r = 92 + rand() * 50;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if ((x > -115 && x < 72 && z > -90 && z < 92) || Math.hypot(x, z) > 146) continue;
    const scale = 0.45 + rand() * 0.55;
    dummy.position.set(x, terrainHeight(x, z) + 0.45, z);
    dummy.scale.set(scale * 1.2, scale * 0.65, scale);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.updateMatrix(); shrubs.setMatrixAt(shrubCount++, dummy.matrix);
  }
  shrubs.count = shrubCount; shrubs.castShadow = false; shrubs.receiveShadow = true; scene.add(shrubs);

  // Rocky hill outcrops on the island rim; low polygon count and static meshes.
  const rockMat=mat(0x555747,1);
  for(const [x,z,s] of [[-132,100,1],[122,-92,1.2],[110,108,0.9],[-120,-110,0.85]]){
    const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(15*s,0),rockMat); rock.position.set(x,terrainHeight(x,z)+7*s,z); rock.scale.set(1.4,0.8,1); rock.castShadow=true; scene.add(rock);
  }

  // Collision height includes terrain and building roofs; sea remains at zero.
  const heightAt=(x,z)=>{
    let h=Math.max(0,terrainHeight(x,z));
    for(const b of boxes) if(Math.abs(x-b.x)<b.hw && Math.abs(z-b.z)<b.hd && b.top>h) h=b.top;
    return h;
  };
  const update = (time) => {
    const shader = seaMaterial.userData.shader;
    if (shader) shader.uniforms.uSkyStrikeTime.value = time;
  };
  return { sun, heightAt, update, sea, terrain, trees, shrubs };
}
