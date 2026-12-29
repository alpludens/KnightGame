import './style.css';
import * as THREE from 'three';
import { CathedralArenaSystem } from './world/CathedralArenaSystem.js';
import { CathedralAtmosphere } from './world/CathedralAtmosphere.js';
import { ParticleBursts } from './world/ParticleBursts.js';
import { KnightEnemySystem } from './world/KnightEnemySystem.js';
import { WaveDirector } from './world/WaveDirector.js';
import { RoyalKnightCharacterModel } from './player/RoyalKnightCharacterModel.js';
import { PlayerController } from './player/PlayerController.js';
import { ShoulderCamera } from './camera/ShoulderCamera.js';
import { InputManager } from './input/InputManager.js';
import { HudController } from './ui/HudController.js';
import { DashStreakOverlay } from './ui/DashStreakOverlay.js';
import { initDeveloperToolbox } from './ui/developerToolbox.js';
import { SoundEffectsSystem } from './audio/SoundEffectsSystem.js';
import { MusicSystem } from './audio/MusicSystem.js';
import { PostProcessingSystem } from './visuals/PostProcessingSystem.js';
import TUNING_DEFAULTS from './config/tuning.json';

// Neutral idle hook state for Jingle Souls SantaCharacterModel animation compatibility
const EMPTY_HOOK_STATE = {
  state: 'idle',
  isActive: false,
  isHolding: false,
  isGrappling: false,
  hasTarget: false,
  isCharging: false,
  chargeRatio: 0,
  throwAnimTimer: 0,
  biteAnimTimer: 0
};

class KnightGameApp {
  constructor() {
    this.settings = {
      sensitivity: 1.0,
      showReticle: true,
      audioEnabled: TUNING_DEFAULTS.sfx_enabled,
      musicEnabled: TUNING_DEFAULTS.music_enabled,
      musicVolume: TUNING_DEFAULTS.music_volume,
      bloomEnabled: TUNING_DEFAULTS.shader_bloomEnabled,
      bloomStrength: TUNING_DEFAULTS.shader_bloomStrength,
      vignetteEnabled: TUNING_DEFAULTS.shader_vignetteEnabled,
      vignetteStrength: TUNING_DEFAULTS.shader_vignetteStrength,
      vignetteSoftness: TUNING_DEFAULTS.shader_vignetteSoftness,
      dofEnabled: TUNING_DEFAULTS.shader_dofEnabled,
      dofStrength: TUNING_DEFAULTS.shader_dofStrength,
      chromaticEnabled: TUNING_DEFAULTS.shader_chromaticEnabled,
      chromaticStrength: TUNING_DEFAULTS.shader_chromaticStrength,
      ditherEnabled: TUNING_DEFAULTS.shader_ditherEnabled,
      ditherStrength: TUNING_DEFAULTS.shader_ditherStrength,
      resolutionScale: TUNING_DEFAULTS.gfx_resolutionScale,
      shadowQuality: TUNING_DEFAULTS.gfx_shadowQuality
    };

    this.gameMode = 'campaign'; // 'campaign' | 'sandbox'
    this.isTitleScreen = true;
    this.isVictory = false;
    this.lockTarget = null;
    this.canvas = document.getElementById('game-canvas');

    this._lockCamDir = new THREE.Vector3();
    this._lockToEnt = new THREE.Vector3();
    this._focusRaycaster = new THREE.Raycaster();
    this._focusNdc = new THREE.Vector2(0, 0);
    this._targetFocusDistance = 9.0;
    this._currentFocusDistance = 9.0;
    this._focusSampleTimer = 0;

    this._initRenderer();
    this._initWorld();
    this._initSystems();
    this._bindResize();

    this.clock = new THREE.Clock();
    this.elapsedTime = 0;
    this.hitStopTimer = 0;
    this.hitStopCooldown = 0;

    window.__KNIGHT_GAME__ = this;
    this._animate();
  }

  triggerHitStop(duration = 0.032, { force = false } = {}) {
    if (duration <= 0 || this.player?.isDead || this.isVictory) return;
    if (!force && this.hitStopCooldown > 0 && duration <= this.hitStopTimer) return;
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
    this.hitStopCooldown = Math.max(this.hitStopCooldown, duration + 0.09);
  }

  _computeEffectivePixelRatio(scaleCap = this.settings.resolutionScale) {
    const deviceDpr = window.devicePixelRatio || 1;
    const cap = Number.isFinite(Number(scaleCap)) ? Number(scaleCap) : 1.25;
    return Math.max(0.5, Math.min(deviceDpr, cap));
  }

  setResolutionScale(scaleCap) {
    const cap = Number.isFinite(Number(scaleCap)) ? Number(scaleCap) : 1.25;
    this.settings.resolutionScale = cap;
    this.renderer.setPixelRatio(this._computeEffectivePixelRatio(cap));
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.postProcessing?.resize(w, h);
  }

  setShadowQuality(quality) {
    const normalized = quality === 'low' || quality === 'high' ? quality : 'medium';
    this.settings.shadowQuality = normalized;
    this.atmosphere?.setShadowQuality?.(normalized);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(this._computeEffectivePixelRatio(this.settings.resolutionScale));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = TUNING_DEFAULTS.atmo_exposure;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      TUNING_DEFAULTS.atmo_cameraFov,
      window.innerWidth / window.innerHeight,
      0.06,
      180
    );
    this.scene.add(this.camera);

    this.postProcessing = new PostProcessingSystem(this.renderer, this.scene, this.camera, {
      bloomEnabled: this.settings.bloomEnabled,
      bloomStrength: this.settings.bloomStrength,
      vignetteEnabled: this.settings.vignetteEnabled,
      vignetteStrength: this.settings.vignetteStrength,
      vignetteSoftness: this.settings.vignetteSoftness,
      dofEnabled: this.settings.dofEnabled,
      dofStrength: this.settings.dofStrength,
      focusDistance: this._currentFocusDistance,
      chromaticEnabled: this.settings.chromaticEnabled,
      chromaticStrength: this.settings.chromaticStrength,
      ditherEnabled: this.settings.ditherEnabled,
      ditherStrength: this.settings.ditherStrength
    });
  }

  _initWorld() {
    this.arena = new CathedralArenaSystem(this.scene);
    this.atmosphere = new CathedralAtmosphere(this.scene, this.renderer, {
      arena: this.arena,
      fogDensity: TUNING_DEFAULTS.atmo_fogDensity,
      sunIntensity: TUNING_DEFAULTS.atmo_sunIntensity,
      sunWarmth: TUNING_DEFAULTS.atmo_sunWarmth,
      sunElevation: TUNING_DEFAULTS.atmo_sunElevation,
      sunAzimuth: TUNING_DEFAULTS.atmo_sunAzimuth,
      ambientFill: TUNING_DEFAULTS.atmo_ambientFill,
      azureFill: TUNING_DEFAULTS.atmo_azureFill,
      envIntensity: TUNING_DEFAULTS.atmo_envIntensity,
      dustIntensity: TUNING_DEFAULTS.atmo_dustIntensity,
      shadowQuality: this.settings.shadowQuality
    });
    this.arena.setWallCoolness(TUNING_DEFAULTS.atmo_wallCoolness);
    this.arena.setWetness(TUNING_DEFAULTS.atmo_wetness);
    this.arena.setMistWindowIntensity(TUNING_DEFAULTS.atmo_mistWindowIntensity);
    this.arena.setGodRayIntensity(TUNING_DEFAULTS.atmo_godRayIntensity);
    this.arena.setWindowPoolIntensity(TUNING_DEFAULTS.atmo_windowPoolIntensity);
    this.arena.setSconceIntensity(TUNING_DEFAULTS.atmo_sconceIntensity);
    this.particles = new ParticleBursts(this.scene);
  }

  _initSystems() {
    this.audio = new SoundEffectsSystem();
    this.audio.setEnabled(this.settings.audioEnabled);

    this.music = new MusicSystem();
    this.music.setEnabled(this.settings.musicEnabled);
    this.music.setVolume(this.settings.musicVolume);
    this.music.setContext('menu');
    if (this.settings.musicEnabled) {
      this.music.tryStart();
    }

    this.dashStreaks = new DashStreakOverlay(document.getElementById('dash-streaks-canvas'));

    this.player = new PlayerController(this.arena, {
      onSlashStart: (comboStep) => {
        this.audio.playSlash(comboStep, { heavy: true });
      },
      onEstusStart: ({ chargesRemaining, maxCharges }) => {
        this.audio.playEstusDrink?.();
        const origin = this.player.position.clone().add(new THREE.Vector3(0, 1.05, 0));
        this.particles.spawnBurst(origin, {
          count: 24,
          palette: ['amber', 'gold', 'white'],
          speed: 3.4,
          upward: 4.5,
          life: 0.8,
          scale: 1.0
        });
        this.particles.spawnBlastWave(this.player.position.clone().add(new THREE.Vector3(0, 0.35, 0)), 2.2, 0xffb336);
        this.hud.showToast(`ESTUS İKSİRİ (${chargesRemaining}/${maxCharges})`, 1.3);
      },
      onParryStart: () => {
        this.audio.playParry();
        this.character.snapParryPose();
        this.character.sword.triggerParryFlash();
        this.hud.triggerParryFlash(false);
      },
      onParryEnd: () => {
        this.character.sword.fadeParryFlash();
      },
      onPlayerDamaged: (amount) => {
        this.audio.playPlayerDamage();
        this.hud.triggerDamageFlash();
        this.shoulderCamera.addShake(Math.min(0.42, amount * 0.014));
      },
      onPlayerHealed: (gained) => {
        const pos = this.player.position.clone().add(new THREE.Vector3(0, 1.9, 0));
        this.hud.spawnFloatingText(pos, `+${gained} HP`, 'heal', this.camera);
      },
      onPlayerDeath: () => {
        if (this.isVictory) return;
        this.lockTarget = null;
        this.dashStreaks?.reset();
        this.audio.playMonsterDeath();
        this.music?.setContext('gameover');
        this.input.requestPause(true);
        this.hud.showGameOver(this.waveDirector.getSnapshot());
      },
      onDashStart: (pos, dir) => {
        this.audio.playDash();
        this.dashStreaks?.trigger(dir, this.camera);
        const origin = pos.clone().add(new THREE.Vector3(0, 0.85, 0));
        this.particles.spawnBurst(origin, {
          count: 14,
          palette: ['white', 'ice', 'cyan'],
          speed: 5.2,
          upward: 1.6,
          life: 0.36,
          scale: 0.82
        });
      },
      onRollStart: (pos) => {
        this.audio.playDash();
        const origin = pos.clone().add(new THREE.Vector3(0, 0.22, 0));
        this.particles.spawnBurst(origin, {
          count: 12,
          palette: ['gold', 'amber', 'white'],
          speed: 3.6,
          upward: 1.4,
          life: 0.36,
          scale: 0.62
        });
      }
    });

    this.character = new RoyalKnightCharacterModel(this.scene, {
      onFootstep: (intensity, isCrouched, isLanding) => {
        this.audio.playFootstep(intensity, isCrouched, isLanding);
      },
      onAttackStomp: (footPos, isFinisher) => {
        const origin = footPos.clone();
        origin.y += 0.04;
        this.particles.spawnBurst(origin, {
          count: isFinisher ? 14 : 9,
          palette: ['gold', 'amber', 'white'],
          speed: isFinisher ? 4.2 : 3.0,
          upward: isFinisher ? 1.5 : 1.0,
          life: 0.34,
          scale: isFinisher ? 0.65 : 0.48
        });
        this.shoulderCamera.addShake(isFinisher ? 0.085 : 0.042);
      }
    });

    this.enemies = new KnightEnemySystem(this.scene, this.arena, this.particles, {
      onDamageEvent: ({ enemy, worldPos, amount, isFinisher, isKill, hitDir }) => {
        this.audio.playHit(isFinisher ? 1.15 : 0.9, { isFinisher, isKill });
        this.hud.spawnFloatingText(worldPos, `-${amount}`, isFinisher ? 'finisher' : 'normal', this.camera);
        this.shoulderCamera.addImpactPunch(
          isFinisher ? 0.24 : isKill ? 0.18 : 0.10,
          isFinisher ? 1.8 : isKill ? 1.3 : 0.65,
          hitDir
        );
        this.triggerHitStop(isKill ? 0.068 : isFinisher ? 0.056 : 0.028, { force: isFinisher || isKill });
        if (isKill) {
          this.audio.playKillConfirm?.(enemy.isBoss);
        }
      },
      onEnemyKilled: (enemy) => {
        if (this.lockTarget?.entity === enemy) {
          this.lockTarget = null;
          this._autoReacquireLock();
        }
        this.waveDirector.onEnemyKilled(enemy);
      },
      onEnemyAttackTelegraph: (enemy, moveName) => {
        if (moveName === 'heavy_overhead' || moveName === 'boss_jump' || moveName === 'boss_charge') {
          this.audio.playHeavyWarning();
        }
      },
      onEnemySwingAudio: (enemy, isHeavy) => {
        this.audio.playSlash(isHeavy ? 3 : 1, { heavy: isHeavy || enemy.isBoss });
      },
      onSekiroParry: (_enemy, contactPos) => {
        this.player.onSuccessfulSekiroParry();
        this.audio.playSekiroParry();
        this.character.sword.triggerSekiroDeflect();
        this.hud.triggerParryFlash(true);
        this.hud.spawnFloatingText(contactPos, 'PARRY!', 'parry', this.camera);
        this.shoulderCamera.addImpactPunch(0.24, 1.55);
        this.triggerHitStop(0.058, { force: true });
      },
      onPostureBreak: (enemy) => {
        const pos = enemy.position.clone().add(new THREE.Vector3(0, 2.2 * enemy.scale, 0));
        this.hud.spawnFloatingText(pos, 'DURUŞ KIRILDI!', 'break', this.camera);
        this.hud.showToast('RAKİBİN DURUŞU KIRILDI — AĞIR SALDIRI FIRSATI!', 1.8);
      },
      onGuardBlock: (_enemy, blockDamage, knockback, contactPos, meta = {}) => {
        const applied = this.player.applyIncomingDamage(blockDamage, knockback, {
          ignoreDashInvuln: true
        });
        this.audio.playParry();
        this.shoulderCamera.addImpactPunch(0.14, 1.15);
        this.triggerHitStop(0.032);
        if (applied) {
          this.hud.spawnFloatingText(contactPos, `BLOK -${blockDamage}`, 'parry', this.camera);
        } else if (meta.isHeavy) {
          this.hud.spawnFloatingText(contactPos, 'BLOK', 'parry', this.camera);
        }
      },
      onPlayerAttacked: (damage, knockback, contactPos, meta = {}) => {
        const applied = this.player.applyIncomingDamage(damage, knockback, {
          ignoreDashInvuln: Boolean(meta.ignoreDashInvuln)
        });
        if (applied) {
          this.hud.spawnFloatingText(contactPos, `-${damage}`, 'finisher', this.camera);
        }
      }
    });

    this.waveDirector = new WaveDirector(this.enemies, {
      onStageAnnounce: ({ title, subtitle, isBoss }) => {
        this.hud.showStageBanner(title, subtitle, isBoss ? 3.8 : 3.0);
        if (isBoss) this.audio.playWaveHorn(true);
        else this.audio.playWaveHorn(false);
      },
      onStageCleared: ({ stage }) => {
        this.player.heal(25);
        this.player.refillEstus(1);
        this.hud.showToast(`AŞAMA ${stage} TAMAMLANDI · +25 HP · +1 ESTUS`, 2.6);
      },
      onCampaignVictory: (snap) => {
        this.isVictory = true;
        this.lockTarget = null;
        this.audio.playMonsterDeath();
        this.music?.setContext('victory');
        this.hud.showToast('LORD VEYLAN DEVİRİLDİ!', 2.2);
        setTimeout(() => {
          this.input.requestPause(true);
          this.hud.showVictory(snap);
        }, 1800);
      }
    });

    this.shoulderCamera = new ShoulderCamera(this.camera, this.arena);
    this.shoulderCamera.yaw = 0; // Look North down the royal blue carpet toward the stained-glass nave!
    this.shoulderCamera.pitch = -0.10;
    this.shoulderCamera.snapToPlayer(this.player.position);

    this.hud = new HudController({
      onStartRun: (mode) => this.startNewRun(mode),
      onResume: () => this.input.requestPlay(),
      onRetry: () => this.startNewRun(this.gameMode),
      onReturnTitle: () => {
        this.isTitleScreen = true;
        this.enemies.clearAll();
        this.player.resetRun({ atBonfire: true });
        this.music?.setContext('menu');
      },
      onSettingChange: (key, val) => this._applySetting(key, val),
      onUiClick: () => this.audio.playMenuConfirm(),
      onUiBack: () => this.audio.playMenuBack()
    });
    this.hud.syncSettings(this.settings);

    this.input = new InputManager(this.canvas, {
      canResume: () => !this.isTitleScreen && !this.player.isDead && !this.isVictory,
      onPlayStateChange: (active) => {
        this.hud.setPlaying(active);
        if (active) {
          this.music?.setContext('gameplay');
          this.music?.tryStart();
        } else if (!this.player.isDead && !this.isVictory) {
          this.music?.setContext('menu');
        }
      },
      onMenuEscape: () => this.hud.handleMenuEscape(),
      onPrimaryDown: () => {
        this.player.triggerAttack();
      },
      onSecondaryDown: () => {
        this.player.triggerParry({ buffer: true });
      },
      onSecondaryUp: () => {
        this.player.releaseParry();
      },
      onDash: () => {
        this.player.triggerDash();
      },
      onJump: () => {
        // Space performs a Souls-style directional Dodge Roll instead of jumping!
        this.player.triggerRoll();
      },
      onToggleCrouch: () => {
        this.player.toggleCrouch();
      },
      onToggleShoulder: () => {
        this.shoulderCamera.toggleShoulder();
      },
      onToggleReticle: () => {
        this.settings.showReticle = !this.settings.showReticle;
        this.hud.setReticleVisible(this.settings.showReticle);
      },
      onToggleLockOn: () => {
        this._toggleLockOn();
      },
      onInteract: () => {
        if (this.arena.isNearSanctuary(this.player.position)) {
          this.player.triggerBonfireRest();
          this.audio.playMilkGrace?.();
          this.particles.spawnBlastWave(this.arena.shrinePosition.clone(), 3.2, 0xffe08a);
          this.hud.showToast('SUNAKTA DİNLENDİN · CAN VE ESTUS YENİLENDİ', 2.0);
        } else {
          this.player.triggerEstus();
        }
      },
      onTriggerHook: () => {
        // F key drinks Estus Flask cleanly in KnightGame
        this.player.triggerEstus();
      },
      onSelectMode: (modeNum) => {
        if (this.gameMode === 'sandbox' && modeNum === 2) {
          this.spawnInFront('heavy');
          this.hud.showToast('AĞIR DEMİR ŞÖVALYE ÇAĞRILDI', 1.2);
        }
      },
      onSandboxSpawnNormalDeer: () => {
        if (this.gameMode === 'sandbox') {
          this.spawnInFront('duelist');
          this.hud.showToast('KIZIL DÜELLOCU ÇAĞRILDI', 1.2);
        }
      },
      onSandboxSpawnBoss: () => {
        if (this.gameMode === 'sandbox') {
          this.spawnInFront('boss');
          this.audio.playWaveHorn(true);
          this.hud.showToast('LORD VEYLAN ÇAĞRILDI!', 1.5);
        }
      },
      onSandboxClearArena: () => {
        if (this.gameMode === 'sandbox') {
          this.enemies.clearAll();
          this.lockTarget = null;
          this.hud.showToast('ARENA TEMİZLENDİ', 1.2);
        }
      },
      onSandboxFullHeal: () => {
        if (this.gameMode === 'sandbox') {
          this.player.triggerBonfireRest();
          this.hud.showToast('CAN & ESTUS FULLENDİ', 1.2);
        } else {
          this.player.triggerEstus();
        }
      },
      onSandboxToggleGodMode: () => {
        if (this.gameMode === 'sandbox') {
          this.player.godMode = !this.player.godMode;
          this.hud.showToast(this.player.godMode ? 'GOD MODE AÇIK' : 'GOD MODE KAPALI', 1.3);
        }
      }
    });

    this.toolbox = initDeveloperToolbox(this);
  }

  _applySetting(key, val) {
    this.settings[key] = val;
    if (key === 'sensitivity') this.shoulderCamera.setSensitivity(val);
    else if (key === 'audioEnabled') {
      this.audio.setEnabled(val);
      if (val) this.audio.unlock?.();
    } else if (key === 'musicEnabled') {
      this.music?.setEnabled(val);
      if (val) this.music?.tryStart();
    } else if (key === 'musicVolume') {
      this.music?.setVolume(val);
    } else if (key === 'bloomEnabled') {
      this.postProcessing.updateConfig({ bloomEnabled: val });
    } else if (key === 'shadowQuality') {
      this.atmosphere.setShadowQuality(val);
    }
  }

  startNewRun(mode = 'campaign') {
    this.gameMode = mode === 'sandbox' ? 'sandbox' : 'campaign';
    this.isTitleScreen = false;
    this.isVictory = false;
    this.lockTarget = null;

    this.player.resetRun({ atBonfire: true });
    this.shoulderCamera.yaw = 0;
    this.shoulderCamera.pitch = -0.10;
    this.shoulderCamera.snapToPlayer(this.player.position);

    this.waveDirector.startRun(this.gameMode);
    this.music?.setContext('gameplay');
    this.music?.tryStart();
    this.input.requestPlay();
  }

  spawnInFront(kind = 'duelist') {
    const fwd = new THREE.Vector3(-Math.sin(this.shoulderCamera.yaw), 0, -Math.cos(this.shoulderCamera.yaw));
    const spawnPos = this.player.position.clone().addScaledVector(fwd, 7.5);
    this.arena.resolveEntityCollision(spawnPos, 0.8);
    return this.enemies.spawnKnight(kind, spawnPos);
  }

  _toggleLockOn() {
    if (this.lockTarget) {
      this.lockTarget = null;
      this.audio.playLockOn(false);
      return;
    }
    this._acquireBestLockTarget(true);
  }

  _autoReacquireLock() {
    this._acquireBestLockTarget(false);
  }

  _acquireBestLockTarget(playAudio = true) {
    const candidates = this.enemies.getLockOnCandidates();
    if (!candidates.length) return;

    this.camera.getWorldDirection(this._lockCamDir);
    let best = null;
    let bestScore = Infinity;

    for (const c of candidates) {
      this._lockToEnt.subVectors(c.worldPos, this.camera.position);
      const dist = this._lockToEnt.length();
      if (dist > 28) continue;
      this._lockToEnt.divideScalar(Math.max(0.001, dist));
      const dot = this._lockCamDir.dot(this._lockToEnt);
      if (dot < 0.25) continue;
      const score = dist * (1.5 - dot) / (c.priority || 1);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }

    if (best) {
      this.lockTarget = best;
      if (playAudio) this.audio.playLockOn(true);
    }
  }

  // Crosshair Auto-Focus Raycast: focuses smoothly on whatever enemy, column, altar, or stone the center reticle aims at!
  _updateCrosshairFocus(lockTargetWorldPos, dt) {
    if (!this.postProcessing?.config?.dofEnabled) return;

    if (lockTargetWorldPos) {
      this._targetFocusDistance = this.camera.position.distanceTo(lockTargetWorldPos);
    } else {
      this._focusSampleTimer -= dt;
      if (this._focusSampleTimer <= 0) {
        this._focusSampleTimer = 0.045; // ~22 Hz raycast sampling + 60 Hz smooth rack-focus damping
        this._focusRaycaster.setFromCamera(this._focusNdc, this.camera);
        this._focusRaycaster.far = 65;

        const targets = [];
        for (const e of this.enemies.getAliveEnemies()) {
          if (e.rig?.root) targets.push(e.rig.root);
        }
        targets.push(this.arena.group);

        const hits = this._focusRaycaster.intersectObjects(targets, true);
        let foundDist = null;
        for (const h of hits) {
          const obj = h.object;
          if (!obj || !obj.visible || obj.isInstancedMesh) continue;
          const mat = obj.material;
          if (mat && (mat.transparent || mat.depthWrite === false)) continue;
          if (h.distance < 0.85) continue;
          foundDist = h.distance;
          break;
        }
        if (foundDist !== null) {
          this._targetFocusDistance = THREE.MathUtils.clamp(foundDist, 1.5, 55.0);
        }
      }
    }

    // Smooth cinema rack-focus transition
    this._currentFocusDistance = THREE.MathUtils.lerp(
      this._currentFocusDistance,
      this._targetFocusDistance,
      1 - Math.exp(-9.5 * dt)
    );
    this.postProcessing.setFocusDistance(this._currentFocusDistance);
  }

  _bindResize() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.postProcessing.resize(w, h);
      this.dashStreaks.resize(w, h);
    });
  }

  _animate = () => {
    requestAnimationFrame(this._animate);

    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    this.hitStopCooldown = Math.max(0, this.hitStopCooldown - rawDt);

    let simDt = rawDt;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
      simDt = rawDt * 0.06;
    }

    this.elapsedTime += simDt;

    const isPlaying = this.input.isActive && !this.isTitleScreen;

    // Mouse look delta
    if (isPlaying) {
      const { dx, dy } = this.input.consumeLookDelta();
      if (dx !== 0 || dy !== 0) {
        this.shoulderCamera.applyLookDelta(dx, dy);
      }
    } else {
      this.input.consumeLookDelta();
    }

    // Validate Lock-On target
    let lockTargetWorldPos = null;
    if (this.lockTarget) {
      const e = this.lockTarget.entity;
      if (!e || e.isDead || e.position.distanceTo(this.player.position) > 30) {
        this.lockTarget = null;
      } else {
        lockTargetWorldPos = new THREE.Vector3(e.position.x, e.position.y + 1.38 * e.scale, e.position.z);
      }
    }

    // Update Player (exact Jingle Souls PlayerController + RoyalKnightCharacterModel IK walking!)
    const activeInput = isPlaying
      ? this.input.state
      : { forward: false, backward: false, left: false, right: false, secondaryHeld: false, aim: false };

    const playerState = this.player.update(
      activeInput,
      this.shoulderCamera.yaw,
      this.shoulderCamera.pitch,
      simDt,
      { rawDt }
    );

    // Update Cathedral world & atmosphere
    this.arena.update(simDt, this.elapsedTime);
    this.atmosphere.update(simDt, this.elapsedTime);

    // Update Enemies & Wave Director
    if (!this.isTitleScreen) {
      this.enemies.update(playerState, simDt, this.elapsedTime);
      this.waveDirector.update(simDt, isPlaying && !this.player.isDead);
    }

    // Update Royal Knight Character Rig + Verlet Cloak + Sword Trail
    this.character.update(playerState, EMPTY_HOOK_STATE, simDt, this.camera, rawDt);

    // Update Camera
    this.shoulderCamera.update(playerState, rawDt, this.elapsedTime, lockTargetWorldPos, {
      isTitleScreen: this.isTitleScreen
    });

    // Update Crosshair Auto-Focus Depth of Field
    this._updateCrosshairFocus(lockTargetWorldPos, rawDt);

    // Update Particles & Dash Streaks
    this.particles.update(simDt);
    this.dashStreaks.update(rawDt);
    this.music?.update(rawDt);

    // Update HUD
    const nearShrine = isPlaying && !this.player.isDead && this.arena.isNearSanctuary(this.player.position);
    this.hud.update(
      playerState,
      this.waveDirector.getSnapshot(),
      this.enemies.getActiveBosses(),
      this.enemies.getHudPrompts(),
      lockTargetWorldPos,
      nearShrine,
      this.camera,
      rawDt
    );

    // Render with ACES Filmic + Separable Golden Bloom Post-Processing
    this.postProcessing.render();
  };
}

new KnightGameApp();
