// Gothic Cathedral Background Music Engine
// Streams public/audio/bgm/cathedral_theme.mp3 with seamless looping,
// autoplay gesture fallback, and smooth Souls-like context ducking.

import TUNING_DEFAULTS from '../config/tuning.json';

const BGM_URL = '/audio/bgm/cathedral_theme.mp3';

const CONTEXT_DUCK = {
  menu: 0.72,
  gameplay: 1.0,
  gameover: 0.34,
  victory: 0.85
};

export class MusicSystem {
  constructor(url = BGM_URL) {
    this.url = url;
    this.enabled = TUNING_DEFAULTS.music_enabled ?? false;
    this.volume = TUNING_DEFAULTS.music_volume ?? 0.48;
    this.context = 'menu';

    this._currentGain = 0;
    this._targetGain = 0;
    this._fadeSpeed = 2.6;
    this._isPlaying = false;
    this._wantPlay = false;
    this._gestureBound = false;
    this._pendingPause = false;

    this.audio = new Audio();
    this.audio.src = this.url;
    this.audio.loop = true;
    this.audio.preload = 'auto';
    this.audio.volume = 0;

    this.audio.addEventListener('playing', () => {
      this._isPlaying = true;
      this._pendingPause = false;
    });

    this.audio.addEventListener('pause', () => {
      this._isPlaying = false;
    });

    this._onUserGesture = () => {
      if (!this.enabled || !this._wantPlay) return;
      this._attemptPlay();
    };

    this._refreshTargetGain();
  }

  _bindGestureUnlock() {
    if (this._gestureBound || typeof window === 'undefined') return;
    this._gestureBound = true;
    window.addEventListener('pointerdown', this._onUserGesture, { capture: true, passive: true });
    window.addEventListener('keydown', this._onUserGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', this._onUserGesture, { capture: true, passive: true });
  }

  _unbindGestureUnlock() {
    if (!this._gestureBound || typeof window === 'undefined') return;
    this._gestureBound = false;
    window.removeEventListener('pointerdown', this._onUserGesture, { capture: true });
    window.removeEventListener('keydown', this._onUserGesture, { capture: true });
    window.removeEventListener('touchstart', this._onUserGesture, { capture: true });
  }

  _refreshTargetGain() {
    if (!this.enabled || !this._wantPlay) {
      this._targetGain = 0;
      return;
    }
    const duck = CONTEXT_DUCK[this.context] ?? 1.0;
    this._targetGain = Math.max(0, Math.min(1, this.volume * duck));
  }

  _attemptPlay() {
    if (!this.enabled || !this._wantPlay) return;
    this._pendingPause = false;

    if (!this.audio.paused) {
      this._isPlaying = true;
      this._unbindGestureUnlock();
      return;
    }

    try {
      const playPromise = this.audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(
          () => {
            this._isPlaying = true;
            this._unbindGestureUnlock();
          },
          () => {
            // Autoplay blocked by browser policy; wait for first user gesture
            this._bindGestureUnlock();
          }
        );
      } else {
        this._isPlaying = true;
        this._unbindGestureUnlock();
      }
    } catch {
      this._bindGestureUnlock();
    }
  }

  tryStart() {
    this._wantPlay = true;
    this._refreshTargetGain();
    if (!this.enabled) return;
    this._fadeSpeed = 1.8;
    this._attemptPlay();
  }

  setContext(context = 'gameplay') {
    if (!(context in CONTEXT_DUCK)) return;
    if (this.context === context) return;
    this.context = context;
    this._fadeSpeed = context === 'gameover' ? 1.4 : 2.2;
    this._refreshTargetGain();
  }

  setEnabled(enabled) {
    const next = Boolean(enabled);
    if (this.enabled === next) return;
    this.enabled = next;
    this._fadeSpeed = 4.0;
    this._refreshTargetGain();

    if (this.enabled) {
      this._pendingPause = false;
      if (this._wantPlay) {
        this._attemptPlay();
      }
    } else {
      this._pendingPause = true;
      this._unbindGestureUnlock();
    }
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    this._fadeSpeed = 6.0;
    this._refreshTargetGain();
  }

  restart() {
    try {
      this.audio.currentTime = 0;
    } catch {
      // ignore if metadata not yet loaded
    }
    this._currentGain = 0;
    this.audio.volume = 0;
    this.tryStart();
  }

  update(dt = 0.016) {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    const alpha = 1 - Math.exp(-this._fadeSpeed * safeDt);
    this._currentGain += (this._targetGain - this._currentGain) * alpha;

    if (Math.abs(this._targetGain - this._currentGain) < 0.001) {
      this._currentGain = this._targetGain;
    }

    const clamped = Math.max(0, Math.min(1, this._currentGain));
    if (Math.abs(this.audio.volume - clamped) > 0.0005) {
      this.audio.volume = clamped;
    }

    if (this._pendingPause && clamped <= 0.002 && !this.audio.paused) {
      this.audio.pause();
      this._pendingPause = false;
    }
  }
}
