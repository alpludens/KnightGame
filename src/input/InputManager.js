// Pointer Lock + Keyboard & Mouse input controller with clean pause/resume lifecycle

const ESCAPE_UNLOCK_COOLDOWN_MS = 1320;
const MAX_LOCK_RETRY_ATTEMPTS = 3;

export class InputManager {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.state = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
      aim: false,
      primaryHeld: false,
      secondaryHeld: false
    };

    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.isPointerLocked = false;
    this.isActive = false; // true while playing (not paused in ESC menu)
    this.isToolboxOpen = false;
    this._wasActiveBeforeToolbox = false;
    this._suppressNextUnlockPause = false;
    this._escapeHeld = false;
    this._ignoreEscapeUntilRelease = false;
    this._ignoreEscapeUntilMs = 0;
    this._pendingPointerLockOnEscapeRelease = false;
    this._lastUserUnlockMs = 0;
    this._retryTimerId = null;
    this._retryAttempts = 0;
    this._lockRequestSeq = 0;
    this._lockPromisePending = false;
    this._hasFallbackCursorPos = false;
    this.isDraggingFallback = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;

    this._bindEvents();
    this._syncCursorVisibility();
  }

  _bindEvents() {
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onWindowBlur);

    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('pointerlockerror', this._onPointerLockError);

    this.canvas.addEventListener('mousedown', this._onMouseDown);
    this.canvas.addEventListener('auxclick', this._onAuxClick);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('wheel', this._onWheel, { passive: true });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('contextmenu', this._onContextMenu);
  }

  _getDesktopBridge() {
    if (typeof window === 'undefined') return null;
    const bridge = window.jingleDesktop;
    return bridge && typeof bridge.requestPointerLock === 'function' ? bridge : null;
  }

  _syncCursorVisibility() {
    if (typeof document === 'undefined' || !document.body) return;
    const gameplayActive = Boolean(this.isActive && !this.isToolboxOpen);
    document.body.classList.toggle('is-gameplay-active', gameplayActive);
  }

  _cancelLockRetry() {
    if (this._retryTimerId !== null) {
      clearTimeout(this._retryTimerId);
      this._retryTimerId = null;
    }
    this._retryAttempts = 0;
    this._lockPromisePending = false;
  }

  _scheduleLockRetry(delayMs) {
    if (this._retryTimerId !== null) {
      clearTimeout(this._retryTimerId);
    }
    const seq = this._lockRequestSeq;
    this._retryTimerId = setTimeout(() => {
      this._retryTimerId = null;
      if (seq !== this._lockRequestSeq) return;
      if (!this.isActive || this.isToolboxOpen || this.isPointerLocked) return;
      this._requestCanvasPointerLock({ preferDesktopBridge: true, resetRetries: false });
    }, Math.max(50, Math.ceil(delayMs)));
  }

  _handlePointerLockFailure(err, { usedDesktopBridge = false, seq } = {}) {
    if (seq !== undefined && seq !== this._lockRequestSeq) return;
    if (!this.isActive || this.isToolboxOpen || this.isPointerLocked) return;
    if (document.pointerLockElement === this.canvas) {
      this.isPointerLocked = true;
      this._cancelLockRetry();
      return;
    }

    const desktop = this._getDesktopBridge();
    const now = performance.now();
    const elapsedSinceUnlock = this._lastUserUnlockMs > 0 ? now - this._lastUserUnlockMs : Infinity;
    const errMsg = String(err?.message || '');
    const inEscapeCooldown =
      elapsedSinceUnlock < ESCAPE_UNLOCK_COOLDOWN_MS || /exited the lock/i.test(errMsg);

    // If direct call lacked user activation (e.g. Escape key or async exit) outside cooldown,
    // immediately escalate to Electron's userGesture-backed pointer lock bridge.
    if (!usedDesktopBridge && !inEscapeCooldown && desktop && this._retryAttempts === 0) {
      this._retryAttempts += 1;
      this._requestCanvasPointerLock({ preferDesktopBridge: true, resetRetries: false });
      return;
    }

    // Chromium enforces a ~1.25s cooldown after ESC exits pointer lock.
    // Schedule a single clean retry right after the cooldown clears (avoiding rate-limit spam).
    if (inEscapeCooldown && this._retryAttempts < MAX_LOCK_RETRY_ATTEMPTS) {
      const waitMs =
        this._retryAttempts === 0
          ? Math.max(120, ESCAPE_UNLOCK_COOLDOWN_MS - Math.min(elapsedSinceUnlock, ESCAPE_UNLOCK_COOLDOWN_MS) + 30)
          : 260;
      this._retryAttempts += 1;
      this._scheduleLockRetry(waitMs);
      return;
    }

    // Brief single fallback retry in Electron if window focus/transition was settling
    if (desktop && this._retryAttempts < 2) {
      this._retryAttempts += 1;
      this._scheduleLockRetry(180);
    }
  }

  _requestCanvasPointerLock({ preferDesktopBridge = false, resetRetries = false } = {}) {
    if (!this.isActive || this.isToolboxOpen) return;

    if (document.pointerLockElement === this.canvas) {
      this.isPointerLocked = true;
      this._cancelLockRetry();
      return;
    }

    if (resetRetries) {
      this._cancelLockRetry();
    } else if (this._retryTimerId !== null) {
      clearTimeout(this._retryTimerId);
      this._retryTimerId = null;
    }

    const seq = ++this._lockRequestSeq;
    const desktop = this._getDesktopBridge();

    if (preferDesktopBridge && desktop) {
      this._lockPromisePending = true;
      Promise.resolve()
        .then(() => desktop.requestPointerLock())
        .then((res) => {
          if (seq !== this._lockRequestSeq) return;
          this._lockPromisePending = false;
          if (res?.ok || document.pointerLockElement === this.canvas) {
            if (document.pointerLockElement === this.canvas) {
              this.isPointerLocked = true;
              this._cancelLockRetry();
            }
            return;
          }
          this._handlePointerLockFailure(res, { usedDesktopBridge: true, seq });
        })
        .catch((err) => {
          if (seq !== this._lockRequestSeq) return;
          this._lockPromisePending = false;
          this._handlePointerLockFailure(err, { usedDesktopBridge: true, seq });
        });
      return;
    }

    if (typeof this.canvas?.requestPointerLock !== 'function') {
      return;
    }

    try {
      const result = this.canvas.requestPointerLock();
      if (result && typeof result.then === 'function') {
        this._lockPromisePending = true;
        result.then(
          () => {
            if (seq !== this._lockRequestSeq) return;
            this._lockPromisePending = false;
            if (document.pointerLockElement === this.canvas) {
              this.isPointerLocked = true;
              this._cancelLockRetry();
            }
          },
          (err) => {
            if (seq !== this._lockRequestSeq) return;
            this._lockPromisePending = false;
            this._handlePointerLockFailure(err, { usedDesktopBridge: false, seq });
          }
        );
      }
    } catch (err) {
      this._lockPromisePending = false;
      this._handlePointerLockFailure(err, { usedDesktopBridge: false, seq });
    }
  }

  requestPlay({ deferPointerLock = false } = {}) {
    const wasActive = this.isActive;
    this.isActive = true;
    this._hasFallbackCursorPos = false;
    this._syncCursorVisibility();

    if (!wasActive) {
      this.callbacks.onPlayStateChange?.(true);
    }

    if (this.isToolboxOpen) {
      this._wasActiveBeforeToolbox = true;
      this._syncCursorVisibility();
      return;
    }

    if (deferPointerLock) {
      this._pendingPointerLockOnEscapeRelease = true;
      return;
    }

    // Explicit non-Escape play/resume clears any stale Escape-held state
    this._escapeHeld = false;
    this._pendingPointerLockOnEscapeRelease = false;
    this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: true });
  }

  requestPause(suppressOverlayCallback = false) {
    this.isActive = false;
    this._pendingPointerLockOnEscapeRelease = false;
    this._cancelLockRetry();
    this._syncCursorVisibility();
    this.clearInputs();
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      if (suppressOverlayCallback) {
        this._suppressNextUnlockPause = true;
      }
      try {
        document.exitPointerLock();
      } catch {
        this._suppressNextUnlockPause = false;
      }
    }
    if (!suppressOverlayCallback) {
      this.callbacks.onPlayStateChange?.(false);
    }
  }

  setToolboxOpen(open, { fromEscape = false } = {}) {
    const next = Boolean(open);
    if (this.isToolboxOpen === next) return;
    this.isToolboxOpen = next;
    this._syncCursorVisibility();

    if (next) {
      this._wasActiveBeforeToolbox = this.isActive;
      this._pendingPointerLockOnEscapeRelease = false;
      this._cancelLockRetry();
      this.clearInputs();
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        this._suppressNextUnlockPause = true;
        try {
          document.exitPointerLock();
        } catch {
          this._suppressNextUnlockPause = false;
        }
      }
    } else if (this._wasActiveBeforeToolbox) {
      this._wasActiveBeforeToolbox = false;
      if (fromEscape) {
        this._escapeHeld = true;
        this.requestPlay({ deferPointerLock: true });
      } else {
        this.requestPlay();
      }
    }
  }

  clearInputs() {
    this.state.forward = false;
    this.state.backward = false;
    this.state.left = false;
    this.state.right = false;
    this.state.sprint = false;
    this.state.aim = false;
    this.state.primaryHeld = false;
    this.state.secondaryHeld = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.isDraggingFallback = false;
    this._hasFallbackCursorPos = false;
  }

  consumeLookDelta() {
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  _isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  _tryLockOnGameplayGesture() {
    if (!this.isActive || this.isToolboxOpen || this.isPointerLocked) return;
    if (this._pendingPointerLockOnEscapeRelease || this._escapeHeld || this._lockPromisePending) return;
    const elapsed = this._lastUserUnlockMs > 0 ? performance.now() - this._lastUserUnlockMs : Infinity;
    if (elapsed < ESCAPE_UNLOCK_COOLDOWN_MS) return;
    this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: false });
  }

  _onKeyDown = (e) => {
    if (this.isToolboxOpen) return;

    if (e.code === 'Escape') {
      e.preventDefault();
      if (e.repeat || this._escapeHeld) {
        this._escapeHeld = true;
        return;
      }
      this._escapeHeld = true;

      // Ignore any trailing non-repeat Escape keydown fired right after pointer lock exited on the same press
      if (this._ignoreEscapeUntilRelease && performance.now() < this._ignoreEscapeUntilMs) {
        return;
      }
      this._ignoreEscapeUntilRelease = false;

      // If paused / in menu, let menu subviews or title screen consume ESC first
      if (!this.isActive) {
        if (this.callbacks.onMenuEscape?.()) {
          return;
        }
        if (!this._isTypingInInput(e.target) && (this.callbacks.canResume ? this.callbacks.canResume() : true)) {
          this.requestPlay({ deferPointerLock: true });
        }
      } else if (!this.isPointerLocked) {
        this.requestPause();
      }
      return;
    }

    if (!this.isActive) return;

    // Any real gameplay keypress is a valid browser user activation — re-lock immediately if still unlocked
    if (!e.repeat && !this.isPointerLocked) {
      this._tryLockOnGameplayGesture();
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        if (!e.repeat) this.callbacks.onDash?.();
        break;
      case 'Space':
        e.preventDefault();
        if (!e.repeat) this.callbacks.onJump?.();
        break;
      case 'KeyC':
      case 'ControlLeft':
      case 'ControlRight':
        if (!e.repeat) this.callbacks.onToggleCrouch?.();
        break;
      case 'KeyQ':
      case 'Tab':
        e.preventDefault();
        if (!e.repeat) this.callbacks.onToggleShoulder?.();
        break;
      case 'KeyV':
        if (!e.repeat) this.callbacks.onTogglePerspective?.();
        break;
      case 'KeyH':
        if (!e.repeat) this.callbacks.onToggleReticle?.();
        break;
      case 'KeyE':
        if (!e.repeat) this.callbacks.onInteract?.();
        break;
      case 'KeyF':
        if (!e.repeat) this.callbacks.onTriggerHook?.();
        break;
      case 'Digit1':
        if (!e.repeat) this.callbacks.onSelectMode?.(1);
        break;
      case 'Digit2':
        if (!e.repeat) this.callbacks.onSelectMode?.(2);
        break;
      case 'Digit3':
        if (!e.repeat) this.callbacks.onSelectMode?.(3);
        break;
      case 'KeyB':
        if (!e.repeat) this.callbacks.onSandboxSpawnBoss?.();
        break;
      case 'KeyN':
        if (!e.repeat) this.callbacks.onSandboxSpawnNormalDeer?.();
        break;
      case 'KeyX':
        if (!e.repeat) this.callbacks.onSandboxClearArena?.();
        break;
      case 'KeyR':
        if (!e.repeat) this.callbacks.onSandboxFullHeal?.();
        break;
      case 'KeyG':
        if (!e.repeat) this.callbacks.onSandboxToggleGodMode?.();
        break;
      default:
        break;
    }
  };

  _onKeyUp = (e) => {
    if (e.code === 'Escape') {
      this._escapeHeld = false;
      this._ignoreEscapeUntilRelease = false;
      if (this._pendingPointerLockOnEscapeRelease) {
        this._pendingPointerLockOnEscapeRelease = false;
        if (this.isActive && !this.isToolboxOpen && !this.isPointerLocked) {
          // Escape keyup has no browser user activation; prefer Electron's userGesture bridge when available
          this._requestCanvasPointerLock({ preferDesktopBridge: true, resetRetries: true });
        }
      }
      return;
    }

    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.state.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.state.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.state.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.state.right = false;
        break;
      default:
        break;
    }
  };

  _onAuxClick = (e) => {
    if (e.button === 1) {
      e.preventDefault();
    }
  };

  _onMouseDown = (e) => {
    if (this.isToolboxOpen) return;
    this._escapeHeld = false;

    if (e.button === 1) {
      e.preventDefault();
      if (this.isActive) {
        this.callbacks.onToggleLockOn?.();
        if (!this.isPointerLocked) {
          this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: true });
        }
      }
      return;
    }

    if (!this.isActive) {
      if (e.button === 0 && (this.callbacks.canResume ? this.callbacks.canResume() : true)) {
        this.requestPlay();
      }
      return;
    }

    if (e.button === 2) {
      e.preventDefault();
      this.state.aim = true;
      this.state.secondaryHeld = true;
      this.callbacks.onSecondaryDown?.();
      if (!this.isPointerLocked) {
        this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: true });
      }
      return;
    }

    if (e.button === 0) {
      this.state.primaryHeld = true;
      this.callbacks.onPrimaryDown?.();
      if (!this.isPointerLocked) {
        // Re-attempt pointer lock immediately on left click while keeping look responsive
        this._requestCanvasPointerLock({ preferDesktopBridge: false, resetRetries: true });
        this.isDraggingFallback = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this._hasFallbackCursorPos = true;
      }
    }
  };

  _onMouseUp = (e) => {
    if (e.button === 2) {
      this.state.aim = false;
      this.state.secondaryHeld = false;
      if (this.isActive) {
        this.callbacks.onSecondaryUp?.();
      }
    }
    if (e.button === 0) {
      this.state.primaryHeld = false;
      if (this.isActive) {
        this.callbacks.onPrimaryUp?.();
      }
      this.isDraggingFallback = false;
    }
  };

  _onWheel = (e) => {
    if (!this.isActive) return;
    if (Math.abs(e.deltaY) < 4) return;
    this.callbacks.onScrollMode?.(e.deltaY > 0 ? 1 : -1);
  };

  _onMouseMove = (e) => {
    if (!this.isActive || this.isToolboxOpen) return;

    if (this.isPointerLocked) {
      // Guard against rare browser pointer-lock spike frames
      const mx = Math.abs(e.movementX) < 400 ? e.movementX : 0;
      const my = Math.abs(e.movementY) < 400 ? e.movementY : 0;
      this.lookDeltaX += mx;
      this.lookDeltaY += my;
      return;
    }

    // Seamless unlocked look fallback during any brief post-ESC cooldown or pending pointer lock
    if (!this._hasFallbackCursorPos) {
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this._hasFallbackCursorPos = true;
      return;
    }

    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;

    if (Math.abs(dx) < 250) this.lookDeltaX += dx;
    if (Math.abs(dy) < 250) this.lookDeltaY += dy;
  };

  _onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.canvas;
    const wasLocked = this.isPointerLocked;
    this.isPointerLocked = locked;
    this._hasFallbackCursorPos = false;

    if (locked) {
      this._cancelLockRetry();
      this._pendingPointerLockOnEscapeRelease = false;
      this._syncCursorVisibility();
      return;
    }

    if (this._suppressNextUnlockPause || this.isToolboxOpen) {
      this._suppressNextUnlockPause = false;
      this._syncCursorVisibility();
      return;
    }

    // When user exits pointer lock with ESC, automatically pause & open settings overlay
    if (wasLocked && !locked && this.isActive) {
      this.isActive = false;
      this._lastUserUnlockMs = performance.now();
      this._pendingPointerLockOnEscapeRelease = false;
      this._cancelLockRetry();
      this._ignoreEscapeUntilRelease = true;
      this._ignoreEscapeUntilMs = this._lastUserUnlockMs + 250;
      this._syncCursorVisibility();
      this.clearInputs();
      this.callbacks.onPlayStateChange?.(false);
    }
  };

  _onPointerLockError = () => {
    // Avoid double-handling when requestPointerLock() already returned a rejecting Promise
    if (this._lockPromisePending) return;
    this._handlePointerLockFailure(new Error('pointerlockerror'), {
      usedDesktopBridge: false,
      seq: this._lockRequestSeq
    });
  };

  _onContextMenu = (e) => {
    if (this.isActive && !this.isToolboxOpen) {
      e.preventDefault();
    }
  };

  _onWindowBlur = () => {
    this._escapeHeld = false;
    this._ignoreEscapeUntilRelease = false;
    this._pendingPointerLockOnEscapeRelease = false;
    this._cancelLockRetry();
    this.clearInputs();
  };
}
