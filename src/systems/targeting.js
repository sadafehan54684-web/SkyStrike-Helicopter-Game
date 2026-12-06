import * as THREE from 'three';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export class TargetingSystem {
  constructor(scene, mission, unitDefs) {
    this.scene=scene; this.targets=[]; this.selectedIndex=-1; this.lock=0; this.lockDuration=1.15; this.maxLockRange=900; this.maxLockAngle=0.42;
    this.radarRange=1000; this.tmp=new THREE.Vector3(); this.aimForward=new THREE.Vector3(); this.wreckEffects=[]; this.maxWreckEffects=24;
    for (const spec of mission.units) {
      const def=unitDefs[spec.unit]; if(!def) continue;
      const group=new THREE.Group();
      const baseY=def.category==='ship' ? 0.4 : (spec.y ?? 14);
      group.position.set(spec.x,baseY,spec.z);
      const mat=new THREE.MeshStandardMaterial({color:def.category==='air'?0x344b35:(def.category==='ship'?0x39434a:0x55534b),roughness:.88});
      const dark=new THREE.MeshStandardMaterial({color:0x252a25,roughness:.9});
      const metal=new THREE.MeshStandardMaterial({color:0x68716d,roughness:.72,metalness:.22});
      const add=(geo,material,x,y,z,rotation=null)=>{const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);if(rotation)m.rotation.set(...rotation);m.castShadow=true;m.receiveShadow=true;group.add(m);return m;};
      if(def.category==='ground'){
        // Compact tank: hull, tracks, turret, barrel and road wheels.
        add(new THREE.BoxGeometry(5.8,1.35,7.6),mat,0,1.25,0);
        for(const side of [-1,1]){add(new THREE.BoxGeometry(.65,1.35,7.1),dark,side*2.8,1.0,0);for(let z=-2.5;z<=2.6;z+=1.25)add(new THREE.CylinderGeometry(.48,.48,.22,8),metal,side*3.15,.85,z,[0,0,Math.PI/2]);}
        const turret=add(new THREE.CylinderGeometry(1.35,1.55,1.05,10),dark,0,2.25,-.2); turret.name='turret';
        add(new THREE.CylinderGeometry(.19,.19,4.2,7),metal,0,2.35,-2.45,[Math.PI/2,0,0]);
      } else if(def.category==='vehicle'){
        add(new THREE.BoxGeometry(4.2,1.8,6.5),mat,0,1.7,0);
        add(new THREE.BoxGeometry(3.7,1.3,2.5),metal,0,3.0,-.35);
        add(new THREE.BoxGeometry(4.25,.35,1.0),dark,0,2.55,-2.4);
        for(const side of [-1,1])for(const z of [-2.1,0,2.1])add(new THREE.CylinderGeometry(.62,.62,.42,8),dark,side*2.0,1.0,z,[0,0,Math.PI/2]);
      } else if(def.category==='ship'){
        // Low-poly patrol vessel/destroyer silhouette, positioned on the sea.
        add(new THREE.BoxGeometry(12,2.0,38),dark,0,1.0,0,[0,0,0]);
        add(new THREE.BoxGeometry(9,1.0,28),mat,0,2.0,0);
        add(new THREE.BoxGeometry(5.5,3.0,7),metal,0,3.6,-5);
        add(new THREE.BoxGeometry(3.0,4.5,3.2),mat,0,5.7,-7);
        add(new THREE.CylinderGeometry(.22,.22,6,6),dark,0,9.0,-7);
        add(new THREE.BoxGeometry(2.2,1.2,4),metal,0,3.1,10);
      } else if(def.category==='structure'){
        add(new THREE.CylinderGeometry(1.4,2,2,8),dark,0,1,0);
        add(new THREE.CylinderGeometry(.45,.7,8,8),metal,0,5,0);
        add(new THREE.SphereGeometry(3,10,7,0,Math.PI*2,0,Math.PI*.55),mat,0,9,0,[-.4,0,0]);
      } else {
        add(new THREE.BoxGeometry(3.4,1.35,7.2),mat,0,2,0);
        add(new THREE.BoxGeometry(14,.14,.55),dark,0,3.15,0);
        add(new THREE.BoxGeometry(.35,.35,5.5),mat,0,2,5);
      }
      group.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}}); scene.add(group);
      this.targets.push({id:`${spec.unit}_${this.targets.length+1}`,name:def.name,category:def.category,group,hp:def.hp,maxHp:def.hp,alive:true,destroyed:false,def,damageStage:0,wreckSmoke:[]});
    }
    this.createRadar();
  }
  createRadar(){
    const el=document.createElement('div'); el.id='radarPanel'; el.innerHTML='<div class="radarTitle">RADAR <span id="radarRange">1.0 KM</span></div><canvas id="radarCanvas" width="112" height="112"></canvas>';
    document.body.appendChild(el);
    const panel=document.createElement('div'); panel.id='targetPanel'; panel.innerHTML='<div class="targetTop"><span>TARGET</span><span id="lockState">SEARCHING</span></div><div id="targetName">NO TARGET</div><div class="targetBar"><i id="targetHealth"></i></div><div class="targetMeta"><span id="targetDistance">-- m</span><div id="lockBar"><i id="lockFill"></i></div></div><div class="targetActions"><button type="button" id="cycleTarget">NEXT</button><button type="button" id="lockTarget">LOCK</button></div>';
    document.body.appendChild(panel);
    const c=document.getElementById('radarCanvas'); this.ctx=c.getContext('2d');
    this.radarCanvas=c;
    this.uiTimer=0;
    this.radarRangeEl=document.getElementById('radarRange'); this.targetNameEl=document.getElementById('targetName'); this.targetHealthEl=document.getElementById('targetHealth'); this.targetDistanceEl=document.getElementById('targetDistance'); this.lockStateEl=document.getElementById('lockState'); this.lockFillEl=document.getElementById('lockFill');
    document.getElementById('cycleTarget').addEventListener('click',()=>{this.nextTarget();this.uiTimer=1;});
    document.getElementById('lockTarget').addEventListener('click',()=>{this.manualLock=true;this.uiTimer=1;});
  }
  get selected(){return this.targets[this.selectedIndex]||null;}
  nextTarget(){const alive=this.targets.map((t,i)=>t.alive?i:-1).filter(i=>i>=0); if(!alive.length){this.selectedIndex=-1;return;} const at=alive.indexOf(this.selectedIndex); this.selectedIndex=alive[(at+1)%alive.length]; this.lock=0; this.manualLock=true;}
  chooseNearest(pos,forward){let best=-1,score=Infinity; for(let i=0;i<this.targets.length;i++){const t=this.targets[i];if(!t.alive)continue;const d=pos.distanceTo(t.group.position);if(d>this.maxLockRange)continue;this.tmp.subVectors(t.group.position,pos).normalize();const dot=this.tmp.dot(forward);if(dot<Math.cos(this.maxLockAngle))continue;const s=d+(1-dot)*300;if(s<score){score=s;best=i;}} if(best>=0&&this.selectedIndex<0)this.selectedIndex=best;}
  update(dt,pos,yaw,heli,aimDir=null){
    if(aimDir){this.aimForward.copy(aimDir).normalize();}else{this.aimForward.set(Math.sin(yaw),0,Math.cos(yaw));}
    const forward=this.aimForward;
    this.chooseNearest(pos,forward);let t=this.selected;let inCone=false,dist=0;
    if(t&&t.alive){dist=pos.distanceTo(t.group.position);this.tmp.subVectors(t.group.position,pos).normalize();inCone=this.tmp.dot(forward)>Math.cos(this.maxLockAngle)&&dist<=this.maxLockRange;}
    if(t&&t.alive&&inCone&&(this.manualLock||true))this.lock=Math.min(1,this.lock+dt/this.lockDuration);else this.lock=Math.max(0,this.lock-dt*1.6);
    if(t&&!t.alive){this.selectedIndex=-1;this.lock=0;}
    this.manualLock=false;
    this.uiTimer += dt;
    if (this.uiTimer >= 0.065) {
      this.uiTimer = 0;
      this.drawRadar(pos,yaw);
      this.updatePanel(pos,t,dist);
    }
  }
  updatePanel(pos,t,d){this.targetNameEl.textContent=t&&t.alive?t.name.toUpperCase():'NO TARGET';this.targetHealthEl.style.width=t&&t.alive?`${100*t.hp/t.maxHp}%`:'0%';this.targetDistanceEl.textContent=t&&t.alive?`${Math.round(d)} m`:'-- m';this.lockFillEl.style.width=`${this.lock*100}%`;this.lockStateEl.textContent=this.lock>=1?'LOCKED':(t&&t.alive?'LOCKING':'SCAN');this.lockStateEl.classList.toggle('locked',this.lock>=1);}
  drawRadar(pos,yaw){const c=this.ctx,w=c.width,h=c.height,cx=w/2,cy=h/2,r=46; c.clearRect(0,0,w,h);c.fillStyle='rgba(3,18,15,.9)';c.beginPath();c.arc(cx,cy,r+5,0,Math.PI*2);c.fill();c.strokeStyle='rgba(110,190,145,.5)';c.lineWidth=1;for(const f of [.35,.7,1]){c.beginPath();c.arc(cx,cy,r*f,0,Math.PI*2);c.stroke();}c.beginPath();c.moveTo(cx-r,cy);c.lineTo(cx+r,cy);c.moveTo(cx,cy-r);c.lineTo(cx,cy+r);c.stroke();
    const co=Math.cos(-yaw),si=Math.sin(-yaw);for(const t of this.targets){if(!t.alive)continue;const dx=t.group.position.x-pos.x,dz=t.group.position.z-pos.z;const rx=dx*co-dz*si,rz=dx*si+dz*co;const scale=r/this.radarRange;const x=cx+rx*scale,y=cy-rz*scale;if(Math.hypot(x-cx,y-cy)>r)continue;c.fillStyle=t===this.selected?'#ffd45c':'#ff6255';c.beginPath();c.arc(x,y,t===this.selected?3.2:2.4,0,Math.PI*2);c.fill();}
    c.fillStyle='#72e6a0';c.beginPath();c.moveTo(cx,cy-5);c.lineTo(cx-3.5,cy+4);c.lineTo(cx+3.5,cy+4);c.closePath();c.fill();}
  damage(target,amount){
    if(!target||!target.alive)return false;
    target.hp=Math.max(0,target.hp-amount);
    const ratio=target.hp/target.maxHp;
    const stage=ratio<=0.01?3:(ratio<=0.35?2:(ratio<=0.7?1:0));
    if(stage>target.damageStage){target.damageStage=stage;this.applyDamageVisual(target,stage);}
    if(target.hp===0){target.alive=false;target.destroyed=true;this.createWreck(target);if(target===this.selected){this.selectedIndex=-1;this.lock=0;}return true;}
    return false;
  }
  applyDamageVisual(target,stage){
    target.group.traverse(o=>{if(!o.isMesh)return;const m=o.material;if(m&&m.color){m.color.lerp(new THREE.Color(stage===1?0x665c4d:0x292b29),stage===1?.18:.34);m.needsUpdate=true;}});
    target.group.scale.setScalar(stage===1?0.985:0.96);
  }
  createWreck(target){
    target.group.rotation.z += target.category==='ship'?0.035:0.12;
    target.group.rotation.x += target.category==='ship'?0.025:0.08;
    target.group.traverse(o=>{if(o.isMesh&&o.material?.color){o.material.color.lerp(new THREE.Color(0x292522),0.62);o.material.roughness=1;}});
    const fireMat=new THREE.MeshBasicMaterial({color:0xff6b22,transparent:true,opacity:.78,depthWrite:false});
    const smokeMat=new THREE.MeshBasicMaterial({color:0x555b5b,transparent:true,opacity:.34,depthWrite:false});
    const fire=new THREE.Mesh(new THREE.SphereGeometry(target.category==='ship'?2.0:1.1,7,6),fireMat);
    const smoke=new THREE.Mesh(new THREE.SphereGeometry(target.category==='ship'?2.8:1.6,7,6),smokeMat);
    fire.position.set(0,target.category==='ship'?3.8:3.0,0);smoke.position.copy(fire.position).y+=2.1;
    target.group.add(fire,smoke);target.wreckSmoke.push({fire,smoke,phase:Math.random()*6});
  }
  updateWreckEffects(dt){
    for(const t of this.targets){if(!t.destroyed||!t.wreckSmoke.length)continue;for(const fx of t.wreckSmoke){fx.phase+=dt;fx.fire.scale.setScalar(.82+Math.sin(fx.phase*8)*.18);fx.fire.material.opacity=.62+Math.sin(fx.phase*7)*.12;fx.smoke.position.y+=dt*.42;if(fx.smoke.position.y>11)fx.smoke.position.y=4.5;fx.smoke.scale.setScalar(1+((fx.smoke.position.y-4.5)/7)*.8);}}
  }
  dispose(){const a=document.getElementById('radarPanel'),b=document.getElementById('targetPanel');a?.remove();b?.remove();}

}
