import * as THREE from 'three';

const STORAGE_KEY = 'skystrike_campaign_v1';

export class CampaignSystem {
  constructor(scene, mission, targeting, onComplete) {
    this.scene = scene;
    this.mission = mission;
    this.targeting = targeting;
    this.onComplete = onComplete;
    this.index = 0;
    this.finished = false;
    this.elapsed = 0;
    this.pickup = null;
    this.pickupLight = null;
    this.progress = this.readProgress();
    this.createUI();
    this.createPickup();
    this.render();
  }

  readProgress() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return { completed: Array.isArray(value.completed) ? value.completed : [], xp: Number(value.xp) || 0, bestTime: value.bestTime || {} };
    } catch { return { completed: [], xp: 0, bestTime: {} }; }
  }

  saveProgress() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress)); } catch { /* storage may be unavailable */ }
  }

  createUI() {
    this.panel = document.createElement('section');
    this.panel.id = 'missionPanel';
    this.panel.innerHTML = '<div class="missionEyebrow">ACTIVE OPERATION <span id="missionNumber">01</span></div><div id="missionTitle"></div><div id="missionObjective"></div><div class="missionProgress"><i id="missionProgressFill"></i></div><div class="missionFooter"><span id="missionStep">OBJECTIVE 1/3</span><span id="missionState">IN PROGRESS</span></div>';
    document.body.appendChild(this.panel);
    this.titleEl = this.panel.querySelector('#missionTitle');
    this.objectiveEl = this.panel.querySelector('#missionObjective');
    this.progressEl = this.panel.querySelector('#missionProgressFill');
    this.stepEl = this.panel.querySelector('#missionStep');
    this.stateEl = this.panel.querySelector('#missionState');

    this.result = document.createElement('div');
    this.result.id = 'missionResult';
    this.result.className = 'hidden';
    this.result.innerHTML = '<div class="resultKicker">OPERATION REPORT</div><div class="resultTitle">MISSION COMPLETE</div><div id="resultDetails"></div><button id="missionContinue">RETURN TO FLIGHT</button>';
    document.body.appendChild(this.result);
    this.result.querySelector('#missionContinue').addEventListener('click', () => this.result.classList.add('hidden'));
  }

  createPickup() {
    const objective = this.mission.objectives.find(o => o.type === 'pickup');
    if (!objective || !objective.position) return;
    const p = objective.position;
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, .22, 6, 24), new THREE.MeshBasicMaterial({ color: 0xe6c85b }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = .25;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), new THREE.MeshStandardMaterial({ color: 0xd8c45d, emissive: 0x6e5512, emissiveIntensity: 1.1, roughness: .4 }));
    core.position.y = 2.2;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.18, .7, 9, 7, 1, true), new THREE.MeshBasicMaterial({ color: 0xe6d17a, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 5;
    group.add(ring, core, beam);
    group.position.set(p.x, p.y || 0, p.z);
    group.visible = false;
    this.scene.add(group);
    this.pickup = group;
    this.pickupCore = core;
  }

  current() { return this.mission.objectives[this.index] || null; }

  update(dt, position) {
    if (this.finished) return;
    this.elapsed += dt;
    const objective = this.current();
    if (!objective) return;
    if (this.pickup?.visible) this.pickupCore.rotation.y += dt * 1.5;
    if (objective.type === 'reach') {
      const target = this.targeting.targets.find(t => t.id === objective.target);
      if (target && position.distanceTo(target.group.position) <= (objective.radius || 90)) this.advance();
    } else if (objective.type === 'destroy') {
      const target = this.targeting.targets.find(t => t.id === objective.target);
      if (target?.destroyed) {
        if (this.pickup) this.pickup.visible = true;
        this.advance();
      }
    } else if (objective.type === 'pickup') {
      const p = objective.position;
      if (p && Math.hypot(position.x - p.x, position.z - p.z) <= (objective.radius || 12) && position.y <= (objective.maxAltitude || 45)) this.complete();
    }
  }

  advance() {
    this.index++;
    if (this.index >= this.mission.objectives.length) this.complete();
    else this.render();
  }

  render() {
    const objective = this.current();
    this.titleEl.textContent = this.mission.title.toUpperCase();
    if (!objective) return;
    this.objectiveEl.textContent = objective.text;
    this.stepEl.textContent = `OBJECTIVE ${this.index + 1}/${this.mission.objectives.length}`;
    this.progressEl.style.width = `${(this.index / this.mission.objectives.length) * 100}%`;
    this.stateEl.textContent = objective.type === 'reach' ? 'NAVIGATE' : objective.type === 'destroy' ? 'ENGAGE' : 'RECOVER';
  }

  complete() {
    if (this.finished) return;
    this.finished = true;
    const id = this.mission.id;
    const firstClear = !this.progress.completed.includes(id);
    if (firstClear) this.progress.completed.push(id);
    const reward = firstClear ? (this.mission.rewardXP || 500) : 100;
    this.progress.xp += reward;
    this.progress.bestTime[id] = this.progress.bestTime[id] ? Math.min(this.progress.bestTime[id], Math.round(this.elapsed)) : Math.round(this.elapsed);
    this.saveProgress();
    this.progressEl.style.width = '100%';
    this.stateEl.textContent = 'COMPLETE';
    this.result.querySelector('#resultDetails').textContent = `${this.mission.title}\nTIME  ${Math.floor(this.elapsed / 60)}:${String(Math.floor(this.elapsed % 60)).padStart(2, '0')}\nREWARD  +${reward} XP\nCAMPAIGN XP  ${this.progress.xp}`;
    this.result.classList.remove('hidden');
    this.onComplete?.({ mission: id, reward, xp: this.progress.xp, firstClear });
  }

  dispose() {
    if (this.pickup) { this.scene.remove(this.pickup); this.pickup.traverse(o => { o.geometry?.dispose?.(); if (o.material) o.material.dispose?.(); }); }
    this.panel?.remove();
    this.result?.remove();
  }
}
