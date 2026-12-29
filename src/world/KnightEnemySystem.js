import * as THREE from 'three';
import { loadKnightArmorKit, cloneArmorPart } from '../player/KnightArmorKitLoader.js';

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function dampAngle(current, target, lambda, dt) {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * (1 - Math.exp(-lambda * dt)));
}

const KNIGHT_SPECS = {
  duelist: {
    kind: 'duelist',
    label: 'KIZIL DÜELLOCU',
    maxHp: 85,
    scale: 1.02,
    speed: 4.35,
    radius: 0.56,
    attackRange: 3.1,
    scoreValue: 150,
    isBoss: false
  },
  heavy: {
    kind: 'heavy',
    label: 'AĞIR DEMİR ŞÖVALYE',
    maxHp: 145,
    scale: 1.15,
    speed: 3.45,
    radius: 0.66,
    attackRange: 3.55,
    scoreValue: 300,
    isBoss: false
  },
  boss: {
    kind: 'boss',
    label: 'LORD VEYLAN · KIZIL MUHAFIZ',
    maxHp: 560,
    scale: 1.30,
    speed: 4.85,
    radius: 0.78,
    attackRange: 4.1,
    scoreValue: 1200,
    isBoss: true
  }
};

function createEnemyArmorMaterials(kind) {
  const isBoss = kind === 'boss';
  const isHeavy = kind === 'heavy';

  const plateColor = isBoss ? 0x2c2932 : isHeavy ? 0x464a54 : 0x6b717e;
  const accentColor = isBoss ? 0x9c1826 : isHeavy ? 0x87582a : 0xa62432;
  const trimColor = isBoss ? 0xe0b660 : isHeavy ? 0xc29e66 : 0xb5aa9e;

  return {
    plate: new THREE.MeshStandardMaterial({
      color: plateColor,
      roughness: isBoss ? 0.26 : 0.32,
      metalness: 0.86,
      envMapIntensity: 1.45
    }),
    accent: new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.34,
      metalness: isBoss ? 0.62 : 0.50,
      envMapIntensity: 1.30
    }),
    dark: new THREE.MeshStandardMaterial({
      color: isBoss ? 0x1a191f : 0x2d313a,
      roughness: 0.42,
      metalness: 0.84,
      envMapIntensity: 1.15
    }),
    trim: new THREE.MeshStandardMaterial({
      color: trimColor,
      roughness: 0.30,
      metalness: 0.88,
      envMapIntensity: 1.45
    }),
    chainmail: new THREE.MeshStandardMaterial({
      color: 0x444954,
      roughness: 0.56,
      metalness: 0.72
    }),
    cloth: new THREE.MeshStandardMaterial({
      color: isBoss ? 0x78101c : 0x751a24,
      roughness: 0.86,
      metalness: 0.05,
      side: THREE.DoubleSide
    }),
    leather: new THREE.MeshStandardMaterial({
      color: 0x261c17,
      roughness: 0.84,
      metalness: 0.10
    }),
    blade: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.22,
      metalness: 0.92,
      envMapIntensity: 1.5
    }),
    visor: new THREE.MeshStandardMaterial({
      color: isBoss ? 0xff4018 : 0x06070a,
      emissive: isBoss ? 0xff3b10 : 0x000000,
      emissiveIntensity: isBoss ? 1.8 : 0,
      roughness: 0.4
    })
  };
}

function buildEnemyKnightRig(kind) {
  const mats = createEnemyArmorMaterials(kind);
  const root = new THREE.Group();
  const isBoss = kind === 'boss';
  const isHeavy = kind === 'heavy';

  const mk = (geo, mat, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  };

  // Exact anatomical bone hierarchy matching our Blender sculpted armor kit pivots!
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.89, 0);
  root.add(pelvis);

  const spine = new THREE.Group();
  spine.position.set(0, 0.08, 0);
  pelvis.add(spine);

  const torso = new THREE.Group();
  torso.position.set(0, 0.20, 0);
  spine.add(torso);

  // Flowing Rear Cape (for Boss & Heavy)
  let cape = null;
  if (isBoss || isHeavy) {
    const capeGeo = new THREE.PlaneGeometry(0.68, isBoss ? 1.24 : 1.02, 4, 8);
    capeGeo.translate(0, -(isBoss ? 0.62 : 0.51), 0);
    cape = mk(capeGeo, mats.cloth, true);
    cape.position.set(0, 0.28, -0.18);
    cape.rotation.x = 0.16;
    torso.add(cape);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.34, 0.008);
  torso.add(head);

  const buildArmNodes = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.246, 0.236, 0);
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);
    const hand = new THREE.Group();
    hand.position.set(0, -0.26, 0);
    elbow.add(hand);
    return { shoulder, elbow, hand };
  };

  const leftArm = buildArmNodes(1);
  const rightArm = buildArmNodes(-1);
  torso.add(leftArm.shoulder, rightArm.shoulder);

  // Sculpted Rival Sword / Greatsword mounted in right gauntlet
  const weaponGroup = new THREE.Group();
  weaponGroup.rotation.x = Math.PI * 0.45;
  const bladeLen = isBoss ? 1.85 : isHeavy ? 1.55 : 1.32;
  const bladeW = isBoss ? 0.12 : isHeavy ? 0.10 : 0.082;

  const hilt = mk(new THREE.CylinderGeometry(0.02, 0.022, 0.34, 8), mats.leather);
  hilt.position.y = -0.06;
  weaponGroup.add(hilt);

  const pommel = mk(new THREE.OctahedronGeometry(0.036, 1), mats.trim);
  pommel.position.y = -0.23;
  weaponGroup.add(pommel);

  const guard = mk(new THREE.BoxGeometry(0.04, 0.045, isBoss ? 0.56 : 0.38), mats.trim);
  guard.position.y = 0.12;
  weaponGroup.add(guard);

  const blade = mk(new THREE.BoxGeometry(0.028, bladeLen, bladeW), mats.blade);
  blade.position.y = 0.14 + bladeLen * 0.5;
  weaponGroup.add(blade);

  const tip = mk(new THREE.ConeGeometry(bladeW * 0.52, 0.24, 4), mats.blade);
  tip.scale.set(0.35, 1.0, 1.0);
  tip.position.y = 0.14 + bladeLen + 0.12;
  weaponGroup.add(tip);

  const bladeTipAnchor = new THREE.Object3D();
  bladeTipAnchor.position.set(0, 0.14 + bladeLen, 0);
  weaponGroup.add(bladeTipAnchor);
  rightArm.hand.add(weaponGroup);

  const buildLegNodes = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.108, -0.04, 0);
    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.40, 0);
    knee.add(ankle);
    return { hip, knee, ankle };
  };

  const leftLeg = buildLegNodes(1);
  const rightLeg = buildLegNodes(-1);
  pelvis.add(leftLeg.hip, rightLeg.hip);

  // Mount the exact same Blender Subdivision-sculpted organic armor parts with rival faction PBR materials!
  const matMap = {
    steel: mats.plate,
    accent: mats.accent,
    dark: mats.dark,
    trim: mats.trim,
    chainmail: mats.chainmail,
    cloth: mats.cloth,
    leather: mats.leather,
    visor: mats.visor
  };

  const bindings = [
    [pelvis, 'Pelvis_Assembly'],
    [spine, 'Waist_Assembly'],
    [torso, 'Chest_Assembly'],
    [head, 'Head_Armet'],
    [leftArm.shoulder, 'Arm_Upper_L'],
    [rightArm.shoulder, 'Arm_Upper_R'],
    [leftArm.elbow, 'Arm_Lower_L'],
    [rightArm.elbow, 'Arm_Lower_R'],
    [leftArm.hand, 'Hand_L'],
    [rightArm.hand, 'Hand_R'],
    [leftLeg.hip, 'Leg_Upper_L'],
    [rightLeg.hip, 'Leg_Upper_R'],
    [leftLeg.knee, 'Leg_Lower_L'],
    [rightLeg.knee, 'Leg_Lower_R'],
    [leftLeg.ankle, 'Foot_L'],
    [rightLeg.ankle, 'Foot_R']
  ];
  if (isBoss) {
    bindings.push([head, 'Boss_Crown']);
  }

  loadKnightArmorKit()
    .then((partsMap) => {
      for (const [boneGroup, partName] of bindings) {
        const part = cloneArmorPart(partsMap, partName, matMap);
        if (part) boneGroup.add(part);
      }
    })
    .catch(() => {});

  // Subtle telegraph ground ring / cone visuals (attached to root, hidden unless active)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xe3eb00,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const jumpRing = new THREE.Mesh(new THREE.RingGeometry(0.2, 4.6, 36), ringMat);
  jumpRing.rotation.x = -Math.PI / 2;
  jumpRing.position.y = 0.06;
  jumpRing.visible = false;
  root.add(jumpRing);

  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xff7b24,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const cleaveCone = new THREE.Mesh(
    new THREE.CircleGeometry(6.8, 24, Math.PI / 2 - Math.PI / 3, (Math.PI * 2) / 3),
    coneMat
  );
  cleaveCone.rotation.x = -Math.PI / 2;
  cleaveCone.position.y = 0.065;
  cleaveCone.visible = false;
  root.add(cleaveCone);

  return {
    root,
    pelvis,
    torso,
    head,
    cape,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponGroup,
    bladeTipAnchor,
    jumpRing,
    cleaveCone,
    mats
  };
}

export class KnightEnemySystem {
  constructor(scene, arena, particles, callbacks = {}) {
    this.scene = scene;
    this.arena = arena;
    this.particles = particles;
    this.callbacks = callbacks;

    this.enemies = [];
    this.nextId = 1;
    this.aiEnabled = true;
    this.spawnScale = 1.0;

    this._tmpVec = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
  }

  setAiEnabled(enabled) {
    this.aiEnabled = Boolean(enabled);
  }

  setSpawnScale(scale) {
    this.spawnScale = THREE.MathUtils.clamp(scale, 0.7, 1.8);
  }

  spawnKnight(kind = 'duelist', position = null, options = {}) {
    const spec = KNIGHT_SPECS[kind] ?? KNIGHT_SPECS.duelist;
    const rig = buildEnemyKnightRig(spec.kind);
    const scale = spec.scale * (options.scale ?? this.spawnScale);
    rig.root.scale.setScalar(scale);

    const pos = position ? position.clone() : new THREE.Vector3(0, 0, -9.5);
    pos.y = this.arena.getHeightAt(pos.x, pos.z);
    rig.root.position.copy(pos);
    this.scene.add(rig.root);

    const enemy = {
      id: this.nextId++,
      kind: spec.kind,
      label: spec.label,
      isBoss: spec.isBoss,
      scoreValue: spec.scoreValue,
      rig,
      position: pos,
      velocity: new THREE.Vector3(),
      yaw: 0,
      scale,
      radius: spec.radius * (options.scale ?? this.spawnScale),
      speed: spec.speed,
      attackRange: spec.attackRange * (options.scale ?? this.spawnScale),
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      isDead: false,
      deathTimer: 0,
      state: 'idle', // 'idle' | 'approach' | 'strafe' | 'attack' | 'stagger' | 'stunned' | 'dead'
      stateTimer: 0,
      attackCooldown: 0.9 + Math.random() * 0.6,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      walkPhase: Math.random() * Math.PI * 2,
      hitFlashTimer: 0,
      lastPlayerAttackIdHit: -1,
      // Active attack machine
      activeMove: null,
      moveStep: 0,
      moveTimer: 0,
      moveHitApplied: false,
      comboParryCount: 0,
      lastBossMove: null,
      jumpStartPos: new THREE.Vector3(),
      jumpTargetPos: new THREE.Vector3(),
      // Peril prompt for HUD
      promptType: null, // 'heavy' | 'unparryable' | null
      promptProgress: 0
    };

    this.enemies.push(enemy);
    this.particles?.spawnBlastWave?.(pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 2.2, spec.isBoss ? 0xd94126 : 0xffcc70);
    return enemy;
  }

  clearAll() {
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
    }
    this.enemies = [];
  }

  getAliveEnemies() {
    return this.enemies.filter((e) => !e.isDead);
  }

  getActiveBosses() {
    return this.enemies.filter((e) => e.isBoss && !e.isDead);
  }

  getLockOnCandidates() {
    return this.enemies
      .filter((e) => !e.isDead)
      .map((e) => ({
        kind: e.isBoss ? 'boss' : 'knight',
        entity: e,
        priority: e.isBoss ? 2 : 1,
        worldPos: new THREE.Vector3(e.position.x, e.position.y + 1.38 * e.scale, e.position.z)
      }));
  }

  getHudPrompts() {
    const list = [];
    for (const e of this.enemies) {
      if (e.isDead || !e.promptType) continue;
      list.push({
        id: e.id,
        type: e.promptType,
        progress: THREE.MathUtils.clamp(e.promptProgress, 0, 1),
        worldPos: new THREE.Vector3(e.position.x, e.position.y + 2.35 * e.scale, e.position.z)
      });
    }
    return list;
  }

  applyPlayerSwordHit(playerState) {
    if (!playerState.isAttacking || !playerState.attackIsHitWindow) return;

    const forwardX = Math.sin(playerState.aimYaw);
    const forwardZ = Math.cos(playerState.aimYaw);
    const reach = playerState.attackReach ?? 3.6;

    for (const e of this.enemies) {
      if (e.isDead || e.lastPlayerAttackIdHit === playerState.attackId) continue;

      const dx = e.position.x - playerState.position.x;
      const dz = e.position.z - playerState.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + e.radius) continue;

      const nx = dist > 0.001 ? dx / dist : forwardX;
      const nz = dist > 0.001 ? dz / dist : forwardZ;
      const dot = nx * forwardX + nz * forwardZ;
      // Generous 145-degree frontal cleave cone matching Jingle Souls sword feel
      if (dot < 0.22 && dist > 1.35) continue;

      e.lastPlayerAttackIdHit = playerState.attackId;
      const isFinisher = Boolean(playerState.attackIsFinisher);
      const bonusMult = e.state === 'stunned' ? 1.35 : 1.0;
      const damage = Math.round(playerState.attackDamage * bonusMult);

      this.damageEnemy(e, damage, {
        isFinisher,
        hitDir: new THREE.Vector3(nx, 0.25, nz).normalize()
      });
    }
  }

  damageEnemy(e, amount, { isFinisher = false, hitDir = null } = {}) {
    if (e.isDead) return;
    e.hp = Math.max(0, e.hp - amount);
    e.hitFlashTimer = 0.16;

    const hitPos = e.position.clone().add(new THREE.Vector3(0, 1.3 * e.scale, 0));
    const isKill = e.hp <= 0;

    // Steel sparks + crimson impact burst
    this.particles?.spawnBurst?.(hitPos, {
      count: isFinisher || isKill ? 24 : 14,
      palette: ['amber', 'gold', 'white', 'red'],
      speed: isFinisher ? 9.2 : 6.4,
      upward: 3.4,
      life: 0.44,
      scale: isFinisher ? 1.1 : 0.85
    });

    if (hitDir) {
      const kb = isFinisher ? (e.isBoss ? 2.6 : 6.2) : e.isBoss ? 0.8 : 2.8;
      e.velocity.x += hitDir.x * kb;
      e.velocity.z += hitDir.z * kb;
    }

    this.callbacks.onDamageEvent?.({
      enemy: e,
      worldPos: hitPos,
      amount,
      isFinisher,
      isKill,
      hitDir
    });

    if (isKill) {
      e.isDead = true;
      e.state = 'dead';
      e.deathTimer = 0;
      e.promptType = null;
      e.rig.jumpRing.visible = false;
      e.rig.cleaveCone.visible = false;
      this.callbacks.onEnemyKilled?.(e);
      return;
    }

    // Stagger non-boss knights on finisher or idle; boss has hyper-armor during attacks unless stunned
    if (!e.isBoss && (isFinisher || e.state !== 'attack')) {
      e.state = 'stagger';
      e.stateTimer = isFinisher ? 0.56 : 0.28;
      e.activeMove = null;
      e.promptType = null;
      e.rig.jumpRing.visible = false;
      e.rig.cleaveCone.visible = false;
    }
  }

  _startMove(e, moveName, playerPos) {
    e.state = 'attack';
    e.activeMove = moveName;
    e.moveStep = 0;
    e.moveTimer = 0;
    e.moveHitApplied = false;
    e.comboParryCount = 0;
    e.promptType = null;
    e.promptProgress = 0;
    e.rig.jumpRing.visible = false;
    e.rig.cleaveCone.visible = false;

    if (e.isBoss) {
      e.lastBossMove = moveName;
    }

    if (moveName === 'boss_jump') {
      e.jumpStartPos.copy(e.position);
      e.jumpTargetPos.copy(playerPos);
      e.jumpTargetPos.y = this.arena.getHeightAt(e.jumpTargetPos.x, e.jumpTargetPos.z);
    }

    this.callbacks.onEnemyAttackTelegraph?.(e, moveName);
  }

  _resolveStrikeOnPlayer(e, playerState, { damage, range, arcCos = 0.25, isHeavy = false, unparryable = false, knockback = 8.5, hitPosOverride = null }) {
    if (playerState.isDead) return 'miss';

    const dx = playerState.position.x - e.position.x;
    const dz = playerState.position.z - e.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > range) return 'miss';

    if (arcCos > -0.99) {
      const fx = Math.sin(e.yaw);
      const fz = Math.cos(e.yaw);
      const nx = dist > 0.001 ? dx / dist : fx;
      const nz = dist > 0.001 ? dz / dist : fz;
      if (nx * fx + nz * fz < arcCos && dist > 1.2) return 'miss';
    }

    const contactPos =
      hitPosOverride ??
      playerState.position.clone().add(new THREE.Vector3(0, 1.32, 0));

    // 1. Sekiro Parry check (unless unparryable like Boss Jump Slam)
    if (!unparryable && playerState.isParrying) {
      this.particles?.spawnBurst?.(contactPos, {
        count: 28,
        palette: ['gold', 'amber', 'white'],
        speed: 10.5,
        upward: 4.5,
        life: 0.45,
        scale: 1.15
      });
      this.particles?.spawnBlastWave?.(contactPos, 2.4, 0xffd268);
      this.callbacks.onSekiroParry?.(e, contactPos, { isHeavy });
      return 'parried';
    }

    // 2. Shift Dodge Dash i-frames (Heavy attacks bypass roll i-frames just like Jingle Souls!)
    if (!isHeavy && playerState.hasDashInvuln) {
      return 'dodged';
    }

    // 2b. Sustained RMB Guard Block (after the 0.55s Sekiro parry window ends, holding RMB stays in Guard & mitigates 70% damage!)
    if (!unparryable && playerState.isGuarding) {
      this.particles?.spawnBurst?.(contactPos, {
        count: 14,
        palette: ['white', 'amber', 'azure'],
        speed: 7.5,
        upward: 2.8,
        life: 0.32,
        scale: 0.85
      });
      const dir = new THREE.Vector3(dx, 0, dz);
      if (dir.lengthSq() > 0.001) dir.normalize();
      else dir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
      const blockDamage = Math.max(1, Math.round(damage * (isHeavy ? 0.45 : 0.28)));
      const kbVec = new THREE.Vector3(dir.x * knockback * 0.45, 0.8, dir.z * knockback * 0.45);
      this.callbacks.onGuardBlock?.(e, blockDamage, kbVec, contactPos, { isHeavy });
      return 'blocked';
    }

    // 3. Direct Hit on Player
    const dir = new THREE.Vector3(dx, 0, dz);
    if (dir.lengthSq() > 0.001) dir.normalize();
    else dir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));

    const kbVec = new THREE.Vector3(dir.x * knockback, isHeavy ? 4.4 : 2.6, dir.z * knockback);
    this.callbacks.onPlayerAttacked?.(damage, kbVec, contactPos, {
      ignoreDashInvuln: isHeavy,
      enemy: e,
      isHeavy
    });
    return 'hit';
  }

  _updateAttack(e, playerState, dt) {
    e.moveTimer += dt;
    const toPlayerX = playerState.position.x - e.position.x;
    const toPlayerZ = playerState.position.z - e.position.z;
    const targetYaw = Math.atan2(toPlayerX, toPlayerZ);

    const finishAttack = (cd = 0.95) => {
      e.state = 'strafe';
      e.stateTimer = cd;
      e.attackCooldown = cd;
      e.activeMove = null;
      e.promptType = null;
      e.promptProgress = 0;
      e.rig.jumpRing.visible = false;
      e.rig.cleaveCone.visible = false;
    };

    // --- DUELIST: 2-Hit Longsword Combo ---
    if (e.activeMove === 'slash_combo') {
      const windup = e.moveStep === 0 ? 0.44 : 0.36;
      const activeAt = windup;
      const total = e.moveStep === 0 ? 0.68 : 0.78;

      if (e.moveTimer < activeAt) {
        e.yaw = dampAngle(e.yaw, targetYaw, 10, dt);
        e.velocity.x += Math.sin(e.yaw) * 4.5 * dt;
        e.velocity.z += Math.cos(e.yaw) * 4.5 * dt;
      } else if (!e.moveHitApplied) {
        e.moveHitApplied = true;
        this.callbacks.onEnemySwingAudio?.(e, false);
        const outcome = this._resolveStrikeOnPlayer(e, playerState, {
          damage: 20,
          range: e.attackRange + 0.35,
          arcCos: 0.2,
          knockback: 7.5
        });
        if (outcome === 'parried') {
          e.state = 'stagger';
          e.stateTimer = 1.05;
          e.activeMove = null;
          e.velocity.x -= Math.sin(e.yaw) * 4.5;
          e.velocity.z -= Math.cos(e.yaw) * 4.5;
          return;
        }
      }

      if (e.moveTimer >= total) {
        if (e.moveStep === 0 && Math.hypot(toPlayerX, toPlayerZ) < e.attackRange + 1.4) {
          e.moveStep = 1;
          e.moveTimer = 0;
          e.moveHitApplied = false;
        } else {
          finishAttack(0.85 + Math.random() * 0.45);
        }
      }
      return;
    }

    // --- DUELIST: Piercing Lunge Thrust ---
    if (e.activeMove === 'lunge_thrust') {
      if (e.moveTimer < 0.48) {
        e.yaw = dampAngle(e.yaw, targetYaw, 11, dt);
      } else if (e.moveTimer < 0.68) {
        e.velocity.x = Math.sin(e.yaw) * 14.5;
        e.velocity.z = Math.cos(e.yaw) * 14.5;
        if (!e.moveHitApplied && e.moveTimer >= 0.54) {
          e.moveHitApplied = true;
          this.callbacks.onEnemySwingAudio?.(e, false);
          const outcome = this._resolveStrikeOnPlayer(e, playerState, {
            damage: 24,
            range: e.attackRange + 0.5,
            arcCos: 0.35,
            knockback: 9.0
          });
          if (outcome === 'parried') {
            e.state = 'stagger';
            e.stateTimer = 1.25;
            e.activeMove = null;
            e.velocity.multiplyScalar(-0.35);
            return;
          }
        }
      } else {
        e.velocity.multiplyScalar(Math.exp(-10 * dt));
      }

      if (e.moveTimer >= 0.96) finishAttack(1.0);
      return;
    }

    // --- HEAVY KNIGHT: Heavy Overhead Slam (UNROLLABLE — Sekiro Parry!) ---
    if (e.activeMove === 'heavy_overhead') {
      const windup = 0.78;
      if (e.moveTimer < windup) {
        e.yaw = dampAngle(e.yaw, targetYaw, 7.5, dt);
        e.promptType = 'heavy';
        e.promptProgress = e.moveTimer / windup;
      } else if (!e.moveHitApplied) {
        e.moveHitApplied = true;
        e.promptType = null;
        this.callbacks.onEnemySwingAudio?.(e, true);
        const slamPos = e.position
          .clone()
          .add(new THREE.Vector3(Math.sin(e.yaw) * 2.1, 0.2, Math.cos(e.yaw) * 2.1));
        this.particles?.spawnBlastWave?.(slamPos, 2.8, 0xeb8900);
        const outcome = this._resolveStrikeOnPlayer(e, playerState, {
          damage: 36,
          range: e.attackRange + 0.55,
          arcCos: 0.25,
          isHeavy: true,
          knockback: 11.5
        });
        if (outcome === 'parried') {
          e.state = 'stunned';
          e.stateTimer = 2.4;
          e.activeMove = null;
          this.callbacks.onPostureBreak?.(e);
          return;
        }
      }

      if (e.moveTimer >= 1.32) finishAttack(1.15);
      return;
    }

    // --- BOSS MOVE 1: 3-Hit Greatsword Combo (3rd hit = HEAVY unrollable!) ---
    if (e.activeMove === 'boss_combo') {
      const isHeavyStep = e.moveStep === 2;
      const windup = isHeavyStep ? 0.74 : e.moveStep === 0 ? 0.52 : 0.42;
      const total = isHeavyStep ? 1.24 : 0.78;

      if (e.moveTimer < windup) {
        e.yaw = dampAngle(e.yaw, targetYaw, isHeavyStep ? 8.0 : 10.5, dt);
        e.velocity.x += Math.sin(e.yaw) * (isHeavyStep ? 4.0 : 6.0) * dt;
        e.velocity.z += Math.cos(e.yaw) * (isHeavyStep ? 4.0 : 6.0) * dt;
        if (isHeavyStep) {
          e.promptType = 'heavy';
          e.promptProgress = e.moveTimer / windup;
        }
      } else if (!e.moveHitApplied) {
        e.moveHitApplied = true;
        e.promptType = null;
        this.callbacks.onEnemySwingAudio?.(e, isHeavyStep);
        if (isHeavyStep) {
          const slamPos = e.position
            .clone()
            .add(new THREE.Vector3(Math.sin(e.yaw) * 2.5, 0.22, Math.cos(e.yaw) * 2.5));
          this.particles?.spawnBlastWave?.(slamPos, 3.6, 0xeb8900);
        }
        const outcome = this._resolveStrikeOnPlayer(e, playerState, {
          damage: isHeavyStep ? 40 : 22,
          range: e.attackRange + (isHeavyStep ? 0.75 : 0.45),
          arcCos: 0.12,
          isHeavy: isHeavyStep,
          knockback: isHeavyStep ? 12.5 : 8.5
        });
        if (outcome === 'parried') {
          e.comboParryCount += 1;
          if (e.comboParryCount >= 3 || isHeavyStep) {
            e.state = 'stunned';
            e.stateTimer = 3.4;
            e.activeMove = null;
            this.callbacks.onPostureBreak?.(e);
            return;
          }
        }
      }

      if (e.moveTimer >= total) {
        if (e.moveStep < 2) {
          e.moveStep += 1;
          e.moveTimer = 0;
          e.moveHitApplied = false;
        } else {
          finishAttack(1.05);
        }
      }
      return;
    }

    // --- BOSS MOVE 2: Leaping Plunge Slam (UNPARRYABLE #e3eb00 — MUST Dodge!) ---
    if (e.activeMove === 'boss_jump') {
      const takeoff = 0.44;
      const landAt = 1.04;
      e.promptType = 'unparryable';
      e.promptProgress = Math.min(1, e.moveTimer / landAt);

      if (e.moveTimer < takeoff) {
        e.yaw = dampAngle(e.yaw, targetYaw, 10, dt);
        e.jumpStartPos.copy(e.position);
        e.jumpTargetPos.copy(playerState.position);
        e.rig.jumpRing.visible = true;
        e.rig.jumpRing.position.set(
          (e.jumpTargetPos.x - e.position.x) / e.scale,
          0.08,
          (e.jumpTargetPos.z - e.position.z) / e.scale
        );
        e.rig.jumpRing.material.opacity = 0.16 + 0.42 * (e.moveTimer / takeoff);
      } else if (e.moveTimer < landAt) {
        const t = (e.moveTimer - takeoff) / (landAt - takeoff);
        e.position.x = THREE.MathUtils.lerp(e.jumpStartPos.x, e.jumpTargetPos.x, t);
        e.position.z = THREE.MathUtils.lerp(e.jumpStartPos.z, e.jumpTargetPos.z, t);
        const arcH = Math.sin(t * Math.PI) * 4.4;
        e.position.y = this.arena.getHeightAt(e.position.x, e.position.z) + arcH;
        e.rig.jumpRing.visible = true;
        e.rig.jumpRing.position.set(
          (e.jumpTargetPos.x - e.position.x) / e.scale,
          Math.max(0.06, -arcH / e.scale + 0.06),
          (e.jumpTargetPos.z - e.position.z) / e.scale
        );
        e.rig.jumpRing.material.opacity = 0.45 + 0.35 * t;
      } else if (!e.moveHitApplied) {
        e.moveHitApplied = true;
        e.position.y = this.arena.getHeightAt(e.position.x, e.position.z);
        e.promptType = null;
        e.rig.jumpRing.visible = false;
        this.callbacks.onEnemySwingAudio?.(e, true);
        this.particles?.spawnBlastWave?.(e.position.clone().add(new THREE.Vector3(0, 0.25, 0)), 5.4, 0xe3eb00);
        this.particles?.spawnBurst?.(e.position.clone().add(new THREE.Vector3(0, 0.4, 0)), {
          count: 34,
          palette: ['gold', 'amber', 'white'],
          speed: 11.0,
          upward: 5.5,
          life: 0.65,
          scale: 1.25
        });
        this._resolveStrikeOnPlayer(e, playerState, {
          damage: 34,
          range: 4.8,
          arcCos: -1.0,
          unparryable: true,
          knockback: 13.0
        });
      }

      if (e.moveTimer >= 1.62) finishAttack(1.1);
      return;
    }

    // --- BOSS MOVE 3: Crimson Piercing Charge (Parry stops dead + stagger!) ---
    if (e.activeMove === 'boss_charge') {
      const windup = 0.56;
      const rushEnd = 1.02;
      if (e.moveTimer < windup) {
        e.yaw = dampAngle(e.yaw, targetYaw, 11, dt);
        e.promptType = 'heavy';
        e.promptProgress = e.moveTimer / windup;
      } else if (e.moveTimer < rushEnd) {
        e.promptType = null;
        e.velocity.x = Math.sin(e.yaw) * 18.8;
        e.velocity.z = Math.cos(e.yaw) * 18.8;
        if (!e.moveHitApplied) {
          const outcome = this._resolveStrikeOnPlayer(e, playerState, {
            damage: 28,
            range: e.attackRange + 0.2,
            arcCos: 0.35,
            knockback: 11.5
          });
          if (outcome === 'parried') {
            e.moveHitApplied = true;
            e.state = 'stagger';
            e.stateTimer = 1.45;
            e.activeMove = null;
            e.velocity.set(0, 0, 0);
            return;
          } else if (outcome === 'hit') {
            e.moveHitApplied = true;
          }
        }
      } else {
        e.velocity.multiplyScalar(Math.exp(-10 * dt));
      }

      if (e.moveTimer >= 1.38) finishAttack(1.0);
      return;
    }

    // --- BOSS MOVE 4: 120° Sun-Cleave Sweep (Parryable or Dodgeable) ---
    if (e.activeMove === 'boss_cleave') {
      const windup = 1.02;
      if (e.moveTimer < windup) {
        e.yaw = dampAngle(e.yaw, targetYaw, 5.5, dt);
        e.rig.cleaveCone.visible = true;
        e.rig.cleaveCone.material.opacity = 0.14 + 0.48 * (e.moveTimer / windup);
      } else if (!e.moveHitApplied) {
        e.moveHitApplied = true;
        e.rig.cleaveCone.visible = false;
        this.callbacks.onEnemySwingAudio?.(e, true);
        const waveOrigin = e.position.clone().add(new THREE.Vector3(Math.sin(e.yaw) * 2.2, 0.35, Math.cos(e.yaw) * 2.2));
        this.particles?.spawnBlastWave?.(waveOrigin, 6.2, 0xff7b24);
        const outcome = this._resolveStrikeOnPlayer(e, playerState, {
          damage: 32,
          range: 7.2,
          arcCos: 0.48, // 120-degree front cone
          knockback: 12.0
        });
        if (outcome === 'parried') {
          e.state = 'stagger';
          e.stateTimer = 1.15;
          e.activeMove = null;
          return;
        }
      }

      if (e.moveTimer >= 1.56) finishAttack(1.05);
    }
  }

  _animateRig(e, dt, elapsedTime) {
    const r = e.rig;
    const speed = Math.hypot(e.velocity.x, e.velocity.z);

    if (e.isDead) {
      const t = Math.min(1, e.deathTimer / 0.72);
      r.pelvis.position.y = THREE.MathUtils.lerp(0.92, 0.20, t * t);
      r.pelvis.rotation.x = THREE.MathUtils.lerp(0, -Math.PI * 0.48, t * t);
      r.rightArm.shoulder.rotation.x = -0.3;
      r.leftArm.shoulder.rotation.x = -0.2;
      return;
    }

    // Hit flash emissive highlight on armor
    const flash = e.hitFlashTimer > 0 ? 0.55 : 0;
    r.mats.plate.emissive.setHex(flash > 0 ? 0xff9b42 : 0x000000);
    r.mats.plate.emissiveIntensity = flash;

    // Blade telegraph glow when charging Heavy / Unparryable attacks
    if (e.promptType === 'heavy') {
      r.mats.blade.emissive.setHex(0xeb8900);
      r.mats.blade.emissiveIntensity = 0.6 + e.promptProgress * 2.2;
    } else if (e.promptType === 'unparryable') {
      r.mats.blade.emissive.setHex(0xe3eb00);
      r.mats.blade.emissiveIntensity = 0.7 + e.promptProgress * 2.4;
    } else {
      r.mats.blade.emissive.setHex(0x000000);
      r.mats.blade.emissiveIntensity = 0;
    }

    // Walking leg stride cycle
    if (speed > 0.25 && e.position.y <= this.arena.getHeightAt(e.position.x, e.position.z) + 0.15) {
      e.walkPhase += dt * (4.4 + speed * 1.15);
    }
    const stride = THREE.MathUtils.clamp(speed / Math.max(1, e.speed), 0, 1.2);
    const swing = Math.sin(e.walkPhase) * 0.62 * stride;
    r.leftLeg.hip.rotation.x = swing;
    r.rightLeg.hip.rotation.x = -swing;
    r.leftLeg.knee.rotation.x = Math.max(0, -swing * 0.85);
    r.rightLeg.knee.rotation.x = Math.max(0, swing * 0.85);
    r.pelvis.position.y = 0.92 + Math.abs(Math.cos(e.walkPhase)) * 0.045 * stride;

    if (r.cape) {
      r.cape.rotation.x = 0.16 + stride * 0.32 + Math.sin(elapsedTime * 3.4 + e.id) * 0.06;
    }

    // Upper body & sword arm poses by state
    if (e.state === 'stunned' || e.state === 'stagger') {
      const wobble = Math.sin(elapsedTime * 14) * 0.08;
      r.torso.rotation.set(e.state === 'stunned' ? 0.42 : 0.22, wobble, 0);
      r.rightArm.shoulder.rotation.set(-0.35, 0, -0.55);
      r.rightArm.elbow.rotation.set(-0.3, 0, 0);
      r.leftArm.shoulder.rotation.set(-0.25, 0, 0.45);
      return;
    }

    if (e.state === 'attack') {
      const t = e.moveTimer;
      if (e.activeMove === 'heavy_overhead' || (e.activeMove === 'boss_combo' && e.moveStep === 2)) {
        const windup = e.activeMove === 'heavy_overhead' ? 0.78 : 0.74;
        const p = t < windup ? t / windup : Math.min(1, (t - windup) / 0.22);
        if (t < windup) {
          // High two-handed overhead raise!
          r.torso.rotation.set(-0.28 * p, 0, 0);
          r.rightArm.shoulder.rotation.set(-2.75 * p, 0, -0.18);
          r.rightArm.elbow.rotation.set(-0.45 * p, 0, 0);
          r.leftArm.shoulder.rotation.set(-2.45 * p, 0, 0.22);
        } else {
          // Crushing overhead cleave slam!
          r.torso.rotation.set(THREE.MathUtils.lerp(-0.28, 0.42, p), 0, 0);
          r.rightArm.shoulder.rotation.set(THREE.MathUtils.lerp(-2.75, 0.55, p), 0, -0.1);
          r.leftArm.shoulder.rotation.set(THREE.MathUtils.lerp(-2.45, 0.25, p), 0, 0.18);
        }
      } else if (e.activeMove === 'boss_jump') {
        const p = Math.min(1, t / 1.04);
        r.torso.rotation.set(p < 0.75 ? -0.35 : 0.48, 0, 0);
        r.rightArm.shoulder.rotation.set(p < 0.8 ? -2.85 : 0.65, 0, -0.2);
        r.leftArm.shoulder.rotation.set(p < 0.8 ? -2.55 : 0.35, 0, 0.25);
      } else if (e.activeMove === 'boss_charge' || e.activeMove === 'lunge_thrust') {
        const thrust = t > 0.48 ? 1 : 0;
        r.torso.rotation.set(0.32, thrust ? -0.45 : 0.45, 0);
        r.rightArm.shoulder.rotation.set(thrust ? -1.45 : -0.65, thrust ? -0.25 : 0.65, -0.25);
        r.rightArm.elbow.rotation.set(thrust ? -0.12 : -1.15, 0, 0);
        r.leftArm.shoulder.rotation.set(-0.55, 0, 0.45);
      } else {
        // Wide horizontal slash (alternates right->left on step 0 vs step 1)
        const dir = e.moveStep % 2 === 0 ? 1 : -1;
        const windup = 0.44;
        if (t < windup) {
          const p = t / windup;
          r.torso.rotation.set(0.12, -dir * 0.78 * p, 0);
          r.rightArm.shoulder.rotation.set(-1.15 * p, -dir * 0.9 * p, -0.45);
          r.rightArm.elbow.rotation.set(-0.65 * p, 0, 0);
          r.leftArm.shoulder.rotation.set(-0.7 * p, 0, 0.35);
        } else {
          const p = Math.min(1, (t - windup) / 0.20);
          r.torso.rotation.set(0.24, THREE.MathUtils.lerp(-dir * 0.78, dir * 0.82, p), 0);
          r.rightArm.shoulder.rotation.set(-1.15, THREE.MathUtils.lerp(-dir * 0.9, dir * 1.15, p), -0.35);
          r.rightArm.elbow.rotation.set(-0.22, 0, 0);
          r.leftArm.shoulder.rotation.set(-0.85, 0, 0.35);
        }
      }
      return;
    }

    // Combat Ready Idle / Stalking Guard Stance
    const breathe = Math.sin(elapsedTime * 2.2 + e.id) * 0.035;
    r.torso.rotation.set(0.12 + stride * 0.14 + breathe, -0.22, 0);
    r.rightArm.shoulder.rotation.set(-0.78 + breathe, -0.18, -0.24);
    r.rightArm.elbow.rotation.set(-0.88, 0, 0);
    r.leftArm.shoulder.rotation.set(-0.55 - breathe, 0.28, 0.32);
    r.leftArm.elbow.rotation.set(-0.75, 0, 0);
  }

  update(playerState, dt, elapsedTime) {
    // Check player's active melee sword swing hits first
    this.applyPlayerSwordHit(playerState);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);

      if (e.isDead) {
        e.deathTimer += dt;
        this._animateRig(e, dt, elapsedTime);
        if (e.deathTimer > 3.6) {
          this.scene.remove(e.rig.root);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (!this.aiEnabled || playerState.isDead) {
        e.velocity.multiplyScalar(Math.exp(-8 * dt));
        e.rig.root.position.copy(e.position);
        e.rig.root.rotation.y = e.yaw;
        this._animateRig(e, dt, elapsedTime);
        continue;
      }

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      const dx = playerState.position.x - e.position.x;
      const dz = playerState.position.z - e.position.z;
      const dist = Math.hypot(dx, dz);
      const toPlayerYaw = Math.atan2(dx, dz);

      if (e.state === 'stagger' || e.state === 'stunned') {
        e.stateTimer -= dt;
        e.velocity.multiplyScalar(Math.exp(-7 * dt));
        if (e.stateTimer <= 0) {
          e.state = 'approach';
          e.attackCooldown = 0.45;
        }
      } else if (e.state === 'attack') {
        this._updateAttack(e, playerState, dt);
      } else {
        e.yaw = dampAngle(e.yaw, toPlayerYaw, 8.5, dt);

        // Choose attack when in range and cooldown ready
        if (e.attackCooldown <= 0) {
          if (e.isBoss) {
            if (dist > 8.5 && dist < 16.0 && e.lastBossMove !== 'boss_jump') {
              this._startMove(e, Math.random() < 0.55 ? 'boss_jump' : 'boss_charge', playerState.position);
            } else if (dist <= e.attackRange + 0.65) {
              const r = Math.random();
              const move =
                r < 0.48
                  ? 'boss_combo'
                  : r < 0.76 && e.lastBossMove !== 'boss_cleave'
                    ? 'boss_cleave'
                    : 'boss_charge';
              this._startMove(e, move, playerState.position);
            }
          } else if (e.kind === 'heavy') {
            if (dist <= e.attackRange + 0.35) {
              this._startMove(e, Math.random() < 0.52 ? 'heavy_overhead' : 'slash_combo', playerState.position);
            }
          } else {
            if (dist <= e.attackRange + 0.25) {
              this._startMove(e, 'slash_combo', playerState.position);
            } else if (dist > 4.2 && dist < 7.8 && Math.random() < 0.03) {
              this._startMove(e, 'lunge_thrust', playerState.position);
            }
          }
        }

        // Approach or duel strafe footwork
        if (e.state !== 'attack') {
          const desiredDist = e.attackRange * 0.76;
          if (dist > desiredDist + 0.65) {
            const nx = dx / Math.max(0.001, dist);
            const nz = dz / Math.max(0.001, dist);
            e.velocity.x = THREE.MathUtils.lerp(e.velocity.x, nx * e.speed, 1 - Math.exp(-7 * dt));
            e.velocity.z = THREE.MathUtils.lerp(e.velocity.z, nz * e.speed, 1 - Math.exp(-7 * dt));
          } else {
            e.stateTimer -= dt;
            if (e.stateTimer <= 0) {
              e.strafeDir *= -1;
              e.stateTimer = 1.2 + Math.random() * 1.4;
            }
            const nx = dx / Math.max(0.001, dist);
            const nz = dz / Math.max(0.001, dist);
            const sx = -nz * e.strafeDir;
            const sz = nx * e.strafeDir;
            const radialPush = dist < desiredDist - 0.5 ? -0.45 : 0.15;
            const strafeSpd = e.speed * 0.54;
            e.velocity.x = THREE.MathUtils.lerp(
              e.velocity.x,
              (sx + nx * radialPush) * strafeSpd,
              1 - Math.exp(-6 * dt)
            );
            e.velocity.z = THREE.MathUtils.lerp(
              e.velocity.z,
              (sz + nz * radialPush) * strafeSpd,
              1 - Math.exp(-6 * dt)
            );
          }
        }
      }

      // Apply velocity & cathedral pillar/wall collision (skip during boss airborne leap)
      const airborneLeap = e.state === 'attack' && e.activeMove === 'boss_jump' && e.moveTimer >= 0.44 && e.moveTimer < 1.04;
      if (!airborneLeap) {
        e.position.x += e.velocity.x * dt;
        e.position.z += e.velocity.z * dt;
        this.arena.resolveEntityCollision(e.position, e.radius, e.velocity);
        e.position.y = this.arena.getHeightAt(e.position.x, e.position.z);
      }

      // Soft body separation between enemy knight and player so combatants never overlap/clip!
      if (!airborneLeap && !playerState.isDead) {
        const pdx = e.position.x - playerState.position.x;
        const pdz = e.position.z - playerState.position.z;
        const minPlayerSep = e.radius + 0.62;
        const pDistSq = pdx * pdx + pdz * pdz;
        if (pDistSq > 0.0001 && pDistSq < minPlayerSep * minPlayerSep) {
          const pDist = Math.sqrt(pDistSq);
          const push = minPlayerSep - pDist;
          e.position.x += (pdx / pDist) * push;
          e.position.z += (pdz / pDist) * push;
        }
      }

      // Soft separation between multiple enemy knights so they don't stack on top of each other
      for (let j = 0; j < this.enemies.length; j++) {
        if (i === j) continue;
        const other = this.enemies[j];
        if (other.isDead) continue;
        const ox = e.position.x - other.position.x;
        const oz = e.position.z - other.position.z;
        const minSep = e.radius + other.radius + 0.55;
        const dSq = ox * ox + oz * oz;
        if (dSq > 0.0001 && dSq < minSep * minSep) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 0.5;
          e.position.x += (ox / d) * push;
          e.position.z += (oz / d) * push;
        }
      }

      e.rig.root.position.copy(e.position);
      e.rig.root.rotation.y = e.yaw;
      this._animateRig(e, dt, elapsedTime);
    }
  }
}
