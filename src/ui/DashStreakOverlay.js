import * as THREE from 'three';

// Crisp Anime / Action Speed-Line Overlay for Santa's Dash:
// - 360-degree camera-relative directional streaks (Forward: outward radial tunnel,
//   Backward: inward reverse radial, Left/Right/Diagonal: directional flow toward dash vector).
// - Ice-blue & snow-white additive tapered needles; center reticle/Santa zone stays clear
//   so Sekiro parry & boss telegraphs remain 100% readable.
// - Zero work / zero GPU/CPU cost when idle; 1x CSS canvas resolution for minimal fill overhead.

const STREAK_PALETTE = [
  { r: 245, g: 252, b: 255 }, // Crisp snow white
  { r: 174, g: 236, b: 255 }, // Frost cyan
  { r: 112, g: 206, b: 255 }, // Glacial ice blue
  { r: 222, g: 246, b: 255 }  // Bright ice highlight
];

const POOL_SIZE = 44;
const DASH_STREAK_DURATION = 0.26;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class DashStreakOverlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d', { alpha: true }) : null;
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    this.active = false;
    this.elapsed = 0;
    this.duration = DASH_STREAK_DURATION;
    this.mode = 'radial'; // 'radial' | 'directional'
    this.radialSign = 1; // +1 outward (forward), -1 inward (backward)
    this.focusX = this.width * 0.5;
    this.focusY = this.height * 0.5;
    this.dirX = 1;
    this.dirY = 0;
    this.lateralWeight = 0;

    // Reusable scratch vectors (zero per-dash allocations)
    this._camFwd = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._flatDir = new THREE.Vector3();

    // Pre-allocated streak pool
    this.streaks = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      this.streaks.push({
        angle: 0,
        radius: 0,
        speed: 0,
        length: 0,
        thickness: 0,
        alpha: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        color: STREAK_PALETTE[0],
        delay: 0
      });
    }

    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(width, height) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));
    if (this.canvas) {
      // 1x CSS pixel resolution keeps crisp razor streaks with minimal fill-rate overhead
      this.canvas.width = this.width;
      this.canvas.height = this.height;
    }
  }

  reset() {
    this.active = false;
    this.elapsed = 0;
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  trigger(worldDashDir, camera) {
    if (!this.ctx || !worldDashDir || !camera) return;

    // Project horizontal world dash direction into camera-relative (side, forward)
    camera.getWorldDirection(this._camFwd);
    this._camFwd.y = 0;
    if (this._camFwd.lengthSq() < 1e-5) {
      this._camFwd.set(0, 0, -1);
    } else {
      this._camFwd.normalize();
    }
    this._camRight.set(-this._camFwd.z, 0, this._camFwd.x); // Cross(camFwd, +Y) = camera right

    this._flatDir.set(worldDashDir.x, 0, worldDashDir.z);
    if (this._flatDir.lengthSq() < 1e-5) {
      this._flatDir.copy(this._camFwd);
    } else {
      this._flatDir.normalize();
    }

    const side = THREE.MathUtils.clamp(this._flatDir.dot(this._camRight), -1, 1);
    const fwd = THREE.MathUtils.clamp(this._flatDir.dot(this._camFwd), -1, 1);

    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const diag = Math.hypot(w, h);

    // Pure/mostly forward or backward uses perspective radial tunnel;
    // Left, right, and strong diagonals flow directly toward the screen-space dash vector!
    const absSide = Math.abs(side);
    const absFwd = Math.abs(fwd);
    this.lateralWeight = smoothstep(0.28, 0.58, absSide);
    const useDirectional = absSide >= 0.42;

    this.active = true;
    this.elapsed = 0;
    this.duration = DASH_STREAK_DURATION;

    if (!useDirectional) {
      // Forward (outward speed tunnel) or Backward (reverse inward pull)
      this.mode = 'radial';
      this.radialSign = fwd >= 0 ? 1 : -1;
      // Subtle focus shift if slightly diagonal
      this.focusX = cx - side * w * 0.22;
      this.focusY = cy - h * 0.02;

      const minClearR = Math.min(w, h) * 0.31;
      const maxOuterR = diag * 0.56;

      for (let i = 0; i < POOL_SIZE; i++) {
        const s = this.streaks[i];
        // Even angular coverage with organic jitter so there are no awkward gaps
        const baseAngle = (i / POOL_SIZE) * Math.PI * 2;
        const jitter = (Math.random() - 0.5) * ((Math.PI * 2) / POOL_SIZE) * 0.85;
        s.angle = baseAngle + jitter;

        const isOutward = this.radialSign > 0;
        const tStart = Math.random();
        s.radius = isOutward
          ? minClearR + tStart * (maxOuterR - minClearR) * 0.52
          : minClearR + (0.48 + tStart * 0.52) * (maxOuterR - minClearR);

        s.speed = (diag * (0.95 + Math.random() * 0.85)) * this.radialSign;
        s.length = diag * (0.095 + Math.random() * 0.135);
        s.thickness = 1.2 + Math.random() * 2.1;
        s.alpha = 0.38 + Math.random() * 0.44;
        s.delay = Math.random() * 0.032;
        s.color = STREAK_PALETTE[i % STREAK_PALETTE.length];
      }
    } else {
      // Directional flow toward exact dash vector (Left, Right, Forward-Left/Right, Back-Left/Right)
      this.mode = 'directional';
      // Screen-space direction: +X is right, -Y is up (forward-diagonal rises slightly; back-diagonal dips)
      let dx = side;
      let dy = -fwd * 0.46;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      this.dirX = dx;
      this.dirY = dy;

      const perpX = -dy;
      const perpY = dx;
      const safeRx = w * 0.27;
      const safeRy = h * 0.28;

      for (let i = 0; i < POOL_SIZE; i++) {
        const s = this.streaks[i];
        // Spawn across the screen, strongly favoring peripheral bands while keeping center clear
        let px = 0;
        let py = 0;
        let placed = false;
        for (let attempt = 0; attempt < 6; attempt++) {
          // Bias spawn slightly behind the movement vector so streaks sweep across into the dash direction
          const along = (Math.random() - 0.62) * diag * 0.92;
          const across = (Math.random() - 0.5) * diag * 0.95;
          px = cx + dx * along + perpX * across;
          py = cy + dy * along + perpY * across;

          const normX = (px - cx) / safeRx;
          const normY = (py - cy) / safeRy;
          if (normX * normX + normY * normY > 1.0) {
            placed = true;
            break;
          }
        }
        if (!placed) {
          // Fallback: place in upper or lower peripheral band
          const bandSign = i % 2 === 0 ? -1 : 1;
          px = Math.random() * w;
          py = cy + bandSign * (safeRy + Math.random() * (h * 0.5 - safeRy));
        }

        // Tiny angular fan (~±4 deg) for dynamic anime perspective
        const fanAngle = (Math.random() - 0.5) * 0.12;
        const cosA = Math.cos(fanAngle);
        const sinA = Math.sin(fanAngle);
        const vxDir = dx * cosA - dy * sinA;
        const vyDir = dx * sinA + dy * cosA;
        const speed = diag * (1.25 + Math.random() * 0.95);

        s.x = px;
        s.y = py;
        s.vx = vxDir * speed;
        s.vy = vyDir * speed;
        s.length = diag * (0.11 + Math.random() * 0.15);
        s.thickness = 1.2 + Math.random() * 2.2;
        s.alpha = 0.36 + Math.random() * 0.44;
        s.delay = Math.random() * 0.032;
        s.color = STREAK_PALETTE[i % STREAK_PALETTE.length];
      }
    }
  }

  update(dt) {
    if (!this.active || !this.ctx) return;

    this.elapsed += dt;
    if (this.elapsed >= this.duration) {
      this.reset();
      return;
    }

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Crisp punchy attack (0 -> 0.04s), short peak, smooth cubic decay to 0.26s
    const tNorm = this.elapsed / this.duration;
    const attack = smoothstep(0.0, 0.15, tNorm);
    const decay = 1.0 - smoothstep(0.32, 1.0, tNorm);
    const globalEnv = attack * decay * decay;
    if (globalEnv <= 0.002) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const cx = w * 0.5;
    const cy = h * 0.5;
    const safeRx = w * 0.25;
    const safeRy = h * 0.26;

    if (this.mode === 'radial') {
      const minClearR = Math.min(w, h) * 0.27;
      for (let i = 0; i < POOL_SIZE; i++) {
        const s = this.streaks[i];
        if (this.elapsed < s.delay) continue;

        s.radius += s.speed * dt;
        const rHead = s.radius;
        const rTail = rHead - s.length * this.radialSign;

        // Keep center reticle cleanly open
        const innerR = Math.min(rHead, rTail);
        const outerR = Math.max(rHead, rTail);
        if (outerR < minClearR) continue;
        const clampedInner = Math.max(minClearR, innerR);

        const cos = Math.cos(s.angle);
        const sin = Math.sin(s.angle);
        const tipR = this.radialSign > 0 ? outerR : clampedInner;
        const tailR = this.radialSign > 0 ? clampedInner : outerR;

        const x1 = this.focusX + cos * tipR;
        const y1 = this.focusY + sin * tipR;
        const x0 = this.focusX + cos * tailR;
        const y0 = this.focusY + sin * tailR;

        // Soft fade as inner end approaches center safe zone
        const edgeFade = smoothstep(minClearR, minClearR + 70, outerR);
        const a = s.alpha * globalEnv * edgeFade;
        if (a <= 0.01) continue;

        this._drawTaperedStreak(ctx, x0, y0, x1, y1, s.thickness, s.color, a);
      }
    } else {
      for (let i = 0; i < POOL_SIZE; i++) {
        const s = this.streaks[i];
        if (this.elapsed < s.delay) continue;

        s.x += s.vx * dt;
        s.y += s.vy * dt;

        const vMag = Math.hypot(s.vx, s.vy) || 1;
        const ux = s.vx / vMag;
        const uy = s.vy / vMag;

        const x1 = s.x;
        const y1 = s.y;
        const x0 = s.x - ux * s.length;
        const y0 = s.y - uy * s.length;

        // Midpoint distance from screen center keeps reticle & Santa readable
        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        const normDist = Math.hypot((mx - cx) / safeRx, (my - cy) / safeRy);
        const centerClearFade = smoothstep(0.78, 1.32, normDist);
        if (centerClearFade <= 0.01) continue;

        const a = s.alpha * globalEnv * centerClearFade;
        if (a <= 0.01) continue;

        this._drawTaperedStreak(ctx, x0, y0, x1, y1, s.thickness, s.color, a);
      }
    }

    ctx.restore();
  }

  _drawTaperedStreak(ctx, x0, y0, x1, y1, thickness, color, alpha) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 4) return;

    const nx = (-dy / len) * thickness;
    const ny = (dx / len) * thickness;

    // Widest point sits near the leading tip (78% along the streak) for razor-sharp speed-line silhouette
    const midX = x0 + dx * 0.78;
    const midY = y0 + dy * 0.78;

    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0.0, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);
    grad.addColorStop(0.55, `rgba(${color.r}, ${color.g}, ${color.b}, ${(alpha * 0.65).toFixed(3)})`);
    grad.addColorStop(0.86, `rgba(255, 255, 255, ${Math.min(1, alpha * 1.15).toFixed(3)})`);
    grad.addColorStop(1.0, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(midX + nx, midY + ny);
    ctx.lineTo(x1, y1);
    ctx.lineTo(midX - nx, midY - ny);
    ctx.closePath();
    ctx.fill();
  }
}
