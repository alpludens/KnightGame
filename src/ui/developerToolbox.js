import './toolbox.css';
import TUNING_DEFAULTS from '../config/tuning.json';

const OVERRIDE_STORAGE_KEY = 'knightgame_tuning_overrides_v2';
const SOURCE_HASH = JSON.stringify(TUNING_DEFAULTS);

let savedDefaults = { ...TUNING_DEFAULTS };
let liveMath = { ...TUNING_DEFAULTS };

if (!import.meta.env?.DEV) {
  try {
    const raw = localStorage.getItem(OVERRIDE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.sourceHash === SOURCE_HASH && parsed.overrides) {
        savedDefaults = { ...TUNING_DEFAULTS, ...parsed.overrides };
        liveMath = { ...savedDefaults };
      }
    }
  } catch {
    // ignore storage errors
  }
}

const ICONS = {
  sliders: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/></svg>`,
  sun: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/><line x1="4.9" y1="4.9" x2="7.1" y2="7.1"/><line x1="16.9" y1="16.9" x2="19.1" y2="19.1"/><line x1="19.1" y1="4.9" x2="16.9" y2="7.1"/><line x1="7.1" y1="16.9" x2="4.9" y2="19.1"/></svg>`,
  sparkles: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6z"/></svg>`,
  camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M23 19H1V7h5l2-3h8l2 3h5v12z"/><circle cx="12" cy="13" r="3.5"/></svg>`,
  swords: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" y1="19" x2="19" y2="13"/><line x1="16" y1="16" x2="20" y2="20"/><line x1="19" y1="21" x2="21" y2="19"/></svg>`,
  volume: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5.5a9 9 0 0 1 0 13"/></svg>`,
  flame: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M12 2c3 4 6 7 6 12a6 6 0 1 1-12 0c0-2.8 1.5-5.2 3.2-7.3.4 1.8 1.4 2.8 2.8 2.8 0-2.5-.5-5 0-7.5z"/></svg>`,
  cloud: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M6 19h13a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 9.1 9.4 4.2 4.2 0 0 0 6 19z"/></svg>`,
  shield: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/></svg>`,
  crosshair: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><circle cx="12" cy="12" r="8"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>`,
  compass: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><circle cx="12" cy="12" r="9"/><polygon points="16 8 14 14 8 16 10 10 16 8"/></svg>`,
  eye: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  save: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><path d="M19 21H5V3h11l3 3v15z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
  rotateCcw: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>`,
  copy: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><rect x="9" y="9" width="12" height="12"/><path d="M5 15H3V3h12v2"/></svg>`,
  close: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  fileJson: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square"><path d="M14 2H6v20h12V8l-4-6z"/><polyline points="14 2 14 8 18 8"/></svg>`,
  play: `<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`
};

function setSliderProgress(inputEl) {
  const min = parseFloat(inputEl.min);
  const max = parseFloat(inputEl.max);
  const val = parseFloat(inputEl.value);
  const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
  inputEl.style.setProperty('--slider-progress-ratio', ratio.toFixed(4));
  inputEl.classList.toggle('slider-at-zero', ratio <= 0.0001);
}

function buildSectionHeader(title, icon, rightHtml = '') {
  return `
    <div class="dev-toolbox-section-header">
      <span class="dev-toolbox-section-title">
        <span class="dev-toolbox-section-icon">${icon}</span>
        <span>${title}</span>
      </span>
      ${rightHtml}
    </div>
  `;
}

function buildSliderRow({ id, label, icon, min, max, step, value, format }) {
  const formatted = format ? format(value) : String(value);
  return `
    <div class="dev-toolbox-row">
      <div class="dev-toolbox-label-group">
        <label class="dev-toolbox-label" for="${id}">
          ${icon ? `<span class="dev-toolbox-opt-icon">${icon}</span>` : ''}
          <span>${label}</span>
        </label>
        <span class="dev-toolbox-value-tag" id="${id}-val">${formatted}</span>
      </div>
      <input
        class="dev-toolbox-slider"
        type="range"
        id="${id}"
        min="${min}"
        max="${max}"
        step="${step}"
        value="${value}"
      />
    </div>
  `;
}

function buildCheckboxRow({ id, label, icon, checked }) {
  return `
    <div class="dev-toolbox-row dev-toolbox-checkbox-row">
      <label class="dev-toolbox-checkbox-label" for="${id}">
        <span class="dev-toolbox-checkbox-left">
          ${icon ? `<span class="dev-toolbox-opt-icon">${icon}</span>` : ''}
          <span>${label}</span>
        </span>
        <input type="checkbox" id="${id}" ${checked ? 'checked' : ''} />
      </label>
    </div>
  `;
}

function buildDetailFooterHTML() {
  return `
    <div class="dev-toolbox-footer">
      <span class="dev-toolbox-footer-meta">
        ${ICONS.fileJson}
        <span>src/config/tuning.json</span>
      </span>
      <div class="dev-toolbox-footer-actions">
        <button type="button" class="dev-toolbox-btn btn-secondary" id="dtb-reset-btn">
          ${ICONS.rotateCcw}
          <span>Sıfırla</span>
        </button>
        <button type="button" class="dev-toolbox-btn btn-primary" id="dtb-save-btn">
          ${ICONS.save}
          <span>Kaydet</span>
        </button>
      </div>
    </div>
  `;
}

const LIGHT_PRESETS = {
  dramatic: {
    label: 'Dramatik Kontrast',
    values: {
      atmo_sunIntensity: 5.8,
      atmo_sunWarmth: 0.72,
      atmo_wallCoolness: 0.45,
      atmo_sunElevation: 34,
      atmo_sunAzimuth: 14,
      atmo_ambientFill: 0.16,
      atmo_azureFill: 0.14,
      atmo_envIntensity: 0.72,
      atmo_windowPoolIntensity: 0.72,
      atmo_godRayIntensity: 1.30,
      atmo_exposure: 1.04
    }
  },
  cathedral_gold: {
    label: 'Altın Katedral',
    values: {
      atmo_sunIntensity: 5.2,
      atmo_sunWarmth: 0.58,
      atmo_wallCoolness: 0.22,
      atmo_sunElevation: 36,
      atmo_sunAzimuth: 14,
      atmo_ambientFill: 0.24,
      atmo_azureFill: 0.18,
      atmo_envIntensity: 0.78,
      atmo_windowPoolIntensity: 0.58,
      atmo_godRayIntensity: 1.15,
      atmo_exposure: 1.08
    }
  },
  dark_sanctum: {
    label: 'Karanlık Mabed',
    values: {
      atmo_sunIntensity: 4.4,
      atmo_sunWarmth: 0.85,
      atmo_wallCoolness: 0.75,
      atmo_sunElevation: 28,
      atmo_sunAzimuth: 22,
      atmo_ambientFill: 0.08,
      atmo_azureFill: 0.10,
      atmo_envIntensity: 0.52,
      atmo_windowPoolIntensity: 0.85,
      atmo_godRayIntensity: 1.45,
      atmo_exposure: 0.96
    }
  }
};

export function initDeveloperToolbox(app) {
  let isOpen = false;
  let activeModuleId = 'cathedral_light';
  let isAbComparing = false;
  let compareSnapshotB = null;
  let compareKeys = null;
  let toastTimer = null;
  let activeDetailRefresh = null;

  function applyLiveMathToGame(state, onlyKeys = null) {
    const keySet = onlyKeys ? new Set(onlyKeys) : null;
    const shouldApply = (keys) => !keySet || keys.some((k) => keySet.has(k));

    if (shouldApply(['atmo_sunIntensity'])) {
      app.atmosphere?.setSunIntensity(state.atmo_sunIntensity);
    }
    if (shouldApply(['atmo_sunWarmth'])) {
      app.atmosphere?.setSunWarmth(state.atmo_sunWarmth);
    }
    if (shouldApply(['atmo_wallCoolness'])) {
      app.arena?.setWallCoolness(state.atmo_wallCoolness);
    }
    if (shouldApply(['atmo_wetness'])) {
      app.arena?.setWetness(state.atmo_wetness);
    }
    if (shouldApply(['atmo_mistWindowIntensity'])) {
      app.arena?.setMistWindowIntensity(state.atmo_mistWindowIntensity);
    }
    if (shouldApply(['atmo_sunElevation', 'atmo_sunAzimuth'])) {
      app.atmosphere?.setSunAngle(state.atmo_sunElevation, state.atmo_sunAzimuth);
    }
    if (shouldApply(['atmo_ambientFill'])) {
      app.atmosphere?.setAmbientFill(state.atmo_ambientFill);
    }
    if (shouldApply(['atmo_azureFill'])) {
      app.atmosphere?.setAzureFill(state.atmo_azureFill);
    }
    if (shouldApply(['atmo_envIntensity'])) {
      app.atmosphere?.setEnvIntensity(state.atmo_envIntensity);
    }
    if (shouldApply(['atmo_windowPoolIntensity'])) {
      app.arena?.setWindowPoolIntensity(state.atmo_windowPoolIntensity);
    }
    if (shouldApply(['atmo_godRayIntensity'])) {
      app.arena?.setGodRayIntensity(state.atmo_godRayIntensity);
    }
    if (shouldApply(['atmo_dustIntensity'])) {
      app.atmosphere?.setDustIntensity(state.atmo_dustIntensity);
    }
    if (shouldApply(['atmo_sconceIntensity'])) {
      app.arena?.setSconceIntensity(state.atmo_sconceIntensity);
    }
    if (shouldApply(['atmo_fogDensity'])) {
      app.atmosphere?.setFogDensity(state.atmo_fogDensity);
    }
    if (shouldApply(['atmo_exposure']) && app.renderer) {
      app.renderer.toneMappingExposure = state.atmo_exposure;
    }

    if (
      shouldApply([
        'shader_bloomEnabled',
        'shader_bloomStrength',
        'shader_vignetteEnabled',
        'shader_vignetteStrength',
        'shader_vignetteSoftness',
        'shader_dofEnabled',
        'shader_dofStrength',
        'shader_chromaticEnabled',
        'shader_chromaticStrength',
        'shader_ditherEnabled',
        'shader_ditherStrength'
      ])
    ) {
      app.postProcessing?.updateConfig?.({
        bloomEnabled: Boolean(state.shader_bloomEnabled),
        bloomStrength: Number(state.shader_bloomStrength),
        vignetteEnabled: Boolean(state.shader_vignetteEnabled),
        vignetteStrength: Number(state.shader_vignetteStrength),
        vignetteSoftness: Number(state.shader_vignetteSoftness),
        dofEnabled: Boolean(state.shader_dofEnabled),
        dofStrength: Number(state.shader_dofStrength),
        chromaticEnabled: Boolean(state.shader_chromaticEnabled),
        chromaticStrength: Number(state.shader_chromaticStrength),
        ditherEnabled: Boolean(state.shader_ditherEnabled),
        ditherStrength: Number(state.shader_ditherStrength)
      });
    }

    if (shouldApply(['gfx_resolutionScale'])) {
      app.setResolutionScale?.(state.gfx_resolutionScale);
    }
    if (shouldApply(['gfx_shadowQuality'])) {
      app.setShadowQuality?.(state.gfx_shadowQuality);
    }

    if (
      shouldApply([
        'atmo_cameraFov',
        'cam_normalHeight',
        'cam_lockOnHeight',
        'cam_aimHeight',
        'cam_lockOnFovDelta',
        'cam_lockOnRotateSpeed',
        'cam_lockOnMaxTurnDeg',
        'cam_lockOnCloseDamp',
        'cam_lockOnCloseRadius'
      ])
    ) {
      app.shoulderCamera?.updateConfig({
        baseFov: state.atmo_cameraFov,
        normalHeight: state.cam_normalHeight,
        lockOnHeight: state.cam_lockOnHeight,
        aimHeight: state.cam_aimHeight,
        lockOnFovDelta: state.cam_lockOnFovDelta,
        lockOnRotateSpeed: state.cam_lockOnRotateSpeed,
        lockOnMaxTurnDeg: state.cam_lockOnMaxTurnDeg,
        lockOnCloseDamp: state.cam_lockOnCloseDamp,
        lockOnCloseRadius: state.cam_lockOnCloseRadius
      });
    }

    if (shouldApply(['sfx_enabled'])) {
      const enabled = Boolean(state.sfx_enabled);
      app.audio?.setEnabled?.(enabled);
      if (app.settings) app.settings.audioEnabled = enabled;
      app.hud?.syncSettings?.({ audioEnabled: enabled });
    }
    if (shouldApply(['sfx_volume'])) app.audio?.setSfxVolume?.(Number(state.sfx_volume));
    if (shouldApply(['sfx_roomReverb'])) app.audio?.setRoomReverb?.(Number(state.sfx_roomReverb));
    if (shouldApply(['music_enabled'])) {
      const enabled = Boolean(state.music_enabled);
      app.music?.setEnabled?.(enabled);
      if (enabled) app.music?.tryStart?.();
      if (app.settings) app.settings.musicEnabled = enabled;
      app.hud?.syncSettings?.({ musicEnabled: enabled });
    }
    if (shouldApply(['music_volume'])) {
      const vol = Number(state.music_volume);
      app.music?.setVolume?.(vol);
      if (app.settings) app.settings.musicVolume = vol;
      app.hud?.syncSettings?.({ musicVolume: vol });
    }

    if (shouldApply(['wave_godMode']) && app.player) {
      app.player.godMode = Boolean(state.wave_godMode);
    }
    if (shouldApply(['spawner_aiEnabled'])) {
      app.enemies?.setAiEnabled(Boolean(state.spawner_aiEnabled));
    }
    if (shouldApply(['spawner_enemyScale'])) {
      app.enemies?.setSpawnScale(Number(state.spawner_enemyScale));
    }
  }

  function wireSlider(container, { id, key, format, onChange, onDirtyChange }) {
    const inputEl = container.querySelector(`#${id}`);
    const valEl = container.querySelector(`#${id}-val`);
    if (!inputEl) return null;

    const sync = (val) => {
      inputEl.value = String(val);
      if (valEl) valEl.textContent = format ? format(val) : String(val);
      setSliderProgress(inputEl);
    };

    sync(liveMath[key]);

    inputEl.addEventListener('input', () => {
      const num = parseFloat(inputEl.value);
      liveMath[key] = num;
      if (valEl) valEl.textContent = format ? format(num) : String(num);
      setSliderProgress(inputEl);
      onChange?.(num);
      onDirtyChange?.();
    });

    return sync;
  }

  function wireCheckbox(container, { id, key, onChange, onDirtyChange }) {
    const inputEl = container.querySelector(`#${id}`);
    if (!inputEl) return null;

    const sync = (val) => {
      inputEl.checked = Boolean(val);
    };
    sync(liveMath[key]);

    inputEl.addEventListener('change', () => {
      liveMath[key] = Boolean(inputEl.checked);
      onChange?.(liveMath[key]);
      onDirtyChange?.();
    });
    return sync;
  }

  const CATEGORIES = [
    { id: 'visuals', label: 'GÖRSEL & IŞIK' },
    { id: 'gameplay', label: 'OYNANIŞ & KAMERA' },
    { id: 'audio', label: 'SES' }
  ];

  const TOOLBOX_MODULES = [
    {
      id: 'cathedral_light',
      category: 'visuals',
      title: 'Katedral Işık & Kontrast',
      subtitle: 'Vitray güneş açısı, zemin ışık havuzları ve gölge kontrastı',
      icon: ICONS.sun,
      keys: [
        'atmo_sunIntensity',
        'atmo_sunWarmth',
        'atmo_wallCoolness',
        'atmo_wetness',
        'atmo_mistWindowIntensity',
        'atmo_sunElevation',
        'atmo_sunAzimuth',
        'atmo_ambientFill',
        'atmo_azureFill',
        'atmo_windowPoolIntensity',
        'atmo_godRayIntensity',
        'atmo_dustIntensity',
        'atmo_envIntensity',
        'atmo_sconceIntensity',
        'atmo_fogDensity'
      ],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            ${buildSectionHeader('Hızlı Kontrast Profilleri', ICONS.sparkles)}
            <div class="dev-toolbox-btn-row" style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-bottom:10px;">
              <button type="button" class="dev-toolbox-btn btn-secondary" data-preset="dramatic">Dramatik</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-preset="cathedral_gold">Altın Katedral</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-preset="dark_sanctum">Karanlık</button>
            </div>

            ${buildSectionHeader('Vitray Güneş & Zemin Kontrastı', ICONS.sun)}
            ${buildSliderRow({ id: 'dtb-sun-int', label: 'Vitray Güneş Şiddeti', icon: ICONS.sun, min: 0.5, max: 10.0, step: 0.1, value: liveMath.atmo_sunIntensity, format: (v) => v.toFixed(1) })}
            ${buildSliderRow({ id: 'dtb-sun-warm', label: 'Güneş Işığı Sıcaklığı (Beyaz → Altın/Amber)', icon: ICONS.flame, min: 0.0, max: 1.0, step: 0.02, value: liveMath.atmo_sunWarmth, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-wall-cool', label: 'Katedral Duvar Soğukluğu (Kumtaşı → Soğuk Taş)', icon: ICONS.cloud, min: 0.0, max: 1.0, step: 0.02, value: liveMath.atmo_wallCoolness, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-wetness', label: 'Zemin Islaklık & Su Birikintileri', icon: ICONS.sparkles, min: 0.0, max: 1.0, step: 0.02, value: liveMath.atmo_wetness, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-mist-win', label: 'Sol Sisli Pencere Parlaklığı', icon: ICONS.cloud, min: 0.0, max: 2.2, step: 0.05, value: liveMath.atmo_mistWindowIntensity, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-amb-fill', label: 'Gölge Ortam Işığı (Düşür = Yüksek Kontrast)', icon: ICONS.eye, min: 0.0, max: 1.2, step: 0.02, value: liveMath.atmo_ambientFill, format: (v) => v.toFixed(2) })}
            ${buildSliderRow({ id: 'dtb-pool-int', label: 'Vitray Zemin Işık Havuzu', icon: ICONS.sparkles, min: 0.0, max: 2.0, step: 0.05, value: liveMath.atmo_windowPoolIntensity, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-sun-elev', label: 'Güneş Yükseklik Açısı', icon: ICONS.compass, min: 18, max: 66, step: 1, value: liveMath.atmo_sunElevation, format: (v) => `${Math.round(v)}°` })}
            ${buildSliderRow({ id: 'dtb-sun-azim', label: 'Güneş Yatay Sapma (Çapraz)', icon: ICONS.compass, min: -40, max: 40, step: 1, value: liveMath.atmo_sunAzimuth, format: (v) => `${Math.round(v)}°` })}

            ${buildSectionHeader('Atmosfer, Hüzme & Zırh Yansıması', ICONS.cloud)}
            ${buildSliderRow({ id: 'dtb-godray', label: 'Hacimsel Işık Hüzmesi (God Rays)', icon: ICONS.sun, min: 0.0, max: 2.5, step: 0.05, value: liveMath.atmo_godRayIntensity, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-env-int', label: 'Şövalye Zırh Metalik Yansıma', icon: ICONS.shield, min: 0.1, max: 2.0, step: 0.05, value: liveMath.atmo_envIntensity, format: (v) => v.toFixed(2) })}
            ${buildSliderRow({ id: 'dtb-azure-fill', label: 'Mavi Sancak Gölge Dolgusu', icon: ICONS.cloud, min: 0.0, max: 1.0, step: 0.02, value: liveMath.atmo_azureFill, format: (v) => v.toFixed(2) })}
            ${buildSliderRow({ id: 'dtb-sconce', label: 'Sütun Meşale Alevi', icon: ICONS.flame, min: 0.0, max: 3.0, step: 0.05, value: liveMath.atmo_sconceIntensity, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-dust', label: 'Süzülen Güneş Tozu', icon: ICONS.sparkles, min: 0.0, max: 2.0, step: 0.05, value: liveMath.atmo_dustIntensity, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-fog', label: 'Kumtaşı Pus Yoğunluğu', icon: ICONS.cloud, min: 0.0, max: 0.025, step: 0.0005, value: liveMath.atmo_fogDensity, format: (v) => v.toFixed(4) })}
          </div>
          ${buildDetailFooterHTML()}
        `;

        const syncs = [
          [wireSlider(container, { id: 'dtb-sun-int', key: 'atmo_sunIntensity', format: (v) => v.toFixed(1), onChange: () => applyLiveMathToGame(liveMath, ['atmo_sunIntensity']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_sunIntensity'],
          [wireSlider(container, { id: 'dtb-sun-warm', key: 'atmo_sunWarmth', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_sunWarmth']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_sunWarmth'],
          [wireSlider(container, { id: 'dtb-wall-cool', key: 'atmo_wallCoolness', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_wallCoolness']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_wallCoolness'],
          [wireSlider(container, { id: 'dtb-wetness', key: 'atmo_wetness', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_wetness']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_wetness'],
          [wireSlider(container, { id: 'dtb-mist-win', key: 'atmo_mistWindowIntensity', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_mistWindowIntensity']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_mistWindowIntensity'],
          [wireSlider(container, { id: 'dtb-amb-fill', key: 'atmo_ambientFill', format: (v) => v.toFixed(2), onChange: () => applyLiveMathToGame(liveMath, ['atmo_ambientFill']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_ambientFill'],
          [wireSlider(container, { id: 'dtb-pool-int', key: 'atmo_windowPoolIntensity', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_windowPoolIntensity']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_windowPoolIntensity'],
          [wireSlider(container, { id: 'dtb-sun-elev', key: 'atmo_sunElevation', format: (v) => `${Math.round(v)}°`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_sunElevation', 'atmo_sunAzimuth']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_sunElevation'],
          [wireSlider(container, { id: 'dtb-sun-azim', key: 'atmo_sunAzimuth', format: (v) => `${Math.round(v)}°`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_sunElevation', 'atmo_sunAzimuth']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_sunAzimuth'],
          [wireSlider(container, { id: 'dtb-godray', key: 'atmo_godRayIntensity', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_godRayIntensity']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_godRayIntensity'],
          [wireSlider(container, { id: 'dtb-env-int', key: 'atmo_envIntensity', format: (v) => v.toFixed(2), onChange: () => applyLiveMathToGame(liveMath, ['atmo_envIntensity']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_envIntensity'],
          [wireSlider(container, { id: 'dtb-azure-fill', key: 'atmo_azureFill', format: (v) => v.toFixed(2), onChange: () => applyLiveMathToGame(liveMath, ['atmo_azureFill']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_azureFill'],
          [wireSlider(container, { id: 'dtb-sconce', key: 'atmo_sconceIntensity', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_sconceIntensity']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_sconceIntensity'],
          [wireSlider(container, { id: 'dtb-dust', key: 'atmo_dustIntensity', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_dustIntensity']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_dustIntensity'],
          [wireSlider(container, { id: 'dtb-fog', key: 'atmo_fogDensity', format: (v) => v.toFixed(4), onChange: () => applyLiveMathToGame(liveMath, ['atmo_fogDensity']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_fogDensity']
        ];

        const refreshAll = () => {
          for (const [fn, key] of syncs) fn?.(liveMath[key]);
        };

        container.querySelectorAll('[data-preset]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const preset = LIGHT_PRESETS[btn.dataset.preset];
            if (!preset) return;
            const changed = Object.keys(preset.values);
            Object.assign(liveMath, preset.values);
            applyLiveMathToGame(liveMath, changed);
            refreshAll();
            api.refreshDirtyIndicators();
            api.showToast(`Profil: ${preset.label}`);
          });
        });

        api.wireDetailFooter(container, this);
        return refreshAll;
      }
    },
    {
      id: 'graphics',
      category: 'visuals',
      title: 'Post-Processing & Grafik',
      subtitle: 'ACES Filmic pozlama, vitray bloom, gölge çözünürlüğü',
      icon: ICONS.sparkles,
      keys: [
        'atmo_exposure',
        'shader_bloomEnabled',
        'shader_bloomStrength',
        'shader_vignetteEnabled',
        'shader_vignetteStrength',
        'shader_vignetteSoftness',
        'shader_dofEnabled',
        'shader_dofStrength',
        'shader_chromaticEnabled',
        'shader_chromaticStrength',
        'shader_ditherEnabled',
        'shader_ditherStrength',
        'gfx_resolutionScale',
        'gfx_shadowQuality'
      ],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            ${buildSectionHeader('Tonlama, Bloom & Vinyet', ICONS.sparkles)}
            ${buildSliderRow({ id: 'dtb-exp', label: 'ACES Tone Exposure', icon: ICONS.sun, min: 0.6, max: 1.7, step: 0.02, value: liveMath.atmo_exposure, format: (v) => v.toFixed(2) })}
            ${buildCheckboxRow({ id: 'dtb-bloom-on', label: 'Vitray Bloom Efekti', icon: ICONS.sparkles, checked: liveMath.shader_bloomEnabled })}
            ${buildSliderRow({ id: 'dtb-bloom-str', label: 'Bloom Şiddeti', icon: ICONS.sparkles, min: 0.0, max: 1.2, step: 0.02, value: liveMath.shader_bloomStrength, format: (v) => v.toFixed(2) })}
            ${buildCheckboxRow({ id: 'dtb-vig-on', label: 'Sinematik Vinyet (Kenar Karartma)', icon: ICONS.eye, checked: liveMath.shader_vignetteEnabled })}
            ${buildSliderRow({ id: 'dtb-vig-str', label: 'Vinyet Şiddeti', icon: ICONS.eye, min: 0.0, max: 1.0, step: 0.02, value: liveMath.shader_vignetteStrength, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-vig-soft', label: 'Vinyet Yumuşaklığı', icon: ICONS.cloud, min: 0.15, max: 0.95, step: 0.02, value: liveMath.shader_vignetteSoftness, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildCheckboxRow({ id: 'dtb-dof-on', label: 'Alan Derinliği (Crosshair Auto-Focus)', icon: ICONS.crosshair, checked: liveMath.shader_dofEnabled })}
            ${buildSliderRow({ id: 'dtb-dof-str', label: 'Alan Derinliği Yoğunluğu', icon: ICONS.eye, min: 0.0, max: 1.0, step: 0.02, value: liveMath.shader_dofStrength, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildCheckboxRow({ id: 'dtb-ca-on', label: 'Kromatik Aberasyon', icon: ICONS.eye, checked: liveMath.shader_chromaticEnabled })}
            ${buildSliderRow({ id: 'dtb-ca-str', label: 'Kromatik Şiddet', icon: ICONS.eye, min: 0.0, max: 1.0, step: 0.02, value: liveMath.shader_chromaticStrength, format: (v) => v.toFixed(2) })}

            ${buildSectionHeader('Çözünürlük & Gölge Haritası', ICONS.sliders)}
            ${buildSliderRow({ id: 'dtb-res', label: 'Çözünürlük Ölçeği (DPR Cap)', icon: ICONS.sliders, min: 0.6, max: 2.0, step: 0.05, value: liveMath.gfx_resolutionScale, format: (v) => `${v.toFixed(2)}x` })}
            <div class="dev-toolbox-row">
              <div class="dev-toolbox-label-group">
                <span class="dev-toolbox-label">Gölge Haritası Kalitesi</span>
                <span class="dev-toolbox-value-tag" id="dtb-shadow-val">${String(liveMath.gfx_shadowQuality).toUpperCase()}</span>
              </div>
              <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; margin-top:4px;">
                <button type="button" class="dev-toolbox-btn" data-shadow="low">1024</button>
                <button type="button" class="dev-toolbox-btn" data-shadow="medium">2048</button>
                <button type="button" class="dev-toolbox-btn" data-shadow="high">4096</button>
              </div>
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const syncs = [
          [wireSlider(container, { id: 'dtb-exp', key: 'atmo_exposure', format: (v) => v.toFixed(2), onChange: () => applyLiveMathToGame(liveMath, ['atmo_exposure']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_exposure'],
          [wireCheckbox(container, { id: 'dtb-bloom-on', key: 'shader_bloomEnabled', onChange: () => applyLiveMathToGame(liveMath, ['shader_bloomEnabled']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_bloomEnabled'],
          [wireSlider(container, { id: 'dtb-bloom-str', key: 'shader_bloomStrength', format: (v) => v.toFixed(2), onChange: () => applyLiveMathToGame(liveMath, ['shader_bloomStrength']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_bloomStrength'],
          [wireCheckbox(container, { id: 'dtb-vig-on', key: 'shader_vignetteEnabled', onChange: () => applyLiveMathToGame(liveMath, ['shader_vignetteEnabled']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_vignetteEnabled'],
          [wireSlider(container, { id: 'dtb-vig-str', key: 'shader_vignetteStrength', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['shader_vignetteStrength']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_vignetteStrength'],
          [wireSlider(container, { id: 'dtb-vig-soft', key: 'shader_vignetteSoftness', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['shader_vignetteSoftness']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_vignetteSoftness'],
          [wireCheckbox(container, { id: 'dtb-dof-on', key: 'shader_dofEnabled', onChange: () => applyLiveMathToGame(liveMath, ['shader_dofEnabled']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_dofEnabled'],
          [wireSlider(container, { id: 'dtb-dof-str', key: 'shader_dofStrength', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['shader_dofStrength']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_dofStrength'],
          [wireCheckbox(container, { id: 'dtb-ca-on', key: 'shader_chromaticEnabled', onChange: () => applyLiveMathToGame(liveMath, ['shader_chromaticEnabled']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_chromaticEnabled'],
          [wireSlider(container, { id: 'dtb-ca-str', key: 'shader_chromaticStrength', format: (v) => v.toFixed(2), onChange: () => applyLiveMathToGame(liveMath, ['shader_chromaticStrength']), onDirtyChange: api.refreshDirtyIndicators }), 'shader_chromaticStrength'],
          [wireSlider(container, { id: 'dtb-res', key: 'gfx_resolutionScale', format: (v) => `${v.toFixed(2)}x`, onChange: () => applyLiveMathToGame(liveMath, ['gfx_resolutionScale']), onDirtyChange: api.refreshDirtyIndicators }), 'gfx_resolutionScale']
        ];

        const shadowBtns = container.querySelectorAll('[data-shadow]');
        const shadowValEl = container.querySelector('#dtb-shadow-val');
        const refreshShadowBtns = () => {
          if (shadowValEl) shadowValEl.textContent = String(liveMath.gfx_shadowQuality).toUpperCase();
          shadowBtns.forEach((b) => {
            const active = b.dataset.shadow === liveMath.gfx_shadowQuality;
            b.classList.toggle('btn-primary', active);
            b.classList.toggle('btn-secondary', !active);
          });
        };
        shadowBtns.forEach((b) => {
          b.addEventListener('click', () => {
            liveMath.gfx_shadowQuality = b.dataset.shadow;
            applyLiveMathToGame(liveMath, ['gfx_shadowQuality']);
            refreshShadowBtns();
            api.refreshDirtyIndicators();
          });
        });
        refreshShadowBtns();

        api.wireDetailFooter(container, this);
        return () => {
          for (const [fn, key] of syncs) fn?.(liveMath[key]);
          refreshShadowBtns();
        };
      }
    },
    {
      id: 'camera_lockon',
      category: 'gameplay',
      title: 'Kamera & Lock-On',
      subtitle: 'Omuz kamerası yüksekliği, FOV ve yakın mesafe kilidi',
      icon: ICONS.camera,
      keys: [
        'atmo_cameraFov',
        'cam_normalHeight',
        'cam_lockOnHeight',
        'cam_lockOnFovDelta',
        'cam_lockOnRotateSpeed',
        'cam_lockOnMaxTurnDeg',
        'cam_lockOnCloseDamp',
        'cam_lockOnCloseRadius'
      ],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            ${buildSectionHeader('Kamera Çerçevesi', ICONS.camera)}
            ${buildSliderRow({ id: 'dtb-fov', label: 'Kamera FOV', icon: ICONS.eye, min: 45, max: 85, step: 1, value: liveMath.atmo_cameraFov, format: (v) => `${Math.round(v)}°` })}
            ${buildSliderRow({ id: 'dtb-cam-h', label: 'Normal Omuz Yüksekliği', icon: ICONS.camera, min: 1.0, max: 2.4, step: 0.02, value: liveMath.cam_normalHeight, format: (v) => `${v.toFixed(2)}m` })}
            ${buildSliderRow({ id: 'dtb-lock-h', label: 'Lock-On Yüksekliği', icon: ICONS.crosshair, min: 1.0, max: 2.5, step: 0.02, value: liveMath.cam_lockOnHeight, format: (v) => `${v.toFixed(2)}m` })}
            ${buildSliderRow({ id: 'dtb-lock-fov', label: 'Lock-On FOV Ofseti', icon: ICONS.eye, min: -12, max: 14, step: 1, value: liveMath.cam_lockOnFovDelta, format: (v) => `${v >= 0 ? '+' : ''}${Math.round(v)}°` })}

            ${buildSectionHeader('Lock-On Takip Hissi', ICONS.crosshair)}
            ${buildSliderRow({ id: 'dtb-lock-spd', label: 'Lock-On Dönüş Hızı', icon: ICONS.crosshair, min: 2, max: 25, step: 0.5, value: liveMath.cam_lockOnRotateSpeed, format: (v) => v.toFixed(1) })}
            ${buildSliderRow({ id: 'dtb-lock-max', label: 'Maks. Açısal Hız (°/sn)', icon: ICONS.compass, min: 90, max: 720, step: 15, value: liveMath.cam_lockOnMaxTurnDeg, format: (v) => `${Math.round(v)}°/s` })}
            ${buildSliderRow({ id: 'dtb-lock-damp', label: 'Yakın Mesafe Freni', icon: ICONS.shield, min: 0.0, max: 0.9, step: 0.05, value: liveMath.cam_lockOnCloseDamp, format: (v) => `${Math.round(v * 100)}%` })}
          </div>
          ${buildDetailFooterHTML()}
        `;

        const syncs = [
          [wireSlider(container, { id: 'dtb-fov', key: 'atmo_cameraFov', format: (v) => `${Math.round(v)}°`, onChange: () => applyLiveMathToGame(liveMath, ['atmo_cameraFov']), onDirtyChange: api.refreshDirtyIndicators }), 'atmo_cameraFov'],
          [wireSlider(container, { id: 'dtb-cam-h', key: 'cam_normalHeight', format: (v) => `${v.toFixed(2)}m`, onChange: () => applyLiveMathToGame(liveMath, ['cam_normalHeight']), onDirtyChange: api.refreshDirtyIndicators }), 'cam_normalHeight'],
          [wireSlider(container, { id: 'dtb-lock-h', key: 'cam_lockOnHeight', format: (v) => `${v.toFixed(2)}m`, onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnHeight']), onDirtyChange: api.refreshDirtyIndicators }), 'cam_lockOnHeight'],
          [wireSlider(container, { id: 'dtb-lock-fov', key: 'cam_lockOnFovDelta', format: (v) => `${v >= 0 ? '+' : ''}${Math.round(v)}°`, onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnFovDelta']), onDirtyChange: api.refreshDirtyIndicators }), 'cam_lockOnFovDelta'],
          [wireSlider(container, { id: 'dtb-lock-spd', key: 'cam_lockOnRotateSpeed', format: (v) => v.toFixed(1), onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnRotateSpeed']), onDirtyChange: api.refreshDirtyIndicators }), 'cam_lockOnRotateSpeed'],
          [wireSlider(container, { id: 'dtb-lock-max', key: 'cam_lockOnMaxTurnDeg', format: (v) => `${Math.round(v)}°/s`, onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnMaxTurnDeg']), onDirtyChange: api.refreshDirtyIndicators }), 'cam_lockOnMaxTurnDeg'],
          [wireSlider(container, { id: 'dtb-lock-damp', key: 'cam_lockOnCloseDamp', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['cam_lockOnCloseDamp']), onDirtyChange: api.refreshDirtyIndicators }), 'cam_lockOnCloseDamp']
        ];

        api.wireDetailFooter(container, this);
        return () => {
          for (const [fn, key] of syncs) fn?.(liveMath[key]);
        };
      }
    },
    {
      id: 'spawner',
      category: 'gameplay',
      title: 'Düello & Spawner',
      subtitle: 'Şövalye çağırma, God Mode ve test arenası kontrolleri',
      icon: ICONS.swords,
      keys: ['wave_godMode', 'spawner_aiEnabled', 'spawner_enemyScale'],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            ${buildSectionHeader('Savaş Durumu', ICONS.shield)}
            ${buildCheckboxRow({ id: 'dtb-god', label: 'God Mode (Hasar Almaz)', icon: ICONS.shield, checked: liveMath.wave_godMode })}
            ${buildCheckboxRow({ id: 'dtb-ai', label: 'Rakip Şövalye Yapay Zekâsı', icon: ICONS.swords, checked: liveMath.spawner_aiEnabled })}
            ${buildSliderRow({ id: 'dtb-scale', label: 'Çağrılan Şövalye Ölçeği', icon: ICONS.sliders, min: 0.75, max: 1.6, step: 0.05, value: liveMath.spawner_enemyScale, format: (v) => `${v.toFixed(2)}x` })}

            ${buildSectionHeader('Rakip Çağır', ICONS.swords)}
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:10px;">
              <button type="button" class="dev-toolbox-btn btn-secondary" data-act="duelist">+ Kızıl Düellocu</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-act="heavy">+ Ağır Demir Şövalye</button>
              <button type="button" class="dev-toolbox-btn btn-primary" data-act="boss" style="grid-column:span 2;">+ Lord Veylan (Boss)</button>
            </div>

            ${buildSectionHeader('Arena Aksiyonları', ICONS.sliders)}
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <button type="button" class="dev-toolbox-btn btn-secondary" data-act="heal">Full Can + Estus</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-act="clear">Rakipleri Temizle</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-act="sandbox">Test Arenası</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-act="campaign">4 Aşama Kampanya</button>
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const syncs = [
          [wireCheckbox(container, { id: 'dtb-god', key: 'wave_godMode', onChange: () => applyLiveMathToGame(liveMath, ['wave_godMode']), onDirtyChange: api.refreshDirtyIndicators }), 'wave_godMode'],
          [wireCheckbox(container, { id: 'dtb-ai', key: 'spawner_aiEnabled', onChange: () => applyLiveMathToGame(liveMath, ['spawner_aiEnabled']), onDirtyChange: api.refreshDirtyIndicators }), 'spawner_aiEnabled'],
          [wireSlider(container, { id: 'dtb-scale', key: 'spawner_enemyScale', format: (v) => `${v.toFixed(2)}x`, onChange: () => applyLiveMathToGame(liveMath, ['spawner_enemyScale']), onDirtyChange: api.refreshDirtyIndicators }), 'spawner_enemyScale']
        ];

        container.querySelectorAll('[data-act]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const act = btn.dataset.act;
            if (act === 'duelist') {
              app.spawnInFront('duelist');
              api.showToast('Kızıl Düellocu çağrıldı');
            } else if (act === 'heavy') {
              app.spawnInFront('heavy');
              api.showToast('Ağır Demir Şövalye çağrıldı');
            } else if (act === 'boss') {
              app.spawnInFront('boss');
              app.audio?.playWaveHorn?.(true);
              api.showToast('Lord Veylan çağrıldı');
            } else if (act === 'heal') {
              app.player?.triggerBonfireRest();
              api.showToast('Can ve Estus yenilendi');
            } else if (act === 'clear') {
              app.enemies?.clearAll();
              app.lockTarget = null;
              api.showToast('Tüm rakipler temizlendi');
            } else if (act === 'sandbox') {
              app.startNewRun('sandbox');
              api.showToast('Test Arenası başlatıldı');
            } else if (act === 'campaign') {
              app.startNewRun('campaign');
              api.showToast('Katedral Düellosu başlatıldı');
            }
          });
        });

        api.wireDetailFooter(container, this);
        return () => {
          for (const [fn, key] of syncs) fn?.(liveMath[key]);
        };
      }
    },
    {
      id: 'audio',
      category: 'audio',
      title: 'Ses & Oyun Müziği',
      subtitle: 'Katedral müziği, taş yankısı ve CC0 kılıç/parry ses testi',
      icon: ICONS.volume,
      keys: ['music_enabled', 'music_volume', 'sfx_enabled', 'sfx_volume', 'sfx_roomReverb'],
      init(container, api) {
        container.innerHTML = `
          <div class="dev-toolbox-body">
            ${buildSectionHeader('Oyun Müziği', ICONS.volume)}
            ${buildCheckboxRow({ id: 'dtb-music-on', label: 'Oyun Müziği Aktif', icon: ICONS.volume, checked: liveMath.music_enabled })}
            ${buildSliderRow({ id: 'dtb-music-vol', label: 'Oyun Müziği Seviyesi', icon: ICONS.volume, min: 0.0, max: 1.0, step: 0.02, value: liveMath.music_volume, format: (v) => `${Math.round(v * 100)}%` })}
            <div style="margin-bottom:10px;">
              <button type="button" class="dev-toolbox-btn btn-secondary" data-sfx="music_restart" style="width:100%;">${ICONS.play} Müziği Baştan Başlat</button>
            </div>

            ${buildSectionHeader('Katedral Akustiği', ICONS.volume)}
            ${buildCheckboxRow({ id: 'dtb-sfx-on', label: 'Sekiro Foley SFX Aktif', icon: ICONS.volume, checked: liveMath.sfx_enabled })}
            ${buildSliderRow({ id: 'dtb-sfx-vol', label: 'Ana SFX Seviyesi', icon: ICONS.volume, min: 0.0, max: 1.0, step: 0.02, value: liveMath.sfx_volume, format: (v) => `${Math.round(v * 100)}%` })}
            ${buildSliderRow({ id: 'dtb-reverb', label: 'Katedral Taş Yankısı (Reverb)', icon: ICONS.cloud, min: 0.0, max: 1.0, step: 0.02, value: liveMath.sfx_roomReverb, format: (v) => `${Math.round(v * 100)}%` })}

            ${buildSectionHeader('Canlı Foley Ses Testi', ICONS.play)}
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <button type="button" class="dev-toolbox-btn btn-secondary" data-sfx="parry">${ICONS.play} Sekiro Parry</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-sfx="slash">${ICONS.play} Claymore Savurma</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-sfx="heavy">${ICONS.play} Ağır Uyarı</button>
              <button type="button" class="dev-toolbox-btn btn-secondary" data-sfx="horn">${ICONS.play} Katedral Borusu</button>
            </div>
          </div>
          ${buildDetailFooterHTML()}
        `;

        const syncs = [
          [wireCheckbox(container, { id: 'dtb-music-on', key: 'music_enabled', onChange: () => applyLiveMathToGame(liveMath, ['music_enabled']), onDirtyChange: api.refreshDirtyIndicators }), 'music_enabled'],
          [wireSlider(container, { id: 'dtb-music-vol', key: 'music_volume', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['music_volume']), onDirtyChange: api.refreshDirtyIndicators }), 'music_volume'],
          [wireCheckbox(container, { id: 'dtb-sfx-on', key: 'sfx_enabled', onChange: () => applyLiveMathToGame(liveMath, ['sfx_enabled']), onDirtyChange: api.refreshDirtyIndicators }), 'sfx_enabled'],
          [wireSlider(container, { id: 'dtb-sfx-vol', key: 'sfx_volume', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['sfx_volume']), onDirtyChange: api.refreshDirtyIndicators }), 'sfx_volume'],
          [wireSlider(container, { id: 'dtb-reverb', key: 'sfx_roomReverb', format: (v) => `${Math.round(v * 100)}%`, onChange: () => applyLiveMathToGame(liveMath, ['sfx_roomReverb']), onDirtyChange: api.refreshDirtyIndicators }), 'sfx_roomReverb']
        ];

        container.querySelectorAll('[data-sfx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const k = btn.dataset.sfx;
            if (k === 'music_restart') {
              app.music?.restart?.();
              api.showToast('Oyun müziği baştan başlatıldı');
            } else if (k === 'parry') app.audio?.playSekiroParry();
            else if (k === 'slash') app.audio?.playSlash(3, { heavy: true });
            else if (k === 'heavy') app.audio?.playHeavyWarning();
            else if (k === 'horn') app.audio?.playWaveHorn(true);
          });
        });

        api.wireDetailFooter(container, this);
        return () => {
          for (const [fn, key] of syncs) fn?.(liveMath[key]);
        };
      }
    }
  ];

  // Build Split-Pane Minimalist Light DOM matching src/ui/toolbox.css
  const modal = document.createElement('div');
  modal.id = 'dev-toolbox-modal';
  modal.className = 'dev-toolbox-modal';
  modal.lang = 'tr';
  modal.style.top = '58px';
  modal.style.right = '24px';
  modal.innerHTML = `
    <div class="dev-toolbox-header" id="dev-toolbox-drag-handle">
      <div class="dev-toolbox-title-group">
        <span class="dev-toolbox-brand-icon">${ICONS.sliders}</span>
        <span class="dev-toolbox-title">KnightGame · Araç Kutusu</span>
        <span class="dev-toolbox-key-badge" title="Aç / Kapat (T veya \`)">T</span>
        <span class="dev-toolbox-ab-badge" id="dtb-ab-badge" style="display:none;">A · KAYITLI</span>
      </div>
      <div class="dev-toolbox-header-actions">
        <button type="button" class="dev-toolbox-icon-btn dev-toolbox-ab-btn" id="dtb-ab-compare-btn" title="Kayıtlı değerlerle karşılaştırmak için basılı tut (veya Alt)">A/B</button>
        <button type="button" class="dev-toolbox-icon-btn" id="dtb-copy-json-btn" title="Ayarları JSON olarak kopyala">
          ${ICONS.copy}
          <span>JSON</span>
        </button>
        <button type="button" class="dev-toolbox-close-btn" id="dtb-close-btn" title="Kapat (T / Esc)">
          ${ICONS.close}
        </button>
      </div>
    </div>

    <div class="dev-toolbox-shell">
      <aside class="dev-toolbox-sidebar" id="dtb-sidebar" aria-label="Araç Kutusu Kategorileri"></aside>
      <section class="dev-toolbox-pane" id="dtb-pane">
        <div class="dev-toolbox-pane-header">
          <div class="dev-toolbox-pane-heading">
            <span class="dev-toolbox-pane-icon" id="dtb-pane-icon"></span>
            <div class="dev-toolbox-pane-title-wrap">
              <div class="dev-toolbox-pane-title" id="dtb-pane-title"></div>
              <div class="dev-toolbox-pane-subtitle" id="dtb-pane-subtitle"></div>
            </div>
          </div>
        </div>
        <div id="dtb-pane-content" style="display:flex; flex-direction:column; flex:1; min-height:0; overflow:hidden;"></div>
      </section>
    </div>

    <div class="dev-toolbox-toast" id="dtb-toast" style="opacity:0;"></div>
  `;
  document.body.appendChild(modal);

  const dragHandle = modal.querySelector('#dev-toolbox-drag-handle');
  const abBtn = modal.querySelector('#dtb-ab-compare-btn');
  const abBadge = modal.querySelector('#dtb-ab-badge');
  const copyJsonBtn = modal.querySelector('#dtb-copy-json-btn');
  const closeBtn = modal.querySelector('#dtb-close-btn');
  const sidebarEl = modal.querySelector('#dtb-sidebar');
  const paneIconEl = modal.querySelector('#dtb-pane-icon');
  const paneTitleEl = modal.querySelector('#dtb-pane-title');
  const paneSubtitleEl = modal.querySelector('#dtb-pane-subtitle');
  const paneContentEl = modal.querySelector('#dtb-pane-content');
  const toastEl = modal.querySelector('#dtb-toast');

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
    }, 1800);
  }

  function isModuleDirty(mod) {
    return mod.keys.some((k) => liveMath[k] !== savedDefaults[k]);
  }

  function refreshDirtyIndicators() {
    sidebarEl.querySelectorAll('.dev-toolbox-nav-item').forEach((btn) => {
      const mod = TOOLBOX_MODULES.find((m) => m.id === btn.dataset.moduleId);
      if (!mod) return;
      btn.classList.toggle('is-dirty', isModuleDirty(mod));
    });
  }

  function renderSidebar() {
    sidebarEl.innerHTML = CATEGORIES.map((cat) => {
      const mods = TOOLBOX_MODULES.filter((m) => m.category === cat.id);
      if (!mods.length) return '';
      return `
        <div class="dev-toolbox-nav-group">
          <div class="dev-toolbox-nav-group-label">${cat.label}</div>
          ${mods
            .map(
              (mod) => `
                <button
                  type="button"
                  class="dev-toolbox-nav-item ${mod.id === activeModuleId ? 'is-active' : ''} ${isModuleDirty(mod) ? 'is-dirty' : ''}"
                  data-module-id="${mod.id}"
                >
                  <span class="dev-toolbox-nav-item-main">
                    <span class="dev-toolbox-nav-icon">${mod.icon}</span>
                    <span class="dev-toolbox-nav-label">${mod.title}</span>
                  </span>
                  <span class="dev-toolbox-dirty-dot" title="Kaydedilmemiş değişiklik"></span>
                </button>
              `
            )
            .join('')}
        </div>
      `;
    }).join('');

    sidebarEl.querySelectorAll('.dev-toolbox-nav-item').forEach((btn) => {
      btn.addEventListener('click', () => openModule(btn.dataset.moduleId));
    });
  }

  async function saveCurrentDefaults() {
    savedDefaults = { ...liveMath };
    try {
      const overrides = {};
      for (const [k, v] of Object.entries(savedDefaults)) {
        if (v !== TUNING_DEFAULTS[k]) overrides[k] = v;
      }
      localStorage.setItem(
        OVERRIDE_STORAGE_KEY,
        JSON.stringify({ sourceHash: SOURCE_HASH, overrides })
      );
    } catch {
      // ignore
    }

    try {
      const res = await fetch('/__toolbox/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ defaults: savedDefaults })
      });
      if (res.ok) {
        refreshDirtyIndicators();
        showToast('src/config/tuning.json dosyasına kaydedildi');
        return;
      }
    } catch {
      // fallback to localStorage toast in Electron/build mode
    }
    refreshDirtyIndicators();
    showToast('Ayarlar yerel olarak kaydedildi');
  }

  function wireDetailFooter(container, mod) {
    const resetBtn = container.querySelector('#dtb-reset-btn');
    const saveBtn = container.querySelector('#dtb-save-btn');

    resetBtn?.addEventListener('click', () => {
      for (const k of mod.keys) {
        if (k in savedDefaults) liveMath[k] = savedDefaults[k];
      }
      applyLiveMathToGame(liveMath, mod.keys);
      activeDetailRefresh?.();
      refreshDirtyIndicators();
      showToast('Modül ayarları sıfırlandı');
    });

    saveBtn?.addEventListener('click', () => saveCurrentDefaults());
  }

  const moduleApi = {
    refreshDirtyIndicators,
    showToast,
    wireDetailFooter
  };

  function openModule(modId) {
    const mod = TOOLBOX_MODULES.find((m) => m.id === modId) || TOOLBOX_MODULES[0];
    activeModuleId = mod.id;
    paneIconEl.innerHTML = mod.icon;
    paneTitleEl.textContent = mod.title;
    paneSubtitleEl.textContent = mod.subtitle;

    sidebarEl.querySelectorAll('.dev-toolbox-nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.moduleId === mod.id);
    });

    paneContentEl.innerHTML = '';
    activeDetailRefresh = mod.init(paneContentEl, moduleApi) || null;
    refreshDirtyIndicators();
  }

  function startAbCompare() {
    if (!isOpen || isAbComparing) return;
    const activeMod = TOOLBOX_MODULES.find((m) => m.id === activeModuleId);
    compareKeys = activeMod ? [...activeMod.keys] : Object.keys(TUNING_DEFAULTS);
    isAbComparing = true;
    compareSnapshotB = { ...liveMath };
    for (const k of compareKeys) {
      if (k in savedDefaults) liveMath[k] = savedDefaults[k];
    }
    applyLiveMathToGame(liveMath, compareKeys);
    activeDetailRefresh?.();
    modal.classList.add('is-ab-comparing');
    abBtn.classList.add('is-ab-active');
    abBadge.style.display = 'inline-flex';
  }

  function stopAbCompare() {
    if (!isAbComparing) return;
    isAbComparing = false;
    if (compareSnapshotB) {
      Object.assign(liveMath, compareSnapshotB);
      applyLiveMathToGame(liveMath, compareKeys);
      activeDetailRefresh?.();
    }
    compareSnapshotB = null;
    compareKeys = null;
    modal.classList.remove('is-ab-comparing');
    abBtn.classList.remove('is-ab-active');
    abBadge.style.display = 'none';
  }

  function openToolbox() {
    if (isOpen) return;
    isOpen = true;
    modal.style.display = 'flex';
    if (!sidebarEl.childElementCount) renderSidebar();
    if (!paneContentEl.childElementCount) openModule(activeModuleId);
    else {
      activeDetailRefresh?.();
      refreshDirtyIndicators();
    }
    app.input?.setToolboxOpen(true);
  }

  function closeToolbox({ fromEscape = false } = {}) {
    if (!isOpen) return;
    stopAbCompare();
    isOpen = false;
    modal.style.display = 'none';
    app.input?.setToolboxOpen(false, { fromEscape });
  }

  function toggleToolbox() {
    if (isOpen) closeToolbox();
    else openToolbox();
  }

  closeBtn.addEventListener('click', () => closeToolbox());
  copyJsonBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(liveMath, null, 2));
      showToast('Ayarlar JSON olarak kopyalandı');
    } catch {
      showToast('Pano erişimi başarısız');
    }
  });

  abBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startAbCompare();
  });
  window.addEventListener('pointerup', stopAbCompare);
  window.addEventListener('pointercancel', stopAbCompare);
  window.addEventListener('blur', stopAbCompare);

  // Draggable window header
  let dragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  dragHandle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    modal.classList.add('is-dragging');
    const rect = modal.getBoundingClientRect();
    modal.style.left = `${rect.left}px`;
    modal.style.top = `${rect.top}px`;
    modal.style.right = 'auto';
    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;
    dragHandle.setPointerCapture?.(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const maxX = Math.max(12, window.innerWidth - modal.offsetWidth - 12);
    const maxY = Math.max(12, window.innerHeight - 64);
    modal.style.left = `${Math.max(12, Math.min(maxX, e.clientX - dragOffsetX))}px`;
    modal.style.top = `${Math.max(12, Math.min(maxY, e.clientY - dragOffsetY))}px`;
  });
  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    modal.classList.remove('is-dragging');
  });

  const isTextEditable = (target) => {
    if (!target) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return true;
    if (tag === 'INPUT') {
      const type = String(target.type || '').toLowerCase();
      return !['range', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(type);
    }
    return false;
  };

  window.addEventListener(
    'keydown',
    (e) => {
      if (isTextEditable(e.target)) return;
      const isToggleKey =
        (e.code === 'KeyT' && !e.ctrlKey && !e.metaKey && !e.altKey) ||
        e.code === 'Backquote' ||
        e.key === '"' ||
        e.key === '`' ||
        e.key === 'é';

      if (isToggleKey) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) toggleToolbox();
        return;
      }

      if (e.key === 'Alt' && isOpen) {
        startAbCompare();
        return;
      }

      if (e.code === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) closeToolbox({ fromEscape: true });
      }
    },
    true
  );

  window.addEventListener('keyup', (e) => {
    if (e.key === 'Alt') stopAbCompare();
  });

  applyLiveMathToGame(liveMath);
  return { openToolbox, closeToolbox, toggleToolbox };
}
