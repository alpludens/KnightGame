// Sekiro / Souls Raw Organic Foley Audio Engine
// Backed by 85 mastered CC0 real-recorded foley .webm samples (public/audio/sfx/)
// with anti-repetition round-robin selection, organic pitch/tone/pan micro-variation,
// analog console saturation, and a tight cold-stone courtyard convolution reverb bus.

import TUNING_DEFAULTS from '../config/tuning.json';

const SANTA_HO_HO_HO_URL = '/audio/santa_ho_ho_ho.webm';
const SFX_BASE_URL = '/audio/sfx/';

const SFX_KEYS = [
  // Snow & frozen gravel footsteps + landings
  'step_snow_1',
  'step_snow_2',
  'step_snow_3',
  'step_snow_4',
  'step_snow_5',
  'step_snow_6',
  'step_land_1',
  'step_land_2',
  // Sword slashes & steel parry / Sekiro deflect
  'slash_1',
  'slash_2',
  'slash_3',
  'slash_finisher',
  'parry_guard_1',
  'parry_guard_2',
  'sekiro_parry_1',
  'sekiro_parry_2',
  'sekiro_parry_3',
  // Visceral melee, finisher, slam, sniper, ice & candy impacts
  'hit_sword_1',
  'hit_sword_2',
  'hit_sword_3',
  'hit_sword_4',
  'hit_finisher_1',
  'hit_finisher_2',
  'hit_slam',
  'hit_sniper',
  'hit_ice',
  'hit_candy',
  // Deathblow / kill confirmations
  'kill_confirm',
  'kill_boss',
  // Player movement, hurt, bite, blood split
  'dash_1',
  'dash_2',
  'player_damage_1',
  'player_damage_2',
  'bite_1',
  'bite_2',
  'bite_3',
  'blood_split',
  // Grinch boss roars, death, steps, swings, weathered bronze bell, slams, grab, perils
  'boss_roar_1',
  'boss_roar_2',
  'boss_death',
  'boss_step_1',
  'boss_step_2',
  'boss_attack_1',
  'boss_attack_2',
  'boss_bell_1',
  'boss_bell_2',
  'boss_slam',
  'wall_slam',
  'grab_catch',
  'grab_throw',
  'peril_heavy',
  'peril_grab',
  'telegraph_warn',
  // Grapple hook (chain launch, iron latch, winch reel, throw)
  'hook_launch',
  'hook_latch',
  'hook_reel',
  'throw_heave',
  // Firearms, explosions, clockwork bomb, ice
  'sniper_shot_1',
  'sniper_shot_2',
  'candy_fire_1',
  'candy_fire_2',
  'rocket_launch',
  'explosion_1',
  'explosion_2',
  'bomb_tick',
  'bomb_tick_urgent',
  'ice_freeze',
  'ice_shatter',
  'frost_tick',
  // Organic magical / crystalline Elf Staff & Snow Orb Shield
  'elf_cast_1',
  'elf_cast_2',
  'elf_hit_1',
  'elf_hit_2',
  'shield_up',
  'shield_deflect',
  'shield_break',
  // World ambience, war horns, milk Site of Grace
  'wave_horn',
  'boss_horn',
  'milk_grace',
  'wind_loop',
  // Dry Sekiro / Souls UI & Lock-on
  'lock_on',
  'lock_off',
  'ui_hover',
  'ui_confirm',
  'ui_back'
];

// High-priority sounds decoded immediately on first user gesture so UI & early combat have zero delay
const PRIORITY_KEYS = [
  'ui_hover',
  'ui_confirm',
  'ui_back',
  'lock_on',
  'lock_off',
  'wind_loop',
  'wave_horn',
  'step_snow_1',
  'step_snow_2',
  'step_snow_3',
  'step_land_1',
  'slash_1',
  'slash_2',
  'slash_3',
  'slash_finisher',
  'parry_guard_1',
  'sekiro_parry_1',
  'sekiro_parry_2',
  'hit_sword_1',
  'hit_sword_2',
  'hit_finisher_1',
  'kill_confirm',
  'dash_1',
  'player_damage_1'
];

const POOLS = {
  stepSnow: ['step_snow_1', 'step_snow_2', 'step_snow_3', 'step_snow_4', 'step_snow_5', 'step_snow_6'],
  stepLand: ['step_land_1', 'step_land_2'],
  parryGuard: ['parry_guard_1', 'parry_guard_2'],
  sekiroParry: ['sekiro_parry_1', 'sekiro_parry_2', 'sekiro_parry_3'],
  hitSword: ['hit_sword_1', 'hit_sword_2', 'hit_sword_3', 'hit_sword_4'],
  hitFinisher: ['hit_finisher_1', 'hit_finisher_2'],
  dash: ['dash_1', 'dash_2'],
  playerDamage: ['player_damage_1', 'player_damage_2'],
  bite: ['bite_1', 'bite_2', 'bite_3'],
  bossRoar: ['boss_roar_1', 'boss_roar_2'],
  bossStep: ['boss_step_1', 'boss_step_2'],
  bossAttack: ['boss_attack_1', 'boss_attack_2'],
  bossBell: ['boss_bell_1', 'boss_bell_2'],
  sniperShot: ['sniper_shot_1', 'sniper_shot_2'],
  candyFire: ['candy_fire_1', 'candy_fire_2'],
  explosion: ['explosion_1', 'explosion_2'],
  elfCast: ['elf_cast_1', 'elf_cast_2'],
  elfHit: ['elf_hit_1', 'elf_hit_2']
};

export class SoundEffectsSystem {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryBus = null;
    this.consoleDrive = null;
    this.sfxCompressor = null;

    // Tight Sekiro cold-stone courtyard convolution room bus
    this.roomSendBus = null;
    this.roomConvolver = null;
    this.roomReturnGain = null;

    // Continuous winter wind nodes
    this.windSource = null;
    this.windFilter = null;
    this.windGain = null;
    this.windStarted = false;

    // Fallback noise buffer only for ultra-early frames while samples finish decoding
    this.noiseBuffer = null;

    this.enabled = TUNING_DEFAULTS.sfx_enabled;
    this.initialized = false;
    this.sfxVolume = TUNING_DEFAULTS.sfx_volume;
    this.roomReverb = TUNING_DEFAULTS.sfx_roomReverb;

    // Sample asset pipeline
    this._rawBytes = new Map();
    this._buffers = new Map();
    this._decodePromises = new Map();
    this._allPrefetched = false;
    this._decodeAllStarted = false;
    this._decodeAllPromise = null;

    // Anti-repetition & polyphony gating state
    this._lastPoolPick = new Map();
    this._lastTriggerMs = new Map();

    // Existing Santa Ho Ho Ho voice clip
    this._santaRawBytes = null;
    this._santaBuffer = null;
    this._santaDecodePromise = null;
    this._activeSantaSource = null;

    this._prefetchAllPromise = this._prefetchAllSfx();
    this._santaPrefetchPromise = this._prefetchSantaHoHoHo();
  }

  _makeConsoleSaturationCurve(drive = 1.65, samples = 512) {
    const curve = new Float32Array(samples);
    const norm = Math.tanh(drive);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      // Subtle asymmetric even-order warmth like an analog desk pre-amp — zero harsh clipping
      const shaped = Math.tanh((x + 0.045 * x * x) * drive) / norm;
      curve[i] = Math.max(-1, Math.min(1, shaped));
    }
    return curve;
  }

  // Synthesize a tight, cold snow-covered stone courtyard impulse response (~0.44s)
  // Gives Sekiro-style crisp early stone slapback without muddy cathedral wash
  _buildColdStoneCourtyardIR(ctx) {
    const sampleRate = ctx.sampleRate;
    const dur = 0.44;
    const length = Math.floor(sampleRate * dur);
    const ir = ctx.createBuffer(2, length, sampleRate);

    // Deterministic LCG PRNG so the acoustic space is rock-solid consistent
    let seed = 0x5e1a2026;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    // Asymmetric stone wall early reflection taps (18-32m colosseum radius)
    const earlyTapsL = [
      [0.013, 0.52],
      [0.026, 0.36],
      [0.041, 0.25],
      [0.062, 0.17],
      [0.088, 0.11]
    ];
    const earlyTapsR = [
      [0.017, 0.48],
      [0.031, 0.34],
      [0.048, 0.23],
      [0.071, 0.16],
      [0.096, 0.10]
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      const taps = ch === 0 ? earlyTapsL : earlyTapsR;

      // Crisp early stone reflections (slight 2-sample smear for natural stone diffusion)
      for (const [sec, amp] of taps) {
        const idx = Math.floor(sec * sampleRate);
        if (idx + 2 < length) {
          data[idx] += amp * 0.72;
          data[idx + 1] += amp * 0.45;
          data[idx + 2] -= amp * 0.22;
        }
      }

      // Cold snow-damped diffuse tail (progressive low-pass absorption so highs stay dry & crisp)
      let lp = 0;
      const tailStart = Math.floor(0.022 * sampleRate);
      for (let i = tailStart; i < length; i++) {
        const t = (i - tailStart) / (length - tailStart);
        const env = Math.pow(1 - t, 2.75) * 0.22;
        const white = nextRand();
        // Snow absorbs treble over time -> filter coefficient tightens as t increases
        const alpha = 0.26 - t * 0.18;
        lp += alpha * (white - lp);
        data[i] += lp * env;
      }
    }

    return ir;
  }

  async _prefetchAllSfx() {
    // Load priority keys first, then the rest in small parallel batches
    const ordered = [
      ...PRIORITY_KEYS,
      ...SFX_KEYS.filter((k) => !PRIORITY_KEYS.includes(k))
    ];

    const BATCH = 12;
    for (let i = 0; i < ordered.length; i += BATCH) {
      const slice = ordered.slice(i, i + BATCH);
      await Promise.all(
        slice.map(async (key) => {
          try {
            const res = await fetch(`${SFX_BASE_URL}${key}.webm`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = await res.arrayBuffer();
            this._rawBytes.set(key, buf);
            // If AudioContext is already unlocked, decode immediately as bytes arrive
            if (this.ctx && !this._buffers.has(key)) {
              this._decodeKey(key);
            }
          } catch (err) {
            console.warn(`[SoundEffectsSystem] Prefetch failed for ${key}:`, err);
          }
        })
      );
    }
    this._allPrefetched = true;
  }

  _decodeKey(key) {
    if (!this.ctx) return null;
    if (this._buffers.has(key)) return Promise.resolve(this._buffers.get(key));
    if (this._decodePromises.has(key)) return this._decodePromises.get(key);

    const promise = (async () => {
      try {
        let bytes = this._rawBytes.get(key);
        if (!bytes) {
          const res = await fetch(`${SFX_BASE_URL}${key}.webm`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          bytes = await res.arrayBuffer();
          this._rawBytes.set(key, bufCopy(bytes));
        }
        const decoded = await this.ctx.decodeAudioData(bytes.slice(0));
        this._buffers.set(key, decoded);
        if (key === 'wind_loop' && !this.windStarted) {
          this._startWindLoop(decoded);
        }
        return decoded;
      } catch (err) {
        console.warn(`[SoundEffectsSystem] Decode failed for ${key}:`, err);
        this._decodePromises.delete(key);
        return null;
      }
    })();

    this._decodePromises.set(key, promise);
    return promise;
  }

  _decodeAllLoaded() {
    if (!this.ctx) return Promise.resolve();
    if (this._decodeAllPromise) return this._decodeAllPromise;
    this._decodeAllStarted = true;

    this._decodeAllPromise = (async () => {
      // Decode priority combat/UI keys immediately
      await Promise.all(
        PRIORITY_KEYS.map((key) => (this._rawBytes.has(key) ? this._decodeKey(key) : null))
      );

      // Wait for remaining prefetches and decode the rest in batches
      await this._prefetchAllPromise;
      const remaining = SFX_KEYS.filter((k) => !this._buffers.has(k));
      const BATCH = 10;
      for (let i = 0; i < remaining.length; i += BATCH) {
        await Promise.all(remaining.slice(i, i + BATCH).map((k) => this._decodeKey(k)));
      }
    })();

    return this._decodeAllPromise;
  }

  async _prefetchSantaHoHoHo() {
    try {
      const res = await fetch(SANTA_HO_HO_HO_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this._santaRawBytes = await res.arrayBuffer();
    } catch (err) {
      console.warn('[SoundEffectsSystem] Failed to prefetch Santa Ho Ho Ho audio:', err);
    }
  }

  async _ensureSantaBufferDecoded() {
    if (this._santaBuffer) return this._santaBuffer;
    if (!this.ctx) return null;
    if (this._santaDecodePromise) return this._santaDecodePromise;

    this._santaDecodePromise = (async () => {
      try {
        await this._santaPrefetchPromise;
        let bytes = this._santaRawBytes;
        if (!bytes) {
          const res = await fetch(SANTA_HO_HO_HO_URL);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          bytes = await res.arrayBuffer();
          this._santaRawBytes = bytes;
        }
        this._santaBuffer = await this.ctx.decodeAudioData(bytes.slice(0));
        return this._santaBuffer;
      } catch (err) {
        console.warn('[SoundEffectsSystem] Failed to decode Santa Ho Ho Ho audio:', err);
        this._santaDecodePromise = null;
        return null;
      }
    })();

    return this._santaDecodePromise;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // Master output gain (controlled by mute toggle & SFX volume slider)
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? this.sfxVolume : 0.0;

    // Punchy Sekiro bus compressor: preserves razor attack transients, tames AoE peaks
    this.sfxCompressor = this.ctx.createDynamicsCompressor();
    this.sfxCompressor.threshold.value = -9;
    this.sfxCompressor.knee.value = 9;
    this.sfxCompressor.ratio.value = 4.2;
    this.sfxCompressor.attack.value = 0.003;
    this.sfxCompressor.release.value = 0.1;

    // Subtle analog console drive for raw tactile presence
    this.consoleDrive = this.ctx.createWaveShaper();
    this.consoleDrive.curve = this._makeConsoleSaturationCurve(1.45);
    this.consoleDrive.oversample = '2x';

    // Dry bus -> console saturation -> compressor -> master -> speakers
    this.dryBus = this.ctx.createGain();
    this.dryBus.gain.value = 1.0;
    this.dryBus.connect(this.consoleDrive);
    this.consoleDrive.connect(this.sfxCompressor);
    this.sfxCompressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Cold-stone colosseum courtyard convolution reverb bus (parallel send)
    this.roomSendBus = this.ctx.createGain();
    this.roomSendBus.gain.value = 1.0;
    this.roomConvolver = this.ctx.createConvolver();
    this.roomConvolver.buffer = this._buildColdStoneCourtyardIR(this.ctx);

    const roomTone = this.ctx.createBiquadFilter();
    roomTone.type = 'bandpass';
    roomTone.frequency.value = 1450;
    roomTone.Q.value = 0.42;

    this.roomReturnGain = this.ctx.createGain();
    this.roomReturnGain.gain.value = this.roomReverb;

    this.roomSendBus.connect(this.roomConvolver);
    this.roomConvolver.connect(roomTone);
    roomTone.connect(this.roomReturnGain);
    this.roomReturnGain.connect(this.sfxCompressor);

    // Continuous Arctic wind bus (starts automatically once wind_loop.webm decodes)
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 920;
    this.windFilter.Q.value = 0.65;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.085;
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);

    // Short filtered noise fallback buffer (only used if triggered during initial decode ms)
    const sampleRate = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, sampleRate, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < sampleRate; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.05 * white) / 1.05;
      data[i] = lastOut * 2.4;
    }

    this.initialized = true;
    this._decodeAllLoaded();
    this._ensureSantaBufferDecoded();
  }

  _startWindLoop(buffer) {
    if (!this.ctx || !this.windFilter || this.windStarted || !buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.windFilter);
    src.start(this.ctx.currentTime + 0.02);
    this.windSource = src;
    this.windStarted = true;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? this.sfxVolume : 0.0,
        this.ctx.currentTime,
        0.06
      );
    }
  }

  setSfxVolume(volume) {
    this.sfxVolume = Math.max(0, Math.min(1.3, Number(volume) || 0));
    if (this.masterGain && this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05);
    }
  }

  setRoomReverb(amount) {
    this.roomReverb = Math.max(0, Math.min(0.85, Number(amount) || 0));
    if (this.roomReturnGain && this.ctx) {
      this.roomReturnGain.gain.setTargetAtTime(this.roomReverb, this.ctx.currentTime, 0.06);
    }
  }

  getSnapshot() {
    return {
      loadedCount: this._buffers.size,
      totalCount: SFX_KEYS.length,
      isReady: this._buffers.size >= PRIORITY_KEYS.length,
      allLoaded: this._buffers.size >= SFX_KEYS.length,
      enabled: this.enabled,
      sfxVolume: this.sfxVolume,
      roomReverb: this.roomReverb
    };
  }

  updateWind(speed, altitude) {
    if (!this.initialized || !this.ctx || !this.enabled || !this.windFilter || !this.windGain) return;
    const now = this.ctx.currentTime;
    const targetFreq = 760 + Math.min(speed * 68, 920) + Math.max(0, altitude) * 26;
    const targetGain = 0.075 + Math.min(speed * 0.008, 0.068);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.22);
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.22);
  }

  // Round-robin pool picker that never repeats the same clip back-to-back
  _pick(poolName) {
    const pool = POOLS[poolName];
    if (!pool || pool.length === 0) return null;
    if (pool.length === 1) return pool[0];
    const prev = this._lastPoolPick.get(poolName) ?? -1;
    let idx = Math.floor(Math.random() * pool.length);
    if (idx === prev) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    this._lastPoolPick.set(poolName, idx);
    return pool[idx];
  }

  // Polyphony / rapid-retrigger guard so AoE hits stay crisp and never clip
  _allowGate(gateId, minGapMs = 20) {
    if (!gateId || minGapMs <= 0) return true;
    const nowMs = performance.now();
    const prev = this._lastTriggerMs.get(gateId) ?? -Infinity;
    if (nowMs - prev < minGapMs) return false;
    this._lastTriggerMs.set(gateId, nowMs);
    return true;
  }

  async ensureReady() {
    this.unlock();
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    await this._decodeAllLoaded();
    return true;
  }

  _canPlay() {
    if (!this.enabled) return false;
    if (!this.initialized || !this.ctx || !this.dryBus) return false;
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
      return this.ctx.state === 'running';
    }
    return true;
  }

  // Organic noise-only micro-fallback if a sound triggers during initial decode (<50ms after click)
  _playOrganicFallback(gain = 0.16, cutoff = 1200, dur = 0.09) {
    if (!this.ctx || !this.noiseBuffer || !this.dryBus) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.dryBus);
    src.start(now, Math.random() * 0.5, dur + 0.02);
  }

  // Core sample player with organic rate/gain/filter/stereo micro-variation & room send
  _playSample(
    key,
    {
      gain = 0.72,
      rate = 1.0,
      pitchJitter = 0.05,
      gainJitter = 0.06,
      delay = 0.0,
      room = 0.22,
      panSpread = 0.12,
      lowpass = 0,
      highpass = 0,
      gateId = null,
      minGapMs = 0,
      offset = 0.0,
      maxDur = 0,
      waitForDecode = false
    } = {}
  ) {
    if (!key || !this.enabled || !this.initialized || !this.ctx || !this.dryBus) return false;
    if (gateId && !this._allowGate(gateId, minGapMs)) return false;

    const opts = {
      gain,
      rate,
      pitchJitter,
      gainJitter,
      delay,
      room,
      panSpread,
      lowpass,
      highpass,
      offset,
      maxDur
    };

    if (this.ctx.state !== 'running') {
      if (waitForDecode) {
        const startedAt = performance.now();
        this.ctx
          .resume()
          .then(() => this._decodeKey(key))
          .then((buf) => {
            if (buf && this.enabled && performance.now() - startedAt < 450) {
              this._triggerBufferNode(buf, opts);
            }
          })
          .catch(() => {});
      } else {
        this.ctx.resume().catch(() => {});
      }
      return false;
    }

    const buffer = this._buffers.get(key);
    if (!buffer) {
      const promise = this._decodeKey(key);
      if (waitForDecode && promise) {
        const startedAt = performance.now();
        promise.then((buf) => {
          if (buf && this.enabled && performance.now() - startedAt < 450) {
            this._triggerBufferNode(buf, opts);
          }
        });
      } else {
        this._playOrganicFallback(Math.min(0.2, gain * 0.25), lowpass || 1400, 0.08);
      }
      return false;
    }

    return this._triggerBufferNode(buffer, opts);
  }

  _triggerBufferNode(
    buffer,
    {
      gain,
      rate,
      pitchJitter,
      gainJitter,
      delay,
      room,
      panSpread,
      lowpass,
      highpass,
      offset,
      maxDur
    }
  ) {
    if (!this.ctx || !this.dryBus) return false;
    const now = this.ctx.currentTime + Math.max(0, delay);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const rateMult = pitchJitter > 0 ? 1 + (Math.random() * 2 - 1) * pitchJitter : 1;
    src.playbackRate.setValueAtTime(Math.max(0.35, Math.min(2.4, rate * rateMult)), now);

    let tailNode = src;

    if (highpass > 0) {
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(highpass, now);
      tailNode.connect(hp);
      tailNode = hp;
    }

    if (lowpass > 0) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(lowpass * (0.92 + Math.random() * 0.16), now);
      tailNode.connect(lp);
      tailNode = lp;
    }

    const gainMult = gainJitter > 0 ? 1 + (Math.random() * 2 - 1) * gainJitter : 1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.001, gain * gainMult), now);
    tailNode.connect(g);
    tailNode = g;

    if (panSpread > 0 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime((Math.random() * 2 - 1) * panSpread, now);
      tailNode.connect(panner);
      tailNode = panner;
    }

    tailNode.connect(this.dryBus);

    if (room > 0.005 && this.roomSendBus) {
      const rSend = this.ctx.createGain();
      rSend.gain.setValueAtTime(room, now);
      tailNode.connect(rSend);
      rSend.connect(this.roomSendBus);
    }

    if (maxDur > 0) {
      src.start(now, offset, maxDur);
    } else {
      src.start(now, offset);
    }
    return true;
  }

  // ==========================================================================
  // FOOTSTEPS & MOVEMENT (Real Snow / Frozen Gravel / Heavy Coat Cloth)
  // ==========================================================================
  playFootstep(intensity = 0.7, isCrouched = false, isLanding = false) {
    if (isLanding) {
      this._playSample(this._pick('stepLand'), {
        gain: 0.44 * Math.max(0.6, Math.min(1.4, intensity)),
        rate: 0.96,
        pitchJitter: 0.07,
        room: 0.18,
        panSpread: 0.08,
        gateId: 'land',
        minGapMs: 70
      });
      return;
    }

    const key = this._pick('stepSnow');
    this._playSample(key, {
      gain: (isCrouched ? 0.16 : 0.28) * Math.max(0.5, Math.min(1.3, intensity)),
      rate: isCrouched ? 0.92 : 1.0,
      pitchJitter: 0.09,
      lowpass: isCrouched ? 3200 : 0,
      room: 0.1,
      panSpread: 0.16,
      gateId: 'step',
      minGapMs: 65
    });
  }

  playDash() {
    this._playSample(this._pick('dash'), {
      gain: 0.56,
      rate: 1.02,
      pitchJitter: 0.06,
      room: 0.18,
      panSpread: 0.12,
      gateId: 'dash',
      minGapMs: 90
    });
  }

  // ==========================================================================
  // SEKIRO SWORD COMBAT: SLASH, PARRY GUARD, ICONIC STEEL DEFLECT, HITS, KILLS
  // ==========================================================================
  playSlash(comboStep = 1, { heavy = false } = {}) {
    const isFinisher = comboStep === 3;
    const key = isFinisher
      ? 'slash_finisher'
      : comboStep === 2
        ? 'slash_2'
        : 'slash_1';
    const baseRate = (isFinisher ? 0.96 : comboStep === 2 ? 1.03 : 0.98) * (heavy ? 0.86 : 1.0);

    this._playSample(key, {
      gain: (isFinisher ? 0.72 : 0.52) * (heavy ? 1.12 : 1.0),
      rate: baseRate,
      pitchJitter: 0.05,
      room: (isFinisher ? 0.28 : 0.16) + (heavy ? 0.10 : 0),
      panSpread: 0.14,
      gateId: 'slash',
      minGapMs: 45
    });
  }

  playParry() {
    this._playSample(this._pick('parryGuard'), {
      gain: 0.44,
      rate: 1.04,
      pitchJitter: 0.05,
      room: 0.2,
      panSpread: 0.08,
      gateId: 'parry_guard',
      minGapMs: 70
    });
  }

  playSekiroParry() {
    // High-contrast, razor-sharp katana steel-on-steel deflection clang
    this._playSample(this._pick('sekiroParry'), {
      gain: 0.96,
      rate: 1.02,
      pitchJitter: 0.045,
      room: 0.4,
      panSpread: 0.06,
      gateId: 'sekiro_parry',
      minGapMs: 45
    });
  }

  // Layered visceral Souls/Sekiro impact router
  playHit(intensity = 1.0, meta = {}) {
    const kind = meta.kind ?? 'generic';
    const comboStep = meta.comboStep ?? (meta.isFinisher ? 3 : 1);
    const isFinisher = Boolean(meta.isFinisher || comboStep === 3);
    const isKill = Boolean(meta.isKill);
    const isBoss = Boolean(meta.isBoss || meta.targetVariant === 'boss');
    const targetVariant = meta.targetVariant ?? (isBoss ? 'boss' : 'normal');
    const weight = Math.max(0.6, Math.min(1.45, intensity));

    if (kind === 'candy') {
      this._playSample('hit_candy', {
        gain: 0.58 * weight,
        rate: targetVariant === 'snow' ? 1.08 : 1.0,
        pitchJitter: 0.08,
        room: 0.16,
        panSpread: 0.14,
        gateId: 'hit_candy',
        minGapMs: 28
      });
      if (isKill) this.playKillConfirm(isBoss, 'candy');
      return;
    }

    if (kind === 'elf') {
      this.playElfHit({ isKill, isBoss, targetVariant });
      return;
    }

    if (kind === 'sniper') {
      this._playSample('hit_sniper', {
        gain: 0.86,
        rate: isBoss ? 0.93 : 1.0,
        pitchJitter: 0.05,
        room: 0.34,
        panSpread: 0.1,
        gateId: 'hit_sniper',
        minGapMs: 32
      });
      if (isKill) this.playKillConfirm(isBoss, 'sniper');
      return;
    }

    if (kind === 'ice') {
      this._playSample('hit_ice', {
        gain: 0.64 * weight,
        rate: 1.0,
        pitchJitter: 0.08,
        room: 0.24,
        panSpread: 0.18,
        gateId: 'hit_ice',
        minGapMs: 26
      });
      if (isKill) this.playKillConfirm(isBoss, 'ice');
      return;
    }

    if (kind === 'slam' || kind === 'grapple') {
      this._playSample('hit_slam', {
        gain: 0.86 * Math.min(1.2, weight),
        rate: kind === 'grapple' ? 1.04 : 0.94,
        pitchJitter: 0.06,
        room: 0.36,
        panSpread: 0.1,
        gateId: 'hit_slam',
        minGapMs: 35
      });
      if (isKill) this.playKillConfirm(isBoss, kind);
      return;
    }

    // Default & Mode 1 Sword Cleave: raw meaty flesh cut + escalating finisher crunch
    if (isFinisher) {
      this._playSample(this._pick('hitFinisher'), {
        gain: 0.92 * Math.min(1.2, weight),
        rate: isBoss ? 0.94 : 1.0,
        pitchJitter: 0.05,
        room: 0.36,
        panSpread: 0.08,
        gateId: 'hit_finisher',
        minGapMs: 35
      });
    } else {
      const stepRate = comboStep === 2 ? 1.03 : 0.97;
      this._playSample(this._pick('hitSword'), {
        gain: 0.74 * Math.min(1.25, weight),
        rate: (isBoss ? 0.92 : 1.0) * stepRate,
        pitchJitter: 0.07,
        room: isBoss ? 0.28 : 0.2,
        panSpread: 0.14,
        gateId: 'hit_sword',
        minGapMs: 24
      });
    }

    // Material accent for frost/ice enemies
    if (targetVariant === 'snow') {
      this._playSample('frost_tick', {
        gain: 0.32,
        rate: 1.08,
        pitchJitter: 0.08,
        delay: 0.01,
        room: 0.18,
        panSpread: 0.15
      });
    }

    if (isKill) {
      this.playKillConfirm(isBoss, kind);
    }
  }

  playKillConfirm(isBoss = false, _kind = 'sword') {
    if (isBoss) {
      this._playSample('kill_boss', {
        gain: 0.95,
        rate: 1.0,
        pitchJitter: 0.02,
        delay: 0.015,
        room: 0.52,
        panSpread: 0.03,
        gateId: 'kill_boss',
        minGapMs: 200
      });
      return;
    }

    // Dry Sekiro deathblow resonance — zero arcade chords
    this._playSample('kill_confirm', {
      gain: 0.64,
      rate: 1.0,
      pitchJitter: 0.05,
      delay: 0.014,
      room: 0.34,
      panSpread: 0.08,
      gateId: 'kill_normal',
      minGapMs: 70
    });
  }

  playPlayerDamage() {
    this._playSample(this._pick('playerDamage'), {
      gain: 0.82,
      rate: 0.98,
      pitchJitter: 0.06,
      room: 0.24,
      panSpread: 0.06,
      gateId: 'player_dmg',
      minGapMs: 90
    });
  }

  playBite(biteIndex = 1) {
    const idx = Math.max(0, Math.min(2, (biteIndex - 1) % 3));
    const key = POOLS.bite[idx] ?? this._pick('bite');
    this._playSample(key, {
      gain: 0.68,
      rate: 1.02 - idx * 0.04,
      pitchJitter: 0.05,
      room: 0.12,
      panSpread: 0.08,
      gateId: 'bite',
      minGapMs: 80
    });
  }

  playBloodSplit() {
    this._playSample('blood_split', {
      gain: 0.78,
      rate: 1.0,
      pitchJitter: 0.05,
      room: 0.24,
      panSpread: 0.1,
      gateId: 'blood_split',
      minGapMs: 100
    });
  }

  // ==========================================================================
  // GRINCH BOSS & ENEMIES (Guttural Roars, Heavy Steps, Weathered Bell, Perils)
  // ==========================================================================
  playMonsterBellJingle(intensity = 0.7) {
    this._playSample(this._pick('bossBell'), {
      gain: 0.48 * Math.max(0.25, Math.min(1.25, intensity)),
      rate: 0.98,
      pitchJitter: 0.06,
      room: 0.38,
      panSpread: 0.12,
      gateId: 'boss_bell',
      minGapMs: 75
    });
  }

  playMonsterRoar() {
    this._playSample(this._pick('bossRoar'), {
      gain: 0.88,
      rate: 1.0,
      pitchJitter: 0.05,
      room: 0.5,
      panSpread: 0.06,
      gateId: 'boss_roar',
      minGapMs: 180
    });
    this.playMonsterBellJingle(0.72);
  }

  playMonsterStep(scale = 1.0) {
    const clampedScale = Math.max(0.6, Math.min(1.8, scale));
    this._playSample(this._pick('bossStep'), {
      gain: Math.min(0.62, 0.42 * clampedScale),
      rate: 1.04 / Math.sqrt(clampedScale),
      pitchJitter: 0.06,
      room: 0.28,
      panSpread: 0.14,
      gateId: 'boss_step',
      minGapMs: 120
    });
    if (Math.random() < 0.5) {
      this.playMonsterBellJingle(0.24);
    }
  }

  playMonsterAttack() {
    this._playSample(this._pick('bossAttack'), {
      gain: 0.72,
      rate: 1.0,
      pitchJitter: 0.06,
      room: 0.26,
      panSpread: 0.12,
      gateId: 'boss_atk',
      minGapMs: 90
    });
    this.playMonsterBellJingle(0.5);
  }

  playMonsterDeath() {
    this._playSample('boss_death', {
      gain: 0.92,
      rate: 1.0,
      pitchJitter: 0.03,
      room: 0.54,
      panSpread: 0.04,
      gateId: 'boss_death',
      minGapMs: 300
    });
    this.playMonsterBellJingle(0.95);
  }

  playTelegraphWarning() {
    this._playSample('telegraph_warn', {
      gain: 0.42,
      rate: 1.0,
      pitchJitter: 0.06,
      room: 0.22,
      panSpread: 0.16,
      gateId: 'telegraph',
      minGapMs: 110
    });
  }

  playHeavyWarning() {
    // Iconic Sekiro Perilous Attack dread gong + cold steel screech
    this._playSample('peril_heavy', {
      gain: 0.84,
      rate: 1.0,
      pitchJitter: 0.02,
      room: 0.42,
      panSpread: 0.04,
      gateId: 'peril_heavy',
      minGapMs: 180
    });
  }

  playGrabWarning() {
    // Urgent twin metallic scrape + feral beast snarl (distinct from Heavy Peril)
    this._playSample('peril_grab', {
      gain: 0.86,
      rate: 1.0,
      pitchJitter: 0.03,
      room: 0.36,
      panSpread: 0.06,
      gateId: 'peril_grab',
      minGapMs: 180
    });
  }

  playGrabCatch() {
    this._playSample('grab_catch', {
      gain: 0.86,
      rate: 1.0,
      pitchJitter: 0.04,
      room: 0.3,
      panSpread: 0.06
    });
    this.playMonsterBellJingle(0.7);
  }

  playGrabThrow() {
    this._playSample('grab_throw', {
      gain: 0.84,
      rate: 1.0,
      pitchJitter: 0.04,
      room: 0.34,
      panSpread: 0.08
    });
    this.playMonsterBellJingle(0.85);
  }

  playBossSlam() {
    this._playSample('boss_slam', {
      gain: 0.94,
      rate: 1.0,
      pitchJitter: 0.04,
      room: 0.48,
      panSpread: 0.06,
      gateId: 'boss_slam',
      minGapMs: 120
    });
  }

  playWallSlam() {
    this._playSample('wall_slam', {
      gain: 0.96,
      rate: 1.0,
      pitchJitter: 0.04,
      room: 0.5,
      panSpread: 0.06,
      gateId: 'wall_slam',
      minGapMs: 120
    });
  }

  // ==========================================================================
  // GRAPPLE HOOK (Sekiro Prosthetic Chain & Winch) & TELEKINESIS
  // ==========================================================================
  playHookLaunch() {
    this._playSample('hook_launch', {
      gain: 0.64,
      rate: 1.04,
      pitchJitter: 0.05,
      room: 0.22,
      panSpread: 0.1
    });
  }

  playHookLatch(kind = 'reindeer') {
    const isBoss = kind === 'boss';
    this._playSample('hook_latch', {
      gain: isBoss ? 0.88 : 0.72,
      rate: isBoss ? 0.92 : 1.04,
      pitchJitter: 0.05,
      room: isBoss ? 0.36 : 0.22,
      panSpread: 0.08
    });
  }

  playHookReel() {
    this._playSample('hook_reel', {
      gain: 0.62,
      rate: 1.0,
      pitchJitter: 0.05,
      room: 0.2,
      panSpread: 0.08
    });
  }

  playTelekinesisGrab() {
    this._playSample('hook_latch', {
      gain: 0.54,
      rate: 0.94,
      pitchJitter: 0.05,
      room: 0.24
    });
  }

  playTelekinesisThrow(charge = 0.5) {
    this._playSample('throw_heave', {
      gain: 0.56 + Math.max(0, Math.min(1, charge)) * 0.28,
      rate: 0.94 + Math.max(0, Math.min(1, charge)) * 0.16,
      pitchJitter: 0.05,
      room: 0.26,
      panSpread: 0.1
    });
  }

  // ==========================================================================
  // RANGED WEAPONS, EXPLOSIVES, ICE & ORGANIC FESTIVE MAGIC
  // ==========================================================================
  playSniperBlast(shotIndex = 0, charge = 0.5) {
    const rate = 0.98 + shotIndex * 0.03 + charge * 0.05;
    this._playSample(this._pick('sniperShot'), {
      gain: 0.9,
      rate,
      pitchJitter: 0.04,
      room: 0.44,
      panSpread: 0.06,
      gateId: 'sniper',
      minGapMs: 45
    });
  }

  playCandyPop() {
    // Organic flintlock/wood pop + subtle hard-candy snap (no sine cartoon bubble!)
    this._playSample(this._pick('candyFire'), {
      gain: 0.56,
      rate: 1.02,
      pitchJitter: 0.07,
      room: 0.18,
      panSpread: 0.12,
      gateId: 'candy_fire',
      minGapMs: 40
    });
  }

  playRocketLaunch() {
    this._playSample('rocket_launch', {
      gain: 0.78,
      rate: 1.0,
      pitchJitter: 0.05,
      room: 0.34,
      panSpread: 0.08,
      gateId: 'rocket_launch',
      minGapMs: 80
    });
  }

  playRocketExplosion() {
    this._playSample(this._pick('explosion'), {
      gain: 0.94,
      rate: 0.98,
      pitchJitter: 0.06,
      room: 0.52,
      panSpread: 0.08,
      gateId: 'explosion',
      minGapMs: 60
    });
  }

  playBombTick(urgent = false) {
    // Dry iron clockwork/flint striker click (zero 8-bit square beep!)
    this._playSample(urgent ? 'bomb_tick_urgent' : 'bomb_tick', {
      gain: urgent ? 0.62 : 0.46,
      rate: urgent ? 1.06 : 1.0,
      pitchJitter: 0.04,
      room: 0.16,
      panSpread: 0.12,
      gateId: 'bomb_tick',
      minGapMs: 50
    });
  }

  playIceFreeze() {
    this._playSample('ice_freeze', {
      gain: 0.72,
      rate: 1.0,
      pitchJitter: 0.05,
      room: 0.3,
      panSpread: 0.1,
      gateId: 'ice_freeze',
      minGapMs: 80
    });
  }

  playIceShatter() {
    this._playSample('ice_shatter', {
      gain: 0.84,
      rate: 1.0,
      pitchJitter: 0.05,
      room: 0.36,
      panSpread: 0.12,
      gateId: 'ice_shatter',
      minGapMs: 60
    });
  }

  playFrostTick() {
    this._playSample('frost_tick', {
      gain: 0.4,
      rate: 1.0,
      pitchJitter: 0.09,
      room: 0.16,
      panSpread: 0.16,
      gateId: 'frost_tick',
      minGapMs: 110
    });
  }

  // Elf Staff & Snow Orb Shield: organic wind/frost + real crystalline gem/bell texture
  playElfCast() {
    this._playSample(this._pick('elfCast'), {
      gain: 0.54,
      rate: 1.0,
      pitchJitter: 0.07,
      room: 0.24,
      panSpread: 0.14,
      gateId: 'elf_cast',
      minGapMs: 45
    });
  }

  playElfHit(meta = {}) {
    this._playSample(this._pick('elfHit'), {
      gain: 0.62,
      rate: 1.02,
      pitchJitter: 0.08,
      room: 0.24,
      panSpread: 0.16,
      gateId: 'elf_hit',
      minGapMs: 30
    });
    if (meta.isKill) {
      this.playKillConfirm(Boolean(meta.isBoss), 'elf');
    }
  }

  playShieldUp() {
    this._playSample('shield_up', {
      gain: 0.66,
      rate: 1.0,
      pitchJitter: 0.03,
      room: 0.34,
      panSpread: 0.04,
      gateId: 'shield_up',
      minGapMs: 120
    });
  }

  playShieldDeflect() {
    this._playSample('shield_deflect', {
      gain: 0.72,
      rate: 1.02,
      pitchJitter: 0.06,
      room: 0.3,
      panSpread: 0.1,
      gateId: 'shield_deflect',
      minGapMs: 55
    });
  }

  playShieldBreak() {
    this._playSample('shield_break', {
      gain: 0.88,
      rate: 0.98,
      pitchJitter: 0.04,
      room: 0.42,
      panSpread: 0.08,
      gateId: 'shield_break',
      minGapMs: 140
    });
  }

  // ==========================================================================
  // WORLD: COLOSSEUM WAR HORNS, MILK SITE OF GRACE, SANTA VOICE
  // ==========================================================================
  playWaveHorn(isBoss = false) {
    this._playSample(isBoss ? 'boss_horn' : 'wave_horn', {
      gain: isBoss ? 0.84 : 0.66,
      rate: 1.0,
      pitchJitter: 0.015,
      room: 0.56,
      panSpread: 0.02,
      gateId: 'wave_horn',
      minGapMs: 300
    });
  }

  playMilkGrace(isRespawn = false) {
    this._playSample('milk_grace', {
      gain: isRespawn ? 0.84 : 0.68,
      rate: isRespawn ? 0.94 : 1.02,
      pitchJitter: 0.02,
      room: 0.48,
      panSpread: 0.04,
      gateId: 'milk_grace',
      minGapMs: 220
    });
  }

  playEstusDrink() {
    if (!this.enabled) return;
    if (!this.initialized) this.unlock();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;

    // 1. Dark Souls Estus warm amber glass chime & crystalline ember swell
    const freqs = [330, 495, 660, 990];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.96, now + idx * 0.045);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, now + 0.42 + idx * 0.06);

      const peak = 0.085 / (1 + idx * 0.35);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.linearRampToValueAtTime(peak, now + 0.12 + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.82 + idx * 0.05);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + 0.92 + idx * 0.06);
    });

    // 2. Soft warm hearth ember whoosh beneath the chime
    const dur = 0.65;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.55);
    filter.Q.value = 1.6;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.14, now + 0.18);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + dur + 0.02);
  }

  stopSantaHoHoHo() {
    if (this._activeSantaSource) {
      try {
        this._activeSantaSource.stop();
      } catch {
        // Already stopped
      }
      this._activeSantaSource = null;
    }
  }

  async playSantaHoHoHo(volume = 1.0) {
    if (!this.enabled) return;
    if (!this.initialized) this.unlock();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return;
      }
    }

    const buffer = await this._ensureSantaBufferDecoded();
    if (!buffer || !this.enabled) return;

    this.stopSantaHoHoHo();

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.85 * volume, now);

    src.connect(gain);
    gain.connect(this.masterGain);
    src.onended = () => {
      if (this._activeSantaSource === src) {
        this._activeSantaSource = null;
      }
    };
    this._activeSantaSource = src;
    src.start(now);
  }

  // ==========================================================================
  // SEKIRO / SOULS UI & TARGET LOCK-ON (Dry Parchment, Iron Click, Dark Gong)
  // ==========================================================================
  playLockOn(locked = true) {
    this._playSample(locked ? 'lock_on' : 'lock_off', {
      gain: locked ? 0.48 : 0.36,
      rate: 1.0,
      pitchJitter: 0.04,
      room: 0.14,
      panSpread: 0.04,
      gateId: 'lock_on',
      minGapMs: 50
    });
  }

  playMenuHover() {
    this._playSample('ui_hover', {
      gain: 0.34,
      rate: 1.0,
      pitchJitter: 0.05,
      room: 0.1,
      panSpread: 0.04,
      gateId: 'ui_hover',
      minGapMs: 35
    });
  }

  playMenuConfirm() {
    if (!this.enabled) return;
    if (!this.initialized) this.unlock();
    this._playSample('ui_confirm', {
      gain: 0.62,
      rate: 1.0,
      pitchJitter: 0.02,
      room: 0.34,
      panSpread: 0.02,
      gateId: 'ui_confirm',
      minGapMs: 80,
      waitForDecode: true
    });
  }

  playMenuBack() {
    this._playSample('ui_back', {
      gain: 0.44,
      rate: 1.0,
      pitchJitter: 0.04,
      room: 0.14,
      panSpread: 0.04,
      gateId: 'ui_back',
      minGapMs: 60
    });
  }
}

function bufCopy(ab) {
  return ab.slice(0);
}
