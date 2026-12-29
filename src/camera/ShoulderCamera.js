import * as THREE from 'three';
import TUNING_DEFAULTS from '../config/tuning.json';

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export class ShoulderCamera {
  constructor(camera, arena) {
    this.camera = camera;
    this.arena = arena;

    // Camera spherical orientation (yaw=0 looks along -Z)
    this.yaw = 0;
    this.pitch = -0.14;
    this.minPitch = -0.95;
    this.maxPitch = 1.05;

    // Over-the-shoulder / First-person framing state
    this.perspective = 'tps'; // 'tps' | 'fps'
    this.effectiveFps = false;
    this.fpsBlend = 0;
    this.fpsFovDelta = 14;
    this.fpsEyeHeight = 1.62;

    this.targetShoulderSide = 1;
    this.shoulderSide = 1;
    this.sensitivity = 1.0;

    // Configurable camera heights (m above player feet)
    this.normalHeight = TUNING_DEFAULTS.cam_normalHeight;
    this.lockOnHeight = TUNING_DEFAULTS.cam_lockOnHeight;
    this.aimHeight = TUNING_DEFAULTS.cam_aimHeight;

    // Slightly wider arena combat framing for clean 360-degree Colosseum readability
    this.baseFov = TUNING_DEFAULTS.atmo_cameraFov;
    this.lockOnFovDelta = TUNING_DEFAULTS.cam_lockOnFovDelta;
    this.aimFovDelta = TUNING_DEFAULTS.cam_aimFovDelta;

    // Lock-on rotation tuning (smooth <-> instant + close-range anti-whip damping)
    this.lockOnRotateSpeed = TUNING_DEFAULTS.cam_lockOnRotateSpeed;
    this.lockOnMaxTurnDeg = TUNING_DEFAULTS.cam_lockOnMaxTurnDeg;
    this.lockOnCloseDamp = TUNING_DEFAULTS.cam_lockOnCloseDamp;
    this.lockOnCloseRadius = TUNING_DEFAULTS.cam_lockOnCloseRadius;

    // Live preview stance override used while tuning in Developer Toolbox ('auto' | 'normal' | 'aim' | 'lockon')
    this.previewStance = 'auto';

    this.aimBlend = 0;
    this.rifleBlend = 0;
    this.staffAimBlend = 0;
    this.lockOnBlend = 0;
    this.parryBlend = 0;
    this.crouchBlend = 0;
    this.sprintBlend = 0;
    this.dashBlend = 0;
    this.grabThrowBlend = 0;
    this.titleBlend = 1;
    this.isLockedOn = false;
    this.currentDistance = 4.05;
    this.currentFov = TUNING_DEFAULTS.atmo_cameraFov;
    this.currentPivotHeight = TUNING_DEFAULTS.cam_normalHeight;
    this.lastLockDistance = null;
    this.bobPhase = 0;
    this.smoothedPivot = new THREE.Vector3(0, TUNING_DEFAULTS.cam_normalHeight, 0);
    this.initialized = false;

    // Subtle hit / boss roar camera shake + directional recoil punch & micro FOV kick
    this.shakeIntensity = 0;
    this.fovPunch = 0;
    this.punchOffset = new THREE.Vector3();

    // Scratch vectors
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._desiredPivot = new THREE.Vector3();
    this._shoulderOrigin = new THREE.Vector3();
    this._desiredCamPos = new THREE.Vector3();
    this._resolvedCamPos = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._samplePoint = new THREE.Vector3();
  }

  setPerspective(mode = 'tps') {
    const next = mode === 'fps' ? 'fps' : 'tps';
    this.perspective = next;
    return this.perspective;
  }

  togglePerspective() {
    return this.setPerspective(this.perspective === 'fps' ? 'tps' : 'fps');
  }

  isFirstPersonActive() {
    return this.effectiveFps;
  }

  toggleShoulder() {
    this.targetShoulderSide *= -1;
    return this.targetShoulderSide;
  }

  setSensitivity(value) {
    this.sensitivity = value;
  }

  setBaseFov(fov) {
    this.baseFov = THREE.MathUtils.clamp(fov, 40, 95);
  }

  setPreviewStance(stance = 'auto') {
    if (stance === 'normal' || stance === 'aim' || stance === 'lockon') {
      this.previewStance = stance;
    } else {
      this.previewStance = 'auto';
    }
  }

  updateConfig(cfg = {}) {
    if (cfg.baseFov !== undefined && Number.isFinite(cfg.baseFov)) {
      this.setBaseFov(cfg.baseFov);
    }
    if (cfg.normalHeight !== undefined && Number.isFinite(cfg.normalHeight)) {
      this.normalHeight = THREE.MathUtils.clamp(cfg.normalHeight, 0.65, 4.0);
    }
    if (cfg.lockOnHeight !== undefined && Number.isFinite(cfg.lockOnHeight)) {
      this.lockOnHeight = THREE.MathUtils.clamp(cfg.lockOnHeight, 0.65, 4.2);
    }
    if (cfg.aimHeight !== undefined && Number.isFinite(cfg.aimHeight)) {
      this.aimHeight = THREE.MathUtils.clamp(cfg.aimHeight, 0.65, 4.0);
    }
    if (cfg.lockOnFovDelta !== undefined && Number.isFinite(cfg.lockOnFovDelta)) {
      this.lockOnFovDelta = THREE.MathUtils.clamp(cfg.lockOnFovDelta, -30, 30);
    }
    if (cfg.aimFovDelta !== undefined && Number.isFinite(cfg.aimFovDelta)) {
      this.aimFovDelta = THREE.MathUtils.clamp(cfg.aimFovDelta, -30, 30);
    }
    if (cfg.lockOnRotateSpeed !== undefined && Number.isFinite(cfg.lockOnRotateSpeed)) {
      this.lockOnRotateSpeed = THREE.MathUtils.clamp(cfg.lockOnRotateSpeed, 1.0, 25.0);
    }
    if (cfg.lockOnMaxTurnDeg !== undefined && Number.isFinite(cfg.lockOnMaxTurnDeg)) {
      this.lockOnMaxTurnDeg = THREE.MathUtils.clamp(cfg.lockOnMaxTurnDeg, 45, 720);
    }
    if (cfg.lockOnCloseDamp !== undefined && Number.isFinite(cfg.lockOnCloseDamp)) {
      this.lockOnCloseDamp = THREE.MathUtils.clamp(cfg.lockOnCloseDamp, 0, 0.95);
    }
    if (cfg.lockOnCloseRadius !== undefined && Number.isFinite(cfg.lockOnCloseRadius)) {
      this.lockOnCloseRadius = THREE.MathUtils.clamp(cfg.lockOnCloseRadius, 1.0, 10.0);
    }
  }

  getTelemetry() {
    return {
      perspective: this.perspective,
      effectiveFps: this.effectiveFps,
      previewStance: this.previewStance,
      isLockedOn: this.isLockedOn,
      aimBlend: this.aimBlend,
      lockOnBlend: this.lockOnBlend,
      currentFov: this.currentFov,
      currentPivotHeight: this.currentPivotHeight,
      lastLockDistance: this.lastLockDistance
    };
  }

  addShake(amount = 0.25) {
    this.shakeIntensity = Math.min(0.65, Math.max(this.shakeIntensity, amount));
  }

  addImpactPunch(shakeAmount = 0.12, fovKick = 0.7, pushDir = null) {
    this.shakeIntensity = Math.min(0.65, Math.max(this.shakeIntensity, shakeAmount));
    this.fovPunch = Math.min(3.2, Math.max(this.fovPunch, fovKick));
    if (pushDir && pushDir.lengthSq() > 0.0001) {
      const mag = Math.min(0.14, shakeAmount * 0.42);
      this.punchOffset.addScaledVector(pushDir, mag);
      if (this.punchOffset.length() > 0.18) {
        this.punchOffset.setLength(0.18);
      }
    }
  }

  snapToPlayer(playerPos) {
    this.smoothedPivot.set(playerPos.x, playerPos.y + this.normalHeight, playerPos.z);
    this.currentPivotHeight = this.normalHeight;
    this.initialized = true;
  }

  applyLookDelta(dx, dy) {
    // While locked onto a target, keep camera smoothly tracking target without fighting hand jitter
    if (this.isLockedOn) return;
    const adsScale = THREE.MathUtils.lerp(1.0, 0.65, this.staffAimBlend);
    const rate = 0.0021 * this.sensitivity * adsScale;
    this.yaw -= dx * rate;
    const minP = this.effectiveFps ? -1.26 : this.minPitch;
    const maxP = this.effectiveFps ? 1.28 : this.maxPitch;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * rate, minP, maxP);
  }

  update(playerState, dt, elapsedTime, lockTargetPos = null, { isTitleScreen = false } = {}) {
    const {
      position,
      horizontalSpeed,
      isGrounded,
      isDead = false,
      isCrouching,
      isSprinting,
      isDashing,
      isGrabbedByBoss = false,
      isBossThrown = false,
      isAiming,
      isParrying = false,
      weaponMode
    } = playerState;

    const isRifle = weaponMode === 2;
    const realLockedOn = Boolean(lockTargetPos);
    this.isLockedOn = realLockedOn;

    // FPS activates during active gameplay; Title Screen, Boss Grab/Throw & Death cinematically show TPS!
    const wantFps =
      this.perspective === 'fps' &&
      !isTitleScreen &&
      !isDead &&
      !isGrabbedByBoss &&
      !isBossThrown;
    const wasEffectiveFps = this.effectiveFps;
    this.effectiveFps = wantFps;
    if (wantFps && !wasEffectiveFps) {
      // Snap cleanly into first-person to avoid clipping through the back of the head
      this.fpsBlend = 1;
      this.currentDistance = 0;
    } else if (!wantFps) {
      this.fpsBlend = damp(this.fpsBlend, 0, 14, dt);
    } else {
      this.fpsBlend = 1;
    }

    // Resolve effective framing states (supports non-destructive preview override inside Developer Toolbox)
    const effAiming =
      this.previewStance === 'aim'
        ? true
        : this.previewStance === 'normal' || this.previewStance === 'lockon'
          ? false
          : Boolean(isAiming);
    const effRifle =
      this.previewStance === 'aim'
        ? true
        : this.previewStance === 'normal' || this.previewStance === 'lockon'
          ? false
          : isRifle;
    const effStaffAim = this.previewStance === 'auto' ? Boolean(isAiming && !isRifle) : false;
    const effLockedOn =
      this.previewStance === 'lockon'
        ? true
        : this.previewStance === 'normal' || this.previewStance === 'aim'
          ? false
          : realLockedOn;

    // Smooth state transitions
    this.shoulderSide = damp(this.shoulderSide, this.targetShoulderSide, 11, dt);
    this.rifleBlend = damp(this.rifleBlend, effRifle ? 1 : 0, 12, dt);
    this.staffAimBlend = damp(this.staffAimBlend, effStaffAim ? 1 : 0, 13, dt);
    this.aimBlend = damp(this.aimBlend, effAiming ? 1 : 0, 13, dt);
    this.lockOnBlend = damp(this.lockOnBlend, effLockedOn ? 1 : 0, 9, dt);
    this.parryBlend = damp(this.parryBlend, isParrying ? 1 : 0, isParrying ? 46 : 30, dt);
    this.crouchBlend = damp(this.crouchBlend, isCrouching ? 1 : 0, 10, dt);
    this.sprintBlend = damp(this.sprintBlend, isSprinting ? 1 : 0, 8, dt);
    this.dashBlend = damp(this.dashBlend, isDashing ? 1 : 0, 18, dt);
    this.grabThrowBlend = damp(this.grabThrowBlend, isGrabbedByBoss || isBossThrown ? 1 : 0, 10, dt);
    this.titleBlend = damp(this.titleBlend, isTitleScreen ? 1 : 0, isTitleScreen ? 3.2 : 5.5, dt);
    const shakeDecay = this.shakeIntensity < 0.18 ? 2.8 : 2.05;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * shakeDecay);
    this.fovPunch = damp(this.fovPunch, 0, 18, dt);
    this.punchOffset.multiplyScalar(Math.exp(-22 * dt));

    // Smooth FOV transition (+ FPS wider FOV, Lock-On & Aim FOV offsets, Shift Dash kick, combat impacts & Boss Grab/Throw)
    const normalFov =
      THREE.MathUtils.lerp(this.baseFov, this.baseFov + 5.5, this.sprintBlend) -
      this.crouchBlend * 1.5;
    const baseTargetFov =
      normalFov +
      this.fpsFovDelta * this.fpsBlend +
      this.lockOnFovDelta * this.lockOnBlend +
      this.aimFovDelta * this.aimBlend;
    const targetFov = THREE.MathUtils.clamp(
      baseTargetFov -
        this.parryBlend * 2.2 +
        this.dashBlend * 7.5 +
        this.grabThrowBlend * 6.0 +
        this.fovPunch,
      32,
      112
    );
    this.currentFov = damp(this.currentFov, targetFov, 13, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Souls-like Lock-On yaw & pitch tracking with smooth <-> instant response,
    // angular speed cap, and close-range softening (prevents violent whipping near bosses!)
    if (lockTargetPos) {
      const pivotToX = lockTargetPos.x - this.smoothedPivot.x;
      const pivotToZ = lockTargetPos.z - this.smoothedPivot.z;
      const pivotHoriz = Math.hypot(pivotToX, pivotToZ);
      this.lastLockDistance = pivotHoriz;

      // Fade out shoulder lateral parallax up close (and disable completely in FPS)
      const shoulderWeight = this.effectiveFps
        ? 0
        : THREE.MathUtils.smoothstep(pivotHoriz, 1.4, 4.5);
      const originX =
        this.smoothedPivot.x + Math.cos(this.yaw) * 0.54 * this.shoulderSide * shoulderWeight;
      const originY = this.smoothedPivot.y;
      const originZ =
        this.smoothedPivot.z - Math.sin(this.yaw) * 0.54 * this.shoulderSide * shoulderWeight;

      const toX = lockTargetPos.x - originX;
      const toY = lockTargetPos.y - originY;
      const toZ = lockTargetPos.z - originZ;
      const horiz = Math.hypot(toX, toZ);

      // Soft inner deadzone right underneath a jumping boss so yaw never helicopter-spins 180 deg
      const deadzoneFade = THREE.MathUtils.smoothstep(pivotHoriz, 0.35, 1.15);

      if (horiz > 0.25 && deadzoneFade > 0.001) {
        const desiredYaw = Math.atan2(-toX, -toZ);
        let yawDiff = desiredYaw - this.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

        // Soften pitch denominator up close so tall boss jumps don't snap straight up into the sky
        const pitchHoriz = Math.max(horiz, 1.05);
        const desiredPitch = THREE.MathUtils.clamp(
          Math.atan2(toY, pitchHoriz),
          -0.72,
          0.68
        );
        const pitchDiff = desiredPitch - this.pitch;

        // Close-range softening: 1.0 outside closeRadius, eases down to (1 - closeDamp) near boss
        const closeT = THREE.MathUtils.smoothstep(
          pivotHoriz,
          0.75,
          Math.max(1.25, this.lockOnCloseRadius)
        );
        const closeFactor = THREE.MathUtils.lerp(1.0 - this.lockOnCloseDamp, 1.0, closeT);
        const isInstant = this.lockOnRotateSpeed >= 24.99;

        let yawStep;
        let pitchStep;
        if (isInstant && closeFactor >= 0.999 && deadzoneFade >= 0.999) {
          yawStep = yawDiff;
          pitchStep = pitchDiff;
        } else {
          const baseLambda = isInstant ? 32.0 : this.lockOnRotateSpeed;
          const effYawLambda = Math.max(0.6, baseLambda * closeFactor * deadzoneFade);
          const effPitchLambda = Math.max(0.6, baseLambda * 0.88 * closeFactor);
          yawStep = yawDiff * (1 - Math.exp(-effYawLambda * dt));
          pitchStep = pitchDiff * (1 - Math.exp(-effPitchLambda * dt));
        }

        // Peak angular turn rate cap (deg/s), softened at close range to tame close boss orbits
        if (this.lockOnMaxTurnDeg < 719.5) {
          const maxYawStep =
            THREE.MathUtils.degToRad(this.lockOnMaxTurnDeg * closeFactor * deadzoneFade) * dt;
          const maxPitchStep =
            THREE.MathUtils.degToRad(this.lockOnMaxTurnDeg * 0.75 * closeFactor) * dt;
          yawStep = THREE.MathUtils.clamp(yawStep, -maxYawStep, maxYawStep);
          pitchStep = THREE.MathUtils.clamp(pitchStep, -maxPitchStep, maxPitchStep);
        }

        this.yaw += yawStep;
        this.pitch = THREE.MathUtils.clamp(this.pitch + pitchStep, -0.72, 0.68);
      }
    } else {
      this.lastLockDistance = null;
    }

    // Build orthonormal camera look basis (with subtle non-destructive title-screen sway)
    const titleYawOffset = Math.sin(elapsedTime * 0.24) * 0.20 * this.titleBlend;
    const titlePitchOffset = -0.10 * this.titleBlend;
    const effYaw = this.yaw + titleYawOffset;
    const minP = this.effectiveFps ? -1.26 : this.minPitch;
    const maxP = this.effectiveFps ? 1.28 : this.maxPitch;
    const effPitch = THREE.MathUtils.clamp(this.pitch + titlePitchOffset, minP, maxP);

    const cosPitch = Math.cos(effPitch);
    const sinPitch = Math.sin(effPitch);
    const sinYaw = Math.sin(effYaw);
    const cosYaw = Math.cos(effYaw);

    this._forward.set(-sinYaw * cosPitch, sinPitch, -cosYaw * cosPitch).normalize();
    this._right.set(cosYaw, 0, -sinYaw).normalize();

    // Subtle stride & breathing micro-bob
    const moveRatio = isGrounded ? THREE.MathUtils.clamp(horizontalSpeed / 5.3, 0, 1.5) : 0;
    if (moveRatio > 0.05) {
      this.bobPhase += dt * (6.2 + this.sprintBlend * 3.4);
    }
    const bobScale = 1.0 - this.aimBlend * 0.82;
    const fpsBobBoost = this.effectiveFps ? 1.65 : 1.0;
    const walkBobY = Math.sin(this.bobPhase * 2) * 0.02 * fpsBobBoost * moveRatio * bobScale;
    const walkBobX = Math.cos(this.bobPhase) * 0.013 * fpsBobBoost * moveRatio * bobScale;
    const idleBreathY = Math.sin(elapsedTime * 1.7) * 0.005 * bobScale;

    const lockOnHeightDelta = this.lockOnHeight - this.normalHeight;
    const aimHeightDelta = this.aimHeight - this.normalHeight;
    const tpsStandPivotY = THREE.MathUtils.clamp(
      this.normalHeight + lockOnHeightDelta * this.lockOnBlend + aimHeightDelta * this.aimBlend,
      0.65,
      4.2
    );
    const standPivotY = THREE.MathUtils.lerp(tpsStandPivotY, this.fpsEyeHeight, this.fpsBlend);
    const crouchDrop = THREE.MathUtils.lerp(0.48, 0.44, this.aimBlend);
    const crouchPivotY = Math.max(0.55, standPivotY - crouchDrop);
    const targetPivotY =
      THREE.MathUtils.lerp(standPivotY, crouchPivotY, this.crouchBlend) - 0.45 * this.titleBlend;
    this.currentPivotHeight = damp(this.currentPivotHeight, targetPivotY, 16, dt);

    this._desiredPivot.set(
      position.x,
      position.y + targetPivotY + walkBobY + idleBreathY,
      position.z
    );

    if (!this.initialized || this.effectiveFps) {
      // In FPS, keep horizontal eye position tightly locked to player body to prevent movement lag jitter
      this.smoothedPivot.x = this._desiredPivot.x;
      this.smoothedPivot.z = this._desiredPivot.z;
      this.smoothedPivot.y = !this.initialized
        ? this._desiredPivot.y
        : damp(this.smoothedPivot.y, this._desiredPivot.y, 22, dt);
      if (!this.initialized) {
        this.currentPivotHeight = targetPivotY;
        this.initialized = true;
      }
    } else {
      this.smoothedPivot.x = damp(this.smoothedPivot.x, this._desiredPivot.x, 24, dt);
      this.smoothedPivot.z = damp(this.smoothedPivot.z, this._desiredPivot.z, 24, dt);
      this.smoothedPivot.y = damp(this.smoothedPivot.y, this._desiredPivot.y, 16, dt);
    }

    const lateralExplore = THREE.MathUtils.lerp(0.68, 0.58, this.crouchBlend);
    const lateralAim = 0.54;
    const lateralAimWeight = Math.max(this.rifleBlend * 0.55, this.staffAimBlend);
    const tpsLateral =
      (THREE.MathUtils.lerp(lateralExplore, lateralAim, lateralAimWeight) * this.shoulderSide +
        walkBobX) *
      (1 - this.titleBlend * 0.85);
    const lateralOffset = THREE.MathUtils.lerp(tpsLateral, walkBobX * 0.45, this.fpsBlend);

    this._shoulderOrigin.copy(this.smoothedPivot).addScaledVector(this._right, lateralOffset);

    // Arena combat camera distance (0 in FPS, wider cinematic framing on Title Screen)
    const exploreDist =
      THREE.MathUtils.lerp(4.05, 4.55, this.sprintBlend) - this.crouchBlend * 0.35;
    const staffDist = THREE.MathUtils.lerp(exploreDist, 2.25, this.staffAimBlend);
    const baseDist = THREE.MathUtils.lerp(staffDist, 2.85, this.rifleBlend);
    const tpsDesiredDist =
      baseDist -
      this.parryBlend * 0.16 +
      this.dashBlend * 0.42 +
      this.grabThrowBlend * 1.15 +
      this.titleBlend * 2.15;
    const desiredDist = tpsDesiredDist * (1 - this.fpsBlend);

    if (this.effectiveFps) {
      this.currentDistance = 0;
      this._resolvedCamPos.copy(this._shoulderOrigin);
    } else {
      // Floor clearance along camera arm
      let safeDist = desiredDist;
      const steps = 6;
      const minClearance = 0.44;
      for (let i = 1; i <= steps; i++) {
        const d = desiredDist * (i / steps);
        this._samplePoint.copy(this._shoulderOrigin).addScaledVector(this._forward, -d);
        const groundY = this.arena.getHeightAt(this._samplePoint.x, this._samplePoint.z);
        if (this._samplePoint.y < groundY + minClearance) {
          safeDist = Math.min(safeDist, Math.max(0.85, d * 0.85));
          break;
        }
      }

      const distLambda = safeDist < this.currentDistance ? 22 : 9;
      this.currentDistance = damp(this.currentDistance, safeDist, distLambda, dt);

      this._desiredCamPos
        .copy(this._shoulderOrigin)
        .addScaledVector(this._forward, -this.currentDistance);

      // Analytical Colosseum perimeter wall + pillar sightline collision!
      if (this.arena.resolveCameraPosition) {
        this.arena.resolveCameraPosition(
          this._shoulderOrigin,
          this._desiredCamPos,
          this._resolvedCamPos
        );
      } else {
        this._resolvedCamPos.copy(this._desiredCamPos);
      }
    }

    // Apply subtle impact camera shake + damped directional impact recoil punch
    if (this.shakeIntensity > 0.005) {
      const s = this.shakeIntensity * (this.effectiveFps ? 0.14 : 0.24);
      this._resolvedCamPos.x += (Math.random() - 0.5) * s;
      this._resolvedCamPos.y += (Math.random() - 0.5) * s;
      this._resolvedCamPos.z += (Math.random() - 0.5) * s;
    }
    if (this.punchOffset.lengthSq() > 0.00001) {
      this._resolvedCamPos.addScaledVector(this.punchOffset, this.effectiveFps ? 0.45 : 1.0);
    }

    this.camera.position.copy(this._resolvedCamPos);

    this._lookTarget.copy(this._shoulderOrigin).addScaledVector(this._forward, 42.0);
    this.camera.lookAt(this._lookTarget);
  }
}
