import * as THREE from 'three';

const CAMPAIGN_STAGES = [
  {
    stage: 1,
    title: 'AŞAMA I · ONUR DÜELLOSU',
    subtitle: 'Kızıl Tarikat Düellocusu mavi halıda seni bekliyor.',
    spawns: [{ kind: 'duelist', pos: [0, 0, -7.2] }]
  },
  {
    stage: 2,
    title: 'AŞAMA II · ÇİFTE KILIÇ',
    subtitle: 'İki Kızıl Düellocu katedral nefini kuşatıyor.',
    spawns: [
      { kind: 'duelist', pos: [-3.4, 0, -8.5] },
      { kind: 'duelist', pos: [3.4, 0, -8.5] }
    ]
  },
  {
    stage: 3,
    title: 'AŞAMA III · DEMİR MUHAFIZLAR',
    subtitle: 'Ağır Demir Şövalye ağır saldırılarını Sekiro Parry ile kır!',
    spawns: [
      { kind: 'heavy', pos: [0, 0, -9.2] },
      { kind: 'duelist', pos: [-4.2, 0, -6.5] }
    ]
  },
  {
    stage: 4,
    title: 'FİNAL · LORD VEYLAN, KIZIL MUHAFIZ',
    subtitle: 'Katedralin efendisini devir ve mabedi geri al.',
    isBossStage: true,
    spawns: [{ kind: 'boss', pos: [0, 0, -10.5] }]
  }
];

export class WaveDirector {
  constructor(enemySystem, callbacks = {}) {
    this.enemySystem = enemySystem;
    this.callbacks = callbacks;

    this.mode = 'campaign'; // 'campaign' | 'sandbox'
    this.stage = 0;
    this.maxStages = CAMPAIGN_STAGES.length;
    this.kills = 0;
    this.score = 0;
    this.elapsedRunTime = 0;
    this.stageIntermissionTimer = 0;
    this.stageActive = false;
    this.victoryTriggered = false;
  }

  startRun(mode = 'campaign') {
    this.mode = mode === 'sandbox' ? 'sandbox' : 'campaign';
    this.stage = 0;
    this.kills = 0;
    this.score = 0;
    this.elapsedRunTime = 0;
    this.stageIntermissionTimer = 0;
    this.stageActive = false;
    this.victoryTriggered = false;

    this.enemySystem.clearAll();

    if (this.mode === 'campaign') {
      this._beginStage(1);
    } else {
      // Sandbox opens with 1 friendly sparring Duelist down the blue carpet so user can fight immediately
      this.enemySystem.spawnKnight('duelist', new THREE.Vector3(0, 0, -5.5));
      this.callbacks.onStageAnnounce?.({
        title: 'SERBEST TEST ARENASI',
        subtitle: 'Serbest Katedral Düellosu',
        isBoss: false
      });
    }
  }

  _beginStage(stageNum) {
    const spec = CAMPAIGN_STAGES[stageNum - 1];
    if (!spec) return;
    this.stage = stageNum;
    this.stageActive = true;
    this.stageIntermissionTimer = 0;

    for (const s of spec.spawns) {
      this.enemySystem.spawnKnight(s.kind, new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]));
    }

    this.callbacks.onStageAnnounce?.({
      stage: stageNum,
      maxStages: this.maxStages,
      title: spec.title,
      subtitle: spec.subtitle,
      isBoss: Boolean(spec.isBossStage)
    });
  }

  onEnemyKilled(enemy) {
    this.kills += 1;
    this.score += enemy.scoreValue ?? 150;

    if (this.mode === 'campaign' && this.stageActive && enemy.isBoss && this.stage >= this.maxStages) {
      this.stageActive = false;
      this.victoryTriggered = true;
      this.callbacks.onCampaignVictory?.(this.getSnapshot());
    }
  }

  update(dt, isPlaying) {
    if (!isPlaying || this.victoryTriggered) return;
    this.elapsedRunTime += dt;

    if (this.mode !== 'campaign') return;

    const alive = this.enemySystem.getAliveEnemies().length;

    if (this.stageActive && alive === 0) {
      this.stageActive = false;
      if (this.stage >= this.maxStages) {
        this.victoryTriggered = true;
        this.callbacks.onCampaignVictory?.(this.getSnapshot());
      } else {
        this.stageIntermissionTimer = 3.2;
        this.callbacks.onStageCleared?.({
          stage: this.stage,
          nextStage: this.stage + 1
        });
      }
    } else if (!this.stageActive && this.stageIntermissionTimer > 0) {
      this.stageIntermissionTimer -= dt;
      if (this.stageIntermissionTimer <= 0) {
        this._beginStage(this.stage + 1);
      }
    }
  }

  getSnapshot() {
    return {
      mode: this.mode,
      stage: this.stage,
      maxStages: this.maxStages,
      kills: this.kills,
      score: this.score,
      elapsedRunTime: this.elapsedRunTime,
      aliveCount: this.enemySystem.getAliveEnemies().length
    };
  }
}
