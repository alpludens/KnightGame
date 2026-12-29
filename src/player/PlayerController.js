import * as THREE from 'three';

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function signedAngleToward(current, target, preferredSign = 1) {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) > Math.PI - 0.12) {
    return (preferredSign >= 0 ? 1 : -1) * Math.abs(diff);
  }
  return diff;
}

// Playable Character Profiles
export const CHARACTER_PROFILES = {
  santa: {
    id: 'santa',
    name: 'SANTA CLAUS',
    shortName: 'SANTA',
    weaponName: 'NOEL SWORD CANE',
    maxHp: 100,
    swordOnly: false,
    estusMax: 0,
    estusHeal: 0,
    reachLight: 3.05,
    reachFinisher: 3.50,
    attacks: {
      1: { duration: 0.50, damage: 30, lunge: 5.2, label: 'LGT·1', isFinisher: false },
      2: { duration: 0.50, damage: 30, lunge: 5.4, label: 'LGT·2', isFinisher: false },
      3: { duration: 0.75, damage: 45, lunge: 7.4, label: 'FINISH', isFinisher: true }
    }
  },
  ashen_knight: {
    id: 'ashen_knight',
    name: 'KÜLLÜ ŞÖVALYE',
    shortName: 'ŞÖVALYE',
    weaponName: 'ASHEN CLAYMORE',
    maxHp: 120,
    swordOnly: true,
    estusMax: 5,
    estusHeal: 50,
    reachLight: 3.60,
    reachFinisher: 4.20,
    attacks: {
      1: { duration: 0.66, damage: 38, lunge: 5.4, label: 'LGT·1', isFinisher: false },
      2: { duration: 0.66, damage: 40, lunge: 5.6, label: 'LGT·2', isFinisher: false },
      3: { duration: 0.96, damage: 65, lunge: 7.8, label: 'FINISH', isFinisher: true }
    }
  }
};

// Mode 1 fallback specs
const MODE1_ATTACKS = CHARACTER_PROFILES.santa.attacks;

// Waist twist, free-run torso bias & turn-in-place thresholds
const WAIST_TURN_THRESHOLD = THREE.MathUtils.degToRad(50);
const WAIST_TURN_EXIT = THREE.MathUtils.degToRad(3.5);
const WAIST_MAX_LAG = THREE.MathUtils.degToRad(68);
const FREE_RUN_TORSO_BIAS = 0.65; // Torso turns ~65% toward run direction, keeping ~35% aim bias
const FREE_RUN_MAX_WAIST_TWIST = THREE.MathUtils.degToRad(36);
const FREE_RUN_BACK_WAIST_TWIST = THREE.MathUtils.degToRad(26);
const FREE_RUN_REAR_HYSTERESIS = THREE.MathUtils.degToRad(155);

export class PlayerController {
  constructor(arena, options = {}) {
    this.terrain = arena;
    this.onSlashStart = options.onSlashStart ?? null;
    this.onParryStart = options.onParryStart ?? null;
    this.onParryEnd = options.onParryEnd ?? null;
    this.onPlayerDamaged = options.onPlayerDamaged ?? null;
    this.onPlayerHealed = options.onPlayerHealed ?? null;
    this.onPlayerDeath = options.onPlayerDeath ?? null;
    this.onDashStart = options.onDashStart ?? null;
    this.onRollStart = options.onRollStart ?? null;
    this.onBossWallSlam = options.onBossWallSlam ?? null;
    this.onEstusStart = options.onEstusStart ?? null;

    // Active Playable Character Profile (locked to Royal Cathedral Knight — Jingle Souls Ashen Knight combat spec)
    this.characterId = 'ashen_knight';
    this.characterProfile = CHARACTER_PROFILES.ashen_knight;
    this.swordOnly = true;
    this.estusMax = CHARACTER_PROFILES.ashen_knight.estusMax;
    this.estusCharges = this.estusMax;
    this.estusHealAmount = CHARACTER_PROFILES.ashen_knight.estusHeal;
    this.estusDrinkDuration = 0.92;
    this.estusDrinkTimer = 0;
    this.estusHealPending = false;
    this.estusCooldownDuration = 1.25;
    this.estusCooldown = 0;
    this.estusWalkSpeed = 2.45;

    this.position = new THREE.Vector3(0, 0, 6.5);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = Math.PI; // Combat aim world yaw (faces -Z initially)
    this.aimYaw = Math.PI;
    this.torsoYaw = Math.PI; // Upper-body (spine & chest) world yaw
    this.lowerYaw = Math.PI; // Lower-body (pelvis & legs) world yaw
    this.waistYaw = 0; // Signed torso-minus-lower yaw delta
    this.runTurnSide = 1; // Remembered shoulder side (+1 left / -1 right) to avoid 180° seam flips
    this.isFreeRunning = false;
    this.runLeanLocalRight = 0;
    this.runLeanLocalZ = 0;
    this.turnRate = 0;
    this.turnInPlaceActive = false;
    this.turnInPlaceDir = 0;
    this.turnInPlaceRate = 0;

    // Health & survival state (real KO -> Game Over overlay!)
    this.hp = CHARACTER_PROFILES.ashen_knight.maxHp;
    this.maxHp = CHARACTER_PROFILES.ashen_knight.maxHp;
    this.isDead = false;
    this.victoryProtected = false;
    this.godMode = false;
    this.invulnTimer = 0; // Post-hit / post-parry invulnerability
    this.dashInvulnTimer = 0; // Shift dodge-roll i-frames (bypassed by unrollable Heavy Attacks!)

    // Active Weapon Mode (1 = Noel Sword Cane, 2 = Candy Rifle, 3 = Santa Staff)
    this.weaponMode = 1;

    // Movement tuning (sprinting disabled; walk & rifle speeds boosted 1.2x)
    this.walkSpeed = 5.88;
    this.crouchSpeed = 2.65;
    this.guardSpeed = 3.7;
    this.rifleSpeed = 5.58;
    this.staffChannelSpeed = 2.65;
    this.staffShieldSpeed = 2.55;
    this.dashSpeed = 18.5;
    this.dashDuration = 0.22;
    this.dashCooldownDuration = 0.85;
    this.gravity = 24.0;
    this.jumpSpeed = 8.6;

    // State flags
    this.isGrounded = true;
    this.isCrouching = false;
    this.isSprinting = false;
    this.isGuarding = false;
    this.isParrying = false;
    this.isRocketJumping = false;
    this.frostSlowTimer = 0;
    this.frostSlowFactor = 0.45; // 45% movement slow in Snow Deer trail
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashRequested = false;
    this.dashDir = new THREE.Vector3(0, 0, -1);

    // Soulsborne Combat Dodge Roll (Space)
    this.rollDuration = 0.50;
    this.rollInvulnDuration = 0.34;
    this.rollCooldownDuration = 0.60;
    this.rollSpeed = 9.2;
    this.rollTimer = 0;
    this.rollCooldown = 0;
    this.rollBufferTimer = 0;
    this.rollDir = new THREE.Vector3(0, 0, -1);
    this.parryMaxDuration = 0.55; // Mode 1 RMB: crisp hold-to-parry window (up to 0.55s; ends immediately on release after 0.10s tap floor)
    this.parryMinDuration = 0.10; // Minimum deflect latch so fast reactive taps are never swallowed between frames
    this.parryBufferDuration = 0.18; // Input buffer so early RMB presses activate on frame 0 when ready
    this.parryCooldownDuration = 0.35; // Whiff cooldown (skipped on successful Sekiro deflect for instant combo chaining!)
    this.parryTimer = 0;
    this.parryElapsed = 0;
    this.parryCooldown = 0;
    this.parryBufferTimer = 0;
    this.parryReleasePending = false;
    this.parryDidDeflect = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.respawnAnimTimer = 0;
    this.bonfireRestTimer = 0;

    // Grinch Move 5 Grab & Forward Throw State
    this.isGrabbedByBoss = false;
    this.grabbedByBoss = null;
    this.isBossThrown = false;
    this.bossThrowTimer = 0;
    this.bossThrowSlideTimer = 0;
    this.bossThrowWallSlamApplied = false;
    this.bossThrowWallDamage = 60;
    this.bossThrowDir = new THREE.Vector3(0, 0, 1);

    // Mode 1: 3-Hit Melee Combo State
    this.isAttacking = false;
    this.attackComboStep = 0;
    this.attackId = 0;
    this.attackTimer = 0;
    this.attackDuration = 0.50;
    this.attackDamage = 30;
    this.comboResetTimer = 0;
    this.attackQueued = false;
    this.attackChainedFromPrev = false;
    this.lungeImpulse = 0;

    // Mode 3: Recoil visual impulse
    this.rifleRecoil = 0;

    // Scratch vectors
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._groundNormal = new THREE.Vector3(0, 1, 0);

    this.localMoveX = 0;
    this.localMoveZ = 0;

    this.snapToTerrain(0, 11.2);
  }

  setCharacterProfile(characterId = 'santa') {
    const profile = CHARACTER_PROFILES[characterId] ?? CHARACTER_PROFILES.santa;
    const prevMaxHp = Math.max(1, this.maxHp);
    const hpRatio = THREE.MathUtils.clamp(this.hp / prevMaxHp, 0, 1);

    this.characterId = profile.id;
    this.characterProfile = profile;
    this.swordOnly = Boolean(profile.swordOnly);
    this.maxHp = profile.maxHp;
    this.hp = this.isDead ? 0 : Math.max(1, Math.round(this.maxHp * hpRatio));
    this.estusMax = profile.estusMax ?? 0;
    this.estusCharges = this.estusMax;
    this.estusHealAmount = profile.estusHeal ?? 0;
    this.estusDrinkTimer = 0;
    this.estusHealPending = false;
    this.estusCooldown = 0;

    if (this.swordOnly) {
      this.weaponMode = 1;
      this.isAttacking = false;
      this.attackTimer = 0;
      this.attackQueued = false;
    }
    return profile;
  }

  refillEstus(amount = null) {
    if (this.estusMax <= 0) return 0;
    const before = this.estusCharges;
    if (amount === null || amount === undefined) {
      this.estusCharges = this.estusMax;
    } else {
      this.estusCharges = Math.min(this.estusMax, this.estusCharges + Math.max(0, amount));
    }
    return this.estusCharges - before;
  }

  triggerEstus() {
    if (!this.swordOnly || this.estusMax <= 0) return { ok: false, reason: 'unavailable' };
    if (this.isDead || this.isGrabbedByBoss || this.isBossThrown) return { ok: false, reason: 'locked' };
    if (this.estusDrinkTimer > 0 || this.estusCooldown > 0.02) return { ok: false, reason: 'cooldown' };
    if (this.estusCharges <= 0) return { ok: false, reason: 'empty' };
    if (this.hp >= this.maxHp) return { ok: false, reason: 'full' };

    this.cancelActiveSwordAction({ applyCooldown: false });
    this.estusCharges = Math.max(0, this.estusCharges - 1);
    this.estusDrinkTimer = this.estusDrinkDuration;
    this.estusHealPending = true;
    this.estusCooldown = this.estusCooldownDuration;
    this.onEstusStart?.({
      chargesRemaining: this.estusCharges,
      maxCharges: this.estusMax,
      healAmount: this.estusHealAmount
    });
    return { ok: true, chargesRemaining: this.estusCharges, maxCharges: this.estusMax };
  }

  resetRun({ atBonfire = false } = {}) {
    this.hp = this.maxHp;
    this.estusCharges = this.estusMax;
    this.estusDrinkTimer = 0;
    this.estusHealPending = false;
    this.estusCooldown = 0;
    this.isDead = false;
    this.victoryProtected = false;
    this.invulnTimer = atBonfire ? 2.0 : 0.5;
    this.dashInvulnTimer = 0;
    this.weaponMode = 1;
    this.isCrouching = false;
    this.isSprinting = false;
    this.isGuarding = false;
    this.isParrying = false;
    this.isRocketJumping = false;
    this.frostSlowTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashRequested = false;
    this.rollTimer = 0;
    this.rollCooldown = 0;
    this.rollBufferTimer = 0;
    this.parryTimer = 0;
    this.parryElapsed = 0;
    this.parryCooldown = 0;
    this.parryBufferTimer = 0;
    this.parryReleasePending = false;
    this.parryDidDeflect = false;
    this.isAttacking = false;
    this.attackComboStep = 0;
    this.attackTimer = 0;
    this.attackQueued = false;
    this.attackChainedFromPrev = false;
    this.comboResetTimer = 0;
    this.lungeImpulse = 0;
    this.rifleRecoil = 0;
    this.bonfireRestTimer = 0;
    this.isGrabbedByBoss = false;
    this.grabbedByBoss = null;
    this.isBossThrown = false;
    this.bossThrowTimer = 0;
    this.bossThrowSlideTimer = 0;
    this.bossThrowWallSlamApplied = false;
    this.waistYaw = 0;
    this.runTurnSide = 1;
    this.isFreeRunning = false;
    this.runLeanLocalRight = 0;
    this.runLeanLocalZ = 0;
    this.turnRate = 0;
    this.turnInPlaceActive = false;
    this.turnInPlaceDir = 0;
    this.turnInPlaceRate = 0;

    if (atBonfire && this.terrain.getBonfireRespawnSpot) {
      const spot = this.terrain.getBonfireRespawnSpot();
      this.yaw = spot.yaw;
      this.aimYaw = spot.yaw;
      this.torsoYaw = spot.yaw;
      this.lowerYaw = spot.yaw;
      this.respawnAnimTimer = 1.65;
      this.snapToTerrain(spot.position.x, spot.position.z);
      return spot;
    }

    this.yaw = Math.PI;
    this.aimYaw = Math.PI;
    this.torsoYaw = Math.PI;
    this.lowerYaw = Math.PI;
    this.respawnAnimTimer = 0;
    this.snapToTerrain(0, 11.2);
    return null;
  }

  triggerBonfireRest() {
    if (this.isDead) return 0;
    this.frostSlowTimer = 0;
    this.bonfireRestTimer = 1.05;
    this.invulnTimer = Math.max(this.invulnTimer, 1.15);
    this.refillEstus();
    return this.heal(this.maxHp);
  }

  setWeaponMode(mode) {
    if (this.swordOnly) {
      this.weaponMode = 1;
      return mode === 1;
    }
    if (mode !== 1 && mode !== 2 && mode !== 3) return false;
    if (this.weaponMode === mode) return true;
    this.weaponMode = mode;
    this.isAttacking = false;
    this.attackTimer = 0;
    this.attackQueued = false;
    this.endParry({ applyCooldown: true, force: true, clearBuffer: true });
    return true;
  }

  cancelActiveSwordAction(options = {}) {
    this.isAttacking = false;
    this.attackTimer = 0;
    this.attackQueued = false;
    this.endParry({ force: true, clearBuffer: true, ...options });
    this.lungeImpulse = 0;
  }

  snapToTerrain(x = this.position.x, z = this.position.z) {
    const h = this.terrain.getHeightAt(x, z);
    this.position.set(x, h, z);
    this.velocity.set(0, 0, 0);
    this.isGrounded = true;
    this.isRocketJumping = false;
    this.terrain.getNormalAt(x, z, this._groundNormal);
  }

  toggleCrouch() {
    if (this.isGrabbedByBoss || this.isBossThrown) return;
    this.isCrouching = !this.isCrouching;
  }

  queueJump() {
    if (this.isGrabbedByBoss || this.isBossThrown) return;
    this.jumpBufferTimer = 0.13;
  }

  triggerDash() {
    if (this.isDead || this.isGrabbedByBoss || this.isBossThrown || this.rollTimer > 0) return false;
    this.dashRequested = true;
    return true;
  }

  triggerRoll() {
    if (this.isDead || this.isGrabbedByBoss || this.isBossThrown) return false;
    this.rollBufferTimer = 0.16;
    return true;
  }

  _canStartParry({ isHookActive = false } = {}) {
    return (
      this.weaponMode === 1 &&
      !this.isDead &&
      !this.isGrabbedByBoss &&
      !this.isBossThrown &&
      !isHookActive &&
      this.parryCooldown <= 0 &&
      !this.isParrying
    );
  }

  _activateParry() {
    this.isAttacking = false;
    this.attackTimer = 0;
    this.attackQueued = false;
    this.lungeImpulse = 0;
    this.parryTimer = this.parryMaxDuration;
    this.parryElapsed = 0;
    this.parryBufferTimer = 0;
    this.parryReleasePending = false;
    this.parryDidDeflect = false;
    this.isParrying = true;
    this.isGuarding = true;
    this.onParryStart?.();
    return true;
  }

  triggerParry({ isHookActive = false, buffer = true } = {}) {
    if (this.weaponMode !== 1 || this.isDead || this.isGrabbedByBoss) {
      return false;
    }
    if (this.isParrying) {
      // Allow instant re-parry if player already deflected and tapped again during the tiny tap floor
      if (this.parryDidDeflect && this.parryReleasePending) {
        this.endParry({ applyCooldown: false, force: true });
        return this._activateParry();
      }
      if (this.parryReleasePending) {
        this.parryReleasePending = false;
      }
      return false;
    }
    if (this._canStartParry({ isHookActive })) {
      return this._activateParry();
    }
    if (buffer) {
      this.parryBufferTimer = this.parryBufferDuration;
    }
    return false;
  }

  releaseParry() {
    if (!this.isParrying && this.parryTimer <= 0) {
      return false;
    }
    if (this.parryElapsed < this.parryMinDuration) {
      this.parryReleasePending = true;
      return false;
    }
    return this.endParry({ applyCooldown: true, force: true });
  }

  endParry({ applyCooldown = true, force = true, clearBuffer = false } = {}) {
    if (clearBuffer) {
      this.parryBufferTimer = 0;
    }
    const wasActive = this.parryTimer > 0 || this.isParrying || this.isGuarding;
    if (!wasActive) {
      this.parryReleasePending = false;
      this.parryElapsed = 0;
      this.parryDidDeflect = false;
      return false;
    }
    if (!force && this.parryElapsed < this.parryMinDuration) {
      this.parryReleasePending = true;
      return false;
    }
    const didDeflect = this.parryDidDeflect;
    this.parryTimer = 0;
    this.parryElapsed = 0;
    this.parryReleasePending = false;
    this.parryDidDeflect = false;
    this.isParrying = false;
    this.isGuarding = false;
    if (applyCooldown && !didDeflect) {
      this.parryCooldown = this.parryCooldownDuration;
    }
    this.onParryEnd?.();
    return true;
  }

  enterBossGrab(boss) {
    if (this.isDead || this.victoryProtected) return false;
    this.isGrabbedByBoss = true;
    this.grabbedByBoss = boss;
    this.isBossThrown = false;
    this.bossThrowTimer = 0;
    this.bossThrowSlideTimer = 0;
    this.bossThrowWallSlamApplied = false;
    this.cancelActiveSwordAction({ applyCooldown: false });
    this.dashTimer = 0;
    this.dashInvulnTimer = 0;
    this.dashRequested = false;
    this.isCrouching = false;
    this.isGuarding = false;
    this.isRocketJumping = false;
    this.isGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.velocity.set(0, 0, 0);
    return true;
  }

  updateBossGrabPose(worldPos, faceYaw = null) {
    if (!this.isGrabbedByBoss) return;
    this.position.copy(worldPos);
    this.velocity.set(0, 0, 0);
    this.isGrounded = false;
    if (faceYaw !== null && Number.isFinite(faceYaw)) {
      this.lowerYaw = normalizeAngle(faceYaw);
      this.torsoYaw = this.lowerYaw;
      this.aimYaw = this.lowerYaw;
      this.yaw = this.lowerYaw;
      this.waistYaw = 0;
    }
  }

  releaseFromBossGrab() {
    if (!this.isGrabbedByBoss) return;
    this.isGrabbedByBoss = false;
    this.grabbedByBoss = null;
    this.isGrounded = false;
  }

  launchFromBossThrow(throwDir, { releasePos = null, horizSpeed = 29.0, vertSpeed = 6.2, wallDamage = 60 } = {}) {
    this.isGrabbedByBoss = false;
    this.grabbedByBoss = null;
    if (releasePos) {
      this.position.copy(releasePos);
    }
    this.bossThrowDir.copy(throwDir).setY(0);
    if (this.bossThrowDir.lengthSq() < 0.0001) {
      this.bossThrowDir.set(0, 0, 1);
    } else {
      this.bossThrowDir.normalize();
    }

    this.isBossThrown = true;
    this.bossThrowTimer = 0;
    this.bossThrowSlideTimer = 0;
    this.bossThrowWallSlamApplied = false;
    this.bossThrowWallDamage = wallDamage;
    this.invulnTimer = 0;
    this.dashInvulnTimer = 0;
    this.isGrounded = false;
    this.isRocketJumping = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.velocity.set(
      this.bossThrowDir.x * horizSpeed,
      vertSpeed,
      this.bossThrowDir.z * horizSpeed
    );
  }

  onSuccessfulSekiroParry() {
    this.parryDidDeflect = true;
    this.parryCooldown = 0;
    this.invulnTimer = 0.24;
  }

  applyRifleRecoil(strength = 0.45) {
    this.rifleRecoil = Math.min(1.2, this.rifleRecoil + strength);
  }

  // TF2-style Rocket Jump: 0 self-damage, strong directional + vertical blast launch!
  applyRocketJumpImpulse(blastPos, blastRadius = 6.2) {
    const santaCenter = new THREE.Vector3(this.position.x, this.position.y + 0.92, this.position.z);
    const diff = santaCenter.sub(blastPos);
    const dist = diff.length();
    if (dist > blastRadius) return false;

    const falloff = THREE.MathUtils.clamp(1.0 - (dist / blastRadius) * 0.55, 0.38, 1.0);
    if (dist < 0.05) {
      diff.set(0, 1, 0);
    } else {
      diff.divideScalar(dist);
    }

    const jumpBonus = !this.isGrounded ? 1.24 : 1.0;
    const crouchBonus = this.isCrouching ? 1.16 : 1.0;
    const totalMult = falloff * jumpBonus * crouchBonus;

    const horizBoost = 14.2 * totalMult;
    const vertBoost = Math.max(12.6, (diff.y * 0.72 + 0.74) * 14.8) * totalMult;

    this.velocity.x += diff.x * horizBoost;
    this.velocity.z += diff.z * horizBoost;
    this.velocity.y = Math.max(this.velocity.y * 0.35 + vertBoost, vertBoost);

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > 25.0) {
      const s = 25.0 / horizSpeed;
      this.velocity.x *= s;
      this.velocity.z *= s;
    }
    this.velocity.y = Math.min(this.velocity.y, 23.5);

    this.position.y += 0.14;
    this.isGrounded = false;
    this.isRocketJumping = true;
    this.coyoteTimer = 0;
    return true;
  }

  applyFrostSlow(duration = 0.35) {
    if (this.isDead) return;
    this.frostSlowTimer = Math.max(this.frostSlowTimer, duration);
  }

  // Damage-over-time (e.g. Snow Deer frost trail: 6 dmg per 0.5s) — bypasses melee invuln timer & knockback
  applyDoTDamage(amount) {
    if (this.isDead || this.victoryProtected) return false;
    if (!this.godMode) {
      this.hp = Math.max(0, this.hp - amount);
    }
    const ko = this.hp <= 0;
    this.onPlayerDamaged?.(amount, this.hp, ko, { isDoT: true });
    if (ko) {
      this.isDead = true;
      this.onPlayerDeath?.();
    }
    return true;
  }

  applyIncomingDamage(amount, knockbackVec, { ignoreDashInvuln = false } = {}) {
    if (this.isDead || this.victoryProtected || this.isGrabbedByBoss || this.invulnTimer > 0) return false;
    if (!ignoreDashInvuln && this.dashInvulnTimer > 0) return false;

    if (!this.godMode) {
      this.hp = Math.max(0, this.hp - amount);
    }
    this.invulnTimer = 0.6;
    if (ignoreDashInvuln) {
      this.dashTimer = 0;
      this.dashInvulnTimer = 0;
    }

    if (knockbackVec) {
      this.velocity.x += knockbackVec.x;
      this.velocity.z += knockbackVec.z;
      this.velocity.y = Math.max(this.velocity.y, knockbackVec.y ?? 3.0);
      this.isGrounded = false;
    }

    const ko = this.hp <= 0;
    this.onPlayerDamaged?.(amount, this.hp, ko);
    if (ko) {
      this.isDead = true;
      this.onPlayerDeath?.();
    }
    return true;
  }

  heal(amount) {
    if (this.isDead || this.hp >= this.maxHp) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const gained = this.hp - before;
    if (gained > 0) {
      this.onPlayerHealed?.(gained, this.hp);
    }
    return gained;
  }

  triggerAttack() {
    if (this.weaponMode !== 1 || this.isDead || this.isGrabbedByBoss || this.isBossThrown || this.estusDrinkTimer > 0) return;
    if (this.isAttacking) {
      if (this.attackTimer / this.attackDuration >= 0.30) {
        this.attackQueued = true;
      }
      return;
    }
    const nextStep = this.comboResetTimer > 0 ? (this.attackComboStep % 3) + 1 : 1;
    this._startSlashStep(nextStep, { chained: this.comboResetTimer > 0 && nextStep > 1 });
  }

  _startSlashStep(step, { chained = false } = {}) {
    const attackMap = this.characterProfile?.attacks ?? MODE1_ATTACKS;
    const spec = attackMap[step] ?? attackMap[1];
    this.isAttacking = true;
    this.endParry({ applyCooldown: true, force: true, clearBuffer: true });
    this.attackComboStep = step;
    this.attackChainedFromPrev = Boolean(chained && step > 1);
    this.attackId += 1;
    this.attackTimer = 0;
    this.attackDuration = spec.duration;
    this.attackDamage = spec.damage;
    this.attackQueued = false;
    this.comboResetTimer = spec.isFinisher ? 0.0 : 0.72;
    this.lungeImpulse = spec.lunge;
    this.onSlashStart?.(step, spec);
  }

  update(input, cameraYaw, cameraPitch, dt, options = {}) {
    const isHookActive = Boolean(options.isHookActive);
    const isGrappling = Boolean(options.isGrappling);
    const isStaffChanneling = Boolean(options.isStaffChanneling);
    const isShieldActive = Boolean(options.isShieldActive);
    const inputDt = options.rawDt ?? dt;

    this._forward.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    this._right.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));

    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.dashInvulnTimer = Math.max(0, this.dashInvulnTimer - dt);
    this.frostSlowTimer = Math.max(0, this.frostSlowTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.rollCooldown = Math.max(0, this.rollCooldown - dt);
    this.rollTimer = Math.max(0, this.rollTimer - dt);
    this.rollBufferTimer = Math.max(0, this.rollBufferTimer - inputDt);
    this.parryCooldown = Math.max(0, this.parryCooldown - inputDt);
    this.parryBufferTimer = Math.max(0, this.parryBufferTimer - inputDt);
    this.estusCooldown = Math.max(0, this.estusCooldown - dt);
    if (this.estusDrinkTimer > 0) {
      this.estusDrinkTimer = Math.max(0, this.estusDrinkTimer - dt);
      const drinkProgress = 1.0 - this.estusDrinkTimer / Math.max(0.01, this.estusDrinkDuration);
      if (this.estusHealPending && drinkProgress >= 0.34) {
        this.estusHealPending = false;
        this.heal(this.estusHealAmount);
      }
    }
    this.respawnAnimTimer = Math.max(0, this.respawnAnimTimer - dt);
    this.bonfireRestTimer = Math.max(0, this.bonfireRestTimer - dt);
    this.rifleRecoil = Math.max(0, this.rifleRecoil - dt * 5.2);

    if (this.isDead) {
      this.endParry({ applyCooldown: false, force: true, clearBuffer: true });
      this.velocity.x *= Math.exp(-8 * dt);
      this.velocity.z *= Math.exp(-8 * dt);
      this.turnInPlaceActive = false;
      this.turnInPlaceDir = 0;
      this.turnInPlaceRate = 0;
      this.turnRate = 0;
      const groundY = this.terrain.getHeightAt(this.position.x, this.position.z, this.position.y);
      this.position.y = Math.max(groundY, this.position.y - 12 * dt);
      return this._buildSnapshot(groundY, cameraPitch, false, false, false);
    }

    if (this.isGrabbedByBoss) {
      this.velocity.set(0, 0, 0);
      this.isGrounded = false;
      this.endParry({ applyCooldown: false, force: true, clearBuffer: true });
      this.dashRequested = false;
      this.jumpBufferTimer = 0;
      this.turnInPlaceActive = false;
      this.turnInPlaceDir = 0;
      this.turnInPlaceRate = 0;
      this.turnRate = 0;
      this.localMoveX = 0;
      this.localMoveZ = 0;
      const groundY = this.terrain.getHeightAt(this.position.x, this.position.z, this.position.y);
      this.terrain.getNormalAt(this.position.x, this.position.z, this._groundNormal, this.position.y);
      return this._buildSnapshot(groundY, cameraPitch, false, false, false);
    }

    // Advance Mode 1 3-hit combo state machine
    if (this.isAttacking) {
      this.attackTimer += dt;
      const p = this.attackTimer / Math.max(0.01, this.attackDuration);
      // Fluid combo chain: when the next hit is queued during Hit 1 or Hit 2, flow directly into it right after follow-through (p >= 0.72)
      // instead of returning the sword back to idle stance!
      const canEarlyChain =
        this.attackQueued &&
        !isHookActive &&
        this.weaponMode === 1 &&
        this.attackComboStep < 3 &&
        p >= 0.78;

      if (canEarlyChain || this.attackTimer >= this.attackDuration) {
        if (this.attackQueued && !isHookActive && this.weaponMode === 1) {
          const nextStep = (this.attackComboStep % 3) + 1;
          this._startSlashStep(nextStep, { chained: true });
        } else {
          this.isAttacking = false;
          this.attackTimer = 0;
          this.attackChainedFromPrev = false;
          if (this.attackComboStep === 3) {
            this.attackComboStep = 0;
          }
        }
      }
    } else if (this.comboResetTimer > 0) {
      this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
      if (this.comboResetTimer === 0) {
        this.attackComboStep = 0;
      }
    }

    // Reactive hold-to-parry Sekiro window (buffered input + 0.10s fast-tap floor + immediate release on holds!)
    const isHoldingParryInput = Boolean(input.secondaryHeld || input.aim);
    let parryActivatedThisFrame = false;
    if (this.parryBufferTimer > 0 && this._canStartParry({ isHookActive })) {
      this._activateParry();
      parryActivatedThisFrame = true;
      if (!isHoldingParryInput) {
        this.parryReleasePending = true;
      }
    }

    if (this.weaponMode !== 1 || isHookActive) {
      if (this.parryTimer > 0 || this.isParrying || this.isGuarding) {
        this.endParry({ applyCooldown: true, force: true, clearBuffer: this.weaponMode !== 1 });
      }
    } else if (this.parryTimer > 0 && !parryActivatedThisFrame) {
      if (!isHoldingParryInput) {
        this.parryReleasePending = true;
      }
      this.parryTimer = Math.max(0, this.parryTimer - dt);
      this.parryElapsed += dt;
      if (
        this.parryTimer <= 0 ||
        (this.parryReleasePending && this.parryElapsed >= this.parryMinDuration)
      ) {
        this.endParry({ applyCooldown: true, force: true });
      }
    }
    const isParrying = this.weaponMode === 1 && this.parryTimer > 0 && !isHookActive;
    const canHoldGuard =
      this.weaponMode === 1 &&
      !isHookActive &&
      !this.isAttacking &&
      !this.isDead &&
      !this.isGrabbedByBoss &&
      !this.isBossThrown &&
      this.estusDrinkTimer <= 0 &&
      this.dashTimer <= 0 &&
      this.rollTimer <= 0;
    this.isParrying = isParrying;
    this.isGuarding = isParrying || (isHoldingParryInput && canHoldGuard);

    const moveForward = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const moveRight = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    this._moveDir
      .set(0, 0, 0)
      .addScaledVector(this._forward, moveForward)
      .addScaledVector(this._right, moveRight);

    const hasMoveInput = this._moveDir.lengthSq() > 0.0001;
    if (hasMoveInput) {
      this._moveDir.normalize();
    }

    // Soulsborne Combat Dodge Roll (Space) with buffered input, directional launch & i-frames
    if (
      this.rollBufferTimer > 0 &&
      this.rollCooldown <= 0 &&
      this.rollTimer <= 0 &&
      this.dashTimer <= 0 &&
      this.isGrounded &&
      !isGrappling &&
      !this.isBossThrown
    ) {
      this.rollBufferTimer = 0;
      if (hasMoveInput) {
        this.rollDir.copy(this._moveDir);
      } else {
        this.rollDir.copy(this._forward);
      }
      this.rollDir.y = 0;
      if (this.rollDir.lengthSq() < 0.0001) this.rollDir.set(0, 0, -1);
      else this.rollDir.normalize();

      this.rollTimer = this.rollDuration;
      this.rollCooldown = this.rollCooldownDuration;
      this.dashInvulnTimer = Math.max(this.dashInvulnTimer, this.rollInvulnDuration);
      this.cancelActiveSwordAction({ applyCooldown: false });
      this.estusDrinkTimer = 0;
      this.estusHealPending = false;
      this.isCrouching = false;
      this.isGuarding = false;
      this.isParrying = false;
      this.onRollStart?.(this.position.clone(), this.rollDir.clone());
    }

    // Immediate Souls-style Dodge Dash when Shift is pressed (sprinting disabled)
    if (this.dashRequested) {
      this.dashRequested = false;
      if (this.dashCooldown <= 0 && this.dashTimer <= 0 && this.rollTimer <= 0 && !isGrappling) {
        if (hasMoveInput) {
          this.dashDir.copy(this._moveDir);
        } else {
          this.dashDir.copy(this._forward);
        }
        this.dashDir.y = 0;
        if (this.dashDir.lengthSq() < 0.0001) this.dashDir.set(0, 0, -1);
        else this.dashDir.normalize();

        this.dashTimer = this.dashDuration;
        this.dashCooldown = this.dashCooldownDuration;
        this.dashInvulnTimer = this.dashDuration; // 0.22s dodge-roll i-frames (bypassed by Heavy attacks!)
        this.estusDrinkTimer = 0;
        this.estusHealPending = false;
        this.isCrouching = false;
        this.onDashStart?.(this.position.clone(), this.dashDir.clone());
      }
    }

    const isDashing = this.dashTimer > 0;
    const isRolling = this.rollTimer > 0;
    this.isSprinting = false;

    let maxSpeed = this.weaponMode === 2 ? this.rifleSpeed : this.walkSpeed;
    if (this.estusDrinkTimer > 0) {
      maxSpeed = this.isCrouching ? this.crouchSpeed * 0.8 : this.estusWalkSpeed;
    } else if (isShieldActive) {
      maxSpeed = this.isCrouching ? this.crouchSpeed * 0.8 : this.staffShieldSpeed;
    } else if (isStaffChanneling) {
      maxSpeed = this.isCrouching ? this.crouchSpeed * 0.8 : this.staffChannelSpeed;
    } else if (this.isAttacking) {
      // Lock player WASD walking during melee attacks; forward motion comes strictly from the attack lunge animation
      maxSpeed = 0;
    } else if (this.isGuarding) {
      maxSpeed = this.isCrouching ? this.crouchSpeed * 0.85 : this.guardSpeed;
    } else if (this.isCrouching) {
      maxSpeed = this.crouchSpeed;
    }

    if (this.frostSlowTimer > 0) {
      maxSpeed *= 1.0 - this.frostSlowFactor;
    }

    this.terrain.getNormalAt(this.position.x, this.position.z, this._groundNormal, this.position.y);

    let targetVx = hasMoveInput ? this._moveDir.x * maxSpeed : 0;
    let targetVz = hasMoveInput ? this._moveDir.z * maxSpeed : 0;

    if (this.isAttacking) {
      // Kendo Fumikomi-ashi forward leap calibrated for ZERO foot-sliding:
      // 1) 0..leapStart: rooted coil (0 drift)
      // 2) leapStart..impactP: tight explosive hop-drive (~0.65-0.85m) peaking mid-hop and tapering BEFORE stomp
      // 3) >= impactP: immediate dead-stop stomp brake so the planted lead boot NEVER skates on the floor!
      const p = THREE.MathUtils.clamp(this.attackTimer / Math.max(0.01, this.attackDuration), 0, 1);
      const isFin = this.attackComboStep === 3;
      const leapStart = isFin ? 0.20 : 0.18;
      const impactP = isFin ? 0.56 : 0.52;
      if (p >= leapStart && p < impactP) {
        const u = (p - leapStart) / (impactP - leapStart);
        // Taper velocity smoothly to 0 right before impactP so body arrives cleanly over the stomping boot!
        const surge = Math.pow(Math.sin(u * Math.PI), 1.35);
        const peakSpeed = isFin ? 6.6 : 4.9;
        targetVx += this._forward.x * peakSpeed * surge;
        targetVz += this._forward.z * peakSpeed * surge;
      }
      this.lungeImpulse = 0;
    } else if (this.lungeImpulse > 0.05) {
      targetVx += this._forward.x * this.lungeImpulse;
      targetVz += this._forward.z * this.lungeImpulse;
      this.lungeImpulse = THREE.MathUtils.lerp(this.lungeImpulse, 0, 1 - Math.exp(-8.5 * dt));
    } else {
      this.lungeImpulse = 0;
    }

    if (!isGrappling) {
      if (this.isBossThrown) {
        this.bossThrowTimer += dt;
        if (this.isGrounded) {
          this.bossThrowSlideTimer += dt;
          const skidDrag = Math.exp(-5.8 * dt);
          this.velocity.x *= skidDrag;
          this.velocity.z *= skidDrag;
        } else {
          const throwAirDrag = Math.exp(-0.18 * dt);
          this.velocity.x *= throwAirDrag;
          this.velocity.z *= throwAirDrag;
        }
      } else if (isRolling) {
        // Smooth Souls medium-roll velocity curve: strong launch & tuck glide -> grounded recovery deceleration
        const p = THREE.MathUtils.clamp(1.0 - this.rollTimer / this.rollDuration, 0, 1);
        const speedCurve = p < 0.62 ? 1.08 - p * 0.22 : Math.max(0.24, 0.94 - (p - 0.62) * 1.95);
        const chillMult = this.frostSlowTimer > 0 ? 0.78 : 1.0;
        const spd = this.rollSpeed * speedCurve * chillMult;
        this.velocity.x = this.rollDir.x * spd;
        this.velocity.z = this.rollDir.z * spd;
      } else if (isDashing) {
        const t = this.dashTimer / this.dashDuration;
        const speedEase = 0.66 + 0.34 * t;
        const chillMult = this.frostSlowTimer > 0 ? 0.78 : 1.0;
        const spd = this.dashSpeed * speedEase * chillMult;
        this.velocity.x = this.dashDir.x * spd;
        this.velocity.z = this.dashDir.z * spd;
      } else if (this.isGrounded) {
        const atkP = this.isAttacking ? this.attackTimer / Math.max(0.01, this.attackDuration) : 0;
        const impactP = this.attackComboStep === 3 ? 0.56 : 0.52;
        const attackBraking = this.isAttacking && atkP >= impactP - 0.02;
        const accel = attackBraking ? 44.0 : this.isAttacking ? 24.0 : hasMoveInput ? 17.0 : 14.5;
        const blend = 1 - Math.exp(-accel * dt);
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, blend);
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, blend);
        if (attackBraking && Math.hypot(this.velocity.x, this.velocity.z) < 0.25) {
          this.velocity.x = 0;
          this.velocity.z = 0;
        }
      } else if (this.isRocketJumping) {
        if (hasMoveInput) {
          this.velocity.x += this._moveDir.x * 14.0 * dt;
          this.velocity.z += this._moveDir.z * 14.0 * dt;
          const spd = Math.hypot(this.velocity.x, this.velocity.z);
          if (spd > 25.0) {
            const s = 25.0 / spd;
            this.velocity.x *= s;
            this.velocity.z *= s;
          }
        } else {
          const airDrag = Math.exp(-0.26 * dt);
          this.velocity.x *= airDrag;
          this.velocity.z *= airDrag;
        }
      } else {
        const blend = 1 - Math.exp(-5.0 * dt);
        this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, blend);
        this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, blend);
      }
    }

    if (this.isGrounded) {
      this.coyoteTimer = 0.12;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && !isGrappling && !this.isBossThrown) {
      if (this.isCrouching) {
        this.isCrouching = false;
      }
      this.velocity.y = this.jumpSpeed;
      this.isGrounded = false;
      this.isRocketJumping = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    if (!this.isGrounded && !isGrappling) {
      const g = this.isRocketJumping ? 19.2 : this.gravity;
      this.velocity.y -= g * dt;
    }

    const preColSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    const preColVelX = this.velocity.x;
    const preColVelZ = this.velocity.z;

    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.velocity.y * dt;

    // Resolve mountain wall & boulders (Santa CAN walk onto Bonfire ledge AND fall off the open cliff!)
    let col = null;
    if (this.terrain.resolveEntityCollision) {
      col = this.terrain.resolveEntityCollision(this.position, 0.48, this.velocity, true, {
        blockCliff: false,
        allowBonfireLedge: true,
        strictPillarHeight: this.isBossThrown
      });
    }

    // Grinch Move 5 Grab-Throw Wall / Boulder Impact: 60 damage on slam!
    if (
      this.isBossThrown &&
      !this.bossThrowWallSlamApplied &&
      col &&
      (col.hitWall || col.hitPillar) &&
      preColSpeed >= 6.5
    ) {
      this.bossThrowWallSlamApplied = true;
      let nx = col.normalX || 0;
      let nz = col.normalZ || 0;
      if (nx * nx + nz * nz < 0.001) {
        const invSpd = preColSpeed > 0.001 ? 1 / preColSpeed : 1;
        nx = -preColVelX * invSpd;
        nz = -preColVelZ * invSpd;
      }

      // Heavy rebound bounce off the mountain rock or boulder!
      this.velocity.x = nx * 5.2;
      this.velocity.z = nz * 5.2;
      this.velocity.y = Math.max(3.1, Math.abs(this.velocity.y) * 0.28);
      this.isGrounded = false;
      this.bossThrowSlideTimer = 0;

      const slamDmg = this.bossThrowWallDamage;
      if (!this.godMode && !this.victoryProtected) {
        this.hp = Math.max(0, this.hp - slamDmg);
      }
      this.invulnTimer = 0.72;
      const ko = this.hp <= 0;
      const impactPos = this.position.clone().add(new THREE.Vector3(0, 1.1, 0));

      this.onBossWallSlam?.({
        damage: slamDmg,
        kind: col.hitWall ? 'wall' : 'boulder',
        worldPos: impactPos,
        normal: new THREE.Vector3(nx, 0, nz),
        ko
      });
      this.onPlayerDamaged?.(slamDmg, this.hp, ko, { isWallSlam: true });
      if (ko) {
        this.isDead = true;
        this.isBossThrown = false;
        this.onPlayerDeath?.({ cause: 'combat' });
      }
    }

    const groundY = this.terrain.getHeightAt(this.position.x, this.position.z, this.position.y);
    this.terrain.getNormalAt(this.position.x, this.position.z, this._groundNormal, this.position.y);

    if (this.isGrounded) {
      const stepDrop = this.position.y - groundY;
      if (stepDrop <= 0.65 && stepDrop >= -0.45) {
        this.position.y = groundY;
        this.velocity.y = 0;
      } else if (stepDrop > 0.65) {
        this.isGrounded = false;
      } else {
        this.position.y = groundY;
        this.velocity.y = 0;
      }
    } else if (this.position.y <= groundY && this.velocity.y <= 0) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.isGrounded = true;
      this.isRocketJumping = false;
    }

    // End thrown ragdoll state cleanly once Santa has landed & skidded to a manageable speed (or recovered after wall rebound)
    if (this.isBossThrown) {
      const curSpd = Math.hypot(this.velocity.x, this.velocity.z);
      if (
        (this.isGrounded && (this.bossThrowWallSlamApplied || curSpd < 5.5 || this.bossThrowSlideTimer >= 0.38)) ||
        this.bossThrowTimer >= 2.6
      ) {
        this.isBossThrown = false;
        this.bossThrowTimer = 0;
        this.bossThrowSlideTimer = 0;
      }
    }

    // Dark Souls style cliff-fall instant death when Santa plunges into the mountain abyss!
    if (!this.isDead && !this.victoryProtected && this.position.y < -16.5) {
      this.hp = 0;
      this.isDead = true;
      this.onPlayerDeath?.({ cause: 'cliff' });
    }

    // Aim yaw ALWAYS tracks camera aim direction; combat actions & Mode 2 Rifle lock torso to aimYaw,
    // while free running angles legs toward travel direction and inclines torso ~65% toward movement.
    const targetAimYaw = normalizeAngle(cameraYaw + Math.PI);
    const aimDiff = normalizeAngle(targetAimYaw - this.aimYaw);
    this.aimYaw = normalizeAngle(this.aimYaw + aimDiff * (1 - Math.exp(-32.0 * dt)));
    this.yaw = this.aimYaw;

    const isCombatAimLocked =
      this.isAttacking ||
      isParrying ||
      this.isGuarding ||
      isHookActive ||
      isGrappling ||
      isStaffChanneling ||
      this.weaponMode === 2;

    const prevLowerYaw = this.lowerYaw;
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const isMoving = hasMoveInput || speed > 0.25;
    this.isFreeRunning = false;

    if (isRolling) {
      this.turnInPlaceActive = false;
      this.turnInPlaceDir = 0;
      const rollYaw = Math.atan2(this.rollDir.x, this.rollDir.z);
      const lowerDiff = normalizeAngle(rollYaw - this.lowerYaw);
      this.lowerYaw = normalizeAngle(this.lowerYaw + lowerDiff * (1 - Math.exp(-22.0 * dt)));
      const torsoDiff = normalizeAngle(rollYaw - this.torsoYaw);
      this.torsoYaw = normalizeAngle(this.torsoYaw + torsoDiff * (1 - Math.exp(-22.0 * dt)));
    } else if (this.isAttacking || isGrappling) {
      this.turnInPlaceActive = false;
      this.turnInPlaceDir = 0;
      const lowerDiff = signedAngleToward(this.lowerYaw, this.aimYaw, this.runTurnSide);
      this.lowerYaw = normalizeAngle(this.lowerYaw + lowerDiff * (1 - Math.exp(-15.0 * dt)));
      const torsoDiff = signedAngleToward(this.torsoYaw, this.aimYaw, this.runTurnSide);
      this.torsoYaw = normalizeAngle(this.torsoYaw + torsoDiff * (1 - Math.exp(-20.0 * dt)));
    } else if (isDashing) {
      this.turnInPlaceActive = false;
      this.turnInPlaceDir = 0;
      const dashYaw = Math.atan2(this.dashDir.x, this.dashDir.z);
      const relDash = normalizeAngle(dashYaw - this.aimYaw);
      if (isCombatAimLocked) {
        const targetLowerYaw = normalizeAngle(
          this.aimYaw + THREE.MathUtils.clamp(relDash, -1.05, 1.05)
        );
        const diff = normalizeAngle(targetLowerYaw - this.lowerYaw);
        this.lowerYaw = normalizeAngle(this.lowerYaw + diff * (1 - Math.exp(-18.0 * dt)));
        const torsoDiff = normalizeAngle(this.aimYaw - this.torsoYaw);
        this.torsoYaw = normalizeAngle(this.torsoYaw + torsoDiff * (1 - Math.exp(-18.0 * dt)));
      } else {
        this.isFreeRunning = true;
        if (Math.abs(relDash) < FREE_RUN_REAR_HYSTERESIS && Math.abs(relDash) > 0.14) {
          this.runTurnSide = -Math.sign(relDash);
        }
        const signedRelDash =
          Math.abs(relDash) >= FREE_RUN_REAR_HYSTERESIS
            ? -this.runTurnSide * Math.abs(relDash)
            : relDash;
        const lowerDiff = signedAngleToward(this.lowerYaw, dashYaw, -this.runTurnSide);
        this.lowerYaw = normalizeAngle(this.lowerYaw + lowerDiff * (1 - Math.exp(-18.0 * dt)));
        const dashCounterTwist = THREE.MathUtils.clamp(
          -signedRelDash * 0.25,
          -FREE_RUN_BACK_WAIST_TWIST,
          FREE_RUN_BACK_WAIST_TWIST
        );
        const targetTorsoYaw = normalizeAngle(dashYaw + dashCounterTwist);
        const torsoDiff = signedAngleToward(this.torsoYaw, targetTorsoYaw, -this.runTurnSide);
        this.torsoYaw = normalizeAngle(this.torsoYaw + torsoDiff * (1 - Math.exp(-16.0 * dt)));
      }
    } else if (hasMoveInput) {
      this.turnInPlaceActive = false;
      this.turnInPlaceDir = 0;
      const moveYaw = Math.atan2(this._moveDir.x, this._moveDir.z);
      const relMove = normalizeAngle(moveYaw - this.aimYaw);

      if (isCombatAimLocked) {
        let hipLead = 0;
        if (Math.abs(relMove) <= Math.PI * 0.62) {
          hipLead = THREE.MathUtils.clamp(relMove * 0.36, -0.52, 0.52);
        } else {
          const backDiff = normalizeAngle(moveYaw - (this.aimYaw + Math.PI));
          hipLead = THREE.MathUtils.clamp(backDiff * 0.35, -0.42, 0.42);
        }
        const targetLowerYaw = normalizeAngle(this.aimYaw + hipLead);
        const diff = signedAngleToward(this.lowerYaw, targetLowerYaw, this.runTurnSide);
        this.lowerYaw = normalizeAngle(this.lowerYaw + diff * (1 - Math.exp(-11.0 * dt)));
        const torsoDiff = signedAngleToward(this.torsoYaw, this.aimYaw, this.runTurnSide);
        this.torsoYaw = normalizeAngle(this.torsoYaw + torsoDiff * (1 - Math.exp(-18.0 * dt)));
      } else {
        this.isFreeRunning = true;
        if (Math.abs(relMove) < FREE_RUN_REAR_HYSTERESIS && Math.abs(relMove) > 0.14) {
          this.runTurnSide = -Math.sign(relMove);
        }
        const signedRelMove =
          Math.abs(relMove) >= FREE_RUN_REAR_HYSTERESIS
            ? -this.runTurnSide * Math.abs(relMove)
            : relMove;

        // Legs turn cleanly toward the running direction (including turning toward camera on S)
        const lowerDiff = signedAngleToward(this.lowerYaw, moveYaw, -this.runTurnSide);
        this.lowerYaw = normalizeAngle(this.lowerYaw + lowerDiff * (1 - Math.exp(-11.5 * dt)));

        // Torso inclines ~65% toward movement direction with a subtle aim-facing counter-twist
        const backRelax = THREE.MathUtils.smoothstep(
          Math.abs(signedRelMove),
          THREE.MathUtils.degToRad(130),
          Math.PI
        );
        const maxTwist = THREE.MathUtils.lerp(
          FREE_RUN_MAX_WAIST_TWIST,
          FREE_RUN_BACK_WAIST_TWIST,
          backRelax
        );
        const desiredCounterTwist = -signedRelMove * (1.0 - FREE_RUN_TORSO_BIAS);
        const torsoCounterTwist = THREE.MathUtils.clamp(desiredCounterTwist, -maxTwist, maxTwist);
        const targetTorsoYaw = normalizeAngle(moveYaw + torsoCounterTwist);
        const torsoDiff = signedAngleToward(this.torsoYaw, targetTorsoYaw, -this.runTurnSide);
        this.torsoYaw = normalizeAngle(this.torsoYaw + torsoDiff * (1 - Math.exp(-11.0 * dt)));
      }
    } else if (!this.isGrounded) {
      this.turnInPlaceActive = false;
      this.turnInPlaceDir = 0;
      const diff = signedAngleToward(this.lowerYaw, this.aimYaw, this.runTurnSide);
      const airTurnLambda = Math.abs(diff) > WAIST_MAX_LAG ? 12.0 : 4.5;
      this.lowerYaw = normalizeAngle(this.lowerYaw + diff * (1 - Math.exp(-airTurnLambda * dt)));
      const torsoDiff = signedAngleToward(this.torsoYaw, this.aimYaw, this.runTurnSide);
      this.torsoYaw = normalizeAngle(
        this.torsoYaw + torsoDiff * (1 - Math.exp(-(isCombatAimLocked ? 16.0 : 8.5) * dt))
      );
    } else if (!isMoving) {
      const waistDelta = signedAngleToward(this.lowerYaw, this.aimYaw, this.runTurnSide);
      if (!this.turnInPlaceActive && Math.abs(waistDelta) > WAIST_TURN_THRESHOLD) {
        this.turnInPlaceActive = true;
        this.turnInPlaceDir = Math.sign(waistDelta);
      }

      if (this.turnInPlaceActive) {
        if (Math.abs(waistDelta) <= WAIST_TURN_EXIT) {
          this.lowerYaw = this.aimYaw;
          this.turnInPlaceActive = false;
          this.turnInPlaceDir = 0;
        } else {
          if (Math.abs(waistDelta) > 0.18 && Math.abs(waistDelta) < Math.PI - 0.12) {
            this.turnInPlaceDir = Math.sign(waistDelta);
          }
          const catchupLambda = Math.abs(waistDelta) > WAIST_MAX_LAG ? 15.5 : 7.0;
          const expStep = Math.abs(waistDelta) * (1 - Math.exp(-catchupLambda * dt));
          const minStep = Math.min(Math.abs(waistDelta), 1.85 * dt);
          const step = Math.max(expStep, minStep);
          this.lowerYaw = normalizeAngle(this.lowerYaw + Math.sign(waistDelta) * step);
        }
      }

      const torsoDiff = signedAngleToward(this.torsoYaw, this.aimYaw, this.runTurnSide);
      const torsoLambda = isCombatAimLocked ? 18.0 : 10.5;
      this.torsoYaw = normalizeAngle(this.torsoYaw + torsoDiff * (1 - Math.exp(-torsoLambda * dt)));
    } else {
      // Decelerating to idle: unwind smoothly back toward aimYaw
      const waistDelta = signedAngleToward(this.lowerYaw, this.aimYaw, this.runTurnSide);
      if (!this.turnInPlaceActive && Math.abs(waistDelta) > WAIST_TURN_THRESHOLD) {
        this.turnInPlaceActive = true;
        this.turnInPlaceDir = Math.sign(waistDelta);
      }
      if (this.turnInPlaceActive) {
        if (Math.abs(waistDelta) <= WAIST_TURN_EXIT) {
          this.lowerYaw = this.aimYaw;
          this.turnInPlaceActive = false;
          this.turnInPlaceDir = 0;
        } else {
          if (Math.abs(waistDelta) < Math.PI - 0.12) {
            this.turnInPlaceDir = Math.sign(waistDelta);
          }
          this.lowerYaw = normalizeAngle(
            this.lowerYaw + waistDelta * (1 - Math.exp(-11.0 * dt))
          );
        }
      }

      const torsoDiff = signedAngleToward(this.torsoYaw, this.aimYaw, this.runTurnSide);
      const torsoLambda = isCombatAimLocked ? 18.0 : 9.0;
      this.torsoYaw = normalizeAngle(this.torsoYaw + torsoDiff * (1 - Math.exp(-torsoLambda * dt)));
    }

    this.waistYaw = normalizeAngle(this.torsoYaw - this.lowerYaw);
    const lowerDelta = normalizeAngle(this.lowerYaw - prevLowerYaw);
    this.turnRate = dt > 0.0001 ? lowerDelta / dt : 0;
    this.turnInPlaceRate = this.turnInPlaceActive ? this.turnRate : 0;

    // Local velocity projected onto lower-body basis so legs stride/strafe along lowerYaw
    const sinY = Math.sin(this.lowerYaw);
    const cosY = Math.cos(this.lowerYaw);
    if (speed > 0.05) {
      const vx = this.velocity.x / speed;
      const vz = this.velocity.z / speed;
      this.localMoveZ = vx * sinY + vz * cosY;
      this.localMoveX = -vx * cosY + vz * sinY;
    } else {
      this.localMoveX = 0;
      this.localMoveZ = 0;
    }

    // Horizontal motion projected onto torso basis (+Z forward, +Right = torso -X) for directional run lean
    const sinT = Math.sin(this.torsoYaw);
    const cosT = Math.cos(this.torsoYaw);
    if (speed > 0.12) {
      const speedNorm = THREE.MathUtils.clamp(speed / this.walkSpeed, 0, 1.35);
      const vx = this.velocity.x / speed;
      const vz = this.velocity.z / speed;
      this.runLeanLocalZ = (vx * sinT + vz * cosT) * speedNorm;
      this.runLeanLocalRight = (-vx * cosT + vz * sinT) * speedNorm;
    } else {
      this.runLeanLocalRight = 0;
      this.runLeanLocalZ = 0;
    }

    return this._buildSnapshot(groundY, cameraPitch, isParrying, isStaffChanneling, isShieldActive);
  }

  _buildSnapshot(groundY, cameraPitch, isParrying, isStaffChanneling = false, isShieldActive = false) {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const attackProgress = this.isAttacking
      ? THREE.MathUtils.clamp(this.attackTimer / this.attackDuration, 0, 1)
      : 0;
    const isFinisher = this.attackComboStep === 3;
    const hitStart = isFinisher ? 0.40 : 0.36;
    const hitEnd = isFinisher ? 0.74 : 0.70;

    return {
      position: this.position,
      groundHeight: groundY,
      groundNormal: this._groundNormal,
      yaw: this.aimYaw,
      aimYaw: this.aimYaw,
      torsoYaw: this.torsoYaw,
      lowerYaw: this.lowerYaw,
      waistYaw: this.waistYaw,
      isFreeRunning: this.isFreeRunning,
      runLeanLocalRight: this.runLeanLocalRight,
      runLeanLocalZ: this.runLeanLocalZ,
      turnInPlaceActive: this.turnInPlaceActive,
      turnInPlaceDir: this.turnInPlaceDir,
      turnInPlaceRate: this.turnInPlaceRate,
      horizontalSpeed: speed,
      hp: this.hp,
      maxHp: this.maxHp,
      isDead: this.isDead,
      godMode: this.godMode,
      characterId: this.characterId,
      swordOnly: this.swordOnly,
      weaponMode: this.weaponMode,
      estusCharges: this.estusCharges,
      estusMax: this.estusMax,
      isDrinkingEstus: this.estusDrinkTimer > 0,
      estusDrinkProgress:
        this.estusDrinkTimer > 0
          ? THREE.MathUtils.clamp(1.0 - this.estusDrinkTimer / this.estusDrinkDuration, 0, 1)
          : 0,
      estusCooldownRemaining: this.estusCooldown,
      estusCooldownRatio:
        this.estusCooldownDuration > 0
          ? THREE.MathUtils.clamp(1.0 - this.estusCooldown / this.estusCooldownDuration, 0, 1)
          : 1,
      rifleRecoil: this.rifleRecoil,
      isGrounded: this.isGrounded,
      isRocketJumping: this.isRocketJumping,
      isFrostSlowed: this.frostSlowTimer > 0,
      isDashing: this.dashTimer > 0,
      dashProgress:
        this.dashTimer > 0
          ? THREE.MathUtils.clamp(1.0 - this.dashTimer / this.dashDuration, 0, 1)
          : 0,
      isRolling: this.rollTimer > 0,
      rollProgress:
        this.rollTimer > 0
          ? THREE.MathUtils.clamp(1.0 - this.rollTimer / this.rollDuration, 0, 1)
          : 0,
      hasDashInvuln: this.dashInvulnTimer > 0,
      isGrabbedByBoss: this.isGrabbedByBoss,
      isBossThrown: this.isBossThrown,
      bossThrowTimer: this.bossThrowTimer,
      dashCooldownRemaining: this.dashCooldown,
      dashCooldownRatio: THREE.MathUtils.clamp(
        1.0 - this.dashCooldown / this.dashCooldownDuration,
        0,
        1
      ),
      isCrouching: this.isCrouching,
      isSprinting: this.isSprinting,
      isAiming: this.weaponMode === 2 || isStaffChanneling,
      isGuarding: this.isGuarding,
      isParrying,
      parryTimeRemaining: this.parryTimer,
      parryTimeRatio: this.parryMaxDuration > 0
        ? THREE.MathUtils.clamp(this.parryTimer / this.parryMaxDuration, 0, 1)
        : 0,
      parryCooldownRemaining: this.parryCooldown,
      parryCooldownRatio: this.parryCooldownDuration > 0
        ? THREE.MathUtils.clamp(1.0 - this.parryCooldown / this.parryCooldownDuration, 0, 1)
        : 1,
      isStaffChanneling,
      isShieldActive,
      isAttacking: this.isAttacking,
      attackId: this.attackId,
      attackComboStep: this.attackComboStep,
      attackQueued: this.attackQueued,
      attackChainedFromPrev: this.attackChainedFromPrev,
      attackDamage: this.attackDamage,
      attackReach: isFinisher
        ? this.characterProfile?.reachFinisher ?? 3.5
        : this.characterProfile?.reachLight ?? 3.05,
      attackIsFinisher: isFinisher,
      attackIsHitWindow: this.isAttacking && attackProgress >= hitStart && attackProgress <= hitEnd,
      attackProgress,
      aimPitch: cameraPitch,
      turnRate: this.turnRate,
      localMoveX: this.localMoveX,
      localMoveZ: this.localMoveZ,
      respawnAnimRatio: THREE.MathUtils.clamp(this.respawnAnimTimer / 1.65, 0, 1),
      bonfireRestRatio: THREE.MathUtils.clamp(this.bonfireRestTimer / 1.05, 0, 1)
    };
  }
}
