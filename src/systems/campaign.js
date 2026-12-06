import * as THREE from 'three';

const STORAGE_KEY = 'skystrike_campaign_v1';
const RANKS = [
  { name: 'CADET', xp: 0 },
  { name: 'PILOT', xp: 500 },
  { name: 'FLIGHT OFFICER', xp: 1200 },
  { name: 'CAPTAIN', xp: 2500 },
  { name: 'MAJOR', xp: 5000 },
  { name: 'COLONEL', xp: 9000 },
  { name: 'ACE COMMANDER', xp: 15000 },
];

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
    this.progress.totalSorties += 1;
    this.killsSeen = new Set();
    this.saveTimer = 0;
    this.createUI();
    this.createPickup();
    this.render();
    this.renderProfile();
    this.saveProgress();
  }

  readProgress() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        completed: Array.isArray(value.completed) ? value.completed : [],
        xp: Number(value.xp) || 0,
        bestTime: value.bestTime || {},
        totalSorties: Number(value.totalSorties) || 0,
        totalKills: Number(value.totalKills) || 0,
        totalFlightSeconds: Number(value.totalFlightSeconds) || 0,
        medals: Array.isArray(value.medals) ? value.medals : [],
      };
    } catch {
      return { completed: [], xp: 0, bestTime: {}, totalSorties: 0, totalKills: 0, totalFlightSeconds: 0, medals: [] };
    }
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

    this.profile = document.createElement('section');
    this.profile.id = 'pilotProfile';
    this.profile.className = 'hidden';
    this.profile.innerHTML = '<div class="profileHead"><span>PILOT RECORD</span><button id="profileClose" aria-label="Close profile">CLOSE</button></div><div id="profileRank"></div><div class="profileXpTrack"><i id="profileXpFill"></i></div><div id="profileXpText"></div><div class="profileStats"><div><b id="profileMissions">0</b><span>MISSIONS</span></div><div><b id="profileKills">0</b><span>TARGETS</span></div><div><b id="profileTime">0m</b><span>FLIGHT TIME</span></div></div><div class="profileMedalTitle">MEDALS EARNED</div><div id="profileMedals"></div>';
    document.body.appendChild(this.profile);
    this.profile.querySelector('#profileClose').addEventListener('click', () => this.profile.classList.add('hidden'));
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
    this.progress.totalFlightSeconds += dt;
    this.saveTimer += dt;
    for (const target of this.targeting.targets) {
      if (target.destroyed && !this.killsSeen.has(target.id)) {
        this.killsSeen.add(target.id);
        this.progress.totalKills += 1;
      }
    }
    if (this.saveTimer >= 5) {
      this.saveTimer = 0;
      this.saveProgress();
      this.renderProfile();
    }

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

  getRank() {
    let rank = RANKS[0];
    for (const item of RANKS) if (this.progress.xp >= item.xp) rank = item;
    return rank;
  }

  renderProfile() {
    if (!this.profile) return;
    const rank = this.getRank();
    const next = RANKS.find(item => item.xp > this.progress.xp);
    const progress = next ? Math.max(0, Math.min(100, ((this.progress.xp - rank.xp) / (next.xp - rank.xp)) * 100)) : 100;
    this.profile.querySelector('#profileRank').textContent = rank.name;
    this.profile.querySelector('#profileXpFill').style.width = `${progress}%`;
    this.profile.querySelector('#profileXpText').textContent = next ? `${this.progress.xp} XP  •  ${next.xp - this.progress.xp} XP TO ${next.name}` : `${this.progress.xp} XP  •  MAX RANK`;
    this.profile.querySelector('#profileMissions').textContent = this.progress.completed.length;
    this.profile.querySelector('#profileKills').textContent = this.progress.totalKills;
    const minutes = Math.floor(this.progress.totalFlightSeconds / 60);
    this.profile.querySelector('#profileTime').textContent = minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    const medals = this.profile.querySelector('#profileMedals');
    medals.replaceChildren();
    if (!this.progress.medals.length) { medals.textContent = 'NO MEDALS YET'; return; }
    for (const medal of this.progress.medals) {
      const item = document.createElement('div');
      item.className = 'profileMedal';
      const title = document.createElement('b'); title.textContent = medal.title;
      const desc = document.createElement('span'); desc.textContent = medal.description;
      item.append(title, desc);
      medals.appendChild(item);
    }
  }

  toggleProfile() {
    this.profile?.classList.toggle('hidden');
    this.renderProfile();
  }

  complete() {
    if (this.finished) return;
    this.finished = true;
    const id = this.mission.id;
    const firstClear = !this.progress.completed.includes(id);
    if (firstClear) this.progress.completed.push(id);
    const reward = firstClear ? (this.mission.rewardXP || 500) : 100;
    const earned = [];
    const award = (medalId, title, description) => {
      if (!this.progress.medals.some(m => m.id === medalId)) {
        this.progress.medals.push({ id: medalId, title, description });
        earned.push(title);
      }
    };
    if (firstClear) award('first_clear', 'FIRST CLEAR', 'Completed your first operation');
    if (this.killsSeen.size > 0) award('combat_wings', 'COMBAT WINGS', 'Destroyed at least one hostile target');
    if (this.elapsed <= 180) award('swift_wing', 'SWIFT WING', 'Completed an operation in three minutes or less');
    if (!firstClear) award('veteran', 'VETERAN', 'Completed an operation again');
    this.progress.xp += reward;
    this.progress.bestTime[id] = this.progress.bestTime[id] ? Math.min(this.progress.bestTime[id], Math.round(this.elapsed)) : Math.round(this.elapsed);
    this.saveProgress();
    this.progressEl.style.width = '100%';
    this.stateEl.textContent = 'COMPLETE';
    const rank = this.getRank();
    this.result.querySelector('#resultDetails').textContent = `${this.mission.title}\nTIME  ${Math.floor(this.elapsed / 60)}:${String(Math.floor(this.elapsed % 60)).padStart(2, '0')}\nREWARD  +${reward} XP\nTOTAL XP  ${this.progress.xp}\nRANK  ${rank.name}${earned.length ? `\nMEDALS  ${earned.join(', ')}` : ''}`;
    this.renderProfile();
    this.result.classList.remove('hidden');
    this.onComplete?.({ mission: id, reward, xp: this.progress.xp, firstClear });
  }

  dispose() {
    if (this.pickup) { this.scene.remove(this.pickup); this.pickup.traverse(o => { o.geometry?.dispose?.(); if (o.material) o.material.dispose?.(); }); }
    this.panel?.remove();
    this.result?.remove();
    this.profile?.remove();
  }
}
