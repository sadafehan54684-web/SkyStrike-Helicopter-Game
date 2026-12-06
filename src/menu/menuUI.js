import { Data } from '../core/data.js';
import { getRankInfo, MEDAL_CATALOG, readProgress } from '../core/progress.js';
import { HANGAR_CAMERA_PRESETS } from './hangarScene.js';

const $ = (id) => document.getElementById(id);

function formatFlightTime(seconds) {
  const minutes = Math.floor((Number(seconds) || 0) / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export class MenuUI {
  constructor(handlers) {
    this.handlers = handlers;
    this.root = $('mainMenu');
    this.activeSection = 'home';
    this.selectedWeaponId = 'gun_20mm';
    this.selectedMissionId = Object.keys(Data.missions)[0];
    this.selectedHeliIndex = 0;
    this.helis = Object.values(Data.helis);
    this.missions = Object.values(Data.missions);
    this.weapons = Object.values(Data.weapons);
    this.visible = false;
    this.bound = false;
    this.bind();
  }

  bind() {
    if (this.bound) return;
    this.bound = true;

    document.querySelectorAll('#menuTopNav [data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handlers.onUiClick?.();
        this.openSection(btn.dataset.nav);
      });
    });

    document.querySelectorAll('#menuBottomCards [data-card]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handlers.onUiClick?.();
        this.openSection(btn.dataset.card);
      });
    });

    $('menuPilotBtn')?.addEventListener('click', () => {
      this.handlers.onUiClick?.();
      this.openSection(this.activeSection === 'achievements' ? 'home' : 'achievements');
    });

    $('menuQuickSettingsBtn')?.addEventListener('click', () => {
      this.handlers.onUiClick?.();
      this.openSection(this.activeSection === 'settings' ? 'home' : 'settings');
    });

    $('menuDrawerClose')?.addEventListener('click', () => {
      this.handlers.onUiClick?.();
      this.openSection('home');
    });

    $('menuPlayBtn')?.addEventListener('click', () => {
      this.handlers.onUiClick?.(660);
      this.handlers.onPlay?.(this.selectedMissionId, this.selectedWeaponId);
    });

    document.querySelectorAll('#menuHangarBar [data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handlers.onUiClick?.();
        this.handlers.onSelectCameraPreset?.(btn.dataset.cam);
        this.syncCameraPresetButtons(btn.dataset.cam);
      });
    });

    const prevHeli = $('heliPrevBtn');
    const nextHeli = $('heliNextBtn');
    if (this.helis.length > 1) {
      prevHeli?.classList.remove('hidden');
      nextHeli?.classList.remove('hidden');
      prevHeli?.addEventListener('click', () => {
        this.selectedHeliIndex = (this.selectedHeliIndex - 1 + this.helis.length) % this.helis.length;
        this.renderHeliPanel();
      });
      nextHeli?.addEventListener('click', () => {
        this.selectedHeliIndex = (this.selectedHeliIndex + 1) % this.helis.length;
        this.renderHeliPanel();
      });
    } else {
      prevHeli?.classList.add('hidden');
      nextHeli?.classList.add('hidden');
    }
  }

  show() {
    this.visible = true;
    this.root?.classList.remove('hidden');
    this.openSection('home');
    this.refresh();
  }

  hide() {
    this.visible = false;
    this.root?.classList.add('hidden');
  }

  refresh() {
    this.renderHeliPanel();
    this.renderPilotPill();
    if (this.activeSection !== 'home' && this.activeSection !== 'hangar') {
      this.renderDrawer(this.activeSection);
    }
  }

  syncCameraPresetButtons(preset) {
    document.querySelectorAll('#menuHangarBar [data-cam]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cam === preset);
    });
  }

  openSection(section) {
    this.activeSection = section || 'home';

    // Top nav active indicator
    const topTarget = section === 'campaign' ? 'achievements' : section;
    document.querySelectorAll('#menuTopNav [data-nav]').forEach((b) => {
      b.classList.toggle('active', b.dataset.nav === topTarget);
    });

    // Bottom cards active indicator
    document.querySelectorAll('#menuBottomCards [data-card]').forEach((b) => {
      b.classList.toggle('active', b.dataset.card === section);
    });

    const isHome = section === 'home';
    const isHangar = section === 'hangar';

    $('menuHeliPanel')?.classList.toggle('hidden', !(isHome || isHangar));
    $('menuHangarBar')?.classList.toggle('hidden', !isHangar);

    if (isHome) {
      $('menuDrawer')?.classList.add('hidden');
      this.handlers.onSelectCameraPreset?.('home');
      this.syncCameraPresetButtons('home');
    } else if (isHangar) {
      $('menuDrawer')?.classList.add('hidden');
      this.handlers.onSelectCameraPreset?.('hangar');
      this.syncCameraPresetButtons('hangar');
    } else {
      if (section === 'settings') this.handlers.onOpenSettings?.();
      this.renderDrawer(section);
      $('menuDrawer')?.classList.remove('hidden');
    }
  }

  renderPilotPill() {
    const progress = readProgress();
    const { rank } = getRankInfo(progress.xp);
    const pill = $('menuPilotText');
    if (pill) pill.textContent = `LVL ${rank.level} · ${rank.name}`;
  }

  renderHeliPanel() {
    const heli = this.helis[this.selectedHeliIndex] || this.helis[0];
    if (!heli) return;
    const progress = readProgress();
    const { rank } = getRankInfo(progress.xp);
    const weapon = Data.weapons[this.selectedWeaponId] || this.weapons[0];

    const speedKmh = Math.round((Number(heli.maxSpeed) || 0) * 3.6);
    const turnDeg = Math.round(((Number(heli.turnRate) || 0) * 180) / Math.PI);

    $('menuHeliName').textContent = heli.name.toUpperCase();
    $('menuHeliLevel').textContent = `LVL ${rank.level} · ${rank.name}`;
    $('menuHeliHp').textContent = `${heli.hull} HP`;
    $('menuHeliSpeed').textContent = `${speedKmh} km/h`;
    $('menuHeliTurn').textContent = `${turnDeg} °/s`;
    $('menuHeliFleet').textContent = `${this.selectedHeliIndex + 1} / ${this.helis.length}`;
    $('menuHeliLoadout').textContent = weapon ? weapon.name.toUpperCase() : 'MACHINE GUN';
  }

  renderDrawer(section) {
    const titleEl = $('menuDrawerTitle');
    const kickerEl = $('menuDrawerKicker');
    const bodyEl = $('menuDrawerBody');
    if (!titleEl || !bodyEl) return;
    bodyEl.replaceChildren();

    if (section === 'news') {
      kickerEl.textContent = 'FLEET COMMUNICATIONS';
      titleEl.textContent = 'NEWS & BULLETINS';
      const box = document.createElement('div');
      box.className = 'menuNoticeCard';
      box.innerHTML =
        '<div class="menuBadgeMuted">UNAVAILABLE</div>' +
        '<h4>NO LIVE FEED CONNECTED</h4>' +
        '<p>Live operational news and online bulletins are not enabled in this offline build. Select MISSIONS or START MISSION to deploy immediately.</p>';
      bodyEl.appendChild(box);
      return;
    }

    if (section === 'competition') {
      kickerEl.textContent = 'MULTIPLAYER & RANKED';
      titleEl.textContent = 'COMPETITION';
      const box = document.createElement('div');
      box.className = 'menuNoticeCard';
      box.innerHTML =
        '<div class="menuBadgeGold">COMING SOON</div>' +
        '<h4>COMPETITIVE SORTIES UNAVAILABLE</h4>' +
        '<p>Competitive leaderboards and multiplayer modes are not yet implemented in this version of SkyStrike.</p>';
      bodyEl.appendChild(box);
      return;
    }

    if (section === 'armory') {
      kickerEl.textContent = 'VIPER HARDPOINTS';
      titleEl.textContent = 'ARMORY LOADOUT';
      const heli = this.helis[this.selectedHeliIndex] || this.helis[0];
      const availableIds = heli?.weapons || this.weapons.map((w) => w.id);

      const grid = document.createElement('div');
      grid.className = 'menuCardGrid';
      for (const wid of availableIds) {
        const w = Data.weapons[wid];
        if (!w) continue;
        const selected = this.selectedWeaponId === w.id;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `menuDataCard${selected ? ' selected' : ''}`;
        const ammoText = w.ammo < 0 ? 'UNLIMITED' : `${w.ammo} ROUNDS`;
        card.innerHTML =
          `<div class="menuCardTop"><strong>${w.name.toUpperCase()}</strong><span>${selected ? 'ACTIVE' : 'SELECT'}</span></div>` +
          `<div class="menuStatRow"><span>TYPE</span><b>${w.type.toUpperCase()}</b></div>` +
          `<div class="menuStatRow"><span>DAMAGE</span><b>${w.damage}</b></div>` +
          `<div class="menuStatRow"><span>FIRE RATE</span><b>${w.fireRate}/s</b></div>` +
          `<div class="menuStatRow"><span>RANGE</span><b>${w.range} m</b></div>` +
          `<div class="menuStatRow"><span>AMMO</span><b>${ammoText}</b></div>`;
        card.addEventListener('click', () => {
          this.handlers.onUiClick?.();
          this.selectedWeaponId = w.id;
          this.renderHeliPanel();
          this.renderDrawer('armory');
        });
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);

      const note = document.createElement('div');
      note.className = 'menuSubNote';
      note.textContent = 'All three weapons are carried aboard the Viper. Selecting one sets your starting active weapon for deployment.';
      bodyEl.appendChild(note);
      return;
    }

    if (section === 'missions') {
      kickerEl.textContent = 'OPERATIONAL THEATER';
      titleEl.textContent = 'SELECT MISSION';
      const progress = readProgress();

      const list = document.createElement('div');
      list.className = 'menuMissionList';
      this.missions.forEach((m, index) => {
        const cleared = progress.completed.includes(m.id);
        const best = progress.bestTime?.[m.id];
        const env = Data.environments[m.environment];
        const selected = this.selectedMissionId === m.id;
        const card = document.createElement('div');
        card.className = `menuMissionCard${selected ? ' selected' : ''}`;

        const objectivesHtml = (m.objectives || [])
          .map((o, i) => `<li><span>0${i + 1}</span>${o.text}</li>`)
          .join('');

        card.innerHTML =
          `<div class="menuMissionHead">` +
          `<div><div class="menuMissionIdx">OPERATION 0${index + 1} · ${(env?.id || m.environment).replace('_', ' ').toUpperCase()}</div>` +
          `<h4>${m.title.toUpperCase()}</h4></div>` +
          `<div class="menuMissionBadges">${cleared ? '<span class="menuBadgeOk">CLEARED</span>' : '<span class="menuBadgeGold">ACTIVE</span>'}` +
          `<span class="menuRewardTag">+${m.rewardXP || 500} XP</span></div></div>` +
          `<ul class="menuObjList">${objectivesHtml}</ul>` +
          `<div class="menuMissionFoot"><span>HOSTILES: ${(m.units || []).length} CONTACTS</span>` +
          `<span>${best ? `BEST TIME: ${formatDuration(best)}` : 'NOT YET CLEARED'}</span></div>`;

        const actions = document.createElement('div');
        actions.className = 'menuMissionActions';
        const launchBtn = document.createElement('button');
        launchBtn.type = 'button';
        launchBtn.className = 'menuPrimarySmall';
        launchBtn.textContent = 'LAUNCH OPERATION';
        launchBtn.addEventListener('click', () => {
          this.handlers.onUiClick?.(660);
          this.selectedMissionId = m.id;
          this.handlers.onPlay?.(this.selectedMissionId, this.selectedWeaponId);
        });
        actions.appendChild(launchBtn);
        card.appendChild(actions);
        list.appendChild(card);
      });
      bodyEl.appendChild(list);
      return;
    }

    if (section === 'achievements' || section === 'campaign') {
      kickerEl.textContent = 'SERVICE RECORD & MEDALS';
      titleEl.textContent = section === 'campaign' ? 'CAMPAIGN DOSSIER' : 'PILOT ACHIEVEMENTS';
      const progress = readProgress();
      const { rank, next, pct } = getRankInfo(progress.xp);

      const summary = document.createElement('div');
      summary.className = 'menuCampaignSummary';
      summary.innerHTML =
        `<div class="menuRankRow"><div><div class="menuSmallLabel">CURRENT RANK</div><strong>LVL ${rank.level} · ${rank.name}</strong></div>` +
        `<div class="menuXpLabel">${next ? `${progress.xp} / ${next.xp} XP` : `${progress.xp} XP (MAX)`}</div></div>` +
        `<div class="menuXpBar"><i style="width:${pct}%"></i></div>` +
        `<div class="menuMetricsGrid">` +
        `<div><b>${progress.completed.length}/${this.missions.length}</b><span>MISSIONS</span></div>` +
        `<div><b>${progress.totalSorties}</b><span>SORTIES</span></div>` +
        `<div><b>${progress.totalKills}</b><span>TARGETS</span></div>` +
        `<div><b>${formatFlightTime(progress.totalFlightSeconds)}</b><span>FLIGHT TIME</span></div>` +
        `</div>`;
      bodyEl.appendChild(summary);

      const medalHead = document.createElement('div');
      medalHead.className = 'menuSectionSubhead';
      medalHead.textContent = 'SERVICE MEDALS';
      bodyEl.appendChild(medalHead);

      const medalGrid = document.createElement('div');
      medalGrid.className = 'menuMedalGrid';
      for (const medal of MEDAL_CATALOG) {
        const earned = progress.medals.some((m) => m.id === medal.id);
        const item = document.createElement('div');
        item.className = `menuMedalCard${earned ? ' earned' : ''}`;
        item.innerHTML =
          `<div class="menuCardTop"><strong>${medal.title}</strong><span>${earned ? 'EARNED' : 'LOCKED'}</span></div>` +
          `<p>${medal.description}</p>`;
        medalGrid.appendChild(item);
      }
      bodyEl.appendChild(medalGrid);
      return;
    }

    if (section === 'settings') {
      kickerEl.textContent = 'SYSTEM CONFIGURATION';
      titleEl.textContent = 'SETTINGS';

      const state = this.handlers.getSettingsState?.() || {
        quality: 'MEDIUM',
        sfxEnabled: true,
        volume: 0.42,
        cameraMode: 'CHASE',
      };

      const gyroState = this.handlers.getGyroState?.() || {
        enabled: true,
        controlMode: 'gyro',
        sensitivity: 1.0,
        sensX: 1.0,
        sensY: 1.0,
        invertY: false,
        status: { code: 'waiting', text: 'GYROSCOPE READY' },
      };

      const wrap = document.createElement('div');
      wrap.className = 'menuSettingsWrap';

      // Gyroscope Aiming Configuration
      const gRow = document.createElement('div');
      gRow.className = 'menuSettingGroup';
      gRow.innerHTML = '<div class="menuSettingLabel">GYROSCOPE & WEAPON AIMING</div>';

      const statusBox = document.createElement('div');
      statusBox.id = 'menuGyroStatusBox';
      const statusCode = gyroState.status?.code || 'connecting';
      const statusCls = statusCode === 'connected' ? ' active' : (statusCode === 'touch' ? '' : ' warn');
      statusBox.className = `menuGyroStatus${statusCls}`;
      statusBox.textContent = gyroState.status?.text || 'CHECKING GYRO SENSOR...';
      gRow.appendChild(statusBox);

      const modeBtns = document.createElement('div');
      modeBtns.className = 'menuSegRow';

      const gyroToggle = document.createElement('button');
      gyroToggle.type = 'button';
      gyroToggle.className = gyroState.enabled ? 'active' : '';
      gyroToggle.textContent = gyroState.enabled ? 'GYRO: ON' : 'GYRO: OFF';
      gyroToggle.addEventListener('click', async () => {
        this.handlers.onUiClick?.();
        await this.handlers.onGyroToggle?.();
        this.renderDrawer('settings');
      });

      const gyroModeBtn = document.createElement('button');
      gyroModeBtn.type = 'button';
      gyroModeBtn.className = gyroState.controlMode === 'gyro' ? 'active' : '';
      gyroModeBtn.textContent = 'MODE: GYROSCOPE';
      gyroModeBtn.addEventListener('click', async () => {
        this.handlers.onUiClick?.();
        await this.handlers.onControlModeChange?.('gyro');
        this.renderDrawer('settings');
      });

      const touchModeBtn = document.createElement('button');
      touchModeBtn.type = 'button';
      touchModeBtn.className = gyroState.controlMode === 'touch' ? 'active' : '';
      touchModeBtn.textContent = 'MODE: TOUCH';
      touchModeBtn.addEventListener('click', async () => {
        this.handlers.onUiClick?.();
        await this.handlers.onControlModeChange?.('touch');
        this.renderDrawer('settings');
      });

      modeBtns.append(gyroToggle, gyroModeBtn, touchModeBtn);
      gRow.appendChild(modeBtns);

      const addSlider = (label, key, val) => {
        const row = document.createElement('div');
        row.className = 'menuSliderRow';
        const nameSpan = document.createElement('span');
        nameSpan.textContent = label;
        const input = document.createElement('input');
        input.type = 'range';
        input.min = '0.35';
        input.max = '2.5';
        input.step = '0.05';
        input.value = String(val);
        const valReadout = document.createElement('b');
        valReadout.textContent = `${Number(val).toFixed(2)}x`;
        input.addEventListener('input', () => {
          const nextVal = Number(input.value);
          valReadout.textContent = `${nextVal.toFixed(2)}x`;
          this.handlers.onGyroSensitivityChange?.(key, nextVal);
        });
        row.append(nameSpan, input, valReadout);
        gRow.appendChild(row);
      };

      addSlider('OVERALL SENS', 'sensitivity', gyroState.sensitivity);
      addSlider('HORIZONTAL SENS', 'sensX', gyroState.sensX);
      addSlider('VERTICAL SENS', 'sensY', gyroState.sensY);

      const gActions = document.createElement('div');
      gActions.className = 'menuGyroActionRow';

      const invertBtn = document.createElement('button');
      invertBtn.type = 'button';
      invertBtn.className = `menuToggleBtn${gyroState.invertY ? ' active' : ''}`;
      invertBtn.textContent = gyroState.invertY ? 'INVERT Y: ON' : 'INVERT Y: OFF';
      invertBtn.addEventListener('click', () => {
        this.handlers.onUiClick?.();
        this.handlers.onGyroInvertYChange?.(!gyroState.invertY);
        this.renderDrawer('settings');
      });

      const calBtn = document.createElement('button');
      calBtn.type = 'button';
      calBtn.className = 'menuToggleBtn';
      calBtn.textContent = 'CALIBRATE';
      calBtn.addEventListener('click', async () => {
        this.handlers.onUiClick?.(620);
        await this.handlers.onGyroCalibrate?.();
        this.renderDrawer('settings');
      });

      const recenterBtn = document.createElement('button');
      recenterBtn.type = 'button';
      recenterBtn.className = 'menuToggleBtn';
      recenterBtn.textContent = 'RECENTER';
      recenterBtn.addEventListener('click', () => {
        this.handlers.onUiClick?.(560);
        this.handlers.onGyroRecenter?.();
        this.renderDrawer('settings');
      });

      gActions.append(invertBtn, calBtn, recenterBtn);
      gRow.appendChild(gActions);
      wrap.appendChild(gRow);

      // Graphics Quality
      const qRow = document.createElement('div');
      qRow.className = 'menuSettingGroup';
      qRow.innerHTML = '<div class="menuSettingLabel">GRAPHICS QUALITY (2GB/4GB OPTIMIZED)</div>';
      const qBtns = document.createElement('div');
      qBtns.className = 'menuSegRow';
      for (const q of ['LOW', 'MEDIUM', 'HIGH']) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = q;
        b.className = state.quality === q ? 'active' : '';
        b.addEventListener('click', () => {
          this.handlers.onUiClick?.();
          this.handlers.onQualityChange?.(q);
          this.renderDrawer('settings');
        });
        qBtns.appendChild(b);
      }
      qRow.appendChild(qBtns);
      wrap.appendChild(qRow);

      // Audio
      const aRow = document.createElement('div');
      aRow.className = 'menuSettingGroup';
      aRow.innerHTML = '<div class="menuSettingLabel">AUDIO & SOUND EFFECTS</div>';
      const aControls = document.createElement('div');
      aControls.className = 'menuAudioRow';
      const sfxBtn = document.createElement('button');
      sfxBtn.type = 'button';
      sfxBtn.className = `menuToggleBtn${state.sfxEnabled ? ' active' : ''}`;
      sfxBtn.textContent = state.sfxEnabled ? 'SFX: ON' : 'SFX: OFF';
      sfxBtn.addEventListener('click', async () => {
        await this.handlers.onToggleSound?.();
        this.renderDrawer('settings');
      });
      const volInput = document.createElement('input');
      volInput.type = 'range';
      volInput.min = '0';
      volInput.max = '1';
      volInput.step = '0.05';
      volInput.value = String(state.volume);
      volInput.addEventListener('input', () => {
        this.handlers.onVolumeChange?.(volInput.value);
      });
      aControls.append(sfxBtn, volInput);
      aRow.appendChild(aControls);
      wrap.appendChild(aRow);

      // Default Flight Camera
      const cRow = document.createElement('div');
      cRow.className = 'menuSettingGroup';
      cRow.innerHTML = '<div class="menuSettingLabel">FLIGHT CHASE CAMERA</div>';
      const cBtns = document.createElement('div');
      cBtns.className = 'menuSegRow';
      for (const [mode, label] of [['CHASE', 'FAR CHASE'], ['CLOSE', 'CLOSE CHASE']]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.className = state.cameraMode === mode ? 'active' : '';
        b.addEventListener('click', () => {
          this.handlers.onUiClick?.();
          this.handlers.onCameraModeChange?.(mode);
          this.renderDrawer('settings');
        });
        cBtns.appendChild(b);
      }
      cRow.appendChild(cBtns);
      wrap.appendChild(cRow);

      // Benchmark entry
      const bRow = document.createElement('div');
      bRow.className = 'menuSettingGroup';
      bRow.innerHTML = '<div class="menuSettingLabel">PERFORMANCE BENCHMARK</div>';
      const benchBtn = document.createElement('button');
      benchBtn.type = 'button';
      benchBtn.className = 'menuPrimarySmall';
      benchBtn.textContent = 'START 60s FLIGHT BENCHMARK';
      benchBtn.addEventListener('click', () => {
        this.handlers.onUiClick?.(660);
        this.handlers.onStartBenchmark?.(this.selectedMissionId, this.selectedWeaponId);
      });
      bRow.appendChild(benchBtn);
      wrap.appendChild(bRow);

      bodyEl.appendChild(wrap);
    }
  }

  refreshSettingsIfOpen() {
    if (!this.visible || this.activeSection !== 'settings') return;
    const statusBox = $('menuGyroStatusBox');
    const gyroState = this.handlers.getGyroState?.();
    if (statusBox && gyroState?.status) {
      const code = gyroState.status.code;
      statusBox.className = `menuGyroStatus${code === 'active' ? ' active' : (code === 'touch' ? '' : ' warn')}`;
      statusBox.textContent = gyroState.status.text;
    }
  }

  inspectPresetLabel(preset) {
    this.syncCameraPresetButtons(preset);
    const hint = $('menuInspectHint');
    const info = HANGAR_CAMERA_PRESETS[preset];
    if (hint && info) {
      hint.textContent = `VIEW: ${info.label} · TAP HELI OR DRAG TO ORBIT`;
    }
  }
}
