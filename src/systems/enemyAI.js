import * as THREE from 'three';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// Lightweight enemy behavior: deterministic update, capped hostile projectiles.
export class EnemyAISystem {
  constructor(scene, targeting, onPlayerDamage) {
    this.scene=scene; this.targeting=targeting; this.onPlayerDamage=onPlayerDamage;
    this.shots=[]; this.maxShots=12; this.clock=0;
    this.playerPos=new THREE.Vector3(); this.tmp=new THREE.Vector3();
    this.sharedGeo=new THREE.SphereGeometry(0.32,6,5);
    this.sharedMat=new THREE.MeshBasicMaterial({color:0xff684b});
    this.playerHp=100; this.maxPlayerHp=100; this.damageCooldown=0;
    this.shotsFired=0; this.hits=0; this.activeEnemies=0; this.lastThreat='NONE';
    this.aiStates=new Map();
    for(const t of targeting.targets){
      this.aiStates.set(t,{fire:1.2+Math.random()*1.8,phase:Math.random()*Math.PI*2,origin:t.group.position.clone()});
    }
    this.createHud();
    this.updateHud();
  }
  createHud(){
    const el=document.createElement('div');el.id='playerHealthPanel';
    el.innerHTML='<div><span>HELICOPTER INTEGRITY</span><b id="playerHpText">100%</b></div><div class="playerHpTrack"><i id="playerHpFill"></i></div><div id="incomingAlert">HOSTILE ACTIVITY</div>';
    document.body.appendChild(el);this.hpText=document.getElementById('playerHpText');this.hpFill=document.getElementById('playerHpFill');this.alert=document.getElementById('incomingAlert');
  }
  update(dt,playerPos,playerYaw){
    this.clock+=dt;this.damageCooldown=Math.max(0,this.damageCooldown-dt);this.alertTimer=Math.max(0,this.alertTimer-dt);if(this.alertTimer===0)this.alert?.classList.remove('hit');this.playerPos.copy(playerPos);
    this.activeEnemies=0; this.lastThreat='NONE';
    for(const t of this.targeting.targets){
      if(!t.alive)continue;this.activeEnemies++;const s=this.aiStates.get(t);if(!s)continue;
      s.fire-=dt;
      const dist=t.group.position.distanceTo(playerPos);
      if(dist < 520 && dist < (this.lastThreat==='NONE'?Infinity:520)) this.lastThreat=t.category==='air'?'AIR CONTACT':'GROUND CONTACT';
      if(t.category==='ground'){
        // Face the helicopter with the tank turret; keep the vehicle body stationary.
        const dx=playerPos.x-t.group.position.x,dz=playerPos.z-t.group.position.z;
        const turret=t.group.children[1];if(turret)turret.rotation.y=Math.atan2(dx,dz)-t.group.rotation.y;
      } else if(t.category==='air'){
        // Enemy helicopter performs a compact strafing orbit around its patrol point.
        s.phase+=dt*0.24;
        t.group.position.x=s.origin.x+Math.sin(s.phase)*24;
        t.group.position.z=s.origin.z+Math.cos(s.phase)*18;
        t.group.position.y=24+Math.sin(s.phase*1.7)*4;
        t.group.rotation.y=Math.atan2(playerPos.x-t.group.position.x,playerPos.z-t.group.position.z);
        const rotor=t.group.children[1];if(rotor)rotor.rotation.y+=dt*18;
      }
      const range=t.category==='air'?520:360;
      if(dist<range&&s.fire<=0&&this.shots.length<this.maxShots){
        s.fire=t.category==='air'?2.3:3.1;
        this.spawnShot(t,playerPos);
      }
    }
    for(let i=this.shots.length-1;i>=0;i--){
      const p=this.shots[i];p.life-=dt;p.mesh.position.addScaledVector(p.dir,p.speed*dt);
      if(p.mesh.position.distanceTo(playerPos)<4&&this.damageCooldown<=0&&this.playerHp>0){
        const previousHp=this.playerHp;this.playerHp=Math.max(0,this.playerHp-p.damage);this.damageCooldown=0.32;this.updateHud();this.hits++;this.onPlayerDamage?.(previousHp-this.playerHp);
        this.alert?.classList.add('hit');this.alertTimer=0.18;if(this.playerHp<=0)this.destroyed=true;
        this.removeShot(i);continue;
      }
      if(p.life<=0||p.mesh.position.y<0)this.removeShot(i);
    }
  }
  spawnShot(enemy,playerPos){
    const start=enemy.group.position.clone();start.y+=enemy.category==='air'?1.5:2.4;
    const aim=playerPos.clone();aim.y+=1;const dir=aim.sub(start).normalize();
    const mesh=new THREE.Mesh(this.sharedGeo,this.sharedMat);mesh.position.copy(start);this.scene.add(mesh);
    this.shots.push({mesh,dir,speed:enemy.category==='air'?105:82,life:Math.min(7,start.distanceTo(playerPos)/82+1),damage:enemy.category==='air'?5:4});
    this.shotsFired++;
  }
  getDiagnostics(){return {activeEnemies:this.activeEnemies,activeShots:this.shots.length,shotsFired:this.shotsFired,hits:this.hits,playerHp:this.playerHp,threat:this.lastThreat,destroyed:this.destroyed};
  }
  removeShot(i){const p=this.shots[i];this.scene.remove(p.mesh);this.shots.splice(i,1);}
  updateHud(){if(this.hpText)this.hpText.textContent=`${Math.ceil(this.playerHp)}%`;if(this.hpFill)this.hpFill.style.width=`${this.playerHp}%`;if(this.alert)this.alert.textContent=this.destroyed?'HELICOPTER DISABLED':'HOSTILE ACTIVITY';}
  dispose(){for(const p of this.shots)this.scene.remove(p.mesh);this.shots.length=0;document.getElementById('playerHealthPanel')?.remove();this.sharedGeo.dispose();this.sharedMat.dispose();}
}
