import * as THREE from 'three';

// High-Performance Post-Processing System for Jingle Souls:
// - Bypasses FBOs completely when all shaders are disabled (zero overhead).
// - Zero MSAA on intermediate FBOs (eliminates expensive double MSAA resolve blits).
// - Half/Quarter-res 2-level separable Bloom (~6-8x faster than full-res UnrealBloomPass).
// - Single Unified Final Uber-Pass combining Chromatic Aberration + Additive Bloom +
//   exact Three.js ACES Filmic Tone Mapping + Linear->sRGB + HiDPI Bayer 4x4 Retro Dither
//   in ONE fullscreen pass directly to the screen backbuffer.

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// 1. Soft-knee bright pass + 4-tap box downsample (full-res -> 0.5x res)
const BLOOM_PREFILTER_FRAGMENT = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uTexelSize;
  uniform float uThreshold;
  uniform float uSoftKnee;
  varying vec2 vUv;

  vec3 prefilter(vec3 c) {
    float br = max(c.r, max(c.g, c.b));
    float knee = uThreshold * uSoftKnee + 0.0001;
    float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
    soft = (soft * soft) / (4.0 * knee);
    float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
    return c * contrib;
  }

  void main() {
    vec2 d = uTexelSize * 0.5;
    vec3 c0 = texture2D(tInput, vUv + vec2(-d.x, -d.y)).rgb;
    vec3 c1 = texture2D(tInput, vUv + vec2( d.x, -d.y)).rgb;
    vec3 c2 = texture2D(tInput, vUv + vec2(-d.x,  d.y)).rgb;
    vec3 c3 = texture2D(tInput, vUv + vec2( d.x,  d.y)).rgb;
    vec3 avg = (c0 + c1 + c2 + c3) * 0.25;
    gl_FragColor = vec4(prefilter(avg), 1.0);
  }
`;

// 2. Fast 9-tap (5 bilinear texture fetches) separable Gaussian blur
const BLOOM_BLUR_FRAGMENT = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uDirection;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 0.2270270270;
    vec2 off1 = uDirection * 1.3846153846;
    vec2 off2 = uDirection * 3.2307692308;
    sum += texture2D(tInput, clamp(vUv + off1, 0.0, 1.0)).rgb * 0.3162162162;
    sum += texture2D(tInput, clamp(vUv - off1, 0.0, 1.0)).rgb * 0.3162162162;
    sum += texture2D(tInput, clamp(vUv + off2, 0.0, 1.0)).rgb * 0.0702702703;
    sum += texture2D(tInput, clamp(vUv - off2, 0.0, 1.0)).rgb * 0.0702702703;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

// 3. 4-tap downsample (0.5x -> 0.25x res)
const BLOOM_DOWNSAMPLE_FRAGMENT = /* glsl */ `
  uniform sampler2D tInput;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    vec2 d = uTexelSize;
    vec3 sum =
      texture2D(tInput, vUv + vec2(-d.x, -d.y)).rgb +
      texture2D(tInput, vUv + vec2( d.x, -d.y)).rgb +
      texture2D(tInput, vUv + vec2(-d.x,  d.y)).rgb +
      texture2D(tInput, vUv + vec2( d.x,  d.y)).rgb;
    gl_FragColor = vec4(sum * 0.25, 1.0);
  }
`;

// 4. Unified Final Uber-Pass:
//    Chromatic Aberration + Additive 2-Mip Bloom + exact Three.js ACESFilmicToneMapping +
//    Linear->sRGB transfer + Bayer 4x4 Retro Color Quantization Dither — all in 1 pass!
const UNIFIED_FINAL_FRAGMENT = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform sampler2D tBloomHalf;
  uniform sampler2D tBloomQuarter;

  uniform float uExposure;
  uniform float uAspect;
  uniform vec2 uResolution;
  uniform float uPixelRatio;

  uniform float uBloomEnabled;
  uniform float uBloomStrength;

  uniform float uDofEnabled;
  uniform float uDofStrength;
  uniform float uFocusDistance;
  uniform float uCameraNear;
  uniform float uCameraFar;

  uniform float uChromaticEnabled;
  uniform float uChromaticStrength;

  uniform float uDitherEnabled;
  uniform float uDitherStrength;

  uniform float uVignetteEnabled;
  uniform float uVignetteStrength;
  uniform float uVignetteSoftness;

  varying vec2 vUv;

  float linearizeSceneDepth(float depthSample) {
    float ndc = depthSample * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) / max(0.0001, (uCameraFar + uCameraNear - ndc * (uCameraFar - uCameraNear)));
  }

  float computeDofCoc(float linearDist) {
    // Smooth optically-inspired Circle of Confusion with a sharp focal deadzone around crosshair focus distance.
    // Gently dampens near-field blur so the 3rd-person player knight stays crisp when aiming far down the nave,
    // while keeping full cinematic bokeh on far background planes and out-of-focus depth layers.
    float denom = max(linearDist * 0.62 + uFocusDistance * 0.38, 1.25);
    float rel = abs(linearDist - uFocusDistance) / denom;
    float coc = smoothstep(0.11, 0.78, rel);
    if (linearDist < uFocusDistance) {
      // Keep the 3rd-person player zone (~2.2m-6.5m) sharp when aiming into the distance; allow gentle lens blur closer than 2.2m
      float veryNear = 1.0 - smoothstep(1.2, 2.8, linearDist);
      coc *= mix(0.14, 0.55, veryNear);
    }
    return coc * clamp(uDofStrength, 0.0, 1.0);
  }

  vec3 jsRRTAndODTFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }

  vec3 jsACESFilmic(vec3 color) {
    const mat3 ACESInputMat = mat3(
      vec3(0.59719, 0.07600, 0.02840),
      vec3(0.35458, 0.90834, 0.13383),
      vec3(0.04823, 0.01566, 0.83777)
    );
    const mat3 ACESOutputMat = mat3(
      vec3( 1.60475, -0.10208, -0.00327),
      vec3(-0.53108,  1.10813, -0.07276),
      vec3(-0.07367, -0.00605,  1.07602)
    );
    color *= uExposure / 0.6;
    color = ACESInputMat * color;
    color = jsRRTAndODTFit(color);
    color = ACESOutputMat * color;
    return clamp(color, 0.0, 1.0);
  }

  vec3 jsLinearToSRGB(vec3 c) {
    vec3 lower = c * 12.92;
    vec3 higher = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lower, higher, step(vec3(0.0031308), c));
  }

  float bayer4x4(vec2 cell) {
    int x = int(mod(cell.x, 4.0));
    int y = int(mod(cell.y, 4.0));
    int idx = y * 4 + x;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    vec2 baseUv = vUv;

    // Optional mild retro pixel-grid snap when Dither intensity is high
    if (uDitherEnabled > 0.5 && uDitherStrength > 0.45) {
      float snapBlend = smoothstep(0.45, 1.0, uDitherStrength);
      float texelStep = max(1.0, floor(uPixelRatio * mix(1.0, 2.0, snapBlend) + 0.5));
      vec2 grid = max(vec2(1.0), uResolution / texelStep);
      vec2 retroUv = (floor(vUv * grid) + 0.5) / grid;
      baseUv = mix(vUv, retroUv, snapBlend * 0.65);
    }

    vec3 linearCol;
    if (uChromaticEnabled > 0.5 && uChromaticStrength > 0.001) {
      vec2 centered = baseUv - 0.5;
      vec2 aspectVec = vec2(centered.x * uAspect, centered.y);
      float dist = length(aspectVec);
      float radialFactor = pow(clamp(dist * 1.45, 0.0, 1.35), 1.45);
      vec2 dir = dist > 0.0001 ? normalize(centered) : vec2(0.0);
      vec2 shift = dir * radialFactor * uChromaticStrength * 0.011;

      vec2 uvR = clamp(baseUv + shift, vec2(0.0), vec2(1.0));
      vec2 uvB = clamp(baseUv - shift, vec2(0.0), vec2(1.0));

      linearCol.r = texture2D(tScene, uvR).r;
      linearCol.g = texture2D(tScene, baseUv).g;
      linearCol.b = texture2D(tScene, uvB).b;
    } else {
      linearCol = texture2D(tScene, baseUv).rgb;
    }

    // Hardware depth-based cinematic Bokeh Depth of Field (computed in linear HDR before ACES!)
    if (uDofEnabled > 0.5 && uDofStrength > 0.001) {
      float centerDepth = linearizeSceneDepth(texture2D(tDepth, baseUv).r);
      float centerCoc = computeDofCoc(centerDepth);

      if (centerCoc > 0.012) {
        // Aspect-corrected 12-tap Golden-Angle Poisson bokeh disc (radius scales cleanly with uDofStrength)
        float maxRadius = (0.003 + 0.0145 * uDofStrength) * centerCoc;
        vec2 invAspect = vec2(1.0 / max(0.5, uAspect), 1.0);

        vec3 accum = linearCol;
        float weightSum = 1.0;

        const int TAPS = 12;
        vec2 offsets[TAPS];
        offsets[0]  = vec2( 0.35,  0.00);
        offsets[1]  = vec2(-0.18,  0.31);
        offsets[2]  = vec2(-0.18, -0.31);
        offsets[3]  = vec2( 0.62,  0.26);
        offsets[4]  = vec2(-0.08,  0.67);
        offsets[5]  = vec2(-0.63,  0.24);
        offsets[6]  = vec2(-0.44, -0.52);
        offsets[7]  = vec2( 0.28, -0.61);
        offsets[8]  = vec2( 0.94, -0.22);
        offsets[9]  = vec2( 0.42,  0.88);
        offsets[10] = vec2(-0.78,  0.58);
        offsets[11] = vec2(-0.55, -0.82);

        for (int i = 0; i < TAPS; i++) {
          vec2 sampleUv = clamp(baseUv + offsets[i] * maxRadius * invAspect, vec2(0.001), vec2(0.999));
          float tapDepth = linearizeSceneDepth(texture2D(tDepth, sampleUv).r);
          float tapCoc = computeDofCoc(tapDepth);
          // Prevent sharp foreground edges from smearing halo onto background, while letting foreground bokeh bleed smoothly
          float depthWeight = (tapDepth >= centerDepth - 0.35) ? 1.0 : clamp(tapCoc / max(centerCoc, 0.001), 0.12, 1.0);
          accum += texture2D(tScene, sampleUv).rgb * depthWeight;
          weightSum += depthWeight;
        }
        linearCol = accum / weightSum;
      }
    }

    if (uBloomEnabled > 0.5 && uBloomStrength > 0.001) {
      vec3 bloomTight = texture2D(tBloomHalf, baseUv).rgb;
      vec3 bloomWide = texture2D(tBloomQuarter, baseUv).rgb;
      vec3 bloom = bloomTight * 0.45 + bloomWide * 0.75;
      linearCol += bloom * uBloomStrength;
    }

    // Tone mapping + sRGB transfer (100% parity with ACESFilmic WebGLRenderer)
    vec3 col = jsLinearToSRGB(jsACESFilmic(linearCol));

    if (uDitherEnabled > 0.5 && uDitherStrength > 0.001) {
      float s = clamp(uDitherStrength, 0.0, 1.0);
      float cellSize = max(1.0, floor(uPixelRatio * mix(1.0, 2.25, s) + 0.5));
      vec2 snappedCell = floor(gl_FragCoord.xy / cellSize);

      float colorLevels = mix(26.0, 5.0, pow(s, 0.85));
      float threshold = bayer4x4(snappedCell) - 0.5;
      float spread = mix(0.65, 1.05, s) / colorLevels;

      vec3 quantized = clamp(
        floor((col + threshold * spread) * colorLevels + 0.5) / colorLevels,
        0.0,
        1.0
      );
      float mixAmt = smoothstep(0.0, 0.14, s);
      col = mix(col, quantized, mixAmt);
    }

    if (uVignetteEnabled > 0.5 && uVignetteStrength > 0.001) {
      vec2 vPos = (vUv - 0.5) * vec2(max(1.0, uAspect * 0.72), 1.0);
      float vDist = length(vPos) * 1.4142;
      float soft = clamp(uVignetteSoftness, 0.12, 0.98);
      float inner = max(0.05, 1.0 - soft * 0.85);
      float vig = smoothstep(inner, 1.28, vDist);
      col *= 1.0 - vig * clamp(uVignetteStrength, 0.0, 1.0);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class PostProcessingSystem {
  constructor(renderer, scene, camera, initialConfig = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this.config = {
      bloomEnabled: Boolean(initialConfig.bloomEnabled ?? true),
      bloomStrength: Number.isFinite(initialConfig.bloomStrength)
        ? initialConfig.bloomStrength
        : 0.20,
      chromaticEnabled: Boolean(initialConfig.chromaticEnabled ?? false),
      chromaticStrength: Number.isFinite(initialConfig.chromaticStrength)
        ? initialConfig.chromaticStrength
        : 0.45,
      ditherEnabled: Boolean(initialConfig.ditherEnabled ?? false),
      ditherStrength: Number.isFinite(initialConfig.ditherStrength)
        ? initialConfig.ditherStrength
        : 0.55,
      vignetteEnabled: Boolean(initialConfig.vignetteEnabled ?? true),
      vignetteStrength: Number.isFinite(initialConfig.vignetteStrength)
        ? initialConfig.vignetteStrength
        : 0.36,
      vignetteSoftness: Number.isFinite(initialConfig.vignetteSoftness)
        ? initialConfig.vignetteSoftness
        : 0.55,
      dofEnabled: Boolean(initialConfig.dofEnabled ?? true),
      dofStrength: Number.isFinite(initialConfig.dofStrength)
        ? initialConfig.dofStrength
        : 0.55,
      focusDistance: Number.isFinite(initialConfig.focusDistance)
        ? initialConfig.focusDistance
        : 10.0
    };

    // Single reusable full-screen triangle/quad geometry & orthographic camera (zero per-frame alloc)
    this._quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._quadGeo = new THREE.PlaneGeometry(2, 2);
    this._quadScene = new THREE.Scene();
    this._quadMesh = new THREE.Mesh(this._quadGeo, null);
    this._quadMesh.frustumCulled = false;
    this._quadScene.add(this._quadMesh);

    const targetOpts = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
      samples: 0
    };

    this.depthTexture = new THREE.DepthTexture(1, 1);
    this.depthTexture.type = THREE.UnsignedIntType;
    this.depthTexture.minFilter = THREE.NearestFilter;
    this.depthTexture.magFilter = THREE.NearestFilter;

    this.sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
      ...targetOpts,
      depthBuffer: true,
      depthTexture: this.depthTexture
    });
    this.bloomHalfA = new THREE.WebGLRenderTarget(1, 1, targetOpts);
    this.bloomHalfB = new THREE.WebGLRenderTarget(1, 1, targetOpts);
    this.bloomQuarterA = new THREE.WebGLRenderTarget(1, 1, targetOpts);
    this.bloomQuarterB = new THREE.WebGLRenderTarget(1, 1, targetOpts);

    this.prefilterMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uThreshold: { value: 0.88 },
        uSoftKnee: { value: 0.32 }
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLOOM_PREFILTER_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.downsampleMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 640, 1 / 360) }
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLOOM_DOWNSAMPLE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uDirection: { value: new THREE.Vector2(1 / 640, 0) }
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLOOM_BLUR_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.finalMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneTarget.texture },
        tDepth: { value: this.depthTexture },
        tBloomHalf: { value: this.bloomHalfA.texture },
        tBloomQuarter: { value: this.bloomQuarterA.texture },
        uExposure: { value: renderer.toneMappingExposure ?? 1.12 },
        uAspect: { value: 1.0 },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uPixelRatio: { value: 1.0 },
        uBloomEnabled: { value: 1.0 },
        uBloomStrength: { value: this.config.bloomStrength },
        uDofEnabled: { value: this.config.dofEnabled ? 1.0 : 0.0 },
        uDofStrength: { value: this.config.dofStrength },
        uFocusDistance: { value: this.config.focusDistance },
        uCameraNear: { value: camera.near ?? 0.06 },
        uCameraFar: { value: camera.far ?? 180 },
        uChromaticEnabled: { value: 0.0 },
        uChromaticStrength: { value: this.config.chromaticStrength },
        uDitherEnabled: { value: 0.0 },
        uDitherStrength: { value: this.config.ditherStrength },
        uVignetteEnabled: { value: this.config.vignetteEnabled ? 1.0 : 0.0 },
        uVignetteStrength: { value: this.config.vignetteStrength },
        uVignetteSoftness: { value: this.config.vignetteSoftness }
      },
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: UNIFIED_FINAL_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this._halfW = 1;
    this._halfH = 1;
    this._quarterW = 1;
    this._quarterH = 1;

    this.resize(window.innerWidth, window.innerHeight);
    this._applyConfig();
  }

  _applyConfig() {
    const u = this.finalMat.uniforms;
    u.uBloomEnabled.value = this.config.bloomEnabled ? 1.0 : 0.0;
    u.uBloomStrength.value = Math.max(0, Number(this.config.bloomStrength) || 0);
    u.uChromaticEnabled.value = this.config.chromaticEnabled ? 1.0 : 0.0;
    u.uChromaticStrength.value = Math.max(0, Number(this.config.chromaticStrength) || 0);
    u.uDitherEnabled.value = this.config.ditherEnabled ? 1.0 : 0.0;
    u.uDitherStrength.value = Math.max(0, Math.min(1, Number(this.config.ditherStrength) || 0));
    u.uVignetteEnabled.value = this.config.vignetteEnabled ? 1.0 : 0.0;
    u.uVignetteStrength.value = Math.max(0, Math.min(1, Number(this.config.vignetteStrength) || 0));
    u.uVignetteSoftness.value = Math.max(0.12, Math.min(0.98, Number(this.config.vignetteSoftness) || 0.55));
    u.uDofEnabled.value = this.config.dofEnabled ? 1.0 : 0.0;
    u.uDofStrength.value = Math.max(0, Math.min(1, Number(this.config.dofStrength) || 0));
    u.uFocusDistance.value = Math.max(0.8, Math.min(120, Number(this.config.focusDistance) || 10.0));
  }

  setFocusDistance(distance) {
    if (!Number.isFinite(distance)) return;
    const clamped = Math.max(0.8, Math.min(120, distance));
    this.config.focusDistance = clamped;
    this.finalMat.uniforms.uFocusDistance.value = clamped;
  }

  hasAnyActiveEffect() {
    return (
      this.config.bloomEnabled ||
      this.config.chromaticEnabled ||
      this.config.ditherEnabled ||
      (this.config.vignetteEnabled && this.config.vignetteStrength > 0.001) ||
      (this.config.dofEnabled && this.config.dofStrength > 0.001)
    );
  }

  updateConfig(patch = {}) {
    if (patch.bloomEnabled !== undefined) {
      this.config.bloomEnabled = Boolean(patch.bloomEnabled);
    }
    if (patch.bloomStrength !== undefined && Number.isFinite(Number(patch.bloomStrength))) {
      this.config.bloomStrength = Number(patch.bloomStrength);
    }
    if (patch.chromaticEnabled !== undefined) {
      this.config.chromaticEnabled = Boolean(patch.chromaticEnabled);
    }
    if (
      patch.chromaticStrength !== undefined &&
      Number.isFinite(Number(patch.chromaticStrength))
    ) {
      this.config.chromaticStrength = Number(patch.chromaticStrength);
    }
    if (patch.ditherEnabled !== undefined) {
      this.config.ditherEnabled = Boolean(patch.ditherEnabled);
    }
    if (patch.ditherStrength !== undefined && Number.isFinite(Number(patch.ditherStrength))) {
      this.config.ditherStrength = Number(patch.ditherStrength);
    }
    if (patch.vignetteEnabled !== undefined) {
      this.config.vignetteEnabled = Boolean(patch.vignetteEnabled);
    }
    if (patch.vignetteStrength !== undefined && Number.isFinite(Number(patch.vignetteStrength))) {
      this.config.vignetteStrength = Number(patch.vignetteStrength);
    }
    if (patch.vignetteSoftness !== undefined && Number.isFinite(Number(patch.vignetteSoftness))) {
      this.config.vignetteSoftness = Number(patch.vignetteSoftness);
    }
    if (patch.dofEnabled !== undefined) {
      this.config.dofEnabled = Boolean(patch.dofEnabled);
    }
    if (patch.dofStrength !== undefined && Number.isFinite(Number(patch.dofStrength))) {
      this.config.dofStrength = Number(patch.dofStrength);
    }
    if (patch.focusDistance !== undefined && Number.isFinite(Number(patch.focusDistance))) {
      this.config.focusDistance = Number(patch.focusDistance);
    }
    this._applyConfig();
  }

  resize(width, height) {
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    const pixelRatio = this.renderer.getPixelRatio();
    const rtW = Math.max(1, Math.floor(safeW * pixelRatio));
    const rtH = Math.max(1, Math.floor(safeH * pixelRatio));

    this.sceneTarget.setSize(rtW, rtH);

    // Half-res & Quarter-res bloom buffers (capped nicely so 4K/Retina never overworks blur passes)
    this._halfW = Math.max(1, Math.floor(rtW * 0.5));
    this._halfH = Math.max(1, Math.floor(rtH * 0.5));
    this._quarterW = Math.max(1, Math.floor(rtW * 0.25));
    this._quarterH = Math.max(1, Math.floor(rtH * 0.25));

    this.bloomHalfA.setSize(this._halfW, this._halfH);
    this.bloomHalfB.setSize(this._halfW, this._halfH);
    this.bloomQuarterA.setSize(this._quarterW, this._quarterH);
    this.bloomQuarterB.setSize(this._quarterW, this._quarterH);

    this.prefilterMat.uniforms.uTexelSize.value.set(1 / rtW, 1 / rtH);
    this.downsampleMat.uniforms.uTexelSize.value.set(1 / this._halfW, 1 / this._halfH);

    this.finalMat.uniforms.uAspect.value = safeW / safeH;
    this.finalMat.uniforms.uResolution.value.set(rtW, rtH);
    this.finalMat.uniforms.uPixelRatio.value = pixelRatio;
  }

  _runQuadPass(material, target) {
    this._quadMesh.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this._quadScene, this._quadCam);
  }

  render() {
    if (!this.hasAnyActiveEffect()) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // 1. Render main 3D scene once into linear HDR FBO (zero MSAA resolve overhead)
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.render(this.scene, this.camera);

    // 2. Fast 2-level Half/Quarter-Res Bloom (only when Bloom is active!)
    if (this.config.bloomEnabled && this.config.bloomStrength > 0.001) {
      // Bright extract + downsample to 0.5x
      this.prefilterMat.uniforms.tInput.value = this.sceneTarget.texture;
      this._runQuadPass(this.prefilterMat, this.bloomHalfA);

      // Tight, clean subtle bloom radius (~0.4 equivalent) preventing washed-out floor highlights
      this.blurMat.uniforms.tInput.value = this.bloomHalfA.texture;
      this.blurMat.uniforms.uDirection.value.set(0.85 / this._halfW, 0);
      this._runQuadPass(this.blurMat, this.bloomHalfB);

      this.blurMat.uniforms.tInput.value = this.bloomHalfB.texture;
      this.blurMat.uniforms.uDirection.value.set(0, 0.85 / this._halfH);
      this._runQuadPass(this.blurMat, this.bloomHalfA);

      // Downsample to 0.25x + controlled soft halo
      this.downsampleMat.uniforms.tInput.value = this.bloomHalfA.texture;
      this._runQuadPass(this.downsampleMat, this.bloomQuarterA);

      this.blurMat.uniforms.tInput.value = this.bloomQuarterA.texture;
      this.blurMat.uniforms.uDirection.value.set(1.0 / this._quarterW, 0);
      this._runQuadPass(this.blurMat, this.bloomQuarterB);

      this.blurMat.uniforms.tInput.value = this.bloomQuarterB.texture;
      this.blurMat.uniforms.uDirection.value.set(0, 1.0 / this._quarterH);
      this._runQuadPass(this.blurMat, this.bloomQuarterA);
    }

    // 3. Unified Final Uber-Pass directly to screen (CA + Bokeh DoF + Bloom + ACES + sRGB + Vignette + Bayer Dither)
    this.finalMat.uniforms.uExposure.value = this.renderer.toneMappingExposure ?? 1.12;
    this.finalMat.uniforms.uCameraNear.value = this.camera.near ?? 0.06;
    this.finalMat.uniforms.uCameraFar.value = this.camera.far ?? 180;
    this._runQuadPass(this.finalMat, null);
  }
}
