import * as THREE from 'three';
import { CandyCaneSword } from './CandyCaneSword.js';

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function normalizeAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

const MAX_NECK_YAW = THREE.MathUtils.degToRad(75);
const NECK_REAR_HYSTERESIS = THREE.MathUtils.degToRad(155);

const LEG_THIGH_LEN = 0.41;
const LEG_SHIN_LEN = 0.40;
const LEG_HIP_DROP = 0.04;
const LEG_BOOT_SOLE = 0.0745;

const ARM_UPPER_LEN = 0.27;
const ARM_FORE_LEN = 0.26;
const _armToT = new THREE.Vector3();
const _armDir = new THREE.Vector3();
const _armBend = new THREE.Vector3();
const _armElbow = new THREE.Vector3();
const _armBY = new THREE.Vector3();
const _armBZ = new THREE.Vector3();
const _armBX = new THREE.Vector3();
const _armFore = new THREE.Vector3();
const _armMat = new THREE.Matrix4();

// Analytical 3D 2-bone arm IK in chestGroup-local space (upper arm -Y, elbow bends toward +Z via negative rotation.x).
function solveArmIK3D(shoulderPos, targetPos, poleDir, outQuat, foreLen = ARM_FORE_LEN) {
  _armToT.subVectors(targetPos, shoulderPos);
  const rawDist = _armToT.length();
  const maxReach = ARM_UPPER_LEN + foreLen - 0.008;
  const dist = THREE.MathUtils.clamp(rawDist, 0.08, maxReach);
  if (rawDist > 1e-5) {
    _armDir.copy(_armToT).divideScalar(rawDist);
  } else {
    _armDir.set(0, -1, 0);
  }

  const cosInt = THREE.MathUtils.clamp(
    (ARM_UPPER_LEN * ARM_UPPER_LEN + foreLen * foreLen - dist * dist) /
      (2 * ARM_UPPER_LEN * foreLen),
    -1,
    1
  );
  const elbowX = -(Math.PI - Math.acos(cosInt));

  const cosAlpha = THREE.MathUtils.clamp(
    (ARM_UPPER_LEN * ARM_UPPER_LEN + dist * dist - foreLen * foreLen) /
      (2 * ARM_UPPER_LEN * dist),
    -1,
    1
  );
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  _armBend.copy(poleDir).addScaledVector(_armDir, -poleDir.dot(_armDir));
  if (_armBend.lengthSq() < 1e-6) _armBend.set(0, -1, 0);
  else _armBend.normalize();

  _armElbow
    .copy(shoulderPos)
    .addScaledVector(_armDir, ARM_UPPER_LEN * cosAlpha)
    .addScaledVector(_armBend, ARM_UPPER_LEN * sinAlpha);

  _armBY.subVectors(shoulderPos, _armElbow).normalize();
  _armFore.subVectors(targetPos, _armElbow);
  _armBZ.copy(_armFore).addScaledVector(_armBY, -_armFore.dot(_armBY));
  if (_armBZ.lengthSq() < 1e-6) _armBZ.set(0, 0, 1);
  else _armBZ.normalize();
  _armBX.crossVectors(_armBY, _armBZ).normalize();
  _armBZ.crossVectors(_armBX, _armBY).normalize();

  _armMat.makeBasis(_armBX, _armBY, _armBZ);
  outQuat.setFromRotationMatrix(_armMat);
  return elbowX;
}

// Analytical 3D 2-bone leg IK for hip (order 'YZX': Ry * Rz * Rx) + knee (Rx).
// Target ankle position relative to hip socket in pelvis-local space is (dx, -dy, dz).
function solveLegIK3D(dx, dy, dz, hipY = 0) {
  const cY = Math.cos(hipY);
  const sY = Math.sin(hipY);
  // Undo hipY yaw before solving lateral tilt (Rz) and sagittal bend (Rx)
  const localDx = dx * cY - dz * sY;
  const localDz = dx * sY + dz * cY;
  const safeDy = Math.max(0.08, dy);
  const hipZ = THREE.MathUtils.clamp(Math.atan2(localDx, safeDy), -0.68, 0.68);
  const planarDrop = Math.hypot(localDx, safeDy);
  const maxReach = LEG_THIGH_LEN + LEG_SHIN_LEN - 0.008; // 0.802m -> wide athletic running reach without knee-pop
  const minReach = Math.abs(LEG_THIGH_LEN - LEG_SHIN_LEN) + 0.06;
  const d = THREE.MathUtils.clamp(Math.hypot(planarDrop, localDz), minReach, maxReach);
  const cosKnee = THREE.MathUtils.clamp(
    (d * d - LEG_THIGH_LEN * LEG_THIGH_LEN - LEG_SHIN_LEN * LEG_SHIN_LEN) /
      (2 * LEG_THIGH_LEN * LEG_SHIN_LEN),
    -1,
    1
  );
  const kneeX = Math.acos(cosKnee);
  const alpha = Math.atan2(localDz, planarDrop);
  const cosBeta = THREE.MathUtils.clamp(
    (d * d + LEG_THIGH_LEN * LEG_THIGH_LEN - LEG_SHIN_LEN * LEG_SHIN_LEN) /
      (2 * d * LEG_THIGH_LEN),
    -1,
    1
  );
  const beta = Math.acos(cosBeta);
  const hipX = -(alpha + beta);
  return { hipX, hipZ, kneeX };
}

function createContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.06,
    size * 0.5,
    size * 0.5,
    size * 0.48
  );
  grad.addColorStop(0.0, 'rgba(15, 22, 30, 0.42)');
  grad.addColorStop(0.45, 'rgba(15, 22, 30, 0.20)');
  grad.addColorStop(1.0, 'rgba(15, 22, 30, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createSantaCapeTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich royal crimson velvet base with subtle vertical drape shading
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#9e0e1b');
  grad.addColorStop(0.18, '#c81625');
  grad.addColorStop(0.76, '#bf1321');
  grad.addColorStop(0.84, '#a10f1b');
  grad.addColorStop(1.0, '#f5f7fb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical velvet fold luster bands
  for (let x = 0; x < w; x += 2) {
    const u = x / w;
    const wave = Math.sin(u * Math.PI * 10) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(255, 210, 215, ${0.018 + wave * 0.032})`;
    ctx.fillRect(x, 0, 2, h * 0.84);
  }

  // Soft velvet grain
  for (let i = 0; i < 900; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h * 0.84;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(40,0,8,0.05)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Thin snow-white fur piping along left and right cape borders
  const sideFurW = 9;
  const leftGrad = ctx.createLinearGradient(0, 0, sideFurW, 0);
  leftGrad.addColorStop(0.0, '#f7f9fc');
  leftGrad.addColorStop(0.7, '#eef2f7');
  leftGrad.addColorStop(1.0, 'rgba(238,242,247,0.0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, sideFurW, h);

  const rightGrad = ctx.createLinearGradient(w, 0, w - sideFurW, 0);
  rightGrad.addColorStop(0.0, '#f7f9fc');
  rightGrad.addColorStop(0.7, '#eef2f7');
  rightGrad.addColorStop(1.0, 'rgba(238,242,247,0.0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(w - sideFurW, 0, sideFurW, h);

  // Gleaming festive gold ornamental band above the white fur hem
  const goldY = Math.round(h * 0.815);
  const goldH = Math.round(h * 0.042);
  const goldGrad = ctx.createLinearGradient(0, goldY, 0, goldY + goldH);
  goldGrad.addColorStop(0.0, '#b8821c');
  goldGrad.addColorStop(0.45, '#ffe078');
  goldGrad.addColorStop(1.0, '#c68d20');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(sideFurW - 2, goldY, w - (sideFurW - 2) * 2, goldH);

  // Subtle repeating gold diamond motif inside the ribbon
  ctx.fillStyle = '#fff3b8';
  for (let x = 16; x < w - 16; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, goldY + 2);
    ctx.lineTo(x + 4, goldY + goldH * 0.5);
    ctx.lineTo(x, goldY + goldH - 2);
    ctx.lineTo(x - 4, goldY + goldH * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  // Thick plush white fur hem along bottom edge with soft scalloped boundary
  const furTop = Math.round(h * 0.86);
  ctx.fillStyle = '#f5f8fc';
  ctx.fillRect(0, furTop, w, h - furTop);
  for (let x = 0; x <= w; x += 10) {
    ctx.beginPath();
    ctx.arc(x, furTop + 2, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f7f9fd';
    ctx.fill();
  }
  for (let i = 0; i < 420; i++) {
    const fx = Math.random() * w;
    const fy = furTop - 2 + Math.random() * (h - furTop + 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(180, 198, 222, 0.28)' : 'rgba(255, 255, 255, 0.48)';
    ctx.fillRect(fx, fy, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// World-space Verlet cloth simulation for Santa's knee-length fur-trimmed flowing cape.
// Combines heavy lined-velvet dynamics (partial root-motion carry, exponential drag) with
// a strict back-hemisphere clearance shield, vertical anti-flip cap, and continuous 3D
// plush fur hem bolster so the cape billows heroically without ever clipping or flipping.
export class SantaCapeCloth {
  constructor(scene, matFur, options = {}) {
    this.scene = scene;
    this.cols = options.cols ?? 9;
    this.rows = options.rows ?? 13;
    this.count = this.cols * this.rows;
    this.length = options.length ?? 0.88;
    this.topHalfWidth = options.topHalfWidth ?? 0.21;
    this.bottomHalfWidth = options.bottomHalfWidth ?? 0.38;
    this.hasFurHem = options.hasFurHem ?? true;

    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.pinCurr = new Float32Array(this.cols * 3);
    this.pinPrev = new Float32Array(this.cols * 3);

    // Local shoulder pin offsets tucked neatly underneath the white fur shoulder mantle
    this.pinLocal = [];
    for (let c = 0; c < this.cols; c++) {
      const s = (c / (this.cols - 1)) * 2 - 1; // -1 (right) to +1 (left)
      const pleatZ = Math.cos(c * Math.PI * 0.5) * 0.008;
      const x = s * this.topHalfWidth;
      const y = 0.244 - s * s * 0.022;
      const z = -0.156 + s * s * 0.044 + pleatZ;
      this.pinLocal.push(new THREE.Vector3(x, y, z));
    }

    // Precompute exact rest distances from gracefully arched A-line reference cape with subtle pleats
    const refPos = [];
    for (let r = 0; r < this.rows; r++) {
      const v = r / (this.rows - 1);
      const halfW = THREE.MathUtils.lerp(
        this.topHalfWidth,
        this.bottomHalfWidth,
        Math.pow(v, 0.88)
      );
      for (let c = 0; c < this.cols; c++) {
        const s = (c / (this.cols - 1)) * 2 - 1;
        const archLen = this.length * (1.0 - s * s * 0.075);
        const pleat = Math.cos(c * Math.PI * 0.5) * (0.014 + v * 0.018);
        const x = s * halfW;
        const y = -v * archLen;
        const z = -v * 0.09 + s * s * 0.048 * (1 - v * 0.5) + pleat;
        refPos.push(new THREE.Vector3(x, y, z));
      }
    }

    this.constraints = [];
    const addLink = (a, b, stiffness) => {
      const dist = refPos[a].distanceTo(refPos[b]);
      this.constraints.push({ a, b, rest: dist, stiffness });
    };

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        if (r + 1 < this.rows) addLink(i, i + this.cols, 1.0); // Vertical structural
        if (c + 1 < this.cols) addLink(i, i + 1, 0.86); // Horizontal structural
        if (r + 1 < this.rows && c + 1 < this.cols) {
          addLink(i, i + this.cols + 1, 0.48); // Shear diag 1
          addLink(i + 1, i + this.cols, 0.48); // Shear diag 2
        }
        if (r + 2 < this.rows) {
          // Softer vertical bend right below the collar so the top drapes naturally downward instead of sticking out stiffly
          const bendStiff = r === 0 ? 0.16 : r === 1 ? 0.28 : 0.44;
          addLink(i, i + this.cols * 2, bendStiff);
        }
        if (c + 2 < this.cols) addLink(i, i + 2, 0.34); // Heavy velvet horizontal bend
      }
    }

    // Build smooth indexed BufferGeometry
    const geo = new THREE.BufferGeometry();
    const uvs = new Float32Array(this.count * 2);
    for (let r = 0; r < this.rows; r++) {
      const v = 1.0 - r / (this.rows - 1);
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        uvs[idx * 2] = c / (this.cols - 1);
        uvs[idx * 2 + 1] = v;
      }
    }

    const indices = [];
    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        const i0 = r * this.cols + c;
        const i1 = i0 + 1;
        const i2 = i0 + this.cols;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2);
        indices.push(i1, i3, i2);
      }
    }

    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.texture = options.texture ?? createSantaCapeTexture();
    const matConfig = {
      map: this.texture,
      roughness: options.roughness ?? 0.74,
      metalness: options.metalness ?? 0.05,
      emissive: options.emissive ?? 0x280409,
      emissiveIntensity: options.emissiveIntensity ?? 0.36,
      side: THREE.DoubleSide
    };
    if (options.emissiveMap) {
      matConfig.emissiveMap = options.emissiveMap;
    }
    if (options.alphaTest) {
      matConfig.alphaTest = options.alphaTest;
    }
    this.material = new THREE.MeshStandardMaterial(matConfig);

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = options.meshName ?? 'SantaFlowingCape';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);

    // Continuous 3D plush snow-white fur bolster tube seamlessly tracing the bottom hem (Santa only)
    this.hemFurMesh = null;
    if (this.hasFurHem && matFur) {
      this.hemCurvePts = 17;
      this.hemRadSegs = 8;
      const hemVertCount = this.hemCurvePts * this.hemRadSegs;
      this.hemPos = new Float32Array(hemVertCount * 3);
      const hemIndices = [];
      for (let i = 0; i < this.hemCurvePts - 1; i++) {
        for (let j = 0; j < this.hemRadSegs; j++) {
          const jNext = (j + 1) % this.hemRadSegs;
          const a = i * this.hemRadSegs + j;
          const b = a + this.hemRadSegs;
          const c = i * this.hemRadSegs + jNext;
          const d = c + this.hemRadSegs;
          hemIndices.push(a, c, b);
          hemIndices.push(c, d, b);
        }
      }
      const hemGeo = new THREE.BufferGeometry();
      this.hemPosAttr = new THREE.BufferAttribute(this.hemPos, 3);
      this.hemPosAttr.setUsage(THREE.DynamicDrawUsage);
      hemGeo.setAttribute('position', this.hemPosAttr);
      hemGeo.setIndex(hemIndices);
      hemGeo.computeVertexNormals();

      this.hemFurMesh = new THREE.Mesh(hemGeo, matFur);
      this.hemFurMesh.name = 'SantaCapeFurHem';
      this.hemFurMesh.castShadow = true;
      this.hemFurMesh.receiveShadow = true;
      this.hemFurMesh.frustumCulled = false;
      this.scene.add(this.hemFurMesh);

      this._hemSamples = Array.from({ length: this.hemCurvePts }, () => new THREE.Vector3());
      this._hemTang = new THREE.Vector3();
      this._hemN1 = new THREE.Vector3();
      this._hemN2 = new THREE.Vector3();
      this._upRef = new THREE.Vector3(0, 1, 0);
    }

    this.initialized = false;
    this.prevCenter = new THREE.Vector3();
    this.currCenter = new THREE.Vector3();
    this.worldVel = new THREE.Vector3();
    this._moveDelta = new THREE.Vector3();
    this._aeroVel = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();
    this._tmpBack = new THREE.Vector3();
    this._tmpPelvisBack = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._upperBackSpine = new THREE.Vector3();
    this._chestSpine = new THREE.Vector3();
    this._pelvisSpine = new THREE.Vector3();
    this._lowerSpine = new THREE.Vector3();
  }

  _updateWorldPins(chestGroup) {
    for (let c = 0; c < this.cols; c++) {
      this._tmpVec.copy(this.pinLocal[c]).applyMatrix4(chestGroup.matrixWorld);
      this.pinCurr[c * 3] = this._tmpVec.x;
      this.pinCurr[c * 3 + 1] = this._tmpVec.y;
      this.pinCurr[c * 3 + 2] = this._tmpVec.z;
    }
    const mid = Math.floor(this.cols / 2) * 3;
    this.currCenter.set(this.pinCurr[mid], this.pinCurr[mid + 1], this.pinCurr[mid + 2]);
  }

  _resetToRestPose(chestGroup) {
    this._tmpBack.set(0, 0, -1).transformDirection(chestGroup.matrixWorld);
    this._tmpBack.y = 0;
    if (this._tmpBack.lengthSq() < 0.0001) this._tmpBack.set(0, 0, -1);
    else this._tmpBack.normalize();
    this._tmpRight.set(-this._tmpBack.z, 0, this._tmpBack.x);

    for (let c = 0; c < this.cols; c++) {
      this.pinPrev[c * 3] = this.pinCurr[c * 3];
      this.pinPrev[c * 3 + 1] = this.pinCurr[c * 3 + 1];
      this.pinPrev[c * 3 + 2] = this.pinCurr[c * 3 + 2];
    }

    for (let r = 0; r < this.rows; r++) {
      const v = r / (this.rows - 1);
      const halfW = THREE.MathUtils.lerp(
        this.topHalfWidth,
        this.bottomHalfWidth,
        Math.pow(v, 0.88)
      );
      for (let c = 0; c < this.cols; c++) {
        const s = (c / (this.cols - 1)) * 2 - 1;
        const archLen = this.length * (1.0 - s * s * 0.075);
        const pleat = Math.cos(c * Math.PI * 0.5) * (0.014 + v * 0.02);
        const backOff = 0.05 + v * 0.14 + pleat;

        const px =
          this.currCenter.x + this._tmpRight.x * (s * halfW) + this._tmpBack.x * backOff;
        const py = this.pinCurr[c * 3 + 1] - v * archLen;
        const pz =
          this.currCenter.z + this._tmpRight.z * (s * halfW) + this._tmpBack.z * backOff;

        const idx = (r * this.cols + c) * 3;
        this.pos[idx] = px;
        this.pos[idx + 1] = py;
        this.pos[idx + 2] = pz;
        this.prev[idx] = px;
        this.prev[idx + 1] = py;
        this.prev[idx + 2] = pz;
      }
    }
    this.prevCenter.copy(this.currCenter);
    this.initialized = true;
  }

  setVisible(visible) {
    const show = Boolean(visible);
    if (this.mesh.visible === show) return;
    this.mesh.visible = show;
    if (this.hemFurMesh) {
      this.hemFurMesh.visible = show;
    }
    if (show) {
      this.initialized = false;
    }
  }

  _updateHemFurTube() {
    if (!this.hemFurMesh) return;
    const bottomRowOffset = (this.rows - 1) * this.cols;
    const maxCol = this.cols - 1;

    for (let i = 0; i < this.hemCurvePts; i++) {
      const t = (i / (this.hemCurvePts - 1)) * maxCol;
      const c0 = Math.min(maxCol, Math.floor(t));
      const c1 = Math.min(maxCol, c0 + 1);
      const frac = t - c0;
      const i0 = (bottomRowOffset + c0) * 3;
      const i1 = (bottomRowOffset + c1) * 3;
      this._hemSamples[i].set(
        THREE.MathUtils.lerp(this.pos[i0], this.pos[i1], frac),
        THREE.MathUtils.lerp(this.pos[i0 + 1], this.pos[i1 + 1], frac),
        THREE.MathUtils.lerp(this.pos[i0 + 2], this.pos[i1 + 2], frac)
      );
    }

    for (let i = 0; i < this.hemCurvePts; i++) {
      const pCurr = this._hemSamples[i];
      const pPrev = this._hemSamples[Math.max(0, i - 1)];
      const pNext = this._hemSamples[Math.min(this.hemCurvePts - 1, i + 1)];
      this._hemTang.subVectors(pNext, pPrev);
      if (this._hemTang.lengthSq() < 1e-8) this._hemTang.set(1, 0, 0);
      else this._hemTang.normalize();

      this._hemN1.crossVectors(this._hemTang, this._upRef);
      if (this._hemN1.lengthSq() < 1e-4) {
        this._hemN1.set(0, 0, 1);
      } else {
        this._hemN1.normalize();
      }
      this._hemN2.crossVectors(this._hemTang, this._hemN1).normalize();

      const edgeU = i / (this.hemCurvePts - 1);
      const endTaper =
        edgeU < 0.08
          ? 0.52 + (edgeU / 0.08) * 0.48
          : edgeU > 0.92
            ? 0.52 + ((1 - edgeU) / 0.08) * 0.48
            : 1.0;
      const radius = 0.036 * endTaper;

      for (let j = 0; j < this.hemRadSegs; j++) {
        const ang = (j / this.hemRadSegs) * Math.PI * 2;
        const ca = Math.cos(ang) * radius;
        const sa = Math.sin(ang) * radius * 0.92;
        const vIdx = (i * this.hemRadSegs + j) * 3;
        this.hemPos[vIdx] = pCurr.x + this._hemN1.x * ca + this._hemN2.x * sa;
        this.hemPos[vIdx + 1] = pCurr.y + this._hemN1.y * ca + this._hemN2.y * sa;
        this.hemPos[vIdx + 2] = pCurr.z + this._hemN1.z * ca + this._hemN2.z * sa;
      }
    }

    this.hemPosAttr.needsUpdate = true;
    this.hemFurMesh.geometry.computeVertexNormals();
  }

  update(rig, simState, dt) {
    const safeDt = THREE.MathUtils.clamp(dt, 0.001, 0.033);
    this._updateWorldPins(rig.chestGroup);

    const movedDist = this.initialized ? this.currCenter.distanceTo(this.prevCenter) : 999;
    if (!this.initialized || movedDist > 1.45) {
      this._resetToRestPose(rig.chestGroup);
    }

    // Frame shoulder displacement & world velocity (clamped so bursts remain smooth & controllable)
    this._moveDelta.subVectors(this.currCenter, this.prevCenter);
    this.worldVel.copy(this._moveDelta).divideScalar(safeDt);
    const rawSpeed = this.worldVel.length();
    if (rawSpeed > 26.0) {
      this.worldVel.multiplyScalar(26.0 / rawSpeed);
    }

    // Blended torso + pelvis horizontal back direction so clearance plane aligns cleanly with Santa's whole body
    this._tmpBack.set(0, 0, -1).transformDirection(rig.chestGroup.matrixWorld);
    this._tmpBack.y = 0;
    this._tmpPelvisBack.set(0, 0, -1).transformDirection(rig.pelvis.matrixWorld);
    this._tmpPelvisBack.y = 0;
    this._tmpBack.multiplyScalar(0.65).addScaledVector(this._tmpPelvisBack, 0.35);
    if (this._tmpBack.lengthSq() < 0.0001) this._tmpBack.set(0, 0, -1);
    else this._tmpBack.normalize();
    this._tmpRight.set(-this._tmpBack.z, 0, this._tmpBack.x);

    // Spine centerline anchors from upper shoulders -> mid-chest -> pelvis -> lower skirt for organic body-hugging clearance
    this._upperBackSpine.set(0, 0.26, 0.0).applyMatrix4(rig.chestGroup.matrixWorld);
    this._chestSpine.set(0, 0.10, 0.01).applyMatrix4(rig.chestGroup.matrixWorld);
    this._pelvisSpine.set(0, 0.0, 0.01).applyMatrix4(rig.pelvis.matrixWorld);
    this._lowerSpine.set(0, -0.34, 0.0).applyMatrix4(rig.pelvis.matrixWorld);

    const {
      time,
      horizontalSpeed,
      dashBlend,
      airBlend,
      slashW,
      turnRate,
      groundHeight
    } = simState;

    const speedFactor = THREE.MathUtils.clamp(horizontalSpeed / 6.5, 0, 1.45);
    const activeBillow = Math.max(speedFactor * 0.78, dashBlend * 1.15, airBlend * 0.9);

    // Gentle arctic mountain summit breeze tuned for heavy lined velvet
    const windBack = 1.9 + Math.sin(time * 1.1) * 0.55 + Math.cos(time * 0.72) * 0.3;
    const windSide = Math.sin(time * 0.85) * 0.65 + Math.cos(time * 1.55) * 0.32;

    // Partial root-motion carry-over prevents violent dash whiplash while keeping weighty heroic trail
    const excessSpeedBlend = THREE.MathUtils.clamp((rawSpeed - 6.0) / 10.0, 0, 1);
    const followRatio = Math.min(
      0.72,
      0.20 + Math.max(dashBlend * 0.44, excessSpeedBlend * 0.44)
    );

    const substeps = 3;
    const subDt = safeDt / substeps;
    const subDt2 = subDt * subDt;
    const subCarryX = (this._moveDelta.x * followRatio) / substeps;
    const subCarryY = (this._moveDelta.y * followRatio) / substeps;
    const subCarryZ = (this._moveDelta.z * followRatio) / substeps;

    // Framerate-independent heavy velvet damping (settles cleanly after dashes & sudden stops)
    const dragRate = 6.4 + dashBlend * 3.6 + excessSpeedBlend * 2.0;
    const damping = Math.exp(-dragRate * subDt);
    const maxSubStepMove = 9.5 * subDt;
    const maxSubStepMoveSq = maxSubStepMove * maxSubStepMove;
    const floorY = groundHeight > -10 ? groundHeight + 0.075 : -999;
    const shoulderY = this.currCenter.y;

    const bx = this._tmpBack.x;
    const bz = this._tmpBack.z;
    const rx = this._tmpRight.x;
    const rz = this._tmpRight.z;

    // Cap velocity fed into aerodynamic push/lift so dash bursts stream dramatically without flipping
    this._aeroVel.copy(this.worldVel);
    const aeroSpeed = this._aeroVel.length();
    if (aeroSpeed > 11.0) {
      this._aeroVel.multiplyScalar(11.0 / aeroSpeed);
    }

    const fwdDot = Math.max(0, -(this._aeroVel.x * bx + this._aeroVel.z * bz));
    const sideDot = this._aeroVel.x * rx + this._aeroVel.z * rz;
    const trailingPush = windBack + fwdDot * 1.15 + dashBlend * 6.0 + slashW * 2.4;
    const liftBoost = Math.min(fwdDot * 0.24 + dashBlend * 2.4 + airBlend * 2.2, 3.4);
    const lateralStream =
      windSide -
      THREE.MathUtils.clamp(sideDot * 0.48, -3.5, 3.5) -
      THREE.MathUtils.clamp(turnRate * 0.36, -2.2, 2.2);

    for (let step = 0; step < substeps; step++) {
      const alpha = (step + 1) / substeps;

      // 1. Verlet integration for all free cloth vertices
      for (let r = 1; r < this.rows; r++) {
        const v = r / (this.rows - 1);
        // Very gentle aerodynamic push right under the shoulder mantle so top drapes softly down, while lower cape billows heroically
        const aeroW = Math.pow(v, 1.55);
        // Upper rows follow shoulder motion more closely so the top of the cape hugs the upper back instead of ripping straight back
        const rowFollow = THREE.MathUtils.lerp(0.84, followRatio, Math.pow(v, 0.72));
        const rowCarryX = (this._moveDelta.x * rowFollow) / substeps;
        const rowCarryY = (this._moveDelta.y * rowFollow) / substeps;
        const rowCarryZ = (this._moveDelta.z * rowFollow) / substeps;
        // Heavy lined velvet gravity with extra bottom-hem weight for plush fur trim
        const gravityY = -(28.0 + v * 10.5);

        for (let c = 0; c < this.cols; c++) {
          const s = (c / (this.cols - 1)) * 2 - 1;
          const idx = (r * this.cols + c) * 3;
          const x = this.pos[idx] + rowCarryX;
          const y = this.pos[idx + 1] + rowCarryY;
          const z = this.pos[idx + 2] + rowCarryZ;
          const prevX = this.prev[idx] + rowCarryX;
          const prevY = this.prev[idx + 1] + rowCarryY;
          const prevZ = this.prev[idx + 2] + rowCarryZ;

          let vx = (x - prevX) * damping;
          let vy = (y - prevY) * damping;
          let vz = (z - prevZ) * damping;
          const vSq = vx * vx + vy * vy + vz * vz;
          if (vSq > maxSubStepMoveSq) {
            const sc = maxSubStepMove / Math.sqrt(vSq);
            vx *= sc;
            vy *= sc;
            vz *= sc;
          }

          this.prev[idx] = x;
          this.prev[idx + 1] = y;
          this.prev[idx + 2] = z;

          // Lush heavy-velvet traveling wave ripples flowing from shoulders down to the fur hem
          const waveFreq = 4.2 + activeBillow * 3.4;
          const ripple =
            Math.sin(time * waveFreq - r * 0.56 + c * 0.58) * (0.75 + activeBillow * 1.95) +
            Math.cos(time * (waveFreq * 0.68) - r * 0.34 - c * 0.70) * (0.42 + activeBillow * 1.05);

          const edgeFlare = s * (0.45 + activeBillow * 1.15) * v;
          const lateralFlutter =
            Math.sin(time * (3.4 + activeBillow * 2.2) - r * 0.42 + c * 0.80) *
            (0.32 + activeBillow * 0.78);

          const backForce = (trailingPush + ripple) * aeroW;
          const sideForce = (lateralStream + lateralFlutter + edgeFlare) * aeroW;

          const ax = bx * backForce + rx * sideForce;
          const ay = gravityY + liftBoost * aeroW + Math.abs(ripple) * 0.10 * activeBillow * aeroW;
          const az = bz * backForce + rz * sideForce;

          this.pos[idx] = x + vx + ax * subDt2;
          this.pos[idx + 1] = y + vy + ay * subDt2;
          this.pos[idx + 2] = z + vz + az * subDt2;
        }
      }

      // 2. Pin top shoulder row smoothly along substep interpolation
      for (let c = 0; c < this.cols; c++) {
        const idx = c * 3;
        this.pos[idx] = THREE.MathUtils.lerp(this.pinPrev[idx], this.pinCurr[idx], alpha);
        this.pos[idx + 1] = THREE.MathUtils.lerp(
          this.pinPrev[idx + 1],
          this.pinCurr[idx + 1],
          alpha
        );
        this.pos[idx + 2] = THREE.MathUtils.lerp(
          this.pinPrev[idx + 2],
          this.pinCurr[idx + 2],
          alpha
        );
        this.prev[idx] = this.pos[idx];
        this.prev[idx + 1] = this.pos[idx + 1];
        this.prev[idx + 2] = this.pos[idx + 2];
      }

      // 3. Constraint relaxation + strict back-hemisphere shield & vertical anti-flip cap
      const constraintCount = this.constraints.length;
      for (let iter = 0; iter < 6; iter++) {
        for (let k = 0; k < constraintCount; k++) {
          const link = this.constraints[k];
          const a3 = link.a * 3;
          const b3 = link.b * 3;
          const dx = this.pos[b3] - this.pos[a3];
          const dy = this.pos[b3 + 1] - this.pos[a3 + 1];
          const dz = this.pos[b3 + 2] - this.pos[a3 + 2];
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq < 1e-9) continue;
          const dist = Math.sqrt(dSq);
          const diff = ((dist - link.rest) / dist) * link.stiffness;

          const aPinned = link.a < this.cols;
          const bPinned = link.b < this.cols;
          if (aPinned && bPinned) continue;
          if (aPinned) {
            this.pos[b3] -= dx * diff;
            this.pos[b3 + 1] -= dy * diff;
            this.pos[b3 + 2] -= dz * diff;
          } else if (bPinned) {
            this.pos[a3] += dx * diff;
            this.pos[a3 + 1] += dy * diff;
            this.pos[a3 + 2] += dz * diff;
          } else {
            const half = diff * 0.5;
            this.pos[a3] += dx * half;
            this.pos[a3 + 1] += dy * half;
            this.pos[a3 + 2] += dz * half;
            this.pos[b3] -= dx * half;
            this.pos[b3 + 1] -= dy * half;
            this.pos[b3 + 2] -= dz * half;
          }
        }

        // Curved Back-Hemisphere Shield + Shoulder-Drape Anti-Shelf Cap + Lateral Cone Bounds
        // Smoothly continues from the actual pinned collar line so top rows drape downward over the back with ZERO stiff ledge!
        const pinMidBack =
          (this.currCenter.x - this._upperBackSpine.x) * bx +
          (this.currCenter.z - this._upperBackSpine.z) * bz;
        const startMinBack = Math.max(0.115, pinMidBack - 0.005);

        for (let r = 1; r < this.rows; r++) {
          const v = r / (this.rows - 1);
          let sx;
          let sz;
          if (v < 0.28) {
            const tv = v / 0.28;
            sx = THREE.MathUtils.lerp(this._upperBackSpine.x, this._chestSpine.x, tv);
            sz = THREE.MathUtils.lerp(this._upperBackSpine.z, this._chestSpine.z, tv);
          } else if (v < 0.56) {
            const tv = (v - 0.28) / 0.28;
            sx = THREE.MathUtils.lerp(this._chestSpine.x, this._pelvisSpine.x, tv);
            sz = THREE.MathUtils.lerp(this._chestSpine.z, this._pelvisSpine.z, tv);
          } else {
            const tv = (v - 0.56) / 0.44;
            sx = THREE.MathUtils.lerp(this._pelvisSpine.x, this._lowerSpine.x, tv);
            sz = THREE.MathUtils.lerp(this._pelvisSpine.z, this._lowerSpine.z, tv);
          }

          // Smoothly widens from actual upper-shoulder pin offset down to the plush coat hem (~0.24m)
          const waistBulge = THREE.MathUtils.smoothstep(v, 0.12, 0.52);
          const centerMinBack = THREE.MathUtils.lerp(startMinBack, 0.24, waistBulge);
          const maxSide =
            THREE.MathUtils.lerp(this.topHalfWidth, this.bottomHalfWidth, Math.pow(v, 0.88)) +
            v * 0.30;
          // Ensure upper rows (r = 1..3) always curve gracefully downward out of the fur mantle before billowing
          const topDrapeDrop = Math.min(r, 3) * 0.052 + Math.max(0, r - 3) * 0.022;

          for (let c = 0; c < this.cols; c++) {
            const s = (c / (this.cols - 1)) * 2 - 1;
            const pinY = this.pos[c * 3 + 1];
            const maxY = pinY - topDrapeDrop;
            // Account for Santa's rounded back/shoulders so outer cape corners drape naturally instead of jutting backward
            const minBack = centerMinBack * (1.0 - s * s * 0.28 * (1.0 - waistBulge * 0.45));
            const idx = (r * this.cols + c) * 3;
            let px = this.pos[idx];
            let py = this.pos[idx + 1];
            let pz = this.pos[idx + 2];

            const ox = px - sx;
            const oz = pz - sz;
            const backProj = ox * bx + oz * bz;
            const sideProj = ox * rx + oz * rz;
            let clamped = false;

            if (backProj < minBack) {
              const push = minBack - backProj;
              px += bx * push;
              pz += bz * push;
              clamped = true;
            }

            if (sideProj > maxSide) {
              const pull = sideProj - maxSide;
              px -= rx * pull;
              pz -= rz * pull;
              clamped = true;
            } else if (sideProj < -maxSide) {
              const pull = -maxSide - sideProj;
              px += rx * pull;
              pz += rz * pull;
              clamped = true;
            }

            if (py > maxY) {
              py = maxY;
              clamped = true;
            }

            if (py < floorY) {
              py = floorY;
              clamped = true;
            }

            if (clamped) {
              this.pos[idx] = px;
              this.pos[idx + 1] = py;
              this.pos[idx + 2] = pz;
              this.prev[idx] = THREE.MathUtils.lerp(this.prev[idx], px, 0.28);
              this.prev[idx + 1] = THREE.MathUtils.lerp(this.prev[idx + 1], py, 0.28);
              this.prev[idx + 2] = THREE.MathUtils.lerp(this.prev[idx + 2], pz, 0.28);
            }
          }
        }
      }
    }

    // Store current anchors for next frame's substep interpolation
    this.pinPrev.set(this.pinCurr);
    this.prevCenter.copy(this.currCenter);

    // Sync GPU buffers & smooth shading normals
    this.posAttr.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this._updateHemFurTube();
  }
}

export class SantaCharacterModel {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.onFootstep = options.onFootstep ?? null;

    this.root = new THREE.Group();
    this.root.name = 'TacticalSanta';
    this.scene.add(this.root);

    // Animation state accumulators
    this.walkPhase = 0;
    this.lastStepHalf = 0;
    this.turnStepBlend = 0;
    this.turnStepPhase = 0;
    this.lastTurnStepHalf = 0;
    this.wasTurnInPlace = false;
    this.crouchBlend = 0;
    this.guardBlend = 0;
    this.guardBodyBlend = 0;
    this.parryBlend = 0;
    this.hookBlend = 0;
    this.rifleBlend = 0;
    this.staffBlend = 0;
    this.staffCastBlend = 0;
    this.staffShieldBlend = 0;
    this.sprintBlend = 0;
    this.dashBlend = 0;
    this.rollBlend = 0;
    this.wasRolling = false;
    this.timeSinceAttack = 0;
    this.shoulderRestBlend = 0;
    this.airBlend = 0;
    this.grabbedBlend = 0;
    this.thrownBlend = 0;
    this.estusBlend = 0;
    this.estusFlask = null;
    this.carrySwordYawOffset = 0;
    this.carrySwordTiltRight = 0.035;
    this.carrySwordTiltFwd = 0.075;
    this.landCompression = 0;
    this.breathTime = 0;
    this.bankAngle = 0;
    this.headYaw = 0;
    this.headLookSide = 1;
    this.runLeanPitch = 0;
    this.runLeanRoll = 0;
    this.wasGrounded = true;
    this.wasMoving = false;

    // World-space foot-locking & sequential step-to-stance state for zero-slip 2-bone leg IK
    this.feet = [
      {
        side: 1,
        wasPlanted: true,
        plantPos: new THREE.Vector3(),
        liftPos: new THREE.Vector3(),
        worldPos: new THREE.Vector3(),
        isStepping: false,
        stepT: 0,
        stepDur: 0.24,
        stepStart: new THREE.Vector3(),
        stepLift: 0.10,
        pitch: 0,
        initialized: false
      },
      {
        side: -1,
        wasPlanted: true,
        plantPos: new THREE.Vector3(),
        liftPos: new THREE.Vector3(),
        worldPos: new THREE.Vector3(),
        isStepping: false,
        stepT: 0,
        stepDur: 0.24,
        stepStart: new THREE.Vector3(),
        stepLift: 0.10,
        pitch: 0,
        initialized: false
      }
    ];
    this._prevFootRootPos = new THREE.Vector3();
    this._footRootInitialized = false;
    this._invPelvisMat = new THREE.Matrix4();
    this._tmpFootLocal = new THREE.Vector3();
    this._tmpFootTarget = new THREE.Vector3();

    // Dedicated Kendo Fumikomi-ashi lunge step & rear hikitsuke state for Mode 1 attacks
    this.onAttackStomp = options.onAttackStomp ?? null;
    this.lastAttackStepId = 0;
    this.attackStepFootIdx = 0;
    this.attackStepStomped = false;
    this.attackRearLifted = false;
    this.attackRearLanded = false;
    this.attackStepStart = new THREE.Vector3();
    this.attackRearStart = new THREE.Vector3();
    this.attackRearLandTarget = new THREE.Vector3();
    // Continuous combo-chaining pose cache so chained swings flow directly from previous follow-through without returning to stance!
    this._lastEvalAttackId = -1;
    this._lastSlashOutput = null;
    this._comboChainFromPose = null;
    this._comboChainStartWeight = 0;

    // Samurai lunge-dash leg kinematics & footstep mute state
    this.wasDashing = false;
    this.dashPullFootIdx = 0;
    this.dashStartHipX = [0, 0];
    this.dashStartKneeX = [0, 0];
    this.dashStartHipZ = [0, 0];
    this.dashFootstepMuteTimer = 0;

    // Spring-damper state for Santa's bouncy floppy hat tail & pom-pom
    this.hatSpringX = 0;
    this.hatSpringZ = 0;
    this.hatVelX = 0;
    this.hatVelZ = 0;
    this._prevRootPos = new THREE.Vector3();
    this._hatInitialized = false;

    this._tmpGripVec = new THREE.Vector3();
    this._tmpSwordEuler = new THREE.Euler(0, 0, 0, 'XYZ');
    this._rifleBasisX = new THREE.Vector3();
    this._rifleBasisY = new THREE.Vector3();
    this._rifleBasisZ = new THREE.Vector3();
    this._rifleBasisMat = new THREE.Matrix4();
    this._rifleWorldQuat = new THREE.Quaternion();
    this._rifleParentQuat = new THREE.Quaternion();
    this._rifleLocalQuat = new THREE.Quaternion();
    this._baseSwordQuat = new THREE.Quaternion();
    this._rifleGripVec = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);

    // Scratch objects for two-handed upright sword carry, overhead guard/parry & two-handed slash IK
    this._carryRightTarget = new THREE.Vector3();
    this._carryLeftTarget = new THREE.Vector3();
    this._carryRightPole = new THREE.Vector3(-0.72, -0.68, -0.45);
    this._carryLeftPole = new THREE.Vector3(0.74, -0.58, 0.45);
    this._guardRightPole = new THREE.Vector3(-0.68, -0.60, 0.44);
    this._guardLeftPole = new THREE.Vector3(0.68, -0.60, 0.44);
    this._slashRightPole = new THREE.Vector3(-0.92, -0.34, -0.18);
    this._slashLeftPole = new THREE.Vector3(0.92, -0.34, 0.16);
    this._activeRightPole = new THREE.Vector3();
    this._activeLeftPole = new THREE.Vector3();
    this._guardRightTarget = new THREE.Vector3();
    this._guardBladeChest = new THREE.Vector3();
    this._guardGuardChest = new THREE.Vector3();
    this._guardLeftChest = new THREE.Vector3();
    this._guardBasisMat = new THREE.Matrix4();
    this._guardChestQuat = new THREE.Quaternion();
    this._guardWorldQuat = new THREE.Quaternion();
    this._restRightPole = new THREE.Vector3(-0.72, -0.68, 0.14);
    this._restRightTarget = new THREE.Vector3();
    this._restBladeChest = new THREE.Vector3();
    this._restGuardChest = new THREE.Vector3();
    this._restLeftChest = new THREE.Vector3();
    this._restBasisMat = new THREE.Matrix4();
    this._restChestQuat = new THREE.Quaternion();
    this._restWorldQuat = new THREE.Quaternion();
    this._slashRightTarget = new THREE.Vector3();
    this._slashLeftTarget = new THREE.Vector3();
    this._slashBladeChest = new THREE.Vector3();
    this._slashGuardChest = new THREE.Vector3();
    this._slashLeftChest = new THREE.Vector3();
    this._slashBasisMat = new THREE.Matrix4();
    this._slashChestQuat = new THREE.Quaternion();
    this._slashWorldQuat = new THREE.Quaternion();
    this._carryUpWorld = new THREE.Vector3();
    this._carryFwdWorld = new THREE.Vector3();
    this._carryLeftWorld = new THREE.Vector3();
    this._carryUpChest = new THREE.Vector3();
    this._carryBasisMat = new THREE.Matrix4();
    this._carryWorldQuat = new THREE.Quaternion();
    this._carryLocalQuat = new THREE.Quaternion();
    this._chestWorldQuat = new THREE.Quaternion();
    this._invChestWorldQuat = new THREE.Quaternion();
    this._ikRightQuat = new THREE.Quaternion();
    this._ikLeftQuat = new THREE.Quaternion();
    this._baseRightArmQuat = new THREE.Quaternion();
    this._baseLeftArmQuat = new THREE.Quaternion();
    this._tmpArmEuler = new THREE.Euler(0, 0, 0, 'XYZ');
    this._carryGripVec = new THREE.Vector3();

    this._initMaterials();
    this._buildContactShadow();
    this._buildRig();
    this.capeCloth = this._buildCape();
  }

  _initMaterials() {
    // Classic Santa Material Palette (vivid festive crimson, snow-white fur, warm skin, black leather & gleaming gold)
    this.matSantaCrimson = new THREE.MeshStandardMaterial({
      color: 0xcf1826,
      emissive: 0x280408,
      emissiveIntensity: 0.34,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide
    });
    this.matSantaRedDeep = new THREE.MeshStandardMaterial({
      color: 0xaa111e,
      emissive: 0x1e0306,
      emissiveIntensity: 0.3,
      roughness: 0.82,
      metalness: 0.04
    });
    this.matSantaTrim = new THREE.MeshStandardMaterial({
      color: 0xf7f9fc,
      emissive: 0x1e2530,
      emissiveIntensity: 0.28,
      roughness: 0.94,
      metalness: 0.0
    });
    this.matBeard = new THREE.MeshStandardMaterial({
      color: 0xfafbfd,
      emissive: 0x1d232c,
      emissiveIntensity: 0.24,
      roughness: 0.9,
      metalness: 0.0
    });
    this.matDark = new THREE.MeshStandardMaterial({
      color: 0x16181e,
      roughness: 0.46,
      metalness: 0.18
    });
    this.matGold = new THREE.MeshStandardMaterial({
      color: 0xf5c542,
      emissive: 0x422a04,
      emissiveIntensity: 0.36,
      roughness: 0.28,
      metalness: 0.84
    });
    this.matSkin = new THREE.MeshStandardMaterial({
      color: 0xf0be9c,
      emissive: 0x221008,
      emissiveIntensity: 0.16,
      roughness: 0.72,
      metalness: 0.02
    });
    this.matRosy = new THREE.MeshStandardMaterial({
      color: 0xe67e72,
      emissive: 0x2a0b09,
      emissiveIntensity: 0.18,
      roughness: 0.64,
      metalness: 0.02
    });
    this.matEyeDark = new THREE.MeshStandardMaterial({
      color: 0x171a22,
      roughness: 0.18,
      metalness: 0.2
    });
    this.matSolidEye = new THREE.MeshStandardMaterial({
      color: 0x62a4cf,
      emissive: 0x285675,
      emissiveIntensity: 0.68,
      roughness: 0.24,
      metalness: 0.62
    });
  }

  _buildCape() {
    return new SantaCapeCloth(this.scene, this.matSantaTrim);
  }

  setVisible(visible) {
    const show = Boolean(visible);
    if (this.root.visible === show) return;
    this.root.visible = show;
    if (this.contactShadow) {
      this.contactShadow.visible = show;
    }
    this.capeCloth?.setVisible?.(show);
    this.sword?.setVisible?.(show);
    if (this.estusFlask && !show) {
      this.estusFlask.visible = false;
    }
    if (show) {
      this._hatInitialized = false;
      this._footRootInitialized = false;
      this.feet[0].initialized = false;
      this.feet[1].initialized = false;
    }
  }

  _buildContactShadow() {
    const geo = new THREE.PlaneGeometry(1.18, 1.18);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    this.contactShadow = new THREE.Mesh(geo, mat);
    this.contactShadow.renderOrder = 1;
    this.scene.add(this.contactShadow);
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._shadowQuat = new THREE.Quaternion();
  }

  _mesh(geo, mat, castShadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    return m;
  }

  _buildRig() {
    // Pelvis / root motion hub — Classic Santa Coat Skirt + Thick Black Leather Belt & Gold Buckle
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.89, 0);
    this.pelvis.rotation.order = 'YXZ';
    this.root.add(this.pelvis);

    // Fuller crimson lower coat skirt wrapping smoothly around Santa's hips
    const coatSkirt = this._mesh(
      new THREE.CylinderGeometry(0.185, 0.228, 0.23, 14),
      this.matSantaCrimson
    );
    coatSkirt.scale.set(1.06, 1.0, 0.92);
    coatSkirt.position.set(0, -0.025, 0.01);
    this.pelvis.add(coatSkirt);

    // Plush snow-white fur trim around bottom edge of Santa's coat
    const coatHemTrim = this._mesh(
      new THREE.TorusGeometry(0.215, 0.036, 10, 22),
      this.matSantaTrim
    );
    coatHemTrim.rotation.x = Math.PI / 2;
    coatHemTrim.scale.set(1.06, 0.92, 1.0);
    coatHemTrim.position.set(0, -0.135, 0.01);
    this.pelvis.add(coatHemTrim);

    // Lower front white fur placket continuity down the coat skirt
    const skirtPlacket = this._mesh(new THREE.BoxGeometry(0.068, 0.20, 0.042), this.matSantaTrim);
    skirtPlacket.position.set(0, -0.035, 0.188);
    this.pelvis.add(skirtPlacket);

    // Iconic thick black leather Santa belt around the jolly waist
    const beltBand = this._mesh(
      new THREE.CylinderGeometry(0.202, 0.202, 0.088, 16),
      this.matDark
    );
    beltBand.scale.set(1.06, 1.0, 0.94);
    beltBand.position.set(0, 0.072, 0.012);
    this.pelvis.add(beltBand);

    // Large hollow-frame gleaming GOLD Santa belt buckle on the front!
    const buckleGroup = new THREE.Group();
    buckleGroup.position.set(0, 0.072, 0.198);
    const bTop = this._mesh(new THREE.BoxGeometry(0.118, 0.022, 0.028), this.matGold);
    bTop.position.y = 0.042;
    const bBot = this._mesh(new THREE.BoxGeometry(0.118, 0.022, 0.028), this.matGold);
    bBot.position.y = -0.042;
    const bLeft = this._mesh(new THREE.BoxGeometry(0.022, 0.106, 0.028), this.matGold);
    bLeft.position.x = 0.048;
    const bRight = this._mesh(new THREE.BoxGeometry(0.022, 0.106, 0.028), this.matGold);
    bRight.position.x = -0.048;
    const bProng = this._mesh(new THREE.BoxGeometry(0.055, 0.015, 0.022), this.matGold);
    bProng.position.set(-0.016, 0, 0.004);
    const bKeeper = this._mesh(new THREE.BoxGeometry(0.022, 0.098, 0.032), this.matGold);
    bKeeper.position.set(0.082, 0, -0.008);
    buckleGroup.add(bTop, bBot, bLeft, bRight, bProng, bKeeper);
    this.pelvis.add(buckleGroup);

    // Gold belt studs on sides & back so the classic belt gleams even when cape billows up
    for (const [sx, sz, ry] of [
      [0.21, 0.01, Math.PI / 2],
      [-0.21, 0.01, -Math.PI / 2],
      [0, -0.175, 0]
    ]) {
      const stud = this._mesh(new THREE.BoxGeometry(0.024, 0.076, 0.022), this.matGold);
      stud.position.set(sx, 0.072, sz);
      stud.rotation.y = ry;
      this.pelvis.add(stud);
    }

    // Lower Spine / Waist (fuller jolly Santa belly!)
    this.spine = new THREE.Group();
    this.spine.position.set(0, 0.08, 0);
    this.spine.rotation.order = 'YXZ';
    this.pelvis.add(this.spine);

    const abdomen = this._mesh(
      new THREE.CylinderGeometry(0.188, 0.194, 0.23, 14),
      this.matSantaCrimson
    );
    abdomen.scale.set(1.06, 1.0, 0.94);
    abdomen.position.set(0, 0.115, 0.014);
    this.spine.add(abdomen);

    // Jolly rounded Santa belly fullness in front above the belt
    const bellyCurve = this._mesh(new THREE.SphereGeometry(0.178, 14, 12), this.matSantaCrimson);
    bellyCurve.scale.set(1.08, 0.88, 0.92);
    bellyCurve.position.set(0, 0.10, 0.042);
    this.spine.add(bellyCurve);

    const bellyPlacket = this._mesh(new THREE.BoxGeometry(0.068, 0.21, 0.042), this.matSantaTrim);
    bellyPlacket.position.set(0, 0.115, 0.194);
    this.spine.add(bellyPlacket);

    // Upper Torso / Chest (Full Classic Red Santa Coat — NO tactical vest or backpack!)
    this.chestGroup = new THREE.Group();
    this.chestGroup.position.set(0, 0.20, 0);
    this.chestGroup.rotation.order = 'YXZ';
    this.spine.add(this.chestGroup);

    const chest = this._mesh(
      new THREE.CylinderGeometry(0.205, 0.192, 0.29, 14),
      this.matSantaCrimson
    );
    chest.scale.set(1.10, 1.0, 0.84);
    chest.position.set(0, 0.145, 0.008);
    this.chestGroup.add(chest);

    const chestRounding = this._mesh(new THREE.SphereGeometry(0.195, 14, 10), this.matSantaCrimson);
    chestRounding.scale.set(1.12, 0.78, 0.82);
    chestRounding.position.set(0, 0.17, 0.015);
    this.chestGroup.add(chestRounding);

    // Front plush white fur center placket + gleaming gold coat buttons
    const chestPlacket = this._mesh(new THREE.BoxGeometry(0.072, 0.27, 0.045), this.matSantaTrim);
    chestPlacket.position.set(0, 0.14, 0.168);
    this.chestGroup.add(chestPlacket);

    for (const btnY of [0.06, 0.145, 0.225]) {
      const btn = this._mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.018, 10), this.matGold);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0.056, btnY, 0.178);
      this.chestGroup.add(btn);
    }

    // Sculpted cozy snow-white fur shoulder capelet sloping organically around neck & shoulders
    const mantleRing = this._mesh(
      new THREE.TorusGeometry(0.165, 0.052, 10, 22),
      this.matSantaTrim
    );
    mantleRing.rotation.x = Math.PI / 2 + 0.14;
    mantleRing.scale.set(1.18, 0.90, 0.90);
    mantleRing.position.set(0, 0.285, -0.015);
    this.chestGroup.add(mantleRing);

    // Organic rounded fur puffs gently sloping down across back cape attachment
    const mantlePuffCoords = [
      [-0.19, 0.258, -0.075, 0.056],
      [-0.12, 0.278, -0.145, 0.060],
      [-0.045, 0.288, -0.168, 0.062],
      [0.045, 0.288, -0.168, 0.062],
      [0.12, 0.278, -0.145, 0.060],
      [0.19, 0.258, -0.075, 0.056],
      [-0.12, 0.282, 0.088, 0.050],
      [0.12, 0.282, 0.088, 0.050]
    ];
    for (const [mx, my, mz, mr] of mantlePuffCoords) {
      const puff = this._mesh(new THREE.SphereGeometry(mr, 10, 8), this.matSantaTrim);
      puff.scale.set(1.08, 0.76, 0.96);
      puff.position.set(mx, my, mz);
      this.chestGroup.add(puff);
    }

    // Ornate gold cape clasps & connecting chain across front collar
    const claspL = this._mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 10), this.matGold);
    claspL.rotation.x = Math.PI / 2;
    claspL.position.set(0.10, 0.272, 0.148);
    const claspR = this._mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 10), this.matGold);
    claspR.rotation.x = Math.PI / 2;
    claspR.position.set(-0.10, 0.272, 0.148);
    const claspChain = this._mesh(
      new THREE.TorusGeometry(0.095, 0.0085, 6, 14, Math.PI),
      this.matGold
    );
    claspChain.rotation.z = Math.PI;
    claspChain.scale.set(1.02, 0.36, 1.0);
    claspChain.position.set(0, 0.272, 0.152);
    this.chestGroup.add(claspL, claspR, claspChain);

    // High plush white fleece collar
    const collar = this._mesh(
      new THREE.CylinderGeometry(0.118, 0.145, 0.068, 14),
      this.matSantaTrim
    );
    collar.position.set(0, 0.312, 0.0);
    this.chestGroup.add(collar);

    // Head Group: Warm Santa Face + Fluffy White Hair + Lush Beard & Mustache + Subtle Solid Eye + Big Floppy Santa Hat!
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.34, 0.01);
    this.headGroup.rotation.order = 'YXZ';
    this.chestGroup.add(this.headGroup);

    const neck = this._mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.08, 10), this.matSkin);
    neck.position.y = 0.03;
    this.headGroup.add(neck);

    // Warm classic Santa head
    const head = this._mesh(new THREE.SphereGeometry(0.106, 16, 14), this.matSkin);
    head.position.set(0, 0.16, 0.008);
    head.scale.set(0.98, 1.04, 1.03);
    this.headGroup.add(head);

    // Cute warm-toned Santa ears
    const earL = this._mesh(new THREE.SphereGeometry(0.024, 8, 6), this.matSkin);
    earL.scale.set(0.55, 1.1, 0.85);
    earL.position.set(0.102, 0.158, 0.002);
    const earR = this._mesh(new THREE.SphereGeometry(0.024, 8, 6), this.matSkin);
    earR.scale.set(0.55, 1.1, 0.85);
    earR.position.set(-0.102, 0.158, 0.002);
    this.headGroup.add(earL, earR);

    // Rosy Santa nose & warm winter cheeks
    const santaNose = this._mesh(new THREE.SphereGeometry(0.025, 10, 8), this.matRosy);
    santaNose.scale.set(1.06, 0.92, 1.12);
    santaNose.position.set(0, 0.148, 0.114);
    this.headGroup.add(santaNose);

    const cheekL = this._mesh(new THREE.SphereGeometry(0.024, 8, 6), this.matRosy);
    cheekL.scale.set(1.1, 0.72, 0.55);
    cheekL.position.set(0.056, 0.138, 0.092);
    const cheekR = this._mesh(new THREE.SphereGeometry(0.024, 8, 6), this.matRosy);
    cheekR.scale.set(1.1, 0.72, 0.55);
    cheekR.position.set(-0.056, 0.138, 0.092);
    this.headGroup.add(cheekL, cheekR);

    // Right eye (warm expressive Santa eye + white glint)
    const rightEye = this._mesh(new THREE.SphereGeometry(0.015, 8, 8), this.matEyeDark, false);
    rightEye.position.set(-0.038, 0.174, 0.099);
    const rightGlint = this._mesh(new THREE.SphereGeometry(0.005, 6, 6), this.matBeard, false);
    rightGlint.position.set(-0.034, 0.178, 0.111);
    this.headGroup.add(rightEye, rightGlint);

    // Subtle Solid Eye ocular piece gently kept over Santa's left eye (+X)
    const solidEyeFrame = this._mesh(new THREE.BoxGeometry(0.054, 0.030, 0.020), this.matDark);
    solidEyeFrame.position.set(0.040, 0.174, 0.100);
    const solidEyeLens = this._mesh(new THREE.BoxGeometry(0.040, 0.018, 0.024), this.matSolidEye);
    solidEyeLens.position.set(0.040, 0.174, 0.102);
    const solidEyeStrap = this._mesh(new THREE.BoxGeometry(0.068, 0.012, 0.012), this.matDark);
    solidEyeStrap.position.set(0.075, 0.176, 0.072);
    solidEyeStrap.rotation.y = -0.68;
    this.headGroup.add(solidEyeFrame, solidEyeLens, solidEyeStrap);

    // Bushy snowy-white Santa eyebrows!
    const browGeo = new THREE.CapsuleGeometry(0.012, 0.034, 4, 8);
    const browL = this._mesh(browGeo, this.matBeard);
    browL.rotation.z = Math.PI / 2 - 0.12;
    browL.position.set(0.040, 0.200, 0.102);
    const browR = this._mesh(browGeo, this.matBeard);
    browR.rotation.z = Math.PI / 2 + 0.12;
    browR.position.set(-0.040, 0.200, 0.102);
    this.headGroup.add(browL, browR);

    // Iconic lush sweeping white handlebar mustache!
    const stacheGeo = new THREE.CapsuleGeometry(0.022, 0.052, 5, 10);
    const stacheL = this._mesh(stacheGeo, this.matBeard);
    stacheL.position.set(0.046, 0.116, 0.116);
    stacheL.rotation.set(0.18, -0.35, 1.24);
    const stacheR = this._mesh(stacheGeo, this.matBeard);
    stacheR.position.set(-0.046, 0.116, 0.116);
    stacheR.rotation.set(0.18, 0.35, -1.24);
    const stacheCenter = this._mesh(new THREE.SphereGeometry(0.026, 8, 8), this.matBeard);
    stacheCenter.scale.set(1.4, 0.85, 0.9);
    stacheCenter.position.set(0, 0.124, 0.114);
    this.headGroup.add(stacheL, stacheR, stacheCenter);

    // Full multi-layered fluffy Santa beard (cheek sideburns -> full jaw -> chest-draping beard!)
    const beardLayers = [
      // Cheek sideburns (even visible peeking out from rear 3/4 angles!)
      [0.088, 0.128, 0.052, 0.044, 0.9, 1.25, 0.9],
      [-0.088, 0.128, 0.052, 0.044, 0.9, 1.25, 0.9],
      // Main full upper beard cushion
      [0, 0.075, 0.096, 0.082, 1.26, 1.0, 0.82],
      // Sculpted mid-beard volume puffs
      [0.052, 0.042, 0.098, 0.062, 1.0, 1.15, 0.82],
      [-0.052, 0.042, 0.098, 0.062, 1.0, 1.15, 0.82],
      // Full rounded lower chest beard + jolly soft tip
      [0, -0.008, 0.106, 0.074, 1.05, 1.24, 0.78],
      [0, -0.062, 0.102, 0.052, 0.92, 1.18, 0.72]
    ];
    for (const [bx, by, bz, br, sx, sy, sz] of beardLayers) {
      const tuft = this._mesh(new THREE.SphereGeometry(br, 10, 8), this.matBeard);
      tuft.scale.set(sx, sy, sz);
      tuft.position.set(bx, by, bz);
      this.headGroup.add(tuft);
    }

    // Fluffy snow-white Santa hair peeking cleanly from under the back & sides of the hat!
    const hairBackCoords = [
      [0, 0.135, -0.092, 0.048],
      [0.056, 0.138, -0.075, 0.044],
      [-0.056, 0.138, -0.075, 0.044],
      [0.092, 0.155, -0.035, 0.038],
      [-0.092, 0.155, -0.035, 0.038]
    ];
    for (const [hx, hy, hz, hr] of hairBackCoords) {
      const hairTuft = this._mesh(new THREE.SphereGeometry(hr, 8, 6), this.matBeard);
      hairTuft.scale.set(1.12, 0.92, 0.85);
      hairTuft.position.set(hx, hy, hz);
      this.headGroup.add(hairTuft);
    }

    // Iconic Oversized Classic Santa Hat with Plush Fluffy Brim & Spring-Swaying Drooping Pom-Pom Tail!
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.205, 0.002);
    hatGroup.rotation.x = -0.16;
    this.headGroup.add(hatGroup);

    // Thick plush fur hat cuff
    const brimBase = this._mesh(
      new THREE.TorusGeometry(0.112, 0.031, 10, 22),
      this.matSantaTrim
    );
    brimBase.rotation.x = Math.PI / 2;
    hatGroup.add(brimBase);

    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const tuft = this._mesh(new THREE.SphereGeometry(0.033, 8, 6), this.matSantaTrim);
      tuft.position.set(Math.cos(ang) * 0.112, (i % 2) * 0.005, Math.sin(ang) * 0.112);
      tuft.scale.set(1.12, 0.94, 1.12);
      hatGroup.add(tuft);
    }

    // Tall lush crimson crown arching organically backward & slightly to the right for iconic silhouette!
    const hatCrownBase = this._mesh(
      new THREE.CylinderGeometry(0.088, 0.114, 0.135, 14),
      this.matSantaCrimson
    );
    hatCrownBase.position.set(-0.008, 0.072, -0.012);
    hatCrownBase.rotation.set(-0.20, 0, 0.16);
    hatGroup.add(hatCrownBase);

    const hatCrownMid = this._mesh(
      new THREE.CylinderGeometry(0.058, 0.090, 0.155, 14),
      this.matSantaCrimson
    );
    hatCrownMid.position.set(-0.042, 0.158, -0.048);
    hatCrownMid.rotation.set(-0.62, 0, 0.42);
    hatGroup.add(hatCrownMid);

    // Smooth bend joint sphere connecting mid crown into the swinging tail
    const hatBend = this._mesh(new THREE.SphereGeometry(0.058, 12, 10), this.matSantaCrimson);
    hatBend.position.set(-0.078, 0.202, -0.088);
    hatGroup.add(hatBend);

    // Dynamic drooping Santa hat tail + big fluffy white pom-pom (dangles cleanly past right ear/shoulder!)
    this.hoodTail = new THREE.Group();
    this.hoodTail.position.set(-0.080, 0.202, -0.090);
    hatGroup.add(this.hoodTail);

    const tailCone = this._mesh(
      new THREE.ConeGeometry(0.056, 0.30, 12),
      this.matSantaCrimson
    );
    tailCone.rotation.set(-Math.PI * 0.84, 0, 0.38);
    tailCone.position.set(-0.056, -0.118, -0.058);
    this.hoodTail.add(tailCone);

    const pomPomGroup = new THREE.Group();
    pomPomGroup.position.set(-0.112, -0.242, -0.115);
    const pomCore = this._mesh(new THREE.SphereGeometry(0.062, 12, 10), this.matSantaTrim);
    pomPomGroup.add(pomCore);
    for (const [px, py, pz] of [
      [0.026, 0.018, 0.015],
      [-0.025, 0.012, -0.018],
      [0.008, -0.025, 0.022],
      [-0.016, -0.016, -0.022]
    ]) {
      const pFluff = this._mesh(new THREE.SphereGeometry(0.038, 8, 6), this.matSantaTrim);
      pFluff.position.set(px, py, pz);
      pomPomGroup.add(pFluff);
    }
    this.hoodTail.add(pomPomGroup);

    // Build Arms (character faces +Z -> left is +X, right is -X)
    const leftArm = this._buildArm(1);
    this.leftShoulder = leftArm.shoulder;
    this.leftElbow = leftArm.elbow;
    this.leftHand = leftArm.hand;
    this.chestGroup.add(this.leftShoulder);

    const rightArm = this._buildArm(-1);
    this.rightShoulder = rightArm.shoulder;
    this.rightElbow = rightArm.elbow;
    this.rightHand = rightArm.hand;
    this.chestGroup.add(this.rightShoulder);

    // Mount Mode 1 Noel Sword Cane (held from its curved 'U' handguard!)
    this.sword = new CandyCaneSword(this.scene);
    this.sword.group.position.set(-0.01, -0.04, 0.02);
    this.rightHand.add(this.sword.group);

    // Build Legs
    const leftLeg = this._buildLeg(1);
    this.leftHip = leftLeg.hip;
    this.leftKnee = leftLeg.knee;
    this.leftAnkle = leftLeg.ankle;
    this.pelvis.add(this.leftHip);

    const rightLeg = this._buildLeg(-1);
    this.rightHip = rightLeg.hip;
    this.rightKnee = rightLeg.knee;
    this.rightAnkle = rightLeg.ankle;
    this.pelvis.add(this.rightHip);
  }

  _buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.242, 0.23, 0);

    // Full classic crimson coat shoulder & sleeve
    const deltoid = this._mesh(new THREE.SphereGeometry(0.078, 12, 10), this.matSantaCrimson);
    shoulder.add(deltoid);

    const upperArm = this._mesh(
      new THREE.CapsuleGeometry(0.058, 0.19, 5, 10),
      this.matSantaCrimson
    );
    upperArm.position.set(0, -0.14, 0);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    const elbowFold = this._mesh(new THREE.SphereGeometry(0.052, 8, 8), this.matSantaRedDeep);
    elbow.add(elbowFold);

    const forearm = this._mesh(
      new THREE.CapsuleGeometry(0.050, 0.18, 5, 10),
      this.matSantaCrimson
    );
    forearm.position.set(0, -0.13, 0);
    elbow.add(forearm);

    // Plush flared snow-white fur wrist cuff
    const cuffCore = this._mesh(
      new THREE.CylinderGeometry(0.060, 0.068, 0.068, 12),
      this.matSantaTrim
    );
    cuffCore.position.set(0, -0.215, 0);
    elbow.add(cuffCore);

    const cuffRing = this._mesh(
      new THREE.TorusGeometry(0.056, 0.020, 8, 14),
      this.matSantaTrim
    );
    cuffRing.rotation.x = Math.PI / 2;
    cuffRing.position.set(0, -0.235, 0);
    elbow.add(cuffRing);

    const hand = new THREE.Group();
    hand.position.set(0, -0.26, 0);
    elbow.add(hand);

    // Sturdy black leather Santa gloves
    const glove = this._mesh(new THREE.BoxGeometry(0.058, 0.088, 0.072), this.matDark);
    glove.position.set(0, -0.03, 0.01);
    hand.add(glove);

    return { shoulder, elbow, hand };
  }

  _buildLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.108, -0.04, 0);
    hip.rotation.order = 'YZX';

    // Classic crimson Santa trousers (no grey tactical suit or holsters!)
    const thigh = this._mesh(new THREE.CapsuleGeometry(0.078, 0.27, 6, 10), this.matSantaCrimson);
    thigh.position.set(0, -0.20, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    const kneeCloth = this._mesh(new THREE.SphereGeometry(0.066, 10, 8), this.matSantaRedDeep);
    knee.add(kneeCloth);

    // Upper red trouser leg tucked into tall black Santa winter boots
    const upperShin = this._mesh(
      new THREE.CapsuleGeometry(0.060, 0.12, 5, 10),
      this.matSantaCrimson
    );
    upperShin.position.set(0, -0.08, 0);
    knee.add(upperShin);

    // Prominent snow-white fur boot-top cuff (super clear Santa silhouette from behind!)
    const bootFurCuff = this._mesh(
      new THREE.TorusGeometry(0.064, 0.025, 8, 16),
      this.matSantaTrim
    );
    bootFurCuff.rotation.x = Math.PI / 2;
    bootFurCuff.position.set(0, -0.155, 0);
    knee.add(bootFurCuff);

    const bootFurCollar = this._mesh(
      new THREE.CylinderGeometry(0.072, 0.068, 0.056, 12),
      this.matSantaTrim
    );
    bootFurCollar.position.set(0, -0.16, 0);
    knee.add(bootFurCollar);

    // Tall glossy-matte black leather winter boot shaft
    const bootUpperShaft = this._mesh(
      new THREE.CylinderGeometry(0.062, 0.056, 0.23, 10),
      this.matDark
    );
    bootUpperShaft.position.set(0, -0.285, 0);
    knee.add(bootUpperShaft);

    // Subtle gleaming gold side buckle on outer side of each winter boot
    const bootBuckle = this._mesh(new THREE.BoxGeometry(0.016, 0.036, 0.044), this.matGold);
    bootBuckle.position.set(side * 0.062, -0.215, 0.005);
    knee.add(bootBuckle);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.40, 0);
    ankle.rotation.order = 'XZY';
    knee.add(ankle);

    const bootLower = this._mesh(new THREE.CylinderGeometry(0.058, 0.060, 0.09, 10), this.matDark);
    bootLower.position.set(0, -0.01, 0);
    ankle.add(bootLower);

    const bootFoot = this._mesh(new THREE.BoxGeometry(0.102, 0.068, 0.23), this.matDark);
    bootFoot.position.set(0, -0.042, 0.058);
    ankle.add(bootFoot);

    const bootToe = this._mesh(new THREE.SphereGeometry(0.051, 8, 6), this.matDark);
    bootToe.scale.set(0.98, 0.66, 1.05);
    bootToe.position.set(0, -0.042, 0.168);
    ankle.add(bootToe);

    return { hip, knee, ankle };
  }

  _evaluateSlashPose(comboStep, p, { attackId = 0, attackQueued = false, attackChainedFromPrev = false } = {}) {
    // Mode 1: Fluid continuous two-handed 3-hit combo (Hit 1 -> Hit 2 -> Hit 3 Finisher)
    // Chained hits transition smoothly from the previous swing's follow-through directly into the next windup
    // without ever returning the sword back to idle carry stance!
    const isFinisher = comboStep === 3;
    const isChained = Boolean(attackChainedFromPrev && comboStep > 1);
    // Deliberate heavy greatsword anticipation windup -> inertial cleave -> weighty follow-through
    const windEnd = isFinisher ? (isChained ? 0.36 : 0.34) : isChained ? 0.30 : 0.32;
    const strikeEnd = isFinisher ? 0.76 : 0.74;

    // Capture exact live pose when transitioning to a new swing in the combo
    if (attackId !== this._lastEvalAttackId) {
      this._lastEvalAttackId = attackId;
      if (isChained && this._lastSlashOutput) {
        this._comboChainFromPose = { ...this._lastSlashOutput };
        this._comboChainStartWeight = this._lastSlashOutput.weight;
      } else {
        this._comboChainFromPose = null;
        this._comboChainStartWeight = 0;
      }
    }

    // Heavy steel inertia curve: zero initial snap velocity -> gradual heavy build-up -> explosive mid-arc cleave -> cushioned heavy follow-through
    const heavyBladeEase = (u) => {
      const t = THREE.MathUtils.clamp(u, 0, 1);
      if (t < 0.46) {
        return 0.48 * Math.pow(t / 0.46, 2.75);
      }
      return 1.0 - 0.52 * Math.pow((1.0 - t) / 0.54, 2.35);
    };

    let weight = 0;
    let bodySwing = 0;
    let handSwing = 0;
    let bladeSwing = 0;
    let chainWindT = 1.0;

    if (p < windEnd) {
      const wt = THREE.MathUtils.smoothstep(p, 0.0, windEnd * 0.82);
      if (this._comboChainFromPose) {
        // Stay seamlessly in combo pose (weight stays near 1.0) while gliding directly from previous swing end -> next windup!
        weight = THREE.MathUtils.lerp(Math.max(0.75, this._comboChainStartWeight), 1.0, wt);
        chainWindT = wt;
      } else {
        weight = wt;
      }
      bodySwing = 0.0;
      handSwing = 0.0;
      bladeSwing = 0.0;
    } else if (p < strikeEnd) {
      weight = 1.0;
      const u = (p - windEnd) / (strikeEnd - windEnd);
      // Hips & torso rotate FIRST (torque lead), dragging hands and heavy steel blade slightly behind for visceral Claymore weight!
      bodySwing = THREE.MathUtils.smoothstep(u, 0.0, 0.84);
      handSwing = heavyBladeEase(Math.min(1.0, u * 1.06));
      bladeSwing = heavyBladeEase(u);
    } else {
      // If the next combo hit is already queued (on Hit 1 or Hit 2), NEVER return toward idle stance — hold follow-through at weight 1.0!
      if (attackQueued && !isFinisher) {
        weight = 1.0;
      } else {
        weight = 1.0 - THREE.MathUtils.smoothstep(p, strikeEnd + 0.05, 1.0);
      }
      bodySwing = 1.0;
      handSwing = 1.0;
      bladeSwing = 1.0;
    }

    // Quadratic Bezier blend + exact instantaneous tangent derivative (dB/dt) so the cutting edge ALWAYS aligns with the swing direction!
    const qBez = (a, b, c, t) => {
      const u = 1 - t;
      return u * u * a + 2 * u * t * b + t * t * c;
    };
    const qBezDeriv = (a, b, c, t) => 2 * (1 - t) * (b - a) + 2 * t * (c - b);

    let start;
    let mid;
    let end;
    let lungeDrop;
    // Double-edged Claymore: Hit 1 & 3 lead with +Z edge (+dB/dt); Hit 2 return cleave leads with -Z back edge (-dB/dt) for zero-flip continuity!
    const edgeSign = comboStep === 2 ? -1 : 1;

    // Blade directions (bx, by, bz) are defined in CHARACTER-FACING WORLD SPACE (steadyYaw frame: -X=right, +X=left, +Y=up, +Z=forward)
    // so torso twist never distorts the true 3D martial slash plane or cutting-edge angle!
    if (comboStep === 1) {
      // Hit 1: Deep backward-high right windup tension (bz = -0.77) -> explosive forward-sweeping 45° downward cleave to low-left!
      lungeDrop = 0.125;
      start = {
        pelvisX: -0.06,
        pelvisZ: -0.045,
        pelvisPitch: 0.04,
        pelvisRoll: -0.09,
        pelvisY: -0.46,
        spineX: 0.06,
        spineY: -0.90,
        spineZ: -0.15,
        hx: -0.28,
        hy: 0.52,
        hz: 0.14,
        bx: -0.46,
        by: 0.44,
        bz: -0.77
      };
      mid = {
        pelvisY: 0.08,
        spineX: 0.22,
        spineY: 0.20,
        hx: 0.0,
        hy: 0.26,
        hz: 0.64,
        bx: 0.05,
        by: 0.06,
        bz: 0.99
      };
      end = {
        pelvisX: 0.085,
        pelvisZ: 0.12,
        pelvisPitch: 0.18,
        pelvisRoll: 0.15,
        pelvisY: 0.54,
        spineX: 0.36,
        spineY: 1.04,
        spineZ: 0.28,
        hx: 0.19,
        hy: 0.05,
        hz: 0.31,
        bx: 0.78,
        by: -0.52,
        bz: 0.34
      };
    } else if (comboStep === 2) {
      // Hit 2: Low-left to high-right sweeping diagonal return cleave — lifts blade cleanly high above the right shoulder!
      lungeDrop = 0.12;
      start = {
        pelvisX: 0.08,
        pelvisZ: -0.05,
        pelvisPitch: 0.15,
        pelvisRoll: 0.15,
        pelvisY: 0.50,
        spineX: 0.30,
        spineY: 0.96,
        spineZ: 0.26,
        hx: 0.19,
        hy: 0.05,
        hz: 0.31,
        bx: 0.78,
        by: -0.52,
        bz: 0.34
      };
      mid = {
        pelvisY: -0.06,
        spineX: 0.16,
        spineY: -0.10,
        hx: 0.0,
        hy: 0.24,
        hz: 0.64,
        bx: -0.04,
        by: 0.10,
        bz: 0.98
      };
      end = {
        pelvisX: -0.085,
        pelvisZ: 0.12,
        pelvisPitch: -0.04,
        pelvisRoll: -0.14,
        pelvisY: -0.54,
        spineX: -0.08,
        spineY: -1.02,
        spineZ: -0.26,
        hx: -0.21,
        hy: 0.52,
        hz: 0.24,
        bx: -0.64,
        by: 0.72,
        bz: 0.26
      };
    } else {
      // Hit 3 Finisher: Towering overhead-back hoist (bz = -0.71) -> crushing 45° downward diagonal execution cleave to low-left!
      lungeDrop = 0.175;
      start = {
        pelvisX: -0.08,
        pelvisZ: -0.07,
        pelvisPitch: -0.04,
        pelvisRoll: -0.15,
        pelvisY: -0.52,
        spineX: -0.08,
        spineY: -0.94,
        spineZ: -0.24,
        hx: -0.20,
        hy: 0.60,
        hz: 0.14,
        bx: -0.34,
        by: 0.62,
        bz: -0.71
      };
      mid = {
        pelvisY: 0.10,
        spineX: 0.26,
        spineY: 0.22,
        hx: 0.0,
        hy: 0.28,
        hz: 0.66,
        bx: 0.04,
        by: 0.16,
        bz: 0.98
      };
      end = {
        pelvisX: 0.10,
        pelvisZ: 0.16,
        pelvisPitch: 0.26,
        pelvisRoll: 0.20,
        pelvisY: 0.58,
        spineX: 0.54,
        spineY: 1.06,
        spineZ: 0.34,
        hx: 0.16,
        hy: 0.01,
        hz: 0.31,
        bx: 0.66,
        by: -0.64,
        bz: 0.39
      };
    }

    const mixBody = (k) => THREE.MathUtils.lerp(start[k], end[k], bodySwing);
    // Heavy kinetic settle-dip right as the blade finishes accelerating into follow-through
    const impactSettle = p > windEnd ? Math.sin(THREE.MathUtils.clamp((p - windEnd) / (1.0 - windEnd), 0, 1) * Math.PI) : 0;
    const windDip = p < windEnd ? Math.sin((p / Math.max(0.01, windEnd)) * Math.PI) * 0.035 : 0;

    // Exact cutting-edge tangent vector along the upcoming / instantaneous slash trajectory
    const rawGx = qBezDeriv(start.bx, mid.bx, end.bx, bladeSwing) * edgeSign;
    const rawGy = qBezDeriv(start.by, mid.by, end.by, bladeSwing) * edgeSign;
    const rawGz = qBezDeriv(start.bz, mid.bz, end.bz, bladeSwing) * edgeSign;
    const gLen = Math.hypot(rawGx, rawGy, rawGz) || 1;

    let out = {
      weight,
      swing: bladeSwing,
      isFinisher,
      lungeDrop: (lungeDrop * (0.28 + 0.72 * bodySwing) * impactSettle + windDip) * weight,
      isEmittingTrail: p >= windEnd + 0.06 && p <= strikeEnd + 0.02,
      pelvisX: mixBody('pelvisX'),
      pelvisZ: mixBody('pelvisZ'),
      pelvisPitch: mixBody('pelvisPitch'),
      pelvisRoll: mixBody('pelvisRoll'),
      pelvisY: mixBody('pelvisY'),
      spineX: mixBody('spineX'),
      spineY: mixBody('spineY'),
      spineZ: mixBody('spineZ'),
      hx: qBez(start.hx, mid.hx, end.hx, handSwing),
      hy: qBez(start.hy, mid.hy, end.hy, handSwing),
      hz: qBez(start.hz, mid.hz, end.hz, handSwing),
      bx: qBez(start.bx, mid.bx, end.bx, bladeSwing),
      by: qBez(start.by, mid.by, end.by, bladeSwing),
      bz: qBez(start.bz, mid.bz, end.bz, bladeSwing),
      gx: rawGx / gLen,
      gy: rawGy / gLen,
      gz: rawGz / gLen
    };

    // During chained windup (p < windEnd), smoothly sweep directly from previous hit's follow-through into next hit's start!
    if (this._comboChainFromPose && chainWindT < 0.999) {
      const prev = this._comboChainFromPose;
      const t = chainWindT;
      out = {
        ...out,
        pelvisX: THREE.MathUtils.lerp(prev.pelvisX ?? 0, out.pelvisX, t),
        pelvisZ: THREE.MathUtils.lerp(prev.pelvisZ ?? 0, out.pelvisZ, t),
        pelvisPitch: THREE.MathUtils.lerp(prev.pelvisPitch ?? 0, out.pelvisPitch, t),
        pelvisRoll: THREE.MathUtils.lerp(prev.pelvisRoll ?? 0, out.pelvisRoll, t),
        pelvisY: THREE.MathUtils.lerp(prev.pelvisY, out.pelvisY, t),
        spineX: THREE.MathUtils.lerp(prev.spineX, out.spineX, t),
        spineY: THREE.MathUtils.lerp(prev.spineY, out.spineY, t),
        spineZ: THREE.MathUtils.lerp(prev.spineZ ?? 0, out.spineZ, t),
        hx: THREE.MathUtils.lerp(prev.hx, out.hx, t),
        hy: THREE.MathUtils.lerp(prev.hy, out.hy, t),
        hz: THREE.MathUtils.lerp(prev.hz, out.hz, t),
        bx: THREE.MathUtils.lerp(prev.bx, out.bx, t),
        by: THREE.MathUtils.lerp(prev.by, out.by, t),
        bz: THREE.MathUtils.lerp(prev.bz, out.bz, t),
        gx: THREE.MathUtils.lerp(prev.gx, out.gx, t),
        gy: THREE.MathUtils.lerp(prev.gy, out.gy, t),
        gz: THREE.MathUtils.lerp(prev.gz, out.gz, t)
      };
    }

    this._lastSlashOutput = out;
    return out;
  }

  syncRootTransform(position, lowerYaw = null) {
    this.root.position.copy(position);
    if (lowerYaw !== null && Number.isFinite(lowerYaw)) {
      this.root.rotation.y = lowerYaw;
    }
    this.root.updateMatrixWorld(true);
  }

  snapParryPose() {
    // Gentle parry lift cue without teleport-snapping the torso or shoulders
    this.parryBlend = Math.max(this.parryBlend, 0.22);
  }

  update(state, hookState, dt, camera, rawDt = dt) {
    const {
      position,
      groundHeight,
      groundNormal,
      yaw,
      lowerYaw: stateLowerYaw,
      waistYaw: stateWaistYaw,
      isFreeRunning = false,
      runLeanLocalRight = 0,
      runLeanLocalZ = 0,
      turnInPlaceActive,
      turnInPlaceDir,
      turnInPlaceRate,
      horizontalSpeed,
      isGrounded,
      isCrouching,
      isSprinting,
      isDashing,
      dashProgress = 0,
      isRolling = false,
      rollProgress = 0,
      isGrabbedByBoss = false,
      isBossThrown = false,
      isGuarding,
      isParrying,
      isStaffChanneling,
      isShieldActive,
      weaponMode,
      rifleRecoil,
      isAttacking,
      attackId,
      attackComboStep,
      attackQueued = false,
      attackChainedFromPrev = false,
      attackProgress,
      aimPitch,
      turnRate,
      localMoveX,
      localMoveZ,
      respawnAnimRatio = 0,
      bonfireRestRatio = 0
    } = state;

    const lowerYaw = stateLowerYaw ?? yaw;
    const waistYaw = stateWaistYaw ?? 0;

    const hookCharge = hookState?.chargeRatio ?? 0;
    const hookThrowTimer = hookState?.throwAnimTimer ?? 0;
    const hookBiteTimer = hookState?.biteAnimTimer ?? 0;

    const isHookActive = Boolean(hookState?.isActive);
    const isHookPosing = isHookActive || hookThrowTimer > 0;
    const isHookMode = isHookPosing;
    const isRifleMode = weaponMode === 2 && !isHookPosing;
    const isStaffMode = weaponMode === 3 && !isHookPosing;
    const recoil = rifleRecoil ?? 0;

    // Position & lower-body facing (upper body twists onto aimYaw via spine + chestGroup)
    this.root.position.copy(position);
    this.root.rotation.y = lowerYaw;

    // Ground-hugging contact shadow aligned to slope normal (hidden over abyss cliff!)
    if (groundHeight < -10) {
      this.contactShadow.visible = false;
    } else {
      this.contactShadow.visible = true;
      const heightAboveGround = Math.max(0, position.y - groundHeight);
      this.contactShadow.position.set(position.x, groundHeight + 0.025, position.z);
      this._shadowQuat.setFromUnitVectors(this._upVec, groundNormal);
      this.contactShadow.quaternion.copy(this._shadowQuat);
      const shadowScale = THREE.MathUtils.clamp(1.0 + heightAboveGround * 0.22, 1.0, 1.85);
      this.contactShadow.scale.set(shadowScale, 1, shadowScale);
      this.contactShadow.material.opacity = THREE.MathUtils.clamp(
        0.88 - heightAboveGround * 0.32,
        0.12,
        0.88
      );
    }

    if (isDashing || isRolling) {
      this.dashFootstepMuteTimer = 0.14;
    } else if (this.dashFootstepMuteTimer > 0) {
      this.dashFootstepMuteTimer = Math.max(0, this.dashFootstepMuteTimer - dt);
    }
    const canPlayFootstep = !isDashing && this.dashFootstepMuteTimer <= 0;

    if (isGrounded && !this.wasGrounded) {
      this.landCompression = 0.14;
      if (this.onFootstep && canPlayFootstep) {
        this.onFootstep(1.15, isCrouching, true);
      }
    }
    this.wasGrounded = isGrounded;
    this.landCompression = damp(this.landCompression, 0, 12, dt);

    // Souls Site-of-Grace kneeling -> rising blend during milky respawn & Bonfire rest!
    const graceKneel = Math.max(
      THREE.MathUtils.smoothstep(respawnAnimRatio, 0.08, 0.85),
      Math.sin(bonfireRestRatio * Math.PI) * 0.92
    );

    // Smooth weighty stance blends: arms/sword raise crisply (lambda 15/10), torso/hips turn smoothly (lambda 8.5/7.0)
    this.crouchBlend = damp(this.crouchBlend, Math.max(isCrouching ? 1 : 0, graceKneel), 10, dt);
    const wantsGuard = isGuarding && !isAttacking && !isHookMode && !isRifleMode && !isStaffMode;
    const wantsParry = isParrying && !isRifleMode && !isHookActive && !isStaffMode;
    this.guardBlend = damp(
      this.guardBlend,
      wantsGuard ? 1 : 0,
      wantsGuard ? 15 : 10,
      rawDt
    );
    this.guardBodyBlend = damp(
      this.guardBodyBlend,
      wantsGuard ? 1 : 0,
      wantsGuard ? 8.5 : 7.0,
      rawDt
    );
    this.parryBlend = damp(
      this.parryBlend,
      wantsParry ? 1 : 0,
      wantsParry ? 20 : 12,
      rawDt
    );
    this.hookBlend = damp(this.hookBlend, isHookMode ? 1 : 0, 15, dt);
    this.rifleBlend = damp(this.rifleBlend, isRifleMode ? 1 : 0, 14, dt);
    this.staffBlend = damp(this.staffBlend, isStaffMode ? 1 : 0, 14, dt);
    this.staffCastBlend = damp(this.staffCastBlend, isStaffMode && isStaffChanneling ? 1 : 0, 16, dt);
    this.staffShieldBlend = damp(this.staffShieldBlend, isStaffMode && isShieldActive ? 1 : 0, 16, dt);
    this.sprintBlend = damp(this.sprintBlend, isSprinting ? 1 : 0, 9, dt);
    this.dashBlend = damp(this.dashBlend, isDashing ? 1 : 0, 20, dt);
    this.rollBlend = damp(this.rollBlend, isRolling ? 1 : 0, isRolling ? 28 : 16, dt);
    this.airBlend = damp(this.airBlend, isGrounded ? 0 : 1, 10, dt);

    // 4-second non-attack shoulder-rest timer: after 4s without attacking, rest heavy greatsword on right shoulder!
    if (isAttacking) {
      this.timeSinceAttack = 0;
    } else {
      this.timeSinceAttack += dt;
    }
    const wantsShoulderRest =
      this.timeSinceAttack >= 4.0 &&
      !isAttacking &&
      !isGuarding &&
      !isParrying &&
      !isRolling &&
      !isDashing &&
      !isHookMode &&
      !isRifleMode &&
      !isStaffMode &&
      !state.isDrinkingEstus &&
      !isGrabbedByBoss &&
      !isBossThrown;
    this.shoulderRestBlend = damp(
      this.shoulderRestBlend,
      wantsShoulderRest ? 1 : 0,
      wantsShoulderRest ? 4.2 : 14.0,
      dt
    );
    this.grabbedBlend = damp(this.grabbedBlend, isGrabbedByBoss ? 1 : 0, 22, dt);
    this.thrownBlend = damp(this.thrownBlend, isBossThrown ? 1 : 0, 18, dt);
    this.estusBlend = damp(this.estusBlend, state.isDrinkingEstus ? 1 : 0, 16, dt);
    if (this.estusFlask) {
      this.estusFlask.visible = this.estusBlend > 0.08 && this.root.visible;
    }
    this.breathTime += dt;

    // Exact ground-distance gait phase (1:1 coupled with actual world displacement so feet never slide!)
    if (!this._footRootInitialized) {
      this._prevFootRootPos.copy(position);
      this._footRootInitialized = true;
    }
    const frameDx = position.x - this._prevFootRootPos.x;
    const frameDz = position.z - this._prevFootRootPos.z;
    const frameDist = Math.hypot(frameDx, frameDz);
    const didTeleport = frameDist > 1.25;
    this._prevFootRootPos.copy(position);

    const effectiveSpeed = !didTeleport && dt > 0.0001 ? frameDist / dt : horizontalSpeed;
    const strafeFactor = THREE.MathUtils.clamp(
      Math.abs(localMoveX) - Math.abs(localMoveZ) * 0.5,
      0,
      1
    );
    const runRatio =
      THREE.MathUtils.smoothstep(effectiveSpeed, 1.8, 5.6) *
      (1 - this.crouchBlend * 0.85) *
      (1 - strafeFactor * 0.45);
    // Longer heroic running stride (~3.0-3.2 steps/sec at full run) with true aerial flight phase & 0-slip stance
    const stanceDuty = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.46, 0.23, runRatio),
      0.45,
      this.crouchBlend
    );
    const baseStroke = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.72, 0.86, runRatio),
      0.66,
      this.crouchBlend
    );
    const contactStroke = THREE.MathUtils.lerp(baseStroke, 0.52, strafeFactor);
    const fullCycleDist = Math.max(1.1, contactStroke / stanceDuty);

    const activeMove =
      isGrounded && !isDashing && !isRolling ? THREE.MathUtils.clamp(effectiveSpeed / 1.35, 0, 1) : 0;
    const moveBlend = THREE.MathUtils.smoothstep(activeMove, 0.0, 0.35);

    const travelDirX = frameDist > 0.0005 ? frameDx / frameDist : Math.sin(lowerYaw);
    const travelDirZ = frameDist > 0.0005 ? frameDz / frameDist : Math.cos(lowerYaw);

    // Align initial gait phase when starting from standstill so the leg CLOSEST to the travel direction swings FIRST
    // while the opposite foot stays firmly planted on the ground!
    if (moveBlend > 0.18 && !this.wasMoving && this.feet[0].initialized && this.feet[1].initialized) {
      const lAhead =
        (this.feet[0].worldPos.x - position.x) * travelDirX +
        (this.feet[0].worldPos.z - position.z) * travelDirZ;
      const rAhead =
        (this.feet[1].worldPos.x - position.x) * travelDirX +
        (this.feet[1].worldPos.z - position.z) * travelDirZ;
      const leadIsLeft = lAhead >= rAhead;
      // Put the leading leg right at the start of swing (u >= stanceDuty) and the trailing leg at start of stance (u ~ 0.005)
      const leadSwingPhase = Math.max(stanceDuty + 0.005, 0.502);
      const startCycleNorm = leadIsLeft ? leadSwingPhase : leadSwingPhase - 0.5;
      this.walkPhase = startCycleNorm * Math.PI * 2;
      this.feet[0].wasPlanted = true;
      this.feet[1].wasPlanted = true;
      this.feet[0].isStepping = false;
      this.feet[1].isStepping = false;
      this.feet[0].plantPos.copy(this.feet[0].worldPos);
      this.feet[0].liftPos.copy(this.feet[0].worldPos);
      this.feet[1].plantPos.copy(this.feet[1].worldPos);
      this.feet[1].liftPos.copy(this.feet[1].worldPos);
    }
    this.wasMoving = moveBlend > 0.18;

    if (isGrounded && !isDashing && !didTeleport && frameDist > 0.0002) {
      this.walkPhase += (frameDist / fullCycleDist) * Math.PI * 2;
    } else if (!isGrounded) {
      this.walkPhase += dt * 1.4;
    }

    const cycle = this.walkPhase;
    const sinC = Math.sin(cycle);
    const cosC = Math.cos(cycle);

    // Turn-in-place blend (actual footstep audio & foot lifts are driven by sequential step-to-stance IK below)
    const turningIdle = Boolean(turnInPlaceActive) && isGrounded && activeMove < 0.2;
    if (turningIdle && !this.wasTurnInPlace) {
      this.turnStepPhase = (turnInPlaceDir ?? 1) >= 0 ? 0.18 : Math.PI + 0.18;
    }
    this.wasTurnInPlace = turningIdle;
    this.turnStepBlend = damp(this.turnStepBlend, turningIdle ? 1 : 0, turningIdle ? 16 : 12, dt);

    if (turningIdle) {
      const stepRate = Math.max(Math.abs(turnInPlaceRate ?? 0) * 3.1, 5.2);
      this.turnStepPhase += stepRate * dt;
    }

    // Evaluate active 3-hit Mode 1 two-handed slash pose BEFORE pelvis so hips & drop commit to the strike!
    const slash = isAttacking
      ? this._evaluateSlashPose(attackComboStep, attackProgress, {
          attackId,
          attackQueued,
          attackChainedFromPrev
        })
      : null;
    if (!isAttacking) {
      this._comboChainFromPose = null;
    }
    const slashW = slash ? slash.weight : 0;

    // Athletic pelvis height: tall upright knees in stationary stances (minimal knee bend even at wider stance width!)
    const stanceDropH = THREE.MathUtils.lerp(0.766, 0.505, this.crouchBlend);
    const runDropH = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.708, 0.658, runRatio),
      0.505,
      this.crouchBlend
    );
    const slopeSin = Math.hypot(groundNormal.x, groundNormal.z);
    const slopePelvisDrop = Math.min(0.06, slopeSin * 0.36) * (1 - this.crouchBlend * 0.6);
    const attackLungeDrop = slash ? slash.lungeDrop * (1 - this.crouchBlend * 0.6) : 0;

    // Kendo Fumikomi body hop-arc during forward drive (0.18..impactP) -> heavy knee-compression right on the stomp!
    let fumikomiHopY = 0;
    let fumikomiStompDip = 0;
    if (isAttacking && isGrounded && !isDashing && !isRolling) {
      const isFinAtk = attackComboStep === 3;
      const leapStartP = isFinAtk ? 0.20 : 0.18;
      const impactP = isFinAtk ? 0.56 : 0.52;
      if (attackProgress >= leapStartP && attackProgress < impactP) {
        const hopU = (attackProgress - leapStartP) / (impactP - leapStartP);
        // Quick explosive spring up, slamming cleanly downward into the stomp at hopU = 1.0!
        fumikomiHopY = Math.sin(Math.pow(hopU, 0.82) * Math.PI) * (isFinAtk ? 0.15 : 0.105) * (1 - this.crouchBlend * 0.5);
      } else if (attackProgress >= impactP) {
        const after = attackProgress - impactP;
        fumikomiStompDip = Math.exp(-after * 11.0) * (isFinAtk ? 0.10 : 0.068) * (1 - this.crouchBlend * 0.5);
      }
    }

    const dashPelvisDrop =
      (isDashing
        ? Math.sin(Math.min(1, dashProgress * 1.35) * Math.PI * 0.65) * 0.105
        : this.dashBlend * 0.08) *
      (1 - this.crouchBlend * 0.5);
    const rp = isRolling ? THREE.MathUtils.clamp(rollProgress, 0, 1) : 0;
    const rollTuck = isRolling ? Math.sin(rp * Math.PI) : 0;
    // Diagonal left-shoulder Ukemi roll: pelvis drops just enough for shoulder blade to skim stones while keeping head off floor
    const rollPelvisDrop = rollTuck * 0.34;
    const baseDropH =
      THREE.MathUtils.lerp(stanceDropH, runDropH, moveBlend) -
      0.064 * this.guardBodyBlend * (1 - this.crouchBlend * 0.6) -
      slopePelvisDrop -
      attackLungeDrop -
      fumikomiStompDip +
      fumikomiHopY -
      dashPelvisDrop -
      rollPelvisDrop;
    const basePelvisY = LEG_HIP_DROP + baseDropH + LEG_BOOT_SOLE;

    // Running flight bounce: absorbs impact at mid-stance (u = duty/2), springs up during aerial flight between steps!
    const gaitU = ((cycle / (Math.PI * 2)) % 1 + 1) % 1;
    const walkBob =
      -Math.cos((gaitU - stanceDuty * 0.5) * Math.PI * 4) *
      THREE.MathUtils.lerp(0.020, 0.046, runRatio) *
      activeMove *
      (1.0 - this.guardBlend * 0.45) *
      (1.0 - slashW * 0.85) *
      (1.0 - this.dashBlend) *
      (1.0 - this.rollBlend);
    // Gait-synchronized lateral center-of-mass weight shift:
    // +1.0 at exact LEFT foot mid-stance (+X left), -1.0 at exact RIGHT foot mid-stance (-X right)!
    const stanceWeightSide = Math.cos((gaitU - stanceDuty * 0.5) * Math.PI * 2);
    const gaitWeightMask =
      activeMove *
      (1.0 - strafeFactor * 0.45) *
      (1.0 - this.guardBlend * 0.35) *
      (1.0 - slashW * 0.85) *
      (1.0 - this.dashBlend) *
      (1.0 - this.rollBlend);
    const walkShiftX = stanceWeightSide * THREE.MathUtils.lerp(0.036, 0.052, runRatio) * gaitWeightMask;
    const walkHipRollZ = stanceWeightSide * THREE.MathUtils.lerp(0.032, 0.048, runRatio) * gaitWeightMask;

    const slashPelvisX = slash ? (slash.pelvisX ?? 0) * slashW : 0;
    const slashPelvisZ = slash ? (slash.pelvisZ ?? 0) * slashW : 0;
    const slashPelvisPitch = slash ? (slash.pelvisPitch ?? 0) * slashW : 0;
    const slashPelvisRoll = slash ? (slash.pelvisRoll ?? 0) * slashW : 0;
    const slashSpineZ = slash ? (slash.spineZ ?? 0) * slashW : 0;

    const idleBreath = Math.sin(this.breathTime * 2.1) * 0.008 * (1 - activeMove) * (1 - this.rollBlend);
    const turnBob = -Math.abs(Math.sin(this.turnStepPhase)) * 0.018 * this.turnStepBlend;
    this.pelvis.position.y = basePelvisY + walkBob + idleBreath + turnBob - this.landCompression;
    this.pelvis.position.x =
      walkShiftX + slashPelvisX * (1 - this.rollBlend) + Math.cos(this.turnStepPhase) * 0.022 * this.turnStepBlend;
    this.pelvis.position.z = slashPelvisZ * (1 - this.rollBlend);

    const targetBank =
      THREE.MathUtils.clamp(-turnRate * 0.045, -0.14, 0.14) * activeMove * (1 - this.guardBlend);
    this.bankAngle = damp(this.bankAngle, targetBank, 9, dt);
    const struggleWiggle = Math.sin(this.breathTime * 17.5) * 0.14 * this.grabbedBlend;
    const pelvisRunLean =
      (isFreeRunning && isGrounded ? 0.115 * runRatio * (1 - this.crouchBlend * 0.6) : 0) *
      activeMove *
      (1 - this.grabbedBlend) *
      (1 - this.thrownBlend);
    // True diagonal parkour / Dark Souls Left-Shoulder Ukemi roll (left shoulder -> back -> right hip; head never hits ground!)
    const rollSpinT = THREE.MathUtils.smoothstep(rp, 0.05, 0.88);
    const rollPitch = isRolling ? rollSpinT * Math.PI * 2 : 0;
    const rollDiagYaw = -0.60 * rollTuck; // Turn left shoulder (+X) forward diagonally into the roll line
    const rollShoulderBank = -0.50 * rollTuck; // Tilt onto left shoulder while keeping right sword-shoulder high!
    this.pelvis.rotation.x =
      (pelvisRunLean +
        slashPelvisPitch +
        0.14 * this.dashBlend * (1 - this.grabbedBlend) * (1 - this.thrownBlend) -
        0.16 * this.grabbedBlend -
        0.62 * this.thrownBlend) *
        (1 - this.rollBlend) +
      rollPitch;
    this.pelvis.rotation.z =
      (this.bankAngle + walkHipRollZ + slashPelvisRoll + struggleWiggle) * (1 - this.rollBlend) + rollShoulderBank;
    // Contra-lateral pelvis rotation + subtle stance alignment (slight right blade in normal stance, front-left diagonal in guard!)
    const pelvisYawWalk = -cosC * 0.065 * activeMove * (1 - this.guardBlend * 0.7) * (1 - slashW);
    const pelvisYawTurn = Math.sin(this.turnStepPhase) * 0.055 * this.turnStepBlend * (1 - slashW);
    const pelvisYawSlash = slash ? slash.pelvisY * slashW : 0;
    const dashPullSide = this.dashPullFootIdx === 0 ? 1 : -1;
    const pelvisYawDash = dashPullSide * 0.18 * this.dashBlend * (1 - slashW);
    const pelvisStanceW = (1 - moveBlend * 0.75) * (1 - this.airBlend) * (1 - this.dashBlend) * (1 - slashW);
    const pelvisYawStance =
      THREE.MathUtils.lerp(-0.10 * (1 - this.staffBlend) * (1 - this.rifleBlend), 0.26, this.guardBodyBlend) *
      pelvisStanceW;
    const pelvisYawTotal =
      (pelvisYawWalk + pelvisYawTurn + pelvisYawSlash + pelvisYawDash + pelvisYawStance) * (1 - this.rollBlend) +
      rollDiagYaw;
    this.pelvis.rotation.y = pelvisYawTotal;

    // Bite chomp lean when eating a hooked reindeer piece
    const biteLean = Math.sin(Math.min(1, hookBiteTimer * 4.5) * Math.PI) * 0.24;

    // Upper body posture + strong directional lean into movement vector & aim tracking
    const aimFocus = Math.max(this.guardBlend, this.rifleBlend, this.hookBlend, this.staffCastBlend);
    const crouchLean = 0.34 * this.crouchBlend;
    const stanceForwardLean = 0.065 * (1 - this.crouchBlend) * (1 - activeMove);
    const sprintLean = 0.24 * this.sprintBlend * activeMove * (1 - this.rifleBlend * 0.5);
    const dashLean = 0.42 * this.dashBlend;
    const freeRunLeanW = isFreeRunning && isGrounded ? 1 - this.crouchBlend * 0.45 : 0;
    const runPitchAmp = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(0.14, 0.22, runRatio),
      THREE.MathUtils.lerp(0.24, 0.38, runRatio),
      freeRunLeanW
    );
    const targetRunLeanPitch =
      THREE.MathUtils.clamp(runLeanLocalZ, -0.45, 1.25) *
      runPitchAmp *
      activeMove *
      (1 - this.sprintBlend) *
      (1 - this.rifleBlend * 0.45);
    const runRollAmp = THREE.MathUtils.lerp(0.15, 0.30, freeRunLeanW);
    const targetRunLeanRoll =
      THREE.MathUtils.clamp(runLeanLocalRight, -1.1, 1.1) *
      runRollAmp *
      activeMove *
      (1 - slashW);

    this.runLeanPitch = damp(this.runLeanPitch, targetRunLeanPitch, 9.5, dt);
    this.runLeanRoll = damp(this.runLeanRoll, targetRunLeanRoll, 9.5, dt);

    const aimYaw = state.aimYaw ?? yaw;
    const maxTorsoTwist = 1.187; // ~68 deg
    const clampedWaistYaw = THREE.MathUtils.clamp(waistYaw, -maxTorsoTwist, maxTorsoTwist);
    const torsoAimAlign = Math.max(0, Math.cos(normalizeAngle(aimYaw - (lowerYaw + clampedWaistYaw))));
    const aimSpinePitch = -aimPitch * THREE.MathUtils.lerp(0.16, 0.34, aimFocus) * torsoAimAlign;
    const hookSpineY = (isHookActive ? -0.18 - hookCharge * 0.38 : 0) + (hookThrowTimer > 0 ? 0.42 : 0);

    const baseSpineX =
      crouchLean +
      stanceForwardLean +
      sprintLean +
      dashLean +
      this.runLeanPitch +
      aimSpinePitch +
      0.08 * this.guardBlend -
      0.12 * this.staffShieldBlend +
      0.08 * this.staffCastBlend -
      recoil * 0.16 * this.rifleBlend +
      biteLean +
      Math.sin(this.breathTime * 2.1) * 0.012;

    // Orthodox bladed two-handed poise (-30° right in combat carry, relaxing to -18° when resting sword on shoulder, +32° front-left in Guard!)
    const mode1StanceW = (1 - Math.max(this.guardBodyBlend, this.rifleBlend, this.hookBlend, this.staffCastBlend)) * (1 - this.staffBlend) * (1 - slashW);
    const combatBladedAngle = THREE.MathUtils.lerp(-0.52, -0.31, this.shoulderRestBlend);
    const bladedAngle = THREE.MathUtils.lerp(-0.16, combatBladedAngle, mode1StanceW);
    const freeBladedYaw =
      bladedAngle * (1 - Math.max(this.guardBodyBlend, this.rifleBlend, this.hookBlend, this.staffCastBlend)) * (1 - this.sprintBlend * 0.75) * (1 - activeMove * (isFreeRunning ? 0.45 : 0));
    const poseSpineBaseY =
      freeBladedYaw +
      cosC * 0.07 * activeMove * (1 - aimFocus * 0.85) +
      this.guardBodyBlend * 0.56 +
      this.rifleBlend * -0.26 +
      this.staffCastBlend * -0.18 +
      hookSpineY * this.hookBlend;

    const totalSpineX =
      (slash ? THREE.MathUtils.lerp(baseSpineX, crouchLean * 0.65 + slash.spineX, slashW) : baseSpineX) *
        (1 - this.rollBlend) +
      rollTuck * 0.92;
    const poseSpineY =
      (slash ? THREE.MathUtils.lerp(poseSpineBaseY, slash.spineY, slashW) : poseSpineBaseY) *
      (1 - this.rollBlend);

    // During attacks, let pelvisYawSlash ADD to spine+chest twist instead of being canceled out!
    const torsoAimYaw = clampedWaistYaw - (pelvisYawTotal - pelvisYawSlash);

    this.spine.rotation.x = totalSpineX * 0.45;
    this.spine.rotation.y = (torsoAimYaw * 0.42 + poseSpineY * 0.35) * (1 - this.rollBlend) - 0.18 * rollTuck;
    this.spine.rotation.z =
      (this.runLeanRoll * 0.45 + slashSpineZ * 0.45 - walkHipRollZ * 0.38) * (1 - this.rollBlend) - 0.16 * rollTuck;

    this.chestGroup.rotation.x = totalSpineX * 0.55;
    this.chestGroup.rotation.y = (torsoAimYaw * 0.58 + poseSpineY * 0.65) * (1 - this.rollBlend) - 0.24 * rollTuck;
    this.chestGroup.rotation.z =
      (this.runLeanRoll * 0.55 + slashSpineZ * 0.55 - walkHipRollZ * 0.42) * (1 - this.rollBlend) - 0.20 * rollTuck;

    // Head tracks aimed direction as far as neck mobility allows (±75° max) with rear-seam hysteresis
    const chestWorldYaw =
      lowerYaw +
      pelvisYawTotal +
      this.spine.rotation.y +
      this.chestGroup.rotation.y -
      poseSpineY * 0.45 * slashW;
    const rawNeckDelta = normalizeAngle(aimYaw - chestWorldYaw);

    if (Math.abs(rawNeckDelta) < NECK_REAR_HYSTERESIS) {
      if (Math.abs(rawNeckDelta) > 0.12) {
        this.headLookSide = Math.sign(rawNeckDelta);
      }
    }

    let targetNeckYaw =
      Math.abs(rawNeckDelta) >= NECK_REAR_HYSTERESIS
        ? this.headLookSide * MAX_NECK_YAW
        : THREE.MathUtils.clamp(rawNeckDelta, -MAX_NECK_YAW, MAX_NECK_YAW);

    const ragdollHeadW = Math.max(this.grabbedBlend, this.thrownBlend, this.rollBlend);
    targetNeckYaw *= 1 - ragdollHeadW;

    this.headYaw = damp(this.headYaw, targetNeckYaw, 16, dt);
    this.headYaw = THREE.MathUtils.clamp(this.headYaw, -MAX_NECK_YAW, MAX_NECK_YAW);
    // During diagonal left-shoulder roll, turn & tuck head toward the right armpit so helmet NEVER touches the floor!
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headYaw, -0.68 * rollTuck, this.rollBlend);

    // Head stabilization across pelvis + torso pitch & lateral lean (relaxed during heavy swings so head commits to effort!)
    const stabScale = 1.0 - slashW * 0.48;
    const torsoLeanX = pelvisRunLean + crouchLean + stanceForwardLean + sprintLean + this.runLeanPitch;
    const torsoLeanZ = this.runLeanRoll + slashSpineZ * 0.55;
    const cosH = Math.cos(this.headYaw);
    const sinH = Math.sin(this.headYaw);
    const headStabX = -(torsoLeanX * cosH - torsoLeanZ * sinH) * 0.78 * stabScale;
    const headStabZ = -(torsoLeanX * sinH + torsoLeanZ * cosH) * 0.74 * stabScale;

    // Head tracks crosshair horizontally only (no vertical aimPitch tracking; cancel spine aimPitch as well)
    const aimSpineCancel = aimSpinePitch * (1 - slashW);
    const baseHeadX = THREE.MathUtils.clamp(
      headStabX - aimSpineCancel * cosH + biteLean * 0.8,
      -0.95,
      0.82
    );
    this.headGroup.rotation.x = THREE.MathUtils.lerp(baseHeadX, 0.54 * rollTuck, this.rollBlend);
    this.headGroup.rotation.z = THREE.MathUtils.lerp(
      THREE.MathUtils.clamp((headStabZ - aimSpineCancel * sinH) * (1 - ragdollHeadW), -0.38, 0.38),
      -0.38 * rollTuck,
      this.rollBlend
    );

    // Spring-damper physics for Santa's floppy pom-pom hat tail (bounces with steps, turns, jumps & dashes!)
    const hatDt = THREE.MathUtils.clamp(dt, 0.001, 0.033);
    if (!this._hatInitialized) {
      this._prevRootPos.copy(position);
      this._hatInitialized = true;
    }
    const vertVel = (position.y - this._prevRootPos.y) / hatDt;
    this._prevRootPos.copy(position);

    const hatTargetX =
      activeMove * (0.28 + this.sprintBlend * 0.34) +
      this.dashBlend * 0.52 +
      THREE.MathUtils.clamp(-vertVel * 0.05, -0.32, 0.42) +
      Math.sin(this.breathTime * 3.8 + cycle) * (0.04 + activeMove * 0.14);
    const hatTargetZ =
      -this.bankAngle * 1.6 -
      THREE.MathUtils.clamp(turnRate * 0.055, -0.35, 0.35) -
      poseSpineY * 0.22 +
      Math.cos(this.breathTime * 2.9) * (0.03 + activeMove * 0.08);

    const kSpring = 46.0;
    const kDamp = 8.4;
    this.hatVelX += ((hatTargetX - this.hatSpringX) * kSpring - this.hatVelX * kDamp) * hatDt;
    this.hatVelZ += ((hatTargetZ - this.hatSpringZ) * kSpring - this.hatVelZ * kDamp) * hatDt;
    this.hatSpringX = THREE.MathUtils.clamp(this.hatSpringX + this.hatVelX * hatDt, -0.45, 0.92);
    this.hatSpringZ = THREE.MathUtils.clamp(this.hatSpringZ + this.hatVelZ * hatDt, -0.62, 0.62);

    if (this.hoodTail) {
      this.hoodTail.rotation.x = this.hatSpringX;
      this.hoodTail.rotation.z = this.hatSpringZ;
    }

    // =========================================================================
    // WORLD-SPACE FOOT-LOCKED 3D 2-BONE LEG IK (ZERO FOOT-SLIDING!)
    // =========================================================================
    this.root.updateMatrixWorld(true);
    this._invPelvisMat.copy(this.pelvis.matrixWorld).invert();

    const lowerFwdX = Math.sin(lowerYaw);
    const lowerFwdZ = Math.cos(lowerYaw);
    const lowerLeftX = Math.cos(lowerYaw);
    const lowerLeftZ = -Math.sin(lowerYaw);

    const sampleFootGroundY = (wx, wz) => {
      if (groundHeight < -10) return position.y;
      const ny = Math.max(0.45, groundNormal.y);
      const dySlope =
        -((wx - position.x) * groundNormal.x + (wz - position.z) * groundNormal.z) / ny;
      return groundHeight + THREE.MathUtils.clamp(dySlope, -0.35, 0.35);
    };

    // Samurai dash start/exit detection: choose the front, closer-to-ground foot to pull Santa forward
    // while whipping the rear leg explosively forward into a bent-knee samurai lunge pose!
    if (isDashing && !this.wasDashing) {
      const f0 = this.feet[0];
      const f1 = this.feet[1];
      if (f0.initialized && f1.initialized) {
        const g0 = sampleFootGroundY(f0.worldPos.x, f0.worldPos.z) + LEG_BOOT_SOLE;
        const g1 = sampleFootGroundY(f1.worldPos.x, f1.worldPos.z) + LEG_BOOT_SOLE;
        const h0 = Math.max(0, f0.worldPos.y - g0);
        const h1 = Math.max(0, f1.worldPos.y - g1);
        const fwd0 = (f0.worldPos.x - position.x) * lowerFwdX + (f0.worldPos.z - position.z) * lowerFwdZ;
        const fwd1 = (f1.worldPos.x - position.x) * lowerFwdX + (f1.worldPos.z - position.z) * lowerFwdZ;
        this.dashPullFootIdx = fwd0 - h0 * 1.8 >= fwd1 - h1 * 1.8 ? 0 : 1;
      } else {
        this.dashPullFootIdx = 0;
      }
      this.dashStartHipX[0] = this.leftHip.rotation.x;
      this.dashStartHipX[1] = this.rightHip.rotation.x;
      this.dashStartKneeX[0] = this.leftKnee.rotation.x;
      this.dashStartKneeX[1] = this.rightKnee.rotation.x;
      this.dashStartHipZ[0] = this.leftHip.rotation.z;
      this.dashStartHipZ[1] = this.rightHip.rotation.z;
    } else if (!isDashing && this.wasDashing) {
      // Seamless handoff out of samurai dash: sync both feet to their actual world ankle positions (no teleport snap!)
      this.root.updateMatrixWorld(true);
      this.leftAnkle.getWorldPosition(this.feet[0].worldPos);
      this.rightAnkle.getWorldPosition(this.feet[1].worldPos);
      const swingIdx = 1 - this.dashPullFootIdx;
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i];
        const gy = sampleFootGroundY(f.worldPos.x, f.worldPos.z) + LEG_BOOT_SOLE;
        f.plantPos.set(f.worldPos.x, gy, f.worldPos.z);
        f.liftPos.copy(f.worldPos);
        f.isStepping = false;
        f.stepT = 0;
        // Front whipped leg lands first, trailing leg stays ready to swing forward!
        f.wasPlanted = i !== swingIdx;
      }
      // Align walkPhase so if player continues running, the forward whipped leg smoothly catches the ground
      this.walkPhase = (swingIdx === 0 ? 0.02 : 0.52) * Math.PI * 2;
      this.wasMoving = moveBlend > 0.18;
    }
    this.wasDashing = isDashing;

    // Seamless handoff out of dodge roll: sync feet cleanly to grounded positions on roll exit (zero pop!)
    if (!isRolling && this.wasRolling) {
      this.root.updateMatrixWorld(true);
      this.leftAnkle.getWorldPosition(this.feet[0].worldPos);
      this.rightAnkle.getWorldPosition(this.feet[1].worldPos);
      for (let i = 0; i < 2; i++) {
        const f = this.feet[i];
        const gy = sampleFootGroundY(f.worldPos.x, f.worldPos.z) + LEG_BOOT_SOLE;
        f.plantPos.set(f.worldPos.x, gy, f.worldPos.z);
        f.liftPos.copy(f.plantPos);
        f.worldPos.copy(f.plantPos);
        f.isStepping = false;
        f.stepT = 0;
        f.wasPlanted = true;
      }
      if (this.onFootstep) {
        this.onFootstep(0.75, false, true);
      }
    }
    this.wasRolling = isRolling;

    // Normal stance: wider tall stance — left foot forward (+0.21), right foot planted (-0.105).
    // Guard stance: ONLY the left foot steps cleanly further back behind the right foot (-0.38); right foot stays 100% stationary!
    const normalLeftZ = THREE.MathUtils.lerp(0.21, 0.225, this.crouchBlend);
    const normalRightZ = THREE.MathUtils.lerp(-0.105, -0.12, this.crouchBlend);
    const guardLeftZ = -0.38;
    const stanceLeftZ = THREE.MathUtils.lerp(normalLeftZ, guardLeftZ, this.guardBodyBlend);
    const stanceRightZ = normalRightZ;
    const stanceAttitude = (1 - moveBlend * 0.78) * (1 - this.airBlend) * (1 - this.dashBlend);

    const resetFeetToGround = !isGrounded || didTeleport;
    const legJoints = [
      {
        foot: this.feet[0],
        otherFoot: this.feet[1],
        hip: this.leftHip,
        knee: this.leftKnee,
        ankle: this.leftAnkle,
        phaseOffset: 0.0,
        idleZ: stanceLeftZ,
        hipY: THREE.MathUtils.lerp(0.06, 0.26, this.guardBodyBlend) * stanceAttitude,
        airHipX: -0.45,
        airKneeX: 0.82
      },
      {
        foot: this.feet[1],
        otherFoot: this.feet[0],
        hip: this.rightHip,
        knee: this.rightKnee,
        ankle: this.rightAnkle,
        phaseOffset: 0.5,
        idleZ: stanceRightZ,
        hipY: THREE.MathUtils.lerp(-0.22, -0.06, this.guardBodyBlend) * stanceAttitude,
        airHipX: -0.18,
        airKneeX: 0.52
      }
    ];

    // Keep wide grounded stance (0.232m) ONLY when stationary; snap cleanly to natural hip-width track (0.112m) while walking/running!
    const stationaryWidthW =
      (1 - THREE.MathUtils.smoothstep(activeMove, 0.04, 0.32)) *
      (1 - this.airBlend) *
      (1 - this.dashBlend);
    const stanceWidth = THREE.MathUtils.lerp(0.112, 0.232, stationaryWidthW);
    for (const leg of legJoints) {
      const side = leg.foot.side;
      leg.hipWorldX = position.x + lowerLeftX * (side * stanceWidth);
      leg.hipWorldZ = position.z + lowerLeftZ * (side * stanceWidth);
      leg.idleWorldX = leg.hipWorldX + lowerFwdX * leg.idleZ;
      leg.idleWorldZ = leg.hipWorldZ + lowerFwdZ * leg.idleZ;
      leg.idleWorldY = sampleFootGroundY(leg.idleWorldX, leg.idleWorldZ) + LEG_BOOT_SOLE;
      leg.stanceErr = Math.hypot(
        leg.foot.worldPos.x - leg.idleWorldX,
        leg.foot.worldPos.z - leg.idleWorldZ
      );
    }

    // Dedicated bold forward lunge step when attacking on the ground!
    const useAttackLungeFootwork = Boolean(isAttacking) && isGrounded && !isDashing && !didTeleport;
    if (useAttackLungeFootwork) {
      if (attackId !== this.lastAttackStepId) {
        this.lastAttackStepId = attackId;
        this.attackStepFootIdx = attackComboStep === 2 ? 1 : 0;
        this.attackStepStomped = false;
        this.attackRearLifted = false;
        this.attackRearLanded = false;
        const leadFoot = this.feet[this.attackStepFootIdx];
        const rearFoot = this.feet[1 - this.attackStepFootIdx];
        if (leadFoot.initialized) {
          this.attackStepStart.copy(leadFoot.worldPos);
          leadFoot.isStepping = false;
        }
        if (rearFoot.initialized) {
          rearFoot.plantPos.set(
            rearFoot.worldPos.x,
            sampleFootGroundY(rearFoot.worldPos.x, rearFoot.worldPos.z) + LEG_BOOT_SOLE,
            rearFoot.worldPos.z
          );
          this.attackRearStart.copy(rearFoot.plantPos);
          rearFoot.isStepping = false;
          rearFoot.wasPlanted = true;
        }
      }
    } else {
      this.lastAttackStepId = 0;
      this.attackStepStomped = false;
      this.attackRearLifted = false;
      this.attackRearLanded = false;
    }

    // If stopping / idle and a running swing foot is still in the air, land ONLY one foot at a time
    // (if both were mid-flight, plant the lower/closer-to-ground foot first so Santa never floats or gathers both feet at once)
    if (!resetFeetToGround && !isDashing && !useAttackLungeFootwork && moveBlend <= 0.18) {
      const airLegs = legJoints.filter((leg) => leg.foot.initialized && !leg.foot.wasPlanted && !leg.foot.isStepping);
      if (airLegs.length === 2) {
        const y0 = airLegs[0].foot.worldPos.y - airLegs[0].idleWorldY;
        const y1 = airLegs[1].foot.worldPos.y - airLegs[1].idleWorldY;
        const lowerLeg = y0 <= y1 ? airLegs[0] : airLegs[1];
        const higherLeg = y0 <= y1 ? airLegs[1] : airLegs[0];
        // Plant the lower foot cleanly where it is right now; the higher foot steps sequentially into stance first
        lowerLeg.foot.plantPos.set(
          lowerLeg.foot.worldPos.x,
          sampleFootGroundY(lowerLeg.foot.worldPos.x, lowerLeg.foot.worldPos.z) + LEG_BOOT_SOLE,
          lowerLeg.foot.worldPos.z
        );
        lowerLeg.foot.worldPos.copy(lowerLeg.foot.plantPos);
        lowerLeg.foot.liftPos.copy(lowerLeg.foot.plantPos);
        lowerLeg.foot.wasPlanted = true;
        lowerLeg.stanceErr = Math.hypot(
          lowerLeg.foot.plantPos.x - lowerLeg.idleWorldX,
          lowerLeg.foot.plantPos.z - lowerLeg.idleWorldZ
        );

        higherLeg.foot.isStepping = true;
        higherLeg.foot.stepStart.copy(higherLeg.foot.worldPos);
        higherLeg.foot.stepT = 0;
        higherLeg.foot.stepDur = THREE.MathUtils.clamp(0.18 + higherLeg.stanceErr * 0.18, 0.18, 0.28);
        higherLeg.foot.stepLift = THREE.MathUtils.clamp(0.05 + higherLeg.stanceErr * 0.14, 0.05, 0.12);
        higherLeg.foot.wasPlanted = true;
      } else if (airLegs.length === 1) {
        const leg = airLegs[0];
        leg.foot.isStepping = true;
        leg.foot.stepStart.copy(leg.foot.worldPos);
        leg.foot.stepT = 0;
        leg.foot.stepDur = THREE.MathUtils.clamp(0.18 + leg.stanceErr * 0.18, 0.18, 0.28);
        leg.foot.stepLift = THREE.MathUtils.clamp(0.05 + leg.stanceErr * 0.14, 0.05, 0.12);
        leg.foot.wasPlanted = true;
      }
    }

    for (const leg of legJoints) {
      const {
        foot,
        otherFoot,
        hip,
        knee,
        ankle,
        phaseOffset,
        hipY,
        airHipX,
        airKneeX,
        hipWorldX,
        hipWorldZ,
        idleWorldX,
        idleWorldY,
        idleWorldZ,
        stanceErr
      } = leg;
      const side = foot.side;

      if (!foot.initialized || resetFeetToGround) {
        foot.worldPos.set(idleWorldX, idleWorldY, idleWorldZ);
        foot.plantPos.copy(foot.worldPos);
        foot.liftPos.copy(foot.worldPos);
        foot.isStepping = false;
        foot.stepT = 0;
        foot.pitch = 0;
        foot.wasPlanted = true;
        foot.initialized = true;
      } else if (isDashing || isRolling) {
        // Dash & Roll drive leg joints directly below; suppress stop-stepping & footstep SFX during dodge
        foot.isStepping = false;
        foot.stepT = 0;
      } else if (useAttackLungeFootwork) {
        // ZERO-SLIP Kendo Fumikomi-ashi (踏み込み足) footwork:
        // - Coil (0..stepStartP): both boots 100% world-locked to their stones!
        // - Push-off (stepStartP..rearLiftP): rear boot 100% world-locked pushing off; lead boot lifts high forward!
        // - Airborne Hop (rearLiftP..stepEndP): rear boot lifts cleanly off the stone into the air (ZERO ground drag!)
        // - Stomp (stepEndP): lead boot SLAMS flat & locks 100% world-stationary; rear boot finishes a clean lifted step behind & locks!
        const isLeadFoot = (side > 0 ? 0 : 1) === this.attackStepFootIdx;
        const isFin = attackComboStep === 3;
        const stepStartP = isFin ? 0.18 : 0.16;
        const rearLiftP = isFin ? 0.34 : 0.32;
        const stepEndP = isFin ? 0.56 : 0.52;
        const rearLandP = stepEndP + 0.14;
        foot.isStepping = false;

        if (isLeadFoot) {
          const leadReach = (isFin ? 0.42 : 0.36) * (1 - this.crouchBlend * 0.25);
          const targetX = hipWorldX + lowerFwdX * leadReach;
          const targetZ = hipWorldZ + lowerFwdZ * leadReach;
          const targetY = sampleFootGroundY(targetX, targetZ) + LEG_BOOT_SOLE;

          if (attackProgress < stepStartP) {
            // 100% world-locked rooted anticipation (zero sliding!)
            const gY = sampleFootGroundY(this.attackStepStart.x, this.attackStepStart.z) + LEG_BOOT_SOLE;
            foot.worldPos.set(this.attackStepStart.x, gY, this.attackStepStart.z);
            foot.plantPos.copy(foot.worldPos);
            foot.pitch = 0;
            foot.wasPlanted = true;
          } else if (attackProgress < stepEndP) {
            const s = THREE.MathUtils.clamp((attackProgress - stepStartP) / (stepEndP - stepStartP), 0, 1);
            const hEase = THREE.MathUtils.smoothstep(s, 0, 1);
            const wx = THREE.MathUtils.lerp(this.attackStepStart.x, targetX, hEase);
            const wz = THREE.MathUtils.lerp(this.attackStepStart.z, targetZ, hEase);
            const groundHere = sampleFootGroundY(wx, wz) + LEG_BOOT_SOLE;
            const liftH = (isFin ? 0.28 : 0.22) * (1 - this.crouchBlend * 0.3);
            const wy = groundHere + Math.sin(Math.pow(s, 0.72) * Math.PI) * liftH;
            foot.worldPos.set(wx, wy, wz);
            foot.pitch = -Math.sin(s * Math.PI) * 0.16 * (1 - s * 0.65);
            foot.wasPlanted = false;
          } else {
            if (!this.attackStepStomped) {
              this.attackStepStomped = true;
              foot.plantPos.set(targetX, targetY, targetZ);
              if (this.onFootstep && canPlayFootstep) {
                this.onFootstep(isFin ? 1.0 : 0.94, isCrouching, true);
              }
              this.onAttackStomp?.(foot.plantPos.clone(), isFin);
            }
            // Once stomped, keep lead boot 100% LOCKED at exact world plantPos (zero post-stomp skating!)
            foot.plantPos.y = sampleFootGroundY(foot.plantPos.x, foot.plantPos.z) + LEG_BOOT_SOLE;
            foot.worldPos.copy(foot.plantPos);
            foot.liftPos.copy(foot.plantPos);
            foot.pitch = damp(foot.pitch, 0, 24, dt);
            foot.wasPlanted = true;
          }
        } else {
          // Rear foot: 100% world-locked until push-off -> lifts cleanly into the air during hop -> lands cleanly behind lead foot!
          if (attackProgress < rearLiftP) {
            const gY = sampleFootGroundY(this.attackRearStart.x, this.attackRearStart.z) + LEG_BOOT_SOLE;
            foot.plantPos.set(this.attackRearStart.x, gY, this.attackRearStart.z);
            foot.worldPos.copy(foot.plantPos);
            foot.liftPos.copy(foot.plantPos);
            const pushT = THREE.MathUtils.clamp((attackProgress - stepStartP) / Math.max(0.01, rearLiftP - stepStartP), 0, 1);
            foot.pitch = damp(foot.pitch, pushT * 0.32, 18, dt);
            foot.wasPlanted = true;
          } else if (attackProgress < rearLandP) {
            if (!this.attackRearLifted) {
              this.attackRearLifted = true;
              this.attackRearStart.copy(foot.worldPos);
            }
            // Clean airborne lift-and-step arc following the hopping body (NEVER drags along the floor!)
            const airU = THREE.MathUtils.clamp((attackProgress - rearLiftP) / (rearLandP - rearLiftP), 0, 1);
            const hEase = airU * airU * (3 - 2 * airU);
            const braceX = hipWorldX - lowerFwdX * 0.22;
            const braceZ = hipWorldZ - lowerFwdZ * 0.22;
            const wx = THREE.MathUtils.lerp(this.attackRearStart.x, braceX, hEase);
            const wz = THREE.MathUtils.lerp(this.attackRearStart.z, braceZ, hEase);
            const gY = sampleFootGroundY(wx, wz) + LEG_BOOT_SOLE;
            const airLift = Math.sin(airU * Math.PI) * (isFin ? 0.16 : 0.12);
            foot.worldPos.set(wx, gY + airLift, wz);
            foot.plantPos.set(wx, gY, wz);
            foot.liftPos.copy(foot.worldPos);
            foot.pitch = damp(foot.pitch, Math.sin(airU * Math.PI) * 0.36, 18, dt);
            foot.wasPlanted = false;
          } else {
            if (!this.attackRearLanded) {
              this.attackRearLanded = true;
              const gY = sampleFootGroundY(foot.worldPos.x, foot.worldPos.z) + LEG_BOOT_SOLE;
              foot.plantPos.set(foot.worldPos.x, gY, foot.worldPos.z);
            }
            // Once rear foot lands after hikitsuke, lock it 100% world-stationary (zero slip!)
            foot.plantPos.y = sampleFootGroundY(foot.plantPos.x, foot.plantPos.z) + LEG_BOOT_SOLE;
            foot.worldPos.copy(foot.plantPos);
            foot.liftPos.copy(foot.plantPos);
            foot.pitch = damp(foot.pitch, 0, 22, dt);
            foot.wasPlanted = true;
          }
        }
      } else if (moveBlend > 0.18) {
        foot.isStepping = false;
        const u = (((cycle / (Math.PI * 2)) + phaseOffset) % 1 + 1) % 1;
        const inStance = u < stanceDuty;

        // Predict next landing spot ahead of the hip along actual world travel direction
        // On lateral strafes, add subtle sagittal stagger so boots never clip while staying 100% ground-locked
        const leadDist = contactStroke * 0.5 * THREE.MathUtils.clamp(moveBlend, 0.35, 1.0);
        const strafeStagger = side * 0.075 * strafeFactor;
        const targetPlantX = hipWorldX + travelDirX * leadDist + lowerFwdX * strafeStagger;
        const targetPlantZ = hipWorldZ + travelDirZ * leadDist + lowerFwdZ * strafeStagger;
        const targetPlantY = sampleFootGroundY(targetPlantX, targetPlantZ) + LEG_BOOT_SOLE;

        if (inStance) {
          if (!foot.wasPlanted) {
            // Touchdown! Lock exact world coordinate on the snow and fire footstep SFX
            foot.plantPos.set(targetPlantX, targetPlantY, targetPlantZ);
            if (this.onFootstep && canPlayFootstep) {
              const intensity = isCrouching ? 0.42 : THREE.MathUtils.lerp(0.62, 0.94, runRatio);
              this.onFootstep(intensity, isCrouching, false);
            }
          } else {
            // Keep planted world X/Z pinned while hugging terrain height
            foot.plantPos.y = sampleFootGroundY(foot.plantPos.x, foot.plantPos.z) + LEG_BOOT_SOLE;
            // Safety leash against sudden knockbacks/extreme turns so the leg never hyper-stretches
            const offX = foot.plantPos.x - hipWorldX;
            const offZ = foot.plantPos.z - hipWorldZ;
            const offDist = Math.hypot(offX, offZ);
            const maxStanceLeash = 0.56;
            if (offDist > maxStanceLeash) {
              const pull = maxStanceLeash / offDist;
              foot.plantPos.x = hipWorldX + offX * pull;
              foot.plantPos.z = hipWorldZ + offZ * pull;
            }
          }
          foot.worldPos.copy(foot.plantPos);

          // Natural stance foot articulation: heel-strike -> flat sole planted -> crisp toe-off push
          const tStance = THREE.MathUtils.clamp(u / stanceDuty, 0, 1);
          if (tStance < 0.16) {
            foot.pitch = -0.18 * (1 - tStance / 0.16);
          } else if (tStance > 0.68) {
            foot.pitch = 0.40 * ((tStance - 0.68) / 0.32);
          } else {
            foot.pitch = 0;
          }
        } else {
          if (foot.wasPlanted) {
            // Lift-off: record exact world spot where boot pushed off the ground
            foot.liftPos.copy(foot.plantPos);
          }
          const s = THREE.MathUtils.clamp((u - stanceDuty) / (1 - stanceDuty), 0, 1);
          const hEase = s * s * (3 - 2 * s);
          const wx = THREE.MathUtils.lerp(foot.liftPos.x, targetPlantX, hEase);
          const wz = THREE.MathUtils.lerp(foot.liftPos.z, targetPlantZ, hEase);
          // High, athletic running knee-drive arc (s^0.85 lifts heel crisply right after push-off)
          const liftAmp =
            THREE.MathUtils.lerp(0.15, 0.32, runRatio) *
            THREE.MathUtils.lerp(1.0, 0.62, this.crouchBlend) *
            moveBlend;
          const arcShape = Math.sin(Math.pow(s, 0.85) * Math.PI);
          const wy = sampleFootGroundY(wx, wz) + LEG_BOOT_SOLE + arcShape * liftAmp;
          foot.worldPos.set(wx, wy, wz);

          // Smooth ankle swing: toe push-off -> high trailing heel -> heel-strike prep
          if (s < 0.32) {
            foot.pitch = THREE.MathUtils.lerp(0.40, 0.10, s / 0.32);
          } else {
            foot.pitch = THREE.MathUtils.lerp(0.10, -0.18, (s - 0.32) / 0.68);
          }
        }
        foot.wasPlanted = inStance;
      } else {
        // Stopping / Idle / Turn-in-place: sequential single-foot recovery steps into normal stance (zero sliding!)
        const otherLeg = legJoints[side > 0 ? 1 : 0];
        const stepThreshold = turningIdle ? 0.065 : 0.075;

        if (!foot.isStepping) {
          const hipDist = Math.hypot(foot.worldPos.x - hipWorldX, foot.worldPos.z - hipWorldZ);
          const canTriggerStep =
            (!otherFoot.isStepping &&
              stanceErr > stepThreshold &&
              stanceErr >= otherLeg.stanceErr - 0.002) ||
            hipDist > 0.64;
          if (canTriggerStep) {
            foot.isStepping = true;
            foot.stepStart.copy(foot.worldPos);
            foot.stepT = 0;
            foot.stepDur = THREE.MathUtils.clamp(0.21 + stanceErr * 0.22, 0.21, 0.30);
            foot.stepLift = THREE.MathUtils.clamp(0.055 + stanceErr * 0.20, 0.06, 0.13);
          }
        }

        if (foot.isStepping) {
          foot.stepT += dt / foot.stepDur;
          if (foot.stepT >= 1.0) {
            foot.isStepping = false;
            foot.stepT = 0;
            foot.worldPos.set(idleWorldX, idleWorldY, idleWorldZ);
            foot.plantPos.copy(foot.worldPos);
            foot.liftPos.copy(foot.worldPos);
            foot.pitch = 0;
            if (this.onFootstep && canPlayFootstep) {
              const intensity = isCrouching ? 0.24 : turningIdle ? 0.36 : 0.48;
              this.onFootstep(intensity, isCrouching, false);
            }
          } else {
            const s = THREE.MathUtils.clamp(foot.stepT, 0, 1);
            const hEase = s * s * (3 - 2 * s);
            const wx = THREE.MathUtils.lerp(foot.stepStart.x, idleWorldX, hEase);
            const wz = THREE.MathUtils.lerp(foot.stepStart.z, idleWorldZ, hEase);
            const groundYHere = sampleFootGroundY(wx, wz) + LEG_BOOT_SOLE;
            const startAboveGround = Math.max(0, foot.stepStart.y - (sampleFootGroundY(foot.stepStart.x, foot.stepStart.z) + LEG_BOOT_SOLE));
            const baseY = groundYHere + startAboveGround * (1 - hEase);
            const wy = baseY + Math.sin(s * Math.PI) * foot.stepLift;
            foot.worldPos.set(wx, wy, wz);
            foot.pitch = -Math.sin(s * Math.PI) * 0.18;
          }
        } else {
          // Stay firmly planted at world coordinate while supporting weight!
          foot.plantPos.y = sampleFootGroundY(foot.plantPos.x, foot.plantPos.z) + LEG_BOOT_SOLE;
          foot.worldPos.copy(foot.plantPos);
          foot.liftPos.copy(foot.plantPos);
          foot.pitch = damp(foot.pitch, 0, 14, dt);
        }
        foot.wasPlanted = true;
      }

      // Convert world ankle position into pelvis-local coordinates and solve exact 3D 2-bone IK
      this._tmpFootLocal.copy(foot.worldPos).applyMatrix4(this._invPelvisMat);
      // Prevent inner-thigh crossing during forward running while allowing clean staggered tactical strafes
      const minSideClearance = THREE.MathUtils.lerp(0.035, -0.14, strafeFactor);
      if (side > 0) {
        this._tmpFootLocal.x = Math.max(minSideClearance, this._tmpFootLocal.x);
      } else {
        this._tmpFootLocal.x = Math.min(-minSideClearance, this._tmpFootLocal.x);
      }

      const dx = this._tmpFootLocal.x - side * 0.108;
      const dy = -LEG_HIP_DROP - this._tmpFootLocal.y;
      const dz = this._tmpFootLocal.z;
      const ik = solveLegIK3D(dx, dy, dz, hipY);

      const landHip = this.landCompression * 1.6;
      const landKnee = this.landCompression * 2.8;
      let finalHipX = THREE.MathUtils.lerp(ik.hipX - landHip, airHipX, this.airBlend);
      let finalKneeX = THREE.MathUtils.lerp(ik.kneeX + landKnee, airKneeX, this.airBlend);
      let finalHipY = hipY;
      let finalHipZ = THREE.MathUtils.lerp(ik.hipZ, side * 0.04, this.airBlend);
      const ankleFlat = THREE.MathUtils.lerp(1.0, 0.45, this.airBlend);
      let finalAnkleX = -(finalHipX + finalKneeX) * ankleFlat + foot.pitch * (1 - this.airBlend);
      let finalAnkleZ = -finalHipZ * (1 - this.airBlend);

      // Layer Samurai Lunge-Dash leg kinematics:
      // - Pull foot (front/lower foot at dash start) claws under to pull Santa forward, then trails nearly straight back!
      // - Swing foot (rear foot at dash start) whips explosively forward, knee deeply bent & tucked close to body!
      if (this.dashBlend > 0.005) {
        const legIdx = side > 0 ? 0 : 1;
        const isPullLeg = legIdx === this.dashPullFootIdx;
        const dp = isDashing ? THREE.MathUtils.clamp(dashProgress, 0, 1) : 1.0;
        const qBez = (a, b, c, t) => {
          const u = 1 - t;
          return u * u * a + 2 * u * t * b + t * t * c;
        };

        let dHipX;
        let dKneeX;
        let dHipZ;
        let dAnkleX;

        if (isPullLeg) {
          // Pull-launch under hip -> full nearly-straight trailing samurai leg behind!
          const tPull = easeOutQuart(THREE.MathUtils.clamp(dp / 0.72, 0, 1));
          dHipX = qBez(this.dashStartHipX[legIdx], 0.24, 0.78, tPull);
          dKneeX = qBez(this.dashStartKneeX[legIdx], 0.58, 0.14, tPull);
          dHipZ = THREE.MathUtils.lerp(this.dashStartHipZ[legIdx], side * 0.05, tPull);
          dAnkleX = THREE.MathUtils.lerp(0.15, 0.44, tPull);
        } else {
          // Explosive forward whip -> knee driven high forward, deeply bent & tucked close to the body!
          const tSwing = easeOutQuart(THREE.MathUtils.clamp(dp / 0.68, 0, 1));
          dHipX = qBez(this.dashStartHipX[legIdx], -0.68, -1.32, tSwing);
          dKneeX = qBez(this.dashStartKneeX[legIdx], 1.55, 1.76, tSwing);
          dHipZ = THREE.MathUtils.lerp(this.dashStartHipZ[legIdx], side * 0.07, tSwing);
          dAnkleX = -(dHipX + dKneeX) * 0.65 - 0.14;
        }

        const dashLegW = isDashing ? 1.0 : this.dashBlend;
        finalHipX = THREE.MathUtils.lerp(finalHipX, dHipX, dashLegW);
        finalKneeX = THREE.MathUtils.lerp(finalKneeX, dKneeX, dashLegW);
        finalHipY = THREE.MathUtils.lerp(finalHipY, 0, dashLegW);
        finalHipZ = THREE.MathUtils.lerp(finalHipZ, dHipZ, dashLegW);
        finalAnkleX = THREE.MathUtils.lerp(finalAnkleX, dAnkleX, dashLegW);
        finalAnkleZ = THREE.MathUtils.lerp(finalAnkleZ, -dHipZ * 0.6, dashLegW);
      }

      // Layer Soulsborne Dodge Roll tucked-knee kinematics (tight curl during spin -> grounded uncoil on recovery!)
      if (this.rollBlend > 0.005) {
        const rollCurl = Math.sin(rp * Math.PI);
        const rHipX = -1.48 * rollCurl - 0.22 * (1 - rollCurl);
        const rKneeX = 2.08 * rollCurl + 0.42 * (1 - rollCurl);
        const rHipZ = side * (0.08 * rollCurl);
        const rAnkleX = 0.35 * rollCurl;
        finalHipX = THREE.MathUtils.lerp(finalHipX, rHipX, this.rollBlend);
        finalKneeX = THREE.MathUtils.lerp(finalKneeX, rKneeX, this.rollBlend);
        finalHipY = THREE.MathUtils.lerp(finalHipY, 0, this.rollBlend);
        finalHipZ = THREE.MathUtils.lerp(finalHipZ, rHipZ, this.rollBlend);
        finalAnkleX = THREE.MathUtils.lerp(finalAnkleX, rAnkleX, this.rollBlend);
        finalAnkleZ = THREE.MathUtils.lerp(finalAnkleZ, 0, this.rollBlend);
      }

      hip.rotation.x = finalHipX;
      knee.rotation.x = finalKneeX;
      hip.rotation.y = finalHipY;
      hip.rotation.z = finalHipZ;
      ankle.rotation.x = finalAnkleX;
      ankle.rotation.z = finalAnkleZ;
    }

    // Layer dangling/struggling kicks (Grabbed) & splayed flying ragdoll pose (Thrown) onto legs
    const ragdollLegW = Math.max(this.grabbedBlend, this.thrownBlend);
    if (ragdollLegW > 0.005) {
      const kick = Math.sin(this.breathTime * 19.0);
      const gLHip = -0.35 + kick * 0.48;
      const gLKnee = 0.72 + Math.max(0, -kick) * 0.65;
      const gRHip = -0.35 - kick * 0.48;
      const gRKnee = 0.72 + Math.max(0, kick) * 0.65;

      const tLHip = -0.58;
      const tLKnee = 0.95;
      const tRHip = -0.26;
      const tRKnee = 0.62;

      const useGrab = this.grabbedBlend >= this.thrownBlend;
      this.leftHip.rotation.x = THREE.MathUtils.lerp(this.leftHip.rotation.x, useGrab ? gLHip : tLHip, ragdollLegW);
      this.leftKnee.rotation.x = THREE.MathUtils.lerp(this.leftKnee.rotation.x, useGrab ? gLKnee : tLKnee, ragdollLegW);
      this.leftHip.rotation.z = THREE.MathUtils.lerp(this.leftHip.rotation.z, 0.22, ragdollLegW);
      this.rightHip.rotation.x = THREE.MathUtils.lerp(this.rightHip.rotation.x, useGrab ? gRHip : tRHip, ragdollLegW);
      this.rightKnee.rotation.x = THREE.MathUtils.lerp(this.rightKnee.rotation.x, useGrab ? gRKnee : tRKnee, ragdollLegW);
      this.rightHip.rotation.z = THREE.MathUtils.lerp(this.rightHip.rotation.z, -0.22, ragdollLegW);
    }

    // =========================================================================
    // ARMS, U-HANDGUARD SWORD CANE & TELEKINESIS LEFT-HAND CASTING
    // =========================================================================
    // Contra-lateral arm swing scaled with running speed for non-two-handed modes
    const armSwing = cosC * THREE.MathUtils.lerp(0.38, 0.74, Math.max(this.sprintBlend, runRatio * 0.85)) * activeMove;
    const weightWave = -Math.cos((gaitU - stanceDuty * 0.5) * Math.PI * 4 - 0.65);
    const runCarryActive = activeMove * runRatio * (1 - this.airBlend);

    // Keep shoulder strictly anchored (no vertical shoulder translation)
    this.rightShoulder.position.y = 0.23;

    // 1. Base right/left carry fallbacks (used as blend baseline when transitioning out of two-handed Mode 1 carry)
    const rShCarryX = -0.46 - this.crouchBlend * 0.14;
    const rShCarryY = 0.18;
    const rShCarryZ = -0.18;
    const rElbCarryX = -1.65;

    const swCarryX = 2.08;
    const swCarryY = 0.0;
    const swCarryZ = 0.0;

    // 2. RMB Parry / Guard stance (blade held cleanly UP & FORWARD, parry snaps crisply across center)
    const parrySnap = this.parryBlend;
    const rShGuardX = -1.04 - aimPitch * 0.35 - parrySnap * 0.22;
    const rShGuardY = 0.08 + parrySnap * 0.42;
    const rShGuardZ = -0.24 + parrySnap * 0.34;
    const rElbGuardX = -0.68 - parrySnap * 0.28;

    const swGuardX = 2.18 - parrySnap * 0.18;
    const swGuardY = 0.15 + parrySnap * 0.22;
    const swGuardZ = -0.28 - parrySnap * 0.42;

    let rShX = THREE.MathUtils.lerp(rShCarryX, rShGuardX, this.guardBlend);
    let rShY = THREE.MathUtils.lerp(rShCarryY, rShGuardY, this.guardBlend);
    let rShZ = THREE.MathUtils.lerp(rShCarryZ, rShGuardZ, this.guardBlend);
    let rElbX = THREE.MathUtils.lerp(rElbCarryX, rElbGuardX, this.guardBlend);

    let swX = THREE.MathUtils.lerp(swCarryX, swGuardX, this.guardBlend);
    let swY = THREE.MathUtils.lerp(swCarryY, swGuardY, this.guardBlend);
    let swZ = THREE.MathUtils.lerp(swCarryZ, swGuardZ, this.guardBlend);

    // Left arm baseline for Staff / non-two-handed carry -> Guard balance
    const restArmW = this.shoulderRestBlend * (1 - this.guardBlend);
    const restIdleSway = Math.sin(this.breathTime * 2.1 - 0.65) * (1 - activeMove);
    const lShCarryX =
      THREE.MathUtils.lerp(-0.06, 0.08, restArmW) -
      (pelvisRunLean + this.runLeanPitch) * 0.45 +
      armSwing * THREE.MathUtils.lerp(0.78, 0.86, restArmW) +
      restIdleSway * 0.032 * restArmW -
      this.crouchBlend * 0.18 -
      this.airBlend * 0.35;
    const lShCarryY = THREE.MathUtils.lerp(0.06 * (1 - activeMove), -0.14, restArmW);
    const lShCarryZ = THREE.MathUtils.lerp(0.13, 0.19, restArmW) + this.crouchBlend * 0.06;
    const lElbCarryX =
      THREE.MathUtils.lerp(-0.26, -0.78, restArmW) -
      runRatio * THREE.MathUtils.lerp(0.22, 0.24, restArmW) * activeMove -
      Math.max(0, -armSwing) * THREE.MathUtils.lerp(0.46, 0.38, restArmW) +
      Math.max(0, armSwing) * 0.18 * restArmW +
      restIdleSway * 0.042 * restArmW -
      this.sprintBlend * THREE.MathUtils.lerp(0.52, 0.34, restArmW) * activeMove;

    const lShGuardX = -0.96 - aimPitch * 0.32;
    const lShGuardY = -0.38;
    const lShGuardZ = 0.28;
    const lElbGuardX = -1.04;

    let lShX = THREE.MathUtils.lerp(lShCarryX, lShGuardX, this.guardBlend);
    let lShY = THREE.MathUtils.lerp(lShCarryY, lShGuardY, this.guardBlend);
    let lShZ = THREE.MathUtils.lerp(lShCarryZ, lShGuardZ, this.guardBlend);
    let lElbX = THREE.MathUtils.lerp(lElbCarryX, lElbGuardX, this.guardBlend);

    // 2B. Mode 2 / Active Candy Cane Hook Pose:
    // Santa holds the cane from its POINTY END so the curved 'U' hook extends straight forward (+Z)!
    const hookThrowKick = hookThrowTimer > 0 ? Math.min(1, hookThrowTimer * 4.2) : 0;
    const hookPitch = aimPitch * 0.68;
    const rShHookX = -1.26 - hookPitch - hookCharge * 0.40 + hookThrowKick * 0.46;
    const rShHookY = 0.06 - hookCharge * 0.34 + hookThrowKick * 0.52;
    const rShHookZ = -0.08 - hookCharge * 0.16;
    const rElbHookX = -0.31 - hookCharge * 0.42;

    // Total X (-1.57 + 6.28 = +4.71 = -PI/2): cane's -Y ('U' hook end!) aims dead-straight forward (+Z)!
    const swHookX = 6.28 - hookCharge * 0.20 + hookThrowKick * 0.26;
    const swHookY = 0.0;
    const swHookZ = 0.04;

    const lShHookX = -0.78 - hookPitch * 0.45 + hookCharge * 0.25;
    const lShHookY = -0.28;
    const lShHookZ = 0.24;
    const lElbHookX = -0.72 - hookCharge * 0.35;

    rShX = THREE.MathUtils.lerp(rShX, rShHookX, this.hookBlend);
    rShY = THREE.MathUtils.lerp(rShY, rShHookY, this.hookBlend);
    rShZ = THREE.MathUtils.lerp(rShZ, rShHookZ, this.hookBlend);
    rElbX = THREE.MathUtils.lerp(rElbX, rElbHookX, this.hookBlend);

    swX = THREE.MathUtils.lerp(swX, swHookX, this.hookBlend);
    swY = THREE.MathUtils.lerp(swY, swHookY, this.hookBlend);
    swZ = THREE.MathUtils.lerp(swZ, swHookZ, this.hookBlend);

    lShX = THREE.MathUtils.lerp(lShX, lShHookX, this.hookBlend);
    lShY = THREE.MathUtils.lerp(lShY, lShHookY, this.hookBlend);
    lShZ = THREE.MathUtils.lerp(lShZ, lShHookZ, this.hookBlend);
    lElbX = THREE.MathUtils.lerp(lElbX, lElbHookX, this.hookBlend);

    // 3. Mode 2 (Candy Rifle): Cane shouldered straight forward along aimed direction,
    // right hand on rear grip, left hand on foregrip, curved 'U' buttstock tucked to right shoulder.
    const riflePitch = aimPitch * 0.62;
    const rShRifleX = -0.52 - riflePitch - this.crouchBlend * 0.24 - recoil * 0.14;
    const rShRifleY = 0.34;
    const rShRifleZ = 0.24;
    const rElbRifleX = -1.74 + recoil * 0.14;

    const lShRifleX = -1.45 - riflePitch - this.crouchBlend * 0.28 - recoil * 0.12;
    const lShRifleY = -0.10;
    const lShRifleZ = -0.66;
    const lElbRifleX = -0.22;

    rShX = THREE.MathUtils.lerp(rShX, rShRifleX, this.rifleBlend);
    rShY = THREE.MathUtils.lerp(rShY, rShRifleY, this.rifleBlend);
    rShZ = THREE.MathUtils.lerp(rShZ, rShRifleZ, this.rifleBlend);
    rElbX = THREE.MathUtils.lerp(rElbX, rElbRifleX, this.rifleBlend);

    const rifleLeftW = this.rifleBlend * (1.0 - this.hookBlend);
    lShX = THREE.MathUtils.lerp(lShX, lShRifleX, rifleLeftW);
    lShY = THREE.MathUtils.lerp(lShY, lShRifleY, rifleLeftW);
    lShZ = THREE.MathUtils.lerp(lShZ, lShRifleZ, rifleLeftW);
    lElbX = THREE.MathUtils.lerp(lElbX, lElbRifleX, rifleLeftW);

    // 3B. Mode 4 (Staff): Santa holds the cane from its lower middle like Gandalf's staff ('U' rising above his head!)
    //   - Idle/Walk: tall upright wizard staff
    //   - LMB Channeling: points staff forward to summon little Christmas elves
    //   - RMB Shield Dome: raises staff high above head invoking the Snow Orb!
    const staffPitch = aimPitch * 0.62;
    const staffBob = Math.sin(this.breathTime * 2.4) * 0.03;

    let rShStaffX = -0.62 + staffBob;
    let rShStaffY = 0.08;
    let rShStaffZ = -0.22;
    let rElbStaffX = -0.95;
    let swStaffX = 4.71; // armX (-1.57) + 4.71 = +PI -> 'U' crook rises vertically UP above head!
    let swStaffY = Math.PI; // Crook curves forward like Gandalf's staff
    let swStaffZ = 0.0;

    let lShStaffX = lShCarryX * 0.7 - 0.18;
    let lShStaffY = 0.05;
    let lShStaffZ = 0.20;
    let lElbStaffX = lElbCarryX * 0.7 - 0.25;

    // Layer LMB Elf Channeling pose (point staff straight forward!)
    const castW = this.staffCastBlend;
    if (castW > 0.001) {
      const castOsc = Math.sin(this.breathTime * 11.0) * 0.035;
      rShStaffX = THREE.MathUtils.lerp(rShStaffX, -1.35 - staffPitch + castOsc, castW);
      rShStaffY = THREE.MathUtils.lerp(rShStaffY, 0.04, castW);
      rShStaffZ = THREE.MathUtils.lerp(rShStaffZ, -0.10, castW);
      rElbStaffX = THREE.MathUtils.lerp(rElbStaffX, -0.22, castW);
      swStaffX = THREE.MathUtils.lerp(swStaffX, 6.28, castW); // Points 'U' crook straight forward (+Z)!

      lShStaffX = THREE.MathUtils.lerp(lShStaffX, -1.04 - staffPitch * 0.5, castW);
      lShStaffY = THREE.MathUtils.lerp(lShStaffY, -0.26, castW);
      lShStaffZ = THREE.MathUtils.lerp(lShStaffZ, 0.28, castW);
      lElbStaffX = THREE.MathUtils.lerp(lElbStaffX, -0.62, castW);
    }

    // Layer RMB Snow Orb Shield pose (raise staff triumphantly above head!)
    const shdW = this.staffShieldBlend;
    if (shdW > 0.001) {
      rShStaffX = THREE.MathUtils.lerp(rShStaffX, -2.68, shdW);
      rShStaffY = THREE.MathUtils.lerp(rShStaffY, 0.14, shdW);
      rShStaffZ = THREE.MathUtils.lerp(rShStaffZ, -0.18, shdW);
      rElbStaffX = THREE.MathUtils.lerp(rElbStaffX, -0.26, shdW);
      swStaffX = THREE.MathUtils.lerp(swStaffX, 6.08, shdW); // Total X ~= +PI -> tall upright overhead!

      lShStaffX = THREE.MathUtils.lerp(lShStaffX, -2.36, shdW);
      lShStaffY = THREE.MathUtils.lerp(lShStaffY, -0.18, shdW);
      lShStaffZ = THREE.MathUtils.lerp(lShStaffZ, 0.34, shdW);
      lElbStaffX = THREE.MathUtils.lerp(lElbStaffX, -0.44, shdW);
    }

    rShX = THREE.MathUtils.lerp(rShX, rShStaffX, this.staffBlend);
    rShY = THREE.MathUtils.lerp(rShY, rShStaffY, this.staffBlend);
    rShZ = THREE.MathUtils.lerp(rShZ, rShStaffZ, this.staffBlend);
    rElbX = THREE.MathUtils.lerp(rElbX, rElbStaffX, this.staffBlend);

    swX = THREE.MathUtils.lerp(swX, swStaffX, this.staffBlend);
    swY = THREE.MathUtils.lerp(swY, swStaffY, this.staffBlend);
    swZ = THREE.MathUtils.lerp(swZ, swStaffZ, this.staffBlend);

    lShX = THREE.MathUtils.lerp(lShX, lShStaffX, this.staffBlend);
    lShY = THREE.MathUtils.lerp(lShY, lShStaffY, this.staffBlend);
    lShZ = THREE.MathUtils.lerp(lShZ, lShStaffZ, this.staffBlend);
    lElbX = THREE.MathUtils.lerp(lElbX, lElbStaffX, this.staffBlend);

    // 4. Layer 3-hit Mode 1 Two-Handed Slash Combo (applied via exact 2-bone IK in step 6 below)

    // 5. Layer helpless flailing arms when Grabbed or Hurled through the air by Grinch!
    const ragdollArmW = Math.max(this.grabbedBlend, this.thrownBlend);
    if (ragdollArmW > 0.005) {
      const flail = Math.sin(this.breathTime * 18.0) * 0.28 * this.grabbedBlend;
      rShX = THREE.MathUtils.lerp(rShX, -2.05 + flail, ragdollArmW);
      rShY = THREE.MathUtils.lerp(rShY, -0.24, ragdollArmW);
      rShZ = THREE.MathUtils.lerp(rShZ, -0.68, ragdollArmW);
      rElbX = THREE.MathUtils.lerp(rElbX, -0.52, ragdollArmW);

      lShX = THREE.MathUtils.lerp(lShX, -2.05 - flail, ragdollArmW);
      lShY = THREE.MathUtils.lerp(lShY, 0.24, ragdollArmW);
      lShZ = THREE.MathUtils.lerp(lShZ, 0.68, ragdollArmW);
      lElbX = THREE.MathUtils.lerp(lElbX, -0.52, ragdollArmW);
    }

    // 5B. Layer Dark Souls Estus Flask drink pose (left gauntlet lifts glowing flask to visor, right arm lowers Claymore)
    const estusW = this.estusBlend * (1 - ragdollArmW);
    if (estusW > 0.005) {
      const chugTilt = Math.sin(Math.min(1, (state.estusDrinkProgress ?? 0.5)) * Math.PI);
      rShX = THREE.MathUtils.lerp(rShX, 0.24, estusW);
      rShY = THREE.MathUtils.lerp(rShY, -0.14, estusW);
      rShZ = THREE.MathUtils.lerp(rShZ, -0.26, estusW);
      rElbX = THREE.MathUtils.lerp(rElbX, -0.45, estusW);
      swX = THREE.MathUtils.lerp(swX, 1.35, estusW);
      swY = THREE.MathUtils.lerp(swY, 0.15, estusW);
      swZ = THREE.MathUtils.lerp(swZ, -0.22, estusW);

      lShX = THREE.MathUtils.lerp(lShX, -1.28 - chugTilt * 0.24, estusW);
      lShY = THREE.MathUtils.lerp(lShY, -0.42, estusW);
      lShZ = THREE.MathUtils.lerp(lShZ, -0.28, estusW);
      lElbX = THREE.MathUtils.lerp(lElbX, -1.68 - chugTilt * 0.25, estusW);
    }

    // Diagonal left-shoulder roll arm pose:
    // - Left arm curves gracefully into the ukemi shoulder-roll arc
    // - Right sword arm stays raised/tucked on the HIGH outer flank (world-space sword lock keeps blade cleanly above floor!)
    if (this.rollBlend > 0.005) {
      const rw = this.rollBlend;
      rShX = THREE.MathUtils.lerp(rShX, -0.38 * rollTuck - 0.25 * (1 - rollTuck), rw);
      rShY = THREE.MathUtils.lerp(rShY, -0.22 * rollTuck, rw);
      rShZ = THREE.MathUtils.lerp(rShZ, -0.52 * rollTuck, rw);
      rElbX = THREE.MathUtils.lerp(rElbX, -1.12 * rollTuck - 0.45 * (1 - rollTuck), rw);

      lShX = THREE.MathUtils.lerp(lShX, -1.28 * rollTuck - 0.25 * (1 - rollTuck), rw);
      lShY = THREE.MathUtils.lerp(lShY, -0.52 * rollTuck, rw);
      lShZ = THREE.MathUtils.lerp(lShZ, 0.44 * rollTuck, rw);
      lElbX = THREE.MathUtils.lerp(lElbX, -1.42 * rollTuck - 0.35 * (1 - rollTuck), rw);
    }

    // 6. Mode 1 Two-Handed Upright Carry + Overhead Right-Pointing Guard/Parry + Two-Handed Slash IK:
    //    Both hands stay locked onto the sword hilt via 2-bone Arm IK across stance, running, guard/parry, AND all 3 combo swings!
    const twoHandSlashW = slash ? slashW * (1 - ragdollArmW) * (1 - estusW) * (1 - this.rollBlend) : 0;
    const twoHandGuardW =
      this.guardBlend *
      (1 - slashW) *
      (1 - this.rifleBlend) *
      (1 - this.hookBlend) *
      (1 - this.staffBlend) *
      (1 - ragdollArmW) *
      (1 - estusW) *
      (1 - this.rollBlend);
    const twoHandCarryW =
      (1 - this.guardBlend) *
      (1 - slashW) *
      (1 - this.rifleBlend) *
      (1 - this.hookBlend) *
      (1 - this.staffBlend) *
      (1 - ragdollArmW) *
      (1 - estusW) *
      (1 - this.rollBlend);
    const twoHandTotalW = Math.min(1, twoHandCarryW + twoHandGuardW + twoHandSlashW);

    if (twoHandTotalW > 0.0005) {
      // Update spine/chest world transform so world-upright carry & chest-space slash axes resolve accurately
      this.root.updateMatrixWorld(true);
      this.chestGroup.getWorldQuaternion(this._chestWorldQuat);
      this._invChestWorldQuat.copy(this._chestWorldQuat).invert();

      const palmForeLen = ARM_FORE_LEN + 0.03;

      // A. Compute Two-Handed Upright Carry target (slightly to the right of Santa's right shoulder!)
      const steadyYaw = state.torsoYaw ?? (lowerYaw + clampedWaistYaw);
      const fwdX = Math.sin(steadyYaw);
      const fwdZ = Math.cos(steadyYaw);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      const subtleNod = weightWave * 0.015 * runCarryActive;
      const tiltFwd = this.carrySwordTiltFwd ?? 0.075;
      const tiltRight = this.carrySwordTiltRight ?? 0.035;
      this._carryUpWorld
        .set(
          fwdX * (tiltFwd + subtleNod) + rightX * tiltRight,
          1.0,
          fwdZ * (tiltFwd + subtleNod) + rightZ * tiltRight
        )
        .normalize();
      const carryFwdYaw = steadyYaw + (this.carrySwordYawOffset || 0);
      this._carryFwdWorld.set(Math.sin(carryFwdYaw), 0, Math.cos(carryFwdYaw));
      this._carryFwdWorld
        .addScaledVector(this._carryUpWorld, -this._carryFwdWorld.dot(this._carryUpWorld))
        .normalize();
      this._carryLeftWorld.crossVectors(this._carryUpWorld, this._carryFwdWorld).normalize();
      this._carryFwdWorld.crossVectors(this._carryLeftWorld, this._carryUpWorld).normalize();
      this._carryBasisMat.makeBasis(
        this._carryLeftWorld,
        this._carryUpWorld,
        this._carryFwdWorld
      );
      this._carryWorldQuat.setFromRotationMatrix(this._carryBasisMat);

      this._carryUpChest.copy(this._carryUpWorld).applyQuaternion(this._invChestWorldQuat).normalize();

      const torsoLeanComp = (pelvisRunLean + this.runLeanPitch) * 0.04;
      const hiltBobY =
        Math.sin(this.breathTime * 2.1) * 0.006 * (1 - activeMove) +
        weightWave * 0.022 * runCarryActive;
      // Keep upright greatsword tucked closely beside the right shoulder even with the wider -30° right-bladed stance!
      this._carryRightTarget.set(
        -0.188,
        0.132 - this.crouchBlend * 0.025 + hiltBobY,
        0.205 - torsoLeanComp
      );
      this._carryLeftTarget
        .copy(this._carryRightTarget)
        .addScaledVector(this._carryUpChest, -0.08);

      this._activeRightPole.copy(this._carryRightPole);
      this._activeLeftPole.copy(this._carryLeftPole);

      // A1. Relaxed Right-Shoulder Sword Rest (after 4.0s without attacking):
      //     Lays the flat of the heavy greatsword comfortably over the right pauldron while the left arm relaxes naturally!
      const restMix =
        this.shoulderRestBlend *
        (twoHandCarryW / Math.max(0.0005, twoHandCarryW + twoHandGuardW + twoHandSlashW));
      if (restMix > 0.0005) {
        // Reference-matched across-the-shoulders Claymore rest:
        // Right hand & golden crossguard sit clearly IN FRONT of the right shoulder (z = +0.11m -> crossguard at z = +0.035m),
        // while the blade rests directly on the right pauldron and clears cleanly behind the helmet nape toward the LEFT (+X)!
        this._restBladeChest.set(0.83, 0.19, -0.52).normalize();
        // Vertical crossguard (+Y) so the broad flat face of the blade faces forward/backward just like the reference!
        this._restGuardChest.set(0.0, 1.0, 0.0);
        this._restGuardChest.addScaledVector(
          this._restBladeChest,
          -this._restGuardChest.dot(this._restBladeChest)
        );
        this._restGuardChest.normalize();
        this._restLeftChest.crossVectors(this._restBladeChest, this._restGuardChest).normalize();
        this._restGuardChest.crossVectors(this._restLeftChest, this._restBladeChest).normalize();
        this._restBasisMat.makeBasis(
          this._restLeftChest,
          this._restBladeChest,
          this._restGuardChest
        );
        this._restChestQuat.setFromRotationMatrix(this._restBasisMat);
        this._restWorldQuat.copy(this._chestWorldQuat).multiply(this._restChestQuat);

        // Right hand held forward & outward in front of the right shoulder (NOT behind the back!)
        this._restRightTarget.set(
          -0.37,
          0.295 - this.crouchBlend * 0.02 + hiltBobY * 0.6,
          0.11 - torsoLeanComp * 0.35
        );

        this._carryRightTarget.lerp(this._restRightTarget, restMix);
        this._carryWorldQuat.slerp(this._restWorldQuat, restMix);
        this._activeRightPole.lerp(this._restRightPole, restMix).normalize();
      }

      // A2. If guarding / parrying, raise sword HIGH ABOVE HEAD with tip pointing to the world RIGHT!
      //     Compensated in chestGroup-local space for the +32° front-left diagonal guard torso turn!
      if (twoHandGuardW > 0.0005) {
        const gParry = this.parryBlend;
        // With chest turned +32° front-left, (-0.90, +0.30, -0.28) in chest space points dead-clean world RIGHT & UP above helmet!
        this._guardBladeChest
          .set(-0.90 + gParry * 0.04, 0.30 + gParry * 0.08, -0.28 + gParry * 0.08)
          .normalize();
        // Crossguard / blade-edge normal (+Z of sword): faces forward & slightly upward to catch incoming strikes
        this._guardGuardChest.set(0.0, 0.34, 0.94);
        this._guardGuardChest.addScaledVector(
          this._guardBladeChest,
          -this._guardGuardChest.dot(this._guardBladeChest)
        );
        if (this._guardGuardChest.lengthSq() < 1e-6) this._guardGuardChest.set(0, 0, 1);
        else this._guardGuardChest.normalize();
        this._guardLeftChest.crossVectors(this._guardBladeChest, this._guardGuardChest).normalize();
        this._guardGuardChest.crossVectors(this._guardLeftChest, this._guardBladeChest).normalize();
        this._guardBasisMat.makeBasis(
          this._guardLeftChest,
          this._guardBladeChest,
          this._guardGuardChest
        );
        this._guardChestQuat.setFromRotationMatrix(this._guardBasisMat);
        this._guardWorldQuat.copy(this._chestWorldQuat).multiply(this._guardChestQuat);

        // Right-hand upper grip sits high in front of helmet brow (y = 0.62m -> blade sweeps 0.65m..1.05m ABOVE head!)
        const pitchOffsetY = THREE.MathUtils.clamp(-aimPitch * 0.14, -0.10, 0.08);
        this._guardRightTarget.set(
          0.04 + gParry * 0.02,
          0.62 + gParry * 0.03 + pitchOffsetY - this.crouchBlend * 0.03,
          0.22 + gParry * 0.04
        );

        const guardMix = twoHandGuardW / Math.max(0.0005, twoHandCarryW + twoHandGuardW);
        this._carryRightTarget.lerp(this._guardRightTarget, guardMix);
        this._carryWorldQuat.slerp(this._guardWorldQuat, guardMix);
        this._activeRightPole.lerp(this._guardRightPole, guardMix).normalize();
        this._activeLeftPole.lerp(this._guardLeftPole, guardMix).normalize();

        // Keep left glove anchored 8cm down the lower hilt toward the pommel
        this._carryUpWorld.set(0, 1, 0).applyQuaternion(this._carryWorldQuat).normalize();
        this._carryUpChest.copy(this._carryUpWorld).applyQuaternion(this._invChestWorldQuat).normalize();
        this._carryLeftTarget
          .copy(this._carryRightTarget)
          .addScaledVector(this._carryUpChest, -0.08);
      }

      // B. If attacking, compute Two-Handed Slash target & blade quaternion in character-facing world space (steadyYaw)
      //    so the sword and its razor cutting edge (+Z) align strictly with the true 3D swing plane without torso-twist distortion!
      if (twoHandSlashW > 0.0005 && slash) {
        const leftX = fwdZ;
        const leftZ = -fwdX;
        this._slashBladeChest
          .set(
            leftX * slash.bx + fwdX * slash.bz,
            slash.by,
            leftZ * slash.bx + fwdZ * slash.bz
          )
          .normalize();
        this._slashGuardChest.set(
          leftX * slash.gx + fwdX * slash.gz,
          slash.gy,
          leftZ * slash.gx + fwdZ * slash.gz
        );
        this._slashGuardChest.addScaledVector(
          this._slashBladeChest,
          -this._slashGuardChest.dot(this._slashBladeChest)
        );
        if (this._slashGuardChest.lengthSq() < 1e-6) this._slashGuardChest.set(fwdX, 0, fwdZ);
        else this._slashGuardChest.normalize();
        this._slashLeftChest.crossVectors(this._slashBladeChest, this._slashGuardChest).normalize();
        this._slashGuardChest.crossVectors(this._slashLeftChest, this._slashBladeChest).normalize();
        this._slashBasisMat.makeBasis(
          this._slashLeftChest,
          this._slashBladeChest,
          this._slashGuardChest
        );
        this._slashWorldQuat.setFromRotationMatrix(this._slashBasisMat);

        this._slashRightTarget.set(slash.hx, slash.hy, slash.hz);

        const slashMix = twoHandSlashW / twoHandTotalW;
        this._carryRightTarget.lerp(this._slashRightTarget, slashMix);
        this._carryWorldQuat.slerp(this._slashWorldQuat, slashMix);
        this._activeRightPole.lerp(this._slashRightPole, slashMix).normalize();
        this._activeLeftPole.lerp(this._slashLeftPole, slashMix).normalize();

        // Recompute left palm target along the exact blended blade axis so both hands stay glued even mid-transition!
        this._carryUpWorld.set(0, 1, 0).applyQuaternion(this._carryWorldQuat).normalize();
        this._carryUpChest.copy(this._carryUpWorld).applyQuaternion(this._invChestWorldQuat).normalize();
        this._carryLeftTarget
          .copy(this._carryRightTarget)
          .addScaledVector(this._carryUpChest, -0.08);
      }

      const ikRElb = solveArmIK3D(
        this.rightShoulder.position,
        this._carryRightTarget,
        this._activeRightPole,
        this._ikRightQuat,
        palmForeLen
      );
      const ikLElb = solveArmIK3D(
        this.leftShoulder.position,
        this._carryLeftTarget,
        this._activeLeftPole,
        this._ikLeftQuat,
        palmForeLen
      );

      const rightIkW = twoHandTotalW;
      // During 4s shoulder rest, left hand smoothly releases the lower hilt and rests/swings naturally at the knight's left side!
      const leftIkW = twoHandTotalW * (1.0 - restMix);

      if (rightIkW >= 0.9995) {
        this.rightShoulder.quaternion.copy(this._ikRightQuat);
        this.rightElbow.rotation.x = ikRElb;
      } else {
        this._tmpArmEuler.set(rShX, rShY, rShZ, 'XYZ');
        this._baseRightArmQuat.setFromEuler(this._tmpArmEuler);
        this.rightShoulder.quaternion.copy(this._baseRightArmQuat).slerp(this._ikRightQuat, rightIkW);
        this.rightElbow.rotation.x = THREE.MathUtils.lerp(rElbX, ikRElb, rightIkW);
      }

      if (leftIkW >= 0.9995) {
        this.leftShoulder.quaternion.copy(this._ikLeftQuat);
        this.leftElbow.rotation.x = ikLElb;
      } else if (leftIkW <= 0.0005) {
        this.leftShoulder.rotation.set(lShX, lShY, lShZ);
        this.leftElbow.rotation.x = lElbX;
      } else {
        this._tmpArmEuler.set(lShX, lShY, lShZ, 'XYZ');
        this._baseLeftArmQuat.setFromEuler(this._tmpArmEuler);
        this.leftShoulder.quaternion.copy(this._baseLeftArmQuat).slerp(this._ikLeftQuat, leftIkW);
        this.leftElbow.rotation.x = THREE.MathUtils.lerp(lElbX, ikLElb, leftIkW);
      }
    } else {
      this.rightShoulder.rotation.set(rShX, rShY, rShZ);
      this.rightElbow.rotation.x = rElbX;

      this.leftShoulder.rotation.set(lShX, lShY, lShZ);
      this.leftElbow.rotation.x = lElbX;
    }

    // Dynamically elongate staff slightly in Mode 3 so the Gandalf 'U' crook towers clearly above Santa's head
    const staffScaleY = THREE.MathUtils.lerp(1.0, 1.32, this.staffBlend);
    this.sword.group.scale.set(1.0, staffScaleY, 1.0);

    // Anchor exact grip point on the cane directly into Santa's gloved palm:
    // - Mode 1 (Sword): gripY = +0.045 in two-handed carry & slashes so left palm locks 8cm below on lower hilt!
    // - Hook (F):       gripY = 1.06 (held from the pointy end -> 'U' hook aims forward!)
    // - Mode 3 (Staff): gripY = 0.78 (held from lower middle -> 'U' towers above head!)
    const activeGripY = this.hookBlend * 1.06 + this.staffBlend * (0.78 * staffScaleY);
    this._tmpSwordEuler.set(swX, swY, swZ, 'XYZ');
    this._baseSwordQuat.setFromEuler(this._tmpSwordEuler);
    this._tmpGripVec.set(0, activeGripY, 0).applyQuaternion(this._baseSwordQuat);

    const anchorPosX = -0.01 - this._tmpGripVec.x;
    const anchorPosY = -0.04 - this._tmpGripVec.y;
    const anchorPosZ = 0.02 - this._tmpGripVec.z;

    // Sync upper skeleton world matrices BEFORE aligning world-locked Sword Carry/Slash or Candy Rifle
    this.root.updateMatrixWorld(true);

    const rifleAimW = this.rifleBlend * (1.0 - ragdollArmW);
    if (rifleAimW > 0.0005) {
      // Lock Candy Rifle barrel (+Y of cane) dead-straight along aimed direction (aimYaw, aimPitch)
      // with curved 'U' buttstock (+Z of cane) hanging straight down against right shoulder.
      const aimYaw = state.aimYaw ?? yaw;
      const effPitch = THREE.MathUtils.clamp(aimPitch + recoil * 0.12, -1.25, 1.35);
      const cosP = Math.cos(effPitch);
      const sinP = Math.sin(effPitch);
      this._rifleBasisY
        .set(Math.sin(aimYaw) * cosP, sinP, Math.cos(aimYaw) * cosP)
        .normalize();
      this._rifleBasisX.crossVectors(this._worldUp, this._rifleBasisY);
      if (this._rifleBasisX.lengthSq() < 1e-6) {
        this._rifleBasisX.set(Math.cos(aimYaw), 0, -Math.sin(aimYaw));
      } else {
        this._rifleBasisX.normalize();
      }
      this._rifleBasisZ.crossVectors(this._rifleBasisX, this._rifleBasisY).normalize();
      this._rifleBasisMat.makeBasis(this._rifleBasisX, this._rifleBasisY, this._rifleBasisZ);
      this._rifleWorldQuat.setFromRotationMatrix(this._rifleBasisMat);

      this.rightHand.getWorldQuaternion(this._rifleParentQuat);
      this._rifleLocalQuat.copy(this._rifleParentQuat).invert().multiply(this._rifleWorldQuat);

      if (rifleAimW >= 0.9995) {
        this.sword.group.quaternion.copy(this._rifleLocalQuat);
      } else {
        this.sword.group.quaternion.copy(this._baseSwordQuat).slerp(this._rifleLocalQuat, rifleAimW);
      }

      // Anchor rear barrel (y = 0.22 + recoil kickback) inside right gloved palm so 'U' buttstock tucks to shoulder
      const rifleGripY = 0.22 + recoil * 0.09;
      this._rifleGripVec.set(0, rifleGripY, 0).applyQuaternion(this._rifleLocalQuat);
      const riflePosX = -0.01 - this._rifleGripVec.x;
      const riflePosY = -0.04 - this._rifleGripVec.y;
      const riflePosZ = 0.02 - this._rifleGripVec.z;

      this.sword.group.position.set(
        THREE.MathUtils.lerp(anchorPosX, riflePosX, rifleAimW),
        THREE.MathUtils.lerp(anchorPosY, riflePosY, rifleAimW),
        THREE.MathUtils.lerp(anchorPosZ, riflePosZ, rifleAimW)
      );
    } else if (this.rollBlend > 0.005) {
      // World-space floor-cleared sword trail during diagonal shoulder roll:
      // Blade ALWAYS trails cleanly backward-right & UPWARD (+0.56 world Y) so the 1.55m tip NEVER clips the ground in any roll direction!
      const rollFwdX = Math.sin(lowerYaw);
      const rollFwdZ = Math.cos(lowerYaw);
      const rollRightX = -rollFwdZ;
      const rollRightZ = rollFwdX;
      this._rifleBasisY
        .set(
          -rollFwdX * 0.70 + rollRightX * 0.44,
          0.56,
          -rollFwdZ * 0.70 + rollRightZ * 0.44
        )
        .normalize();
      this._rifleBasisX.crossVectors(this._worldUp, this._rifleBasisY);
      if (this._rifleBasisX.lengthSq() < 1e-6) {
        this._rifleBasisX.set(rollRightX, 0, rollRightZ);
      } else {
        this._rifleBasisX.normalize();
      }
      this._rifleBasisZ.crossVectors(this._rifleBasisX, this._rifleBasisY).normalize();
      this._rifleBasisMat.makeBasis(this._rifleBasisX, this._rifleBasisY, this._rifleBasisZ);
      this._rifleWorldQuat.setFromRotationMatrix(this._rifleBasisMat);

      this.rightHand.getWorldQuaternion(this._rifleParentQuat);
      this._rifleLocalQuat.copy(this._rifleParentQuat).invert().multiply(this._rifleWorldQuat);

      if (twoHandTotalW > 0.0005) {
        this._carryLocalQuat.copy(this._rifleParentQuat).invert().multiply(this._carryWorldQuat);
        this.sword.group.quaternion.copy(this._carryLocalQuat).slerp(this._rifleLocalQuat, this.rollBlend);
      } else {
        this.sword.group.quaternion.copy(this._rifleLocalQuat);
      }

      this._carryGripVec.set(0, 0.045, 0).applyQuaternion(this.sword.group.quaternion);
      this.sword.group.position.set(
        -this._carryGripVec.x,
        -0.03 - this._carryGripVec.y,
        0.01 - this._carryGripVec.z
      );
    } else if (twoHandTotalW > 0.0005) {
      // Lock Mode 1 two-handed sword (both upright right-of-shoulder stance AND sweeping two-handed combo slashes)
      this.rightHand.getWorldQuaternion(this._rifleParentQuat);
      this._carryLocalQuat.copy(this._rifleParentQuat).invert().multiply(this._carryWorldQuat);

      if (twoHandTotalW >= 0.9995) {
        this.sword.group.quaternion.copy(this._carryLocalQuat);
      } else {
        this.sword.group.quaternion.copy(this._baseSwordQuat).slerp(this._carryLocalQuat, twoHandTotalW);
      }

      // Place upper grip (y = +0.045) in right glove so left glove (8cm below at y = -0.035) wraps cleanly around lower hilt
      this._carryGripVec.set(0, 0.045, 0).applyQuaternion(this._carryLocalQuat);
      const carryPosX = 0 - this._carryGripVec.x;
      const carryPosY = -0.03 - this._carryGripVec.y;
      const carryPosZ = 0.01 - this._carryGripVec.z;

      this.sword.group.position.set(
        THREE.MathUtils.lerp(anchorPosX, carryPosX, twoHandTotalW),
        THREE.MathUtils.lerp(anchorPosY, carryPosY, twoHandTotalW),
        THREE.MathUtils.lerp(anchorPosZ, carryPosZ, twoHandTotalW)
      );
    } else {
      this.sword.group.quaternion.copy(this._baseSwordQuat);
      this.sword.group.position.set(anchorPosX, anchorPosY, anchorPosZ);
    }

    this.sword.group.updateMatrixWorld(true);
    this.capeCloth.update(
      this,
      {
        time: this.breathTime,
        horizontalSpeed,
        dashBlend: this.dashBlend,
        airBlend: this.airBlend,
        slashW,
        turnRate,
        groundHeight
      },
      dt
    );

    this.sword.updateEffects(
      Boolean(slash && slash.isEmittingTrail),
      Boolean(slash && slash.isFinisher),
      dt,
      camera,
      rawDt
    );
  }
}
