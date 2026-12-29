import * as THREE from 'three';

export class HudController {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.hasActiveRun = false;
    this.menuSubview = 'main'; // 'main' | 'controls' | 'settings'

    // DOM Elements
    this.hudRoot = document.getElementById('hud-root');
    this.menuOverlay = document.getElementById('menu-overlay');
    this.menuMainView = document.getElementById('menu-main-view');
    this.menuControlsView = document.getElementById('menu-controls-view');
    this.menuSettingsView = document.getElementById('menu-settings-view');

    this.btnResume = document.getElementById('btn-resume');
    this.btnStartCampaign = document.getElementById('btn-start-campaign');
    this.btnStartSandbox = document.getElementById('btn-start-sandbox');
    this.btnOpenControls = document.getElementById('btn-open-controls');
    this.btnOpenSettings = document.getElementById('btn-open-settings');
    this.btnControlsBack = document.getElementById('btn-controls-back');
    this.btnSettingsBack = document.getElementById('btn-settings-back');

    this.optSensitivity = document.getElementById('opt-sensitivity');
    this.optAudio = document.getElementById('opt-audio');
    this.optMusic = document.getElementById('opt-music');
    this.optMusicVolume = document.getElementById('opt-music-volume');
    this.optBloom = document.getElementById('opt-bloom');
    this.optShadow = document.getElementById('opt-shadow');

    this.hpFill = document.getElementById('hp-fill');
    this.hpTrail = document.getElementById('hp-trail');
    this.hpText = document.getElementById('hp-text');
    this.estusCount = document.getElementById('estus-count');
    this.slotSword = document.getElementById('slot-sword');
    this.slotEstus = document.getElementById('slot-estus');
    this.stageBadge = document.getElementById('stage-badge');
    this.killsText = document.getElementById('kills-text');
    this.scoreText = document.getElementById('score-text');

    this.bossHud = document.getElementById('boss-hud');
    this.bossName = document.getElementById('boss-name');
    this.bossHpText = document.getElementById('boss-hp-text');
    this.bossHpFill = document.getElementById('boss-hp-fill');
    this.bossHpTrail = document.getElementById('boss-hp-trail');

    this.stageBanner = document.getElementById('stage-banner');
    this.stageBannerTitle = document.getElementById('stage-banner-title');
    this.stageBannerSub = document.getElementById('stage-banner-sub');
    this.toastBanner = document.getElementById('toast-banner');
    this.shrinePrompt = document.getElementById('shrine-prompt');
    this.reticle = document.getElementById('reticle');
    this.lockOnReticle = document.getElementById('lock-on-reticle');
    this.floatingLayer = document.getElementById('floating-text-layer');
    this.perilLayer = document.getElementById('peril-layer');

    this.damageFlash = document.getElementById('damage-flash');
    this.parryFlash = document.getElementById('parry-flash');

    this.gameoverOverlay = document.getElementById('gameover-overlay');
    this.gameoverStats = document.getElementById('gameover-stats');
    this.victoryOverlay = document.getElementById('victory-overlay');
    this.victoryStats = document.getElementById('victory-stats');

    this._toastTimer = 0;
    this._stageBannerTimer = 0;
    this._damageFlashTimer = 0;
    this._parryFlashTimer = 0;
    this._projVec = new THREE.Vector3();

    this._bindEvents();
  }

  _bindEvents() {
    this.btnResume?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onResume?.();
    });

    this.btnStartCampaign?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onStartRun?.('campaign');
    });

    this.btnStartSandbox?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onStartRun?.('sandbox');
    });

    this.btnOpenControls?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.setMenuSubview('controls');
    });

    this.btnOpenSettings?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.setMenuSubview('settings');
    });

    this.btnControlsBack?.addEventListener('click', () => {
      this.callbacks.onUiBack?.();
      this.setMenuSubview('main');
    });

    this.btnSettingsBack?.addEventListener('click', () => {
      this.callbacks.onUiBack?.();
      this.setMenuSubview('main');
    });

    this.optSensitivity?.addEventListener('input', (e) => {
      this.callbacks.onSettingChange?.('sensitivity', Number(e.target.value));
    });
    this.optAudio?.addEventListener('change', (e) => {
      this.callbacks.onSettingChange?.('audioEnabled', Boolean(e.target.checked));
    });
    this.optMusic?.addEventListener('change', (e) => {
      this.callbacks.onSettingChange?.('musicEnabled', Boolean(e.target.checked));
    });
    this.optMusicVolume?.addEventListener('input', (e) => {
      this.callbacks.onSettingChange?.('musicVolume', Number(e.target.value));
    });
    this.optBloom?.addEventListener('change', (e) => {
      this.callbacks.onSettingChange?.('bloomEnabled', Boolean(e.target.checked));
    });
    this.optShadow?.addEventListener('change', (e) => {
      this.callbacks.onSettingChange?.('shadowQuality', String(e.target.value));
    });

    document.getElementById('btn-retry')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onRetry?.();
    });
    document.getElementById('btn-gameover-menu')?.addEventListener('click', () => {
      this.callbacks.onUiBack?.();
      this.showTitleMenu();
    });
    document.getElementById('btn-play-again')?.addEventListener('click', () => {
      this.callbacks.onUiClick?.();
      this.callbacks.onStartRun?.('campaign');
    });
    document.getElementById('btn-victory-menu')?.addEventListener('click', () => {
      this.callbacks.onUiBack?.();
      this.showTitleMenu();
    });
  }

  syncSettings(settings) {
    if (this.optSensitivity && settings.sensitivity !== undefined) {
      this.optSensitivity.value = String(settings.sensitivity);
    }
    if (this.optAudio && settings.audioEnabled !== undefined) {
      this.optAudio.checked = Boolean(settings.audioEnabled);
    }
    if (this.optMusic && settings.musicEnabled !== undefined) {
      this.optMusic.checked = Boolean(settings.musicEnabled);
    }
    if (this.optMusicVolume && settings.musicVolume !== undefined) {
      this.optMusicVolume.value = String(settings.musicVolume);
    }
    if (this.optBloom && settings.bloomEnabled !== undefined) {
      this.optBloom.checked = Boolean(settings.bloomEnabled);
    }
    if (this.optShadow && settings.shadowQuality !== undefined) {
      this.optShadow.value = String(settings.shadowQuality);
    }
  }

  setMenuSubview(view = 'main') {
    this.menuSubview = view;
    this.menuMainView?.classList.toggle('hidden', view !== 'main');
    this.menuControlsView?.classList.toggle('hidden', view !== 'controls');
    this.menuSettingsView?.classList.toggle('hidden', view !== 'settings');
  }

  handleMenuEscape() {
    if (this.menuSubview !== 'main') {
      this.callbacks.onUiBack?.();
      this.setMenuSubview('main');
      return true;
    }
    return false;
  }

  setPlaying(isPlaying) {
    if (isPlaying) {
      this.hasActiveRun = true;
      this.menuOverlay?.classList.remove('is-visible');
      this.gameoverOverlay?.classList.add('hidden');
      this.victoryOverlay?.classList.add('hidden');
      this.hudRoot?.classList.remove('hidden');
    } else {
      this.setMenuSubview('main');
      this.btnResume?.classList.toggle('hidden', !this.hasActiveRun);
      this.menuOverlay?.classList.add('is-visible');
    }
  }

  showTitleMenu() {
    this.hasActiveRun = false;
    this.gameoverOverlay?.classList.add('hidden');
    this.victoryOverlay?.classList.add('hidden');
    this.hudRoot?.classList.add('hidden');
    this.btnResume?.classList.add('hidden');
    this.setMenuSubview('main');
    this.menuOverlay?.classList.add('is-visible');
    this.callbacks.onReturnTitle?.();
  }

  showGameOver(snap) {
    this.hasActiveRun = false;
    this.menuOverlay?.classList.remove('is-visible');
    this.hudRoot?.classList.add('hidden');
    if (this.gameoverStats) {
      this.gameoverStats.textContent = `Aşama ${snap.stage}/${snap.maxStages}  ·  ${snap.kills} Mağlup  ·  ${snap.score} Skor`;
    }
    this.gameoverOverlay?.classList.remove('hidden');
  }

  showVictory(snap) {
    this.hasActiveRun = false;
    this.menuOverlay?.classList.remove('is-visible');
    this.hudRoot?.classList.add('hidden');
    const sec = Math.round(snap.elapsedRunTime || 0);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    if (this.victoryStats) {
      this.victoryStats.textContent = `Süre ${mm}:${ss}  ·  ${snap.kills} Mağlup  ·  ${snap.score} Skor`;
    }
    this.victoryOverlay?.classList.remove('hidden');
  }

  setReticleVisible(visible) {
    this.reticle?.classList.toggle('hidden', !visible);
  }

  showStageBanner(title, subtitle, duration = 3.2) {
    if (!this.stageBanner) return;
    this.stageBannerTitle.textContent = title;
    this.stageBannerSub.textContent = subtitle || '';
    this.stageBanner.classList.remove('hidden');
    this._stageBannerTimer = duration;
  }

  showToast(text, duration = 1.8) {
    if (!this.toastBanner) return;
    this.toastBanner.textContent = text;
    this.toastBanner.classList.remove('hidden');
    this._toastTimer = duration;
  }

  triggerDamageFlash() {
    this._damageFlashTimer = 0.28;
    if (this.damageFlash) this.damageFlash.style.opacity = '1';
  }

  triggerParryFlash(intense = false) {
    this._parryFlashTimer = intense ? 0.30 : 0.16;
    if (this.parryFlash) this.parryFlash.style.opacity = intense ? '1' : '0.55';
  }

  _projectToScreen(worldPos, camera) {
    this._projVec.copy(worldPos).project(camera);
    if (this._projVec.z > 1) return null;
    return {
      x: (this._projVec.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this._projVec.y * 0.5 + 0.5) * window.innerHeight
    };
  }

  spawnFloatingText(worldPos, text, kind = 'normal', camera = null) {
    if (!this.floatingLayer) return;
    let x = window.innerWidth * 0.5;
    let y = window.innerHeight * 0.44;
    if (worldPos && camera) {
      const p = this._projectToScreen(worldPos, camera);
      if (p) {
        x = p.x;
        y = p.y;
      }
    }
    const el = document.createElement('div');
    el.className = `floating-text ${kind}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.floatingLayer.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  update(playerState, waveSnap, bosses, prompts, lockTargetPos, nearShrine, camera, dt) {
    // Timers
    if (this._toastTimer > 0) {
      this._toastTimer -= dt;
      if (this._toastTimer <= 0) this.toastBanner?.classList.add('hidden');
    }
    if (this._stageBannerTimer > 0) {
      this._stageBannerTimer -= dt;
      if (this._stageBannerTimer <= 0) this.stageBanner?.classList.add('hidden');
    }
    if (this._damageFlashTimer > 0) {
      this._damageFlashTimer -= dt;
      if (this._damageFlashTimer <= 0 && this.damageFlash) this.damageFlash.style.opacity = '0';
    }
    if (this._parryFlashTimer > 0) {
      this._parryFlashTimer -= dt;
      if (this._parryFlashTimer <= 0 && this.parryFlash) this.parryFlash.style.opacity = '0';
    }

    // Player HP & Bottom-Left Diamond Item Reliquary
    const hpPct = `${Math.max(0, Math.min(100, (playerState.hp / Math.max(1, playerState.maxHp)) * 100))}%`;
    if (this.hpFill) this.hpFill.style.width = hpPct;
    if (this.hpTrail) this.hpTrail.style.width = hpPct;
    if (this.hpText) this.hpText.textContent = `${Math.ceil(playerState.hp)} / ${playerState.maxHp}`;

    const charges = Math.max(0, Math.floor(playerState.estusCharges ?? 0));
    if (this.estusCount) this.estusCount.textContent = String(charges);
    if (this.slotEstus) {
      this.slotEstus.classList.toggle('is-depleted', charges <= 0);
      this.slotEstus.classList.toggle('is-drinking', Boolean(playerState.isDrinkingEstus));
    }
    if (this.slotSword) {
      this.slotSword.classList.toggle('is-parry-glow', Boolean(playerState.isParrying || playerState.isGuarding));
    }

    // Wave / Mode telemetry
    if (this.stageBadge) {
      this.stageBadge.textContent =
        waveSnap.mode === 'sandbox'
          ? 'TEST ARENASI'
          : `AŞAMA ${Math.max(1, waveSnap.stage)} / ${waveSnap.maxStages}`;
    }
    if (this.killsText) this.killsText.textContent = `${waveSnap.kills} MAĞLUP`;
    if (this.scoreText) this.scoreText.textContent = `${waveSnap.score} SKOR`;

    // Sanctuary shrine prompt
    this.shrinePrompt?.classList.toggle('hidden', !nearShrine);

    // Boss HP Bar
    const boss = bosses?.[0] ?? null;
    if (boss && this.bossHud) {
      this.bossHud.classList.remove('hidden');
      const bPct = `${Math.max(0, Math.min(100, (boss.hp / Math.max(1, boss.maxHp)) * 100))}%`;
      this.bossName.textContent = boss.label;
      this.bossHpText.textContent = `${Math.ceil(boss.hp)} / ${boss.maxHp}`;
      this.bossHpFill.style.width = bPct;
      this.bossHpTrail.style.width = bPct;
    } else if (this.bossHud) {
      this.bossHud.classList.add('hidden');
    }

    // Lock-On Diamond projection
    if (lockTargetPos && this.lockOnReticle) {
      const p = this._projectToScreen(lockTargetPos, camera);
      if (p) {
        this.lockOnReticle.classList.remove('hidden');
        this.lockOnReticle.style.left = `${p.x}px`;
        this.lockOnReticle.style.top = `${p.y}px`;
      } else {
        this.lockOnReticle.classList.add('hidden');
      }
    } else {
      this.lockOnReticle?.classList.add('hidden');
    }

    // World-projected Peril Warning Markers
    if (this.perilLayer) {
      this.perilLayer.innerHTML = '';
      for (const pr of prompts || []) {
        const p = this._projectToScreen(pr.worldPos, camera);
        if (!p) continue;
        const el = document.createElement('div');
        el.className = `peril-marker ${pr.type}`;
        el.style.left = `${p.x}px`;
        el.style.top = `${p.y}px`;
        el.style.setProperty('--p', String(pr.progress));
        el.innerHTML = pr.type === 'heavy' ? '<span>!</span>' : '<span>✕</span>';
        this.perilLayer.appendChild(el);
      }
    }
  }
}
