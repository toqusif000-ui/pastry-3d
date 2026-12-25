import * as THREE from 'three';

// ============================================================================
// V8 «VIRAL REELS MOTION PRO» 9:16 ENGINE (28.0s · ZERO-LAG 60–120 FPS)
// Built directly on the unpacked `viral-reels-motion-pro.skill` architecture:
//   1. Fritsch–Carlson Monotonic Cubic Hermite Spline (`keys(t, ...)` from
//      `Reel_02 / Reel_07 / Reel_09 / Reel_14`): preserves continuous harmonic
//      velocity across waypoints so camera, scroll, and waves NEVER hit 0-velocity
//      seams between beats!
//   2. Quintic C2 `go(t, a, b)`, subpixel anti-jitter `settle(land(t, a, b))`,
//      analytical `springCurve()`, and Gaussian `pulse()` from `motion.ts`.
//   3. Z-Portal Spatial Zoom-Through (`Reel_07` / `Transitions.tsx`) + live
//      14-bar motion waveform (`Reel_04` / `Reel_08`) + 12 Studio `reels17`
//      ElevenLabs v2 SFX (`vr_*.mp3`) synced to <= 5ms!
//   4. Tablet & Wi-Fi 60/120 FPS GPU Discipline: ZERO per-frame layout reads
//      (`getBoundingClientRect` cached on resize only), ZERO dynamic CSS
//      `filter: blur()`, ZERO `backdrop-filter` over WebGL!
// ============================================================================

const clamp01 = (v) => Math.max(0.0, Math.min(1.0, v));
const smooth01 = (v) => {
  const c = clamp01(v);
  return c * c * (3.0 - 2.0 * c);
};
const lerp = (a, b, k) => a + (b - a) * k;

// C2 Quintic Smootherstep (`go` from viral-reels-motion-pro/templates/src/motion.ts)
function go(t, a, b) {
  if (b <= a) return t >= a ? 1.0 : 0.0;
  const x = clamp01((t - a) / (b - a));
  return x * x * x * (10.0 + x * (6.0 * x - 15.0));
}

// Zero-snap subpixel landing curve (`settle(land())` from motion.ts lines 13 & 260)
function settle(p, stop = 0.999) {
  if (p >= stop) return 1.0;
  const width = 3.0 * (1.0 - stop);
  const left = stop - width;
  if (p <= left) return p;
  const u = (p - left) / width;
  return left + width * u + (1.0 - stop) * u * u * (6.0 - 5.0 * u);
}

function land(t, a, b) {
  if (b <= a) return t >= a ? 1.0 : 0.0;
  const x = clamp01((t - a) / (b - a));
  const raw = 1.0 - Math.pow(1.0 - x, 4.0) * (1.0 + 4.0 * x);
  return settle(raw);
}

// Gaussian focus wave (`pulse` from motion.ts line 33)
function pulse(x, center, width = 0.60) {
  const d = (x - center) / width;
  return Math.exp(-(d * d));
}

// Deterministic damped harmonic spring (`springCurve` from motion.ts line 38)
function springCurve(timeSec, startSec, stiffness = 115, damping = 18) {
  const dt = timeSec - startSec;
  if (dt <= 0.0) return 0.0;
  if (dt > 1.8) return 1.0;
  const omega = Math.sqrt(stiffness);
  const zeta = damping / (2.0 * omega);
  if (zeta < 1.0) {
    const wd = omega * Math.sqrt(1.0 - zeta * zeta);
    const env = Math.exp(-zeta * omega * dt);
    return 1.0 - env * (Math.cos(wd * dt) + ((zeta * omega) / wd) * Math.sin(wd * dt));
  }
  const env = Math.exp(-omega * dt);
  return 1.0 - env * (1.0 + omega * dt);
}

// Fritsch–Carlson Monotonic Cubic Hermite Spline (`keys` from Reel_02 / Reel_07 / Reel_14!)
// Maintains smooth non-zero velocity across monotonic waypoints with zero overshoot glitches!
function keys(t, ...a) {
  if (t <= a[0]) return a[1];
  const n = a.length;
  for (let i = 2; i < n; i += 2) {
    if (t > a[i]) continue;
    const d = a[i] - a[i - 2];
    if (d <= 1e-6) return a[i + 1];
    const u = (t - a[i - 2]) / d;
    const slope = (j) => {
      if (j === 0 || j === n - 2) return 0.0;
      const l = (a[j + 1] - a[j - 1]) / Math.max(1e-6, a[j] - a[j - 2]);
      const r = (a[j + 3] - a[j + 1]) / Math.max(1e-6, a[j + 2] - a[j]);
      return l * r > 0.0 ? (2.0 * l * r) / (l + r) : 0.0;
    };
    const s0 = slope(i - 2);
    const s1 = slope(i);
    return lerp(a[i - 1], a[i + 1], smooth01(u)) + d * u * (1.0 - u) * ((1.0 - u) * s0 - u * s1);
  }
  return a[n - 1];
}

// V9 step metronome: every 3D stage hands off strictly Out-Then-In (zero overlap).
const ST = {
  ing:   [15.00, 18.12],
  whip:  [18.12, 21.52],
  fold:  [21.52, 25.92],
  bake:  [25.92, 29.52],
  slice: [29.52, 33.12],
};
const FIN = 33.14;

// V10 time-remap: story timeline is authored once; playback skips the dead catalog tail (6.0 -> 8.4 story).
const SKIP_AT = 6.0;
const SKIP = 2.40;
const STORY_END = 36.60;
const toStory = (p) => (p < SKIP_AT ? p : p + SKIP);
const toPlay = (s) => (s < SKIP_AT ? s : (s < SKIP_AT + SKIP ? SKIP_AT : s - SKIP));

export const PROMO_CHAPTERS = [
  { id: 'search',  t0: 0.00,  t1: 2.20,  short: '01 · Поиск' },
  { id: 'feed',    t0: 2.20,  t1: 4.25,  short: '02 · Выдача' },
  { id: 'catalog', t0: 4.25,  t1: 8.40,  short: '03 · 6 тортов' },
  { id: 'stack',   t0: 8.55,  t1: 10.86, short: '04 · Сборка' },
  { id: 'layers',  t0: 10.86, t1: 14.65, short: '05 · Отскок слоёв' },
  { id: 'prep',    t0: 14.65, t1: 18.12, short: '06 · Продукты' },
  { id: 'steps',   t0: 18.12, t1: 33.12, short: '07 · Этапы 02–05' },
  { id: 'finale',  t0: 33.12, t1: 36.60, short: '08 · Финал' },
];

const CATALOG_CAKES = [
  { id: 'snickers',  num: '01', file: '../glb_catalog/cat_02_snickers.glb?v=26',           title: 'Сникерс',            sub: 'карамель · арахис', tilt: -1.6 },
  { id: 'straw',     num: '02', file: '../glb_catalog/cat_03_strawberry_coconut.glb?v=26', title: 'Клубника · Кокос',   sub: 'клубника · мусс',   tilt:  1.4 },
  { id: 'raffaello', num: '03', file: '../glb_catalog/cat_01_raffaello.glb?v=26',          title: 'Малиновый Рафаэлло', sub: 'малина · кокос',    tilt: -1.3 },
  { id: 'forest',    num: '04', file: '../glb_catalog/cat_04_black_forest.glb?v=26',       title: 'Чёрный лес',         sub: 'шоколад · вишня',   tilt:  1.5 },
  { id: 'medovik',   num: '05', file: '../glb_catalog/cat_05_medovik.glb?v=26',            title: 'Медовик',            sub: 'мёд · сметана',     tilt: -1.4 },
  { id: 'lemon',     num: '06', file: '../glb_catalog/cat_06_lemon_vanilla.glb?v=26',      title: 'Лимон · Ваниль',     sub: 'ваниль · курд',     tilt:  1.6 },
];
const CAT_TARGET = 2;

const CIRCLE_STEPS = [
  {
    num: '01',
    short: 'Продукты',
    meta: 'Подготовка по граммовкам',
    desc: 'Отмеряем все 8 ингредиентов кокосового бисквита',
    icon: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5h12c-.4 3.6-2.8 5.8-6 5.8s-5.6-2.2-6-5.8Z"/><path d="M6.2 5.2c0-1 .8-1.7 1.8-1.7s1.8.7 1.8 1.7"/></svg>`,
  },
  {
    num: '02',
    short: 'Взбивание',
    meta: 'Планетарный миксер · аэрация',
    desc: 'Взбиваем яйца с сахаром в пышную устойчивую пену',
    icon: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.5v3.2"/><path d="M9 5.7c-2.6 1.8-3.4 5.8-1.8 8.2.8 1.1 2.8 1.1 3.6 0 1.6-2.4.8-6.4-1.8-8.2Z"/><path d="M9 5.7v9"/></svg>`,
  },
  {
    num: '03',
    short: 'Замес',
    meta: 'Силиконовая лопатка · 36°',
    desc: 'Вливаем тёплое молоко и бережно вмешиваем кокос',
    icon: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M12.8 3.2L8.4 7.6"/><path d="M5.2 8.2l4.6 4.6c-1.8 1.8-4.4 2-5.8.6-1.4-1.4-1.2-4 .6-5.2Z"/></svg>`,
  },
  {
    num: '04',
    short: 'Выпечка',
    meta: 'Кольцо Ø 14 см · 170 °C',
    desc: 'Выпекаем высокий бисквит при 170 °C до сухой шпажки',
    icon: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.2" width="12" height="10.5" rx="2.2"/><path d="M6.2 11.4c0-1.6 1.3-2.7 2.8-2.7s2.8 1.1 2.8 2.7"/></svg>`,
  },
  {
    num: '05',
    short: 'Нарезка',
    meta: 'Кондитерская струна-пила',
    desc: 'Остужаем и делим бисквит на 4 идеально ровных коржа',
    icon: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="9" cy="5.2" rx="5.6" ry="1.9"/><path d="M3.4 8.8c0 1 2.5 1.9 5.6 1.9s5.6-.9 5.6-1.9"/><path d="M3.4 12.4c0 1 2.5 1.9 5.6 1.9s5.6-.9 5.6-1.9"/></svg>`,
  },
];

const RECIPE_CHIPS = [
  { bowlIdx: 0, short: 'Яйца С1',   gram: '110 г', fullName: 'Яйца С1 (2 шт)',      note: '110 г · комнатной t°' },
  { bowlIdx: 1, short: 'Сахар',     gram: '120 г', fullName: 'Сахар мелкий',        note: '120 г · для пышной пены' },
  { bowlIdx: 2, short: 'Молоко',    gram: '55 г',  fullName: 'Молоко 2,5%',         note: '55 г · тёплое для мякиша' },
  { bowlIdx: 3, short: 'Масло',     gram: '25 г',  fullName: 'Растительное масло',  note: '25 г · сочность коржа' },
  { bowlIdx: 4, short: 'Мука',      gram: '90 г',  fullName: 'Пшеничная мука',      note: '90 г · просеянная' },
  { bowlIdx: 5, short: 'Кокос',     gram: '13 г',  fullName: 'Кокосовая стружка',   note: '13 г · мелкий помол' },
  { bowlIdx: 6, short: 'Разрыхл.',  gram: '2,7 г', fullName: 'Разрыхлитель',        note: '2,7 г · ровный подъём' },
  { bowlIdx: 7, short: 'Диоксид',   gram: '1 г',   fullName: 'Диоксид титана',      note: '1 г · сливочная белизна' },
];

const ING_SWEEP_BOWL_ORDER = [0, 1, 2, 3, 7, 6, 5, 4];

// ============================================================================
// STUDIO `VIRAL REELS MOTION PRO` (`reels17`) + CULINARY FOLEY CUE SHEET
// ============================================================================
const SFX_TIMELINE = [
  // Act 1: Unhurried search unfold -> rhythmic typing -> soft snap -> upward scroll -> Z-portal
  { id: 'v1_unfold',    t: 0.04,  key: 'vr_velvet_swipe',           gain: 0.28, rate: 1.05, dur: 0.55 },
  { id: 'v1_typing',    t: 0.60,  key: 'vr_typing_run',             gain: 0.44, rate: 1.04, dur: 1.50 },
  { id: 'v1_submit',    t: 2.12,  key: 'vr_ceramic_snap',           gain: 0.46, rate: 1.02 },
  { id: 'v1_feed',      t: 2.20,  key: 'vr_cascade_ui',             gain: 0.36, rate: 1.08, dur: 0.72 },
  { id: 'v1_focus',     t: 3.05,  key: 'vr_gel_fold',               gain: 0.32, rate: 1.06 },
  { id: 'v1_portal_k',  t: 3.74,  key: 'vr_magnetic_latch',         gain: 0.44, rate: 1.00 },
  { id: 'v1_portal_w',  t: 3.78,  key: 'vr_silk_pass',              gain: 0.38, rate: 1.04, dur: 0.75 },

  // Act 2: Personal Cabinet bloom -> fast 01->03 focus -> press -> cake shoots up out of its card
  { id: 'v2_bloom',     t: 4.18,  key: 'vr_soft_unlock',            gain: 0.34, rate: 1.04, dur: 0.70 },
  { id: 'v2_c0',        t: 4.92,  key: 'sfx_hover_sweep_tick',      gain: 0.20, rate: 1.00 },
  { id: 'v2_c1',        t: 5.22,  key: 'sfx_hover_sweep_tick',      gain: 0.22, rate: 1.12 },
  { id: 'v2_press',     t: 5.56,  key: 'vr_ceramic_snap',           gain: 0.48, rate: 1.00 },
  { id: 'v2_shock',     t: 5.58,  key: 'vr_sub_velvet',             gain: 0.30, rate: 1.10, dur: 0.55 },
  { id: 'v2_shoot',     t: 5.64,  key: 'vr_silk_pass',              gain: 0.42, rate: 1.18, dur: 0.50 },

  // Act 3: 7-layer waterfall -> elastic cushion -> plush studio-spring rebound -> wave 07..01
  { id: 'v3_board',     t: 8.50,  key: 'sfx_board_settle',          gain: 0.34, rate: 1.06, dur: 0.44 },
  { id: 'v3_d1',        t: 9.08,  key: 'sfx_sponge_drop',           gain: 0.33, rate: 0.96, dur: 0.36 },
  { id: 'v3_d2',        t: 9.31,  key: 'sfx_berry_velvet_drop',     gain: 0.30, rate: 1.02, dur: 0.36 },
  { id: 'v3_d3',        t: 9.54,  key: 'sfx_cream_crunch_drop',     gain: 0.32, rate: 1.07, dur: 0.36 },
  { id: 'v3_d4',        t: 9.77,  key: 'sfx_sponge_drop',           gain: 0.33, rate: 1.12, dur: 0.36 },
  { id: 'v3_d5',        t: 10.00, key: 'sfx_berry_velvet_drop',     gain: 0.35, rate: 1.16, dur: 0.36 },
  { id: 'v3_d6',        t: 10.23, key: 'sfx_cream_crunch_drop',     gain: 0.34, rate: 1.20, dur: 0.36 },
  { id: 'v3_d7',        t: 10.46, key: 'sfx_sponge_drop',           gain: 0.42, rate: 1.24, dur: 0.40 },
  { id: 'v3_sub',       t: 10.82, key: 'vr_sub_velvet',             gain: 0.34, rate: 1.05, dur: 0.72 },
  { id: 'v3_rebound',   t: 10.86, key: 'vr_silk_pass',              gain: 0.38, rate: 1.12, dur: 0.65 },
  { id: 'v3_lw6',       t: 11.55, key: 'sfx_hover_sweep_tick',      gain: 0.20, rate: 1.28 },
  { id: 'v3_lw5',       t: 12.02, key: 'sfx_hover_sweep_tick',      gain: 0.20, rate: 1.21 },
  { id: 'v3_lw4',       t: 12.49, key: 'sfx_hover_sweep_tick',      gain: 0.21, rate: 1.14 },
  { id: 'v3_lw3',       t: 12.96, key: 'sfx_hover_sweep_tick',      gain: 0.21, rate: 1.07 },
  { id: 'v3_lw2',       t: 13.43, key: 'sfx_hover_sweep_tick',      gain: 0.22, rate: 1.01 },
  { id: 'v3_lw1',       t: 13.90, key: 'sfx_hover_sweep_tick',      gain: 0.23, rate: 0.96 },
  { id: 'v3_sp_press',  t: 14.36, key: 'vr_magnetic_latch',         gain: 0.46, rate: 1.00 },

  // Act 4: Sponge levitates into top-center medallion + 8 bowls wave + Circular Nodes 02..05
  { id: 'v4_levitate',  t: 14.44, key: 'vr_soft_arc',               gain: 0.36, rate: 1.05, dur: 0.75 },
  { id: 'v4_bowls',     t: 15.02, key: 'sfx_ceramic_mise_wave',     gain: 0.40, rate: 1.22, dur: 0.95 },
  { id: 'v4_cascade',   t: 15.10, key: 'vr_cascade_ui',             gain: 0.30, rate: 1.10, dur: 0.70 },
  { id: 'v4_ripple',    t: 15.95, key: 'vr_glass_shimmer',          gain: 0.26, rate: 1.20, dur: 0.80 },
  { id: 'v4_rattle',    t: 17.22, key: 'vr_micro_rattle',           gain: 0.24, rate: 1.05, dur: 0.60 },
  { id: 'v4_converge',  t: 17.36, key: 'vr_silk_pass',              gain: 0.40, rate: 1.10, dur: 0.70 },
  { id: 'v4_impact',    t: 18.10, key: 'vr_sub_velvet',             gain: 0.36, rate: 1.00, dur: 0.70 },

  { id: 'v4_c02',       t: 18.08, key: 'vr_ceramic_snap',           gain: 0.40, rate: 1.05 },
  { id: 'v4_w02',       t: 18.12, key: 'vr_velvet_swipe',           gain: 0.24, rate: 1.12, dur: 0.48 },
  { id: 'v4_whisk',     t: 18.30, key: 'sfx_mixer_whip_foam',       gain: 0.34, rate: 1.00, dur: 3.10 },
  { id: 'v4_sugar',     t: 18.66, key: 'sfx_sugar_pour',            gain: 0.32, rate: 1.00, dur: 2.00 },

  { id: 'v4_c03',       t: 21.48, key: 'vr_ceramic_snap',           gain: 0.40, rate: 1.08 },
  { id: 'v4_w03',       t: 21.52, key: 'vr_velvet_swipe',           gain: 0.24, rate: 1.15, dur: 0.48 },
  { id: 'v4_milk',      t: 21.70, key: 'sfx_milk_stream_pour',      gain: 0.35, rate: 1.00, dur: 1.70 },
  { id: 'v4_fold',      t: 23.90, key: 'sfx_spatula_fold_batter',   gain: 0.40, rate: 1.00, dur: 1.80 },

  { id: 'v4_c04',       t: 25.88, key: 'vr_ceramic_snap',           gain: 0.40, rate: 1.11 },
  { id: 'v4_w04',       t: 25.92, key: 'vr_velvet_swipe',           gain: 0.24, rate: 1.18, dur: 0.48 },
  { id: 'v4_oven',      t: 26.05, key: 'sfx_oven_warm_rise',        gain: 0.26, rate: 1.00, dur: 3.10 },

  { id: 'v4_c05',       t: 29.48, key: 'vr_ceramic_snap',           gain: 0.40, rate: 1.14 },
  { id: 'v4_w05',       t: 29.52, key: 'vr_velvet_swipe',           gain: 0.24, rate: 1.20, dur: 0.48 },
  { id: 'v4_saw',       t: 29.70, key: 'sfx_serrated_crust_slice',  gain: 0.42, rate: 1.00, dur: 1.80 },
  { id: 'v4_fan',       t: 31.40, key: 'vr_soft_arc',               gain: 0.28, rate: 1.06, dur: 0.72 },

  // Act 5: Finale 270° Cutaway Convergence & Glass Shimmer
  { id: 'v5_sw',        t: 33.10, key: 'vr_silk_pass',              gain: 0.32, rate: 1.04, dur: 0.62 },
  { id: 'v5_snap',      t: 33.58, key: 'sfx_magnetic_cutaway_snap', gain: 0.36, rate: 1.00 },
  { id: 'v5_shimmer',   t: 33.76, key: 'vr_glass_shimmer',          gain: 0.46, rate: 1.00 },
];

const AUDIO_FILES = {
  ambient: './audio/ambient_atelier_loop.mp3',
  vr_typing_run: './audio/vr_typing_run.mp3',
  vr_ceramic_snap: './audio/vr_ceramic_snap.mp3',
  vr_gel_fold: './audio/vr_gel_fold.mp3',
  vr_magnetic_latch: './audio/vr_magnetic_latch.mp3',
  vr_cascade_ui: './audio/vr_cascade_ui.mp3',
  vr_glass_shimmer: './audio/vr_glass_shimmer.mp3',
  vr_soft_unlock: './audio/vr_soft_unlock.mp3',
  vr_silk_pass: './audio/vr_silk_pass.mp3',
  vr_velvet_swipe: './audio/vr_velvet_swipe.mp3',
  vr_soft_arc: './audio/vr_soft_arc.mp3',
  vr_sub_velvet: './audio/vr_sub_velvet.mp3',
  vr_micro_rattle: './audio/vr_micro_rattle.mp3',
  sfx_hover_sweep_tick: './audio/sfx_hover_sweep_tick.mp3',
  sfx_board_settle: './audio/sfx_board_settle.mp3',
  sfx_sponge_drop: './audio/sfx_sponge_drop.mp3',
  sfx_cream_crunch_drop: './audio/sfx_cream_crunch_drop.mp3',
  sfx_berry_velvet_drop: './audio/sfx_berry_velvet_drop.mp3',
  sfx_magnetic_cutaway_snap: './audio/sfx_magnetic_cutaway_snap.mp3',
  sfx_ceramic_mise_wave: './audio/sfx_ceramic_mise_wave.mp3',
  sfx_sugar_pour: './audio/sfx_sugar_pour.mp3',
  sfx_mixer_whip_foam: './audio/sfx_mixer_whip_foam.mp3',
  sfx_milk_stream_pour: './audio/sfx_milk_stream_pour.mp3',
  sfx_spatula_fold_batter: './audio/sfx_spatula_fold_batter.mp3',
  sfx_oven_warm_rise: './audio/sfx_oven_warm_rise.mp3',
  sfx_serrated_crust_slice: './audio/sfx_serrated_crust_slice.mp3',
};

class PureMotionAudioEngine {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.loaded = false;
    this.muted = false;
    this.masterGain = null;
    this.sfxBus = null;
    this.ambBus = null;
    this.ambSource = null;
    this.activeNodes = [];
    this.firedSfx = new Set();
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.ambBus = this.ctx.createGain();
      this.sfxBus.gain.value = 1.04;
      this.ambBus.gain.value = 0.0;
      this.sfxBus.connect(this.masterGain);
      this.ambBus.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.ensureContext();
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0 : 1.0, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  async preloadAll() {
    if (this.loaded) return;
    this.ensureContext();
    if (!this.ctx) return;

    const entries = Object.entries(AUDIO_FILES);
    for (let i = 0; i < entries.length; i += 6) {
      const batch = entries.slice(i, i + 6);
      await Promise.all(
        batch.map(async ([k, url]) => {
          try {
            const resp = await fetch(url);
            if (!resp.ok) return;
            const arr = await resp.arrayBuffer();
            this.buffers[k] = await this.ctx.decodeAudioData(arr);
          } catch (e) {
            console.warn('SFX decode skipped:', k, e);
          }
        })
      );
    }
    this.loaded = true;
  }

  startAmbient(playing) {
    if (!this.ctx || !this.buffers.ambient) return;
    if (playing) {
      if (!this.ambSource) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers.ambient;
        src.loop = true;
        src.playbackRate.value = 1.04;
        src.connect(this.ambBus);
        this.ambBus.gain.setValueAtTime(0.001, this.ctx.currentTime);
        src.start();
        this.ambSource = src;
      }
      this.ambBus.gain.setTargetAtTime(0.15, this.ctx.currentTime, 0.28);
    } else if (this.ambBus) {
      this.ambBus.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.14);
    }
  }

  stopOneshots() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.activeNodes.forEach((n) => {
      try {
        n.gain.gain.cancelScheduledValues(now);
        n.gain.gain.setTargetAtTime(0.0, now, 0.02);
        n.src.stop(now + 0.06);
      } catch (_) {}
    });
    this.activeNodes = [];
  }

  seekTo(timeSec) {
    this.stopOneshots();
    this.firedSfx.clear();
    const s = toStory(timeSec);
    SFX_TIMELINE.forEach((c) => {
      if (c.t < s - 0.04) this.firedSfx.add(c.id);
    });
  }

  triggerSfx(cue) {
    if (!this.ctx || !this.buffers[cue.key] || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[cue.key];
    src.playbackRate.value = cue.rate || 1.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(cue.gain, now);
    if (cue.dur && cue.dur > 0.16) {
      g.gain.setValueAtTime(cue.gain, now + cue.dur - 0.16);
      g.gain.linearRampToValueAtTime(0.0001, now + cue.dur);
    }
    src.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    if (cue.dur && cue.dur > 0.16) {
      src.stop(now + cue.dur + 0.02);
    }
    const entry = { src, gain: g };
    this.activeNodes.push(entry);
    src.onended = () => {
      const idx = this.activeNodes.indexOf(entry);
      if (idx >= 0) this.activeNodes.splice(idx, 1);
    };
  }

  syncFrame(playSec, isPlaying) {
    if (!this.ctx || !this.loaded || !isPlaying) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const timeSec = toStory(playSec);

    for (const cue of SFX_TIMELINE) {
      if (timeSec >= cue.t && !this.firedSfx.has(cue.id)) {
        this.firedSfx.add(cue.id);
        if (timeSec - cue.t < 0.25) {
          this.triggerSfx(cue);
        }
      }
    }
  }

  shutdown() {
    this.stopOneshots();
    this.startAmbient(false);
  }
}

// ============================================================================
// TRUE MATERIAL ALPHA CROSS-DISSOLVE HELPER (ZERO 1-FRAME POPS, ZERO COLLISION!)
// ============================================================================
function cacheGroupMaterials(rootGroup) {
  const entries = [];
  const seen = new Set();
  rootGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mt) => {
      if (seen.has(mt)) return;
      seen.add(mt);
      entries.push({
        mat: mt,
        origTransparent: Boolean(mt.transparent),
        origOpacity: mt.opacity !== undefined ? mt.opacity : 1.0,
        origDepthWrite: mt.depthWrite !== undefined ? mt.depthWrite : true,
        origTransmission: typeof mt.transmission === 'number' ? mt.transmission : null,
        origClearcoat: typeof mt.clearcoat === 'number' ? mt.clearcoat : null,
      });
    });
  });
  return entries;
}

function setCachedMaterialsAlpha(entries, alpha) {
  const a = clamp01(alpha);
  const full = a >= 0.996;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (full) {
      e.mat.transparent = e.origTransparent;
      e.mat.opacity = e.origOpacity;
      e.mat.depthWrite = e.origDepthWrite;
      if (e.origTransmission !== null) e.mat.transmission = e.origTransmission;
      if (e.origClearcoat !== null) e.mat.clearcoat = e.origClearcoat;
    } else {
      e.mat.transparent = true;
      e.mat.opacity = e.origOpacity * a;
      e.mat.depthWrite = a > 0.55 ? e.origDepthWrite : false;
      // Glass (transmission/clearcoat) ignores opacity in three.js — fade it explicitly (no ghost bowls)
      if (e.origTransmission !== null) e.mat.transmission = e.origTransmission * a;
      if (e.origClearcoat !== null) e.mat.clearcoat = e.origClearcoat * a;
    }
  }
}

// ============================================================================
// PURE GPU WORD-TOKEN KINETIC TYPOGRAPHY (ZERO CSS BLUR FILTER = 120 FPS!)
// ============================================================================
function buildWordTokensHTML(words) {
  return words
    .map((w) => {
      if (w.startsWith('[') && w.endsWith(']')) {
        const inner = w.slice(1, -1);
        return `<span class="lm-word lm-plaque" data-plaque="1"><em>${inner}</em></span>`;
      }
      return `<span class="lm-word">${w}</span>`;
    })
    .join('');
}

function animateWordTokensGPU(wordEls, time, tEnter, tExit = 999, stagger = 0.085) {
  for (let i = 0; i < wordEls.length; i++) {
    const el = wordEls[i];
    const isPlaque = el.dataset.plaque === '1';
    const tIn = tEnter + i * stagger;
    if (time <= tIn) {
      el.style.opacity = '0';
      continue;
    }
    const tOut = tExit + i * 0.04;
    const outP = go(time, tOut, tOut + 0.34);
    if (outP >= 0.999) {
      el.style.opacity = '0';
      continue;
    }

    const sp = springCurve(time, tIn, isPlaque ? 135 : 120, isPlaque ? 17.5 : 19);
    const opIn = go(time, tIn, tIn + 0.28);
    const op = opIn * (1.0 - outP);
    const yPx = (1.0 - sp) * (isPlaque ? 16.0 : 13.0) - outP * 11.0;
    const sc = ((isPlaque ? 0.86 : 0.92) + (isPlaque ? 0.14 : 0.08) * sp) * (1.0 - 0.05 * outP);
    const rotDeg = isPlaque ? (1.0 - sp) * -2.2 : 0.0;

    el.style.opacity = clamp01(op).toFixed(3);
    el.style.transform = Math.abs(rotDeg) > 0.01
      ? `translate3d(0, ${yPx.toFixed(2)}px, 0) scale(${sc.toFixed(4)}) rotate(${rotDeg.toFixed(2)}deg)`
      : `translate3d(0, ${yPx.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
  }
}

// ============================================================================
// BUILD 6 ROTATING CLOSED 3D BLENDER CAKES FOR PERSONAL CABINET CATALOG
// ============================================================================
function createCatalogContactShadowTex() {
  const shC = document.createElement('canvas');
  shC.width = 128; shC.height = 128;
  const shCtx = shC.getContext('2d');
  const shG = shCtx.createRadialGradient(64, 64, 18, 64, 64, 62);
  shG.addColorStop(0.0, 'rgba(46, 26, 30, 0.30)');
  shG.addColorStop(0.65, 'rgba(46, 26, 30, 0.18)');
  shG.addColorStop(1.0, 'rgba(46, 26, 30, 0.0)');
  shCtx.fillStyle = shG;
  shCtx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(shC);
}

function upgradeCatalogCakeModel(gltf, maxAniso) {
  const group = gltf.scene;
  group.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = false;
    child.receiveShadow = false;

    const upgradeOne = (oldM) => {
      const mName = oldM.name || '';
      ['map', 'normalMap', 'roughnessMap'].forEach((k) => {
        if (oldM[k]) {
          oldM[k].anisotropy = maxAniso;
          oldM[k].wrapS = THREE.RepeatWrapping;
          oldM[k].wrapT = THREE.RepeatWrapping;
          oldM[k].needsUpdate = true;
        }
      });

      if (mName.includes('CatBoard')) {
        return new THREE.MeshStandardMaterial({
          color: new THREE.Color('#f4efe6'),
          roughness: 0.44,
          metalness: 0.0,
        });
      }

      let tint = oldM.map ? new THREE.Color(0xffffff) : (oldM.color ? oldM.color.clone() : new THREE.Color(0xffffff));
      let nrmScale = 1.45;
      let rough = oldM.roughnessMap ? 1.0 : (oldM.roughness !== undefined ? oldM.roughness : 0.62);
      let coat = 0.14;
      let coatRough = 0.24;

      if (mName.includes('Cat1_Side') || mName.includes('Cat1_Top')) {
        tint = new THREE.Color('#f7f0e4');
        nrmScale = 1.80;
        rough = 0.72;
        coat = 0.14;
      } else if (mName.includes('Cat1_Truffle')) {
        tint = new THREE.Color('#fbf6ec');
        rough = 0.68;
        coat = 0.06;
      } else if (mName.includes('Cat6_Side') || mName.includes('Cat6_Top')) {
        tint = new THREE.Color('#f6ecd4');
        nrmScale = 1.72;
        rough = 0.68;
      } else if (mName.includes('Cat2_Top') || mName.includes('Cat3_Glaze') || mName.includes('Cat6_Curd') || mName.includes('Rasp') || mName.includes('Cherry')) {
        coat = 0.78;
        coatRough = 0.10;
      }

      const phys = new THREE.MeshPhysicalMaterial({
        color: tint,
        map: oldM.map || null,
        normalMap: oldM.normalMap || null,
        roughnessMap: oldM.roughnessMap || null,
        roughness: rough,
        metalness: 0.0,
        clearcoat: coat,
        clearcoatRoughness: coatRough,
        envMapIntensity: 0.46,
      });
      if (phys.normalMap) phys.normalScale.set(nrmScale, nrmScale);
      return phys;
    };

    child.material = Array.isArray(child.material) ? child.material.map(upgradeOne) : upgradeOne(child.material);
  });
  return group;
}

async function buildCatalog6CakesRig(gltfLoader, maxAniso) {
  const root = new THREE.Group();
  const gltfs = [];
  for (let i = 0; i < CATALOG_CAKES.length; i += 3) {
    const chunk = CATALOG_CAKES.slice(i, i + 3);
    const loaded = await Promise.all(chunk.map((c) => gltfLoader.loadAsync(c.file)));
    gltfs.push(...loaded);
  }

  const contactShadowTex = createCatalogContactShadowTex();
  const rimGeo = new THREE.CylinderGeometry(0.0868, 0.0868, 0.0023, 64, 1, true);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x3c2026, roughness: 0.55, side: THREE.DoubleSide });
  const shGeo = new THREE.PlaneGeometry(0.215, 0.215);

  const items = CATALOG_CAKES.map((meta, idx) => {
    const holder = new THREE.Group();
    const spinGrp = new THREE.Group();
    const model = upgradeCatalogCakeModel(gltfs[idx], maxAniso);

    const boardRim = new THREE.Mesh(rimGeo, rimMat.clone());
    boardRim.position.y = -0.0011;
    const shMat = new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, depthWrite: false });
    const contactShadow = new THREE.Mesh(shGeo, shMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0.005, -0.0028, 0.008);

    spinGrp.rotation.x = 0.43;
    spinGrp.add(contactShadow, boardRim, model);
    holder.add(spinGrp);
    root.add(holder);
    const matCache = cacheGroupMaterials(holder);
    return { meta, idx, holder, spinGrp, model, matCache };
  });

  return { root, items };
}

// ============================================================================
// BUILD 7-TIER HERO CAKE RIG + SHARED-ELEMENT DOCKED 3D COCONUT SPONGE!
// ============================================================================
async function buildContinuousHeroCakeRig(gltfLoader, maxAniso, upgradePastryScene) {
  const root = new THREE.Group();
  const partPaths = {
    sponge: '../glb_parts/part_01_sponge_dry.glb?v=26',
    pad: '../glb_parts/part_03_cream_pad.glb?v=26',
    border: '../glb_parts/part_04_canonical_border.glb?v=26',
    raff: '../glb_parts/part_05_raffaello_sausage.glb?v=26',
    crunch: '../glb_parts/part_06_almond_crunch_v3.glb?v=26',
    mousse: '../glb_parts/part_08_raspberry_mousse.glb?v=26',
    confit: '../glb_parts/part_09_raspberry_confit.glb?v=26',
  };

  const keysList = Object.keys(partPaths);
  const gltfs = [];
  for (let i = 0; i < keysList.length; i += 3) {
    const chunk = keysList.slice(i, i + 3);
    const loaded = await Promise.all(chunk.map((k) => gltfLoader.loadAsync(partPaths[k])));
    gltfs.push(...loaded);
  }
  const masters = {};
  keysList.forEach((k, idx) => {
    masters[k] = upgradePastryScene(gltfs[idx], maxAniso, false);
  });

  const boardGrp = new THREE.Group();
  const boardTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0978, 0.0978, 0.0022, 80),
    new THREE.MeshStandardMaterial({ color: 0xfaf6ef, roughness: 0.38 })
  );
  boardTop.position.y = -0.0011;
  boardTop.receiveShadow = true;
  boardTop.castShadow = true;
  const boardEdge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0984, 0.0984, 0.0020, 80, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x3c2026, roughness: 0.55, side: THREE.DoubleSide })
  );
  boardEdge.position.y = -0.0011;
  boardGrp.add(boardTop, boardEdge);
  root.add(boardGrp);

  const tierSpecs = [
    {
      explodeY: 0.000,
      label: 'Кокосовый бисквит',
      meta: 'Слой 01 · 4 воздушных коржа Ø 14 см',
      parts: [{ key: 'sponge', restY: 0.0000, sy: 0.85, rotY: 0.0 }],
    },
    {
      explodeY: 0.0135,
      label: 'Бортик крем-чиза и Рафаэлло',
      meta: 'Слой 02 · сливочно-кокосовый крем',
      parts: [
        { key: 'pad', restY: 0.0140, sy: 0.70, rotY: 0.4 },
        { key: 'border', restY: 0.0165, sy: 0.93, rotY: 0.8 },
        { key: 'raff', restY: 0.0167, sy: 0.86, rotY: 0.2 },
      ],
    },
    {
      explodeY: 0.0275,
      label: 'Хрустящий миндальный слой',
      meta: 'Слой 03 · жареный миндаль и вафля',
      parts: [{ key: 'crunch', restY: 0.0262, sy: 0.95, rotY: 1.1 }],
    },
    {
      explodeY: 0.0415,
      label: 'Второй кокосовый бисквит',
      meta: 'Слой 04 · пропитанный мякиш',
      parts: [{ key: 'sponge', restY: 0.0324, sy: 0.85, rotY: 1.7 }],
    },
    {
      explodeY: 0.058,
      label: 'Малиновый мусс и конфи',
      meta: 'Слой 05 · ягодная кислинка Ø 12 см',
      parts: [
        { key: 'mousse', restY: 0.0491, sy: 0.80, rotY: 0.5 },
        { key: 'confit', restY: 0.0595, sy: 0.75, rotY: 1.3 },
      ],
    },
    {
      explodeY: 0.076,
      label: 'Третий корж и миндальный хруст',
      meta: 'Слой 06 · второй ярус Рафаэлло',
      parts: [
        { key: 'sponge', restY: 0.0669, sy: 0.85, rotY: 2.9 },
        { key: 'border', restY: 0.0832, sy: 0.93, rotY: 3.8 },
        { key: 'raff', restY: 0.0835, sy: 0.86, rotY: 1.0 },
        { key: 'crunch', restY: 0.0930, sy: 0.95, rotY: 2.2 },
      ],
    },
    {
      explodeY: 0.095,
      label: 'Верхний кокосовый бисквит',
      meta: 'Слой 07 · закрывающий корж',
      parts: [{ key: 'sponge', restY: 0.0993, sy: 0.85, rotY: 4.1 }],
    },
  ];

  const tiers = tierSpecs.map((sp, idx) => {
    const holder = new THREE.Group();
    const baseRestY = sp.parts[0].restY;
    const meshes = [];
    sp.parts.forEach((p) => {
      const clone = masters[p.key].clone(true);
      clone.scale.set(1.0, p.sy, 1.0);
      clone.rotation.y = p.rotY;
      clone.position.y = p.restY - baseRestY;
      clone.traverse((m) => {
        if (m.isMesh) {
          m.receiveShadow = false;
          m.material = Array.isArray(m.material) ? m.material.map((mt) => mt.clone()) : m.material.clone();
          meshes.push(m);
        }
      });
      holder.add(clone);
    });
    const tierMatCache = cacheGroupMaterials(holder);
    root.add(holder);
    return { ...sp, idx, baseRestY, holder, meshes, tierMatCache };
  });

  const boardMatCache = cacheGroupMaterials(boardGrp);

  const dockedHolder = new THREE.Group();
  const dockedSpin = new THREE.Group();
  const dockedClone = masters.sponge.clone(true);
  dockedClone.scale.set(1.0, 0.85, 1.0);
  dockedClone.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.material = Array.isArray(m.material) ? m.material.map((mt) => mt.clone()) : m.material.clone();
    }
  });
  dockedSpin.add(dockedClone);
  dockedHolder.add(dockedSpin);
  const dockedMatCache = cacheGroupMaterials(dockedHolder);

  return {
    root,
    boardGrp,
    boardMatCache,
    tiers,
    dockedHolder,
    dockedSpin,
    dockedMatCache,
  };
}

// ============================================================================
// MAIN V8 «VIRAL REELS MOTION PRO» 9:16 DIRECTOR
// ============================================================================
export function createKeynotePromoDirector(ctx) {
  const {
    scene,
    camera,
    renderer,
    controls,
    keyLight,
    fillLight,
    rimLight,
    hemiLight,
    shadowFloor,
    cakeRoot,
    stepStageRoot,
    appShell,
    canvasContainer,
    ensureCakeLoaded,
    getCakeGroups,
    gltfLoader,
    maxAniso,
    spongeLayer,
    upgradePastryScene,
    builders,
  } = ctx;

  const DURATION = STORY_END - SKIP;
  const audio = new PureMotionAudioEngine();

  let active = false;
  let paused = false;
  let t = 0;
  let preloaded = null;
  let lastT = -1;
  let savedDpr = renderer.getPixelRatio();
  let savedBg = null;
  let idleTimer = null;

  // Cached resize-only viewport metrics (ZERO per-frame getBoundingClientRect!)
  let cachedW = 480;
  let cachedH = 853;
  let cachedMedXFrac = 0.50;
  let cachedMedYFrac = 0.088;
  let cachedCircleCenters = [0, 1, 2, 3, 4].map((i) => ({ x: 480 * (0.045 + 0.91 * ((i + 0.5) / 5.0)), y: 200 }));

  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camBack = new THREE.Vector3();
  const dockTargetPos = new THREE.Vector3();
  const startSpongePos = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpQuatA = new THREE.Quaternion();
  const tmpQuatB = new THREE.Quaternion();
  const tiltQuat = new THREE.Quaternion();
  const xAxis = new THREE.Vector3(1, 0, 0);

  const stageViewport = canvasContainer.parentElement;

  // ── LAYER 1 (z-index: 1, BEHIND WebGL 3D Canvas) ──
  const backdrop = document.createElement('div');
  backdrop.className = 'promo-backdrop-layer hidden';
  backdrop.innerHTML = `
    <div class="lm-app-grid-tex"></div>
    <div class="lm-sage-drift" id="lm-sage-drift"></div>
    <div class="lm-focal-aura" id="lm-focal-aura"></div>
    <div class="lm-shock-ring" id="lm-shock-ring"></div>
    <div class="lm-shock-ring lm-shock-ring-2" id="lm-shock-ring-2"></div>
    <div class="lm-stage-mat" id="lm-stage-mat"></div>
    <div class="lm-cat-backgrid" id="lm-cat-backgrid">
      ${CATALOG_CAKES.map((_, idx) => `<div class="lm-cake-backcard" id="lm-bcard-${idx}"></div>`).join('')}
    </div>
  `;
  stageViewport.insertBefore(backdrop, canvasContainer);

  // ── LAYER 3 (z-index: 40, ABOVE WebGL 3D Canvas) ──
  const overlay = document.createElement('div');
  overlay.className = 'promo-cinema-overlay hidden';

  const catHeadlineWords = ['Интерактивные', '[3D-техкарты]'];
  const stackHeadlineWords = ['Послойная', 'сборка', '[Рафаэлло]'];
  const layersHeadlineWords = ['Нажми', 'на', '[любой\u00A0слой]', 'торта'];
  const finaleLine1Words = ['Место', 'для\u00A0тех,'];
  const finaleLine2Words = ['кто', 'хочет', '[создавать]'];

  overlay.innerHTML = `
    <!-- Whip-pan light streak (sells fast lateral scene hand-offs like a motion-blur swipe) -->
    <div class="lm-whip-streak" id="lm-whip-streak"></div>
    <!-- Persistent Mobile Personal Cabinet Top Bar (pastrylibrary.ru /app) -->
    <div class="lm-cab-topbar" id="lm-cab-topbar">
      <div class="lm-cab-brand">
        <span class="lm-cab-logo">Б</span>
        <span class="lm-cab-brand-txt">Библиотека<em>кондитера</em></span>
      </div>
      <div class="lm-cab-user">
        <span class="lm-cab-pill"><span class="lm-cab-dot"></span>Личный кабинет</span>
        <span class="lm-cab-avatar">Д</span>
      </div>
    </div>

    <!-- Act 1: Smooth Unfolding Search Bar + Upward Scroll Feed + Z-Portal -->
    <div class="pr-search-bar" id="pr-search-bar">
      <svg class="pr-search-icon" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65">
        <circle cx="7.8" cy="7.8" r="5.2" />
        <line x1="11.8" y1="11.8" x2="15.8" y2="15.8" stroke-linecap="round" />
      </svg>
      <div class="pr-search-text-wrap">
        <span id="pr-search-typed"></span>
        <span class="pr-search-caret" id="pr-search-caret"></span>
        <span class="pr-search-placeholder" id="pr-search-ph">Найти торт или техкарту…</span>
      </div>
      <div class="pr-search-go" id="pr-search-go">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75">
          <line x1="3" y1="8" x2="13" y2="8" stroke-linecap="round"/>
          <polyline points="8.8 3.8 13 8 8.8 12.2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
    </div>

    <div class="pr-results-feed" id="pr-results-feed">
      <div class="pr-result-card hero" id="pr-res-0">
        <div class="pr-res-top">
          <div class="pr-res-domain-wrap">
            <span class="pr-res-favicon">Б</span>
            <span class="pr-res-domain">pastrylibrary.ru/app</span>
          </div>
          <span class="pr-res-enter-tag">Личный кабинет →</span>
        </div>
        <div class="pr-res-title">Библиотека кондитера — <em>интерактивные 3D-техкарты</em></div>
        <div class="pr-skel-line" style="width:88%"></div>
        <div class="pr-skel-line" style="width:62%"></div>
      </div>
      <div class="pr-result-card" id="pr-res-1">
        <div class="pr-res-top"><div class="pr-res-domain-wrap"><span class="pr-res-favicon muted"></span><div class="pr-skel-line" style="width:80px;margin:0"></div></div></div>
        <div class="pr-skel-line title-skel" style="width:72%"></div>
        <div class="pr-skel-line" style="width:84%"></div>
      </div>
      <div class="pr-result-card" id="pr-res-2">
        <div class="pr-res-top"><div class="pr-res-domain-wrap"><span class="pr-res-favicon muted"></span><div class="pr-skel-line" style="width:68px;margin:0"></div></div></div>
        <div class="pr-skel-line title-skel" style="width:64%"></div>
        <div class="pr-skel-line" style="width:78%"></div>
      </div>
    </div>

    <!-- Act 2: Personal Cabinet Catalog Header + Filter Chips + 6 Cake Titles -->
    <div class="lm-cat-header" id="lm-cat-header">
      <div class="lm-headline-line" id="lm-hd-cat">${buildWordTokensHTML(catHeadlineWords)}</div>
      <div class="lm-cat-filters">
        <span class="lm-filter-chip active">Все торты · 58</span>
        <span class="lm-filter-chip">Бисквитные</span>
        <span class="lm-filter-chip">Муссовые</span>
      </div>
    </div>
    <div class="pr-cat-grid" id="pr-cat-grid">
      ${CATALOG_CAKES.map((c, idx) => `
        <div class="pr-cake-slot" id="pr-slot-${idx}">
          <div class="pr-cake-slot-caption">
            <span class="pr-cake-slot-num">${c.num}</span>
            <div class="pr-cake-slot-title">${c.title}</div>
            <div class="pr-cake-slot-sub">${c.sub}</div>
          </div>
        </div>
      `).join('')}
    </div>

    <!-- Act 3: Interactive Techcard Header & Bottom Layer Inspector Sheet -->
    <div class="lm-tc-header" id="lm-tc-header">
      <div class="lm-tc-crumb"><span>← Мои техкарты</span> · <em>Торт №14 · Ø 16 см</em></div>
      <div class="lm-tc-headlines-wrap">
        <div class="lm-headline-line" id="lm-hd-stack">${buildWordTokensHTML(stackHeadlineWords)}</div>
        <div class="lm-headline-line" id="lm-hd-layers">${buildWordTokensHTML(layersHeadlineWords)}</div>
      </div>
    </div>

    <div class="lm-tc-sheet" id="lm-tc-sheet">
      <div class="lm-tc-sheet-left">
        <span class="lm-tc-sheet-meta" id="lm-tcs-meta">Архитектура торта · 7 ярусов</span>
        <strong class="lm-tc-sheet-title" id="lm-tcs-title">Малиновый Рафаэлло</strong>
      </div>
      <span class="lm-tc-sheet-action" id="lm-tcs-btn">7 слоёв</span>
    </div>

    <!-- Act 4: Selected Top-Center Sponge & Recipe Card + 5 Circular Process Nodes + Live Waveform Strip! -->
    <div class="lm-sponge-hud" id="lm-sponge-hud">
      <div class="lm-sponge-card" id="lm-sponge-card">
        <div class="lm-sponge-medallion" id="lm-sponge-medallion"></div>
        <div class="lm-sponge-title-row">
          <span class="lm-sponge-tag">Слой 01 ·</span>
          <span class="lm-sponge-name">Кокосовый <span class="lm-plaque"><em>бисквит</em></span></span>
          <span class="lm-sponge-yield">· 4 коржа Ø 14</span>
        </div>
        <div class="lm-recipe-grid">
          ${RECIPE_CHIPS.map((rc, i) => `
            <div class="lm-rec-chip" id="lm-rchip-${i}">${rc.short} <b>${rc.gram}</b></div>
          `).join('')}
        </div>
      </div>

      <div class="lm-circle-stepper" id="lm-circle-stepper">
        <div class="lm-circle-track-bg"></div>
        <div class="lm-circle-track-fill" id="lm-ctrack-fill"></div>
        ${CIRCLE_STEPS.map((st, idx) => `
          <div class="lm-cstep" id="lm-cstep-${idx}">
            <div class="lm-cstep-dot" id="lm-cdot-${idx}">${st.icon}</div>
            <span class="lm-cstep-lbl">${st.short}</span>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="lm-step-bar" id="lm-step-bar">
      <span class="lm-step-bar-num" id="lm-sbar-num">01 / 05</span>
      <div class="lm-step-bar-body">
        <span class="lm-step-bar-meta" id="lm-sbar-meta">Подготовка по граммовкам</span>
        <strong class="lm-step-bar-title" id="lm-sbar-title">Яйца С1 — 110 г (2 шт)</strong>
      </div>
      <div class="lm-vr-waveform" id="lm-vr-waveform">
        ${Array.from({ length: 14 }, (_, i) => `<span class="lm-vr-wbar" data-wi="${i}"></span>`).join('')}
      </div>
    </div>

    <!-- Invisible Tactile Aura Ripple (Zero Physical Arrow Cursor!) -->
    <div class="lm-tactile-ripple" id="lm-ripple"></div>

    <!-- Act 5: Authentic Lead-Magnet Brand Lockup + GPU Finale -->
    <div class="promo-finale-card" id="pr-finale">
      <div class="lm-brand-lockup" id="lm-brand-lockup">
        <span class="lm-brand-monogram">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M9 4.2C7.2 3.1 4.4 3.3 2.8 4.2V13.8C4.4 12.9 7.2 12.8 9 13.8C10.8 12.8 13.6 12.9 15.2 13.8V4.2C13.6 3.3 10.8 3.1 9 4.2Z" stroke-linejoin="round"/>
            <line x1="9" y1="4.2" x2="9" y2="13.8"/>
          </svg>
        </span>
        <span class="lm-brand-name">Библиотека Кондитера</span>
      </div>
      <div class="lm-headline-line" id="lm-fin-l1" style="font-size:clamp(22.5px,3.1vh,28px)">${buildWordTokensHTML(finaleLine1Words)}</div>
      <div class="lm-headline-line" id="lm-fin-l2" style="font-size:clamp(22.5px,3.1vh,28px);margin-top:2px">${buildWordTokensHTML(finaleLine2Words)}</div>
      <p class="lm-finale-sub" id="lm-fin-sub">интерактивные 3D-техкарты в\u00A0личном кабинете</p>
      <div class="promo-finale-actions">
        <button class="promo-cta-primary" id="pr-try-3d">Открыть 3D-техкарту →</button>
        <button class="promo-cta-secondary" id="pr-replay-end">↺ Ещё раз</button>
      </div>
    </div>
  `;
  stageViewport.appendChild(overlay);

  // ── External Control Dock ──
  const extHud = document.createElement('div');
  extHud.className = 'promo-external-hud hidden';
  extHud.innerHTML = `
    <div class="promo-ext-top">
      <div class="promo-stage-badge">9:16 REELS · VIRAL REELS MOTION PRO (60 FPS)</div>
      <div class="promo-top-controls">
        <button class="promo-hud-btn" id="pr-sound-mode">🔊 Studio SFX</button>
        <button class="promo-hud-btn" id="pr-exit">✕ В 3D-техкарту</button>
      </div>
    </div>

    <div class="promo-bottom-dock">
      <button class="promo-play-btn" id="pr-play">❚❚</button>
      <div class="promo-track-col">
        <div class="promo-chapters-row">
          ${PROMO_CHAPTERS.map((ch, idx) => `<button class="promo-ch-pill" data-ch="${idx}">${ch.short}</button>`).join('')}
        </div>
        <input type="range" class="promo-scrubber" id="pr-scrubber" min="0" max="1000" value="0" />
      </div>
      <span class="promo-time-readout" id="pr-time">00:00 / 00:36</span>
    </div>
  `;
  appShell.appendChild(extHud);

  // Cached DOM references
  const sageDriftEl = backdrop.querySelector('#lm-sage-drift');
  const focalAuraEl = backdrop.querySelector('#lm-focal-aura');
  const stageMatEl = backdrop.querySelector('#lm-stage-mat');
  const shockEl = backdrop.querySelector('#lm-shock-ring');
  const shockEl2 = backdrop.querySelector('#lm-shock-ring-2');
  const backCards = [0, 1, 2, 3, 4, 5].map((i) => backdrop.querySelector(`#lm-bcard-${i}`));

  const cabTopbarEl = overlay.querySelector('#lm-cab-topbar');
  const searchBarEl = overlay.querySelector('#pr-search-bar');
  const searchTypedEl = overlay.querySelector('#pr-search-typed');
  const searchCaretEl = overlay.querySelector('#pr-search-caret');
  const searchPhEl = overlay.querySelector('#pr-search-ph');
  const searchGoEl = overlay.querySelector('#pr-search-go');
  const resCards = [0, 1, 2].map((i) => overlay.querySelector(`#pr-res-${i}`));

  const catHeaderEl = overlay.querySelector('#lm-cat-header');
  const catWordEls = Array.from(overlay.querySelectorAll('#lm-hd-cat .lm-word'));
  const catSlots = [0, 1, 2, 3, 4, 5].map((i) => overlay.querySelector(`#pr-slot-${i}`));

  const tcHeaderEl = overlay.querySelector('#lm-tc-header');
  const stackWordEls = Array.from(overlay.querySelectorAll('#lm-hd-stack .lm-word'));
  const layersWordEls = Array.from(overlay.querySelectorAll('#lm-hd-layers .lm-word'));
  const tcSheetEl = overlay.querySelector('#lm-tc-sheet');
  const tcsMetaEl = overlay.querySelector('#lm-tcs-meta');
  const tcsTitleEl = overlay.querySelector('#lm-tcs-title');
  const tcsBtnEl = overlay.querySelector('#lm-tcs-btn');

  const spongeHudEl = overlay.querySelector('#lm-sponge-hud');
  const medallionEl = overlay.querySelector('#lm-sponge-medallion');
  const recChipEls = RECIPE_CHIPS.map((_, i) => overlay.querySelector(`#lm-rchip-${i}`));
  const cTrackFillEl = overlay.querySelector('#lm-ctrack-fill');
  const cStepEls = [0, 1, 2, 3, 4].map((i) => overlay.querySelector(`#lm-cstep-${i}`));
  const cDotEls = [0, 1, 2, 3, 4].map((i) => overlay.querySelector(`#lm-cdot-${i}`));

  const stepBarEl = overlay.querySelector('#lm-step-bar');
  const sbarNumEl = overlay.querySelector('#lm-sbar-num');
  const sbarMetaEl = overlay.querySelector('#lm-sbar-meta');
  const sbarTitleEl = overlay.querySelector('#lm-sbar-title');
  const waveBars = Array.from(overlay.querySelectorAll('.lm-vr-wbar'));

  const rippleEl = overlay.querySelector('#lm-ripple');

  const finaleEl = overlay.querySelector('#pr-finale');
  const brandLockupEl = overlay.querySelector('#lm-brand-lockup');
  const finWordEls = [
    ...Array.from(overlay.querySelectorAll('#lm-fin-l1 .lm-word')),
    ...Array.from(overlay.querySelectorAll('#lm-fin-l2 .lm-word')),
  ];
  const finSubEl = overlay.querySelector('#lm-fin-sub');

  const playBtnEl = extHud.querySelector('#pr-play');
  const scrubberEl = extHud.querySelector('#pr-scrubber');
  const timeEl = extHud.querySelector('#pr-time');
  const soundBtnEl = extHud.querySelector('#pr-sound-mode');
  const chapterBtns = Array.from(extHud.querySelectorAll('.promo-ch-pill'));

  let isScrubbing = false;

  function cacheLayoutMetrics() {
    cachedW = canvasContainer.clientWidth || 480;
    cachedH = canvasContainer.clientHeight || 853;

    //Temporarily ensure spongeHudEl has unshifted transform to measure exact static medallion center once!
    const prevTf = spongeHudEl.style.transform;
    spongeHudEl.style.transform = 'none';
    const vpRect = canvasContainer.getBoundingClientRect();
    const medRect = medallionEl.getBoundingClientRect();
    if (vpRect.width > 20 && medRect.width > 10) {
      cachedMedXFrac = (medRect.left - vpRect.left + medRect.width * 0.5) / vpRect.width;
      cachedMedYFrac = (medRect.top - vpRect.top + medRect.height * 0.52) / vpRect.height;
    }
    cachedCircleCenters = cDotEls.map((dot, i) => {
      if (dot && vpRect.width > 20) {
        const r = dot.getBoundingClientRect();
        if (r.width > 4) {
          return {
            x: r.left - vpRect.left + r.width * 0.5,
            y: r.top - vpRect.top + r.height * 0.5,
          };
        }
      }
      return { x: cachedW * (0.045 + 0.91 * ((i + 0.5) / 5.0)), y: cachedH * 0.235 };
    });
    spongeHudEl.style.transform = prevTf;
  }

  const isTouchDevice = () => (
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0
  );

  function syncSoundBtnLabel() {
    if (audio.muted) {
      soundBtnEl.textContent = '🔇 Без звука';
    } else if (audio.ctx && audio.ctx.state === 'suspended') {
      soundBtnEl.textContent = '🔈 Вкл. звук';
    } else {
      soundBtnEl.textContent = '🔊 Studio SFX';
    }
  }

  function bumpHudVisibility() {
    if (!active) return;
    extHud.classList.remove('idle-hide');
    if (idleTimer) clearTimeout(idleTimer);
    if (!paused) {
      const dwellMs = isTouchDevice() ? 4200 : 1800;
      idleTimer = setTimeout(() => {
        if (active && !paused && !isScrubbing) extHud.classList.add('idle-hide');
      }, dwellMs);
    }
  }
  window.addEventListener('pointermove', bumpHudVisibility, { passive: true });
  window.addEventListener('pointerdown', (e) => {
    if (!active) return;
    audio.ensureContext();
    if (!paused && !audio.muted) audio.startAmbient(true);
    setTimeout(syncSoundBtnLabel, 60);
    if (!e.target.closest('.promo-external-hud button')) {
      bumpHudVisibility();
    }
  }, { passive: true });

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function syncCinemaViewportSize() {
    if (!active) return;
    document.body.classList.add('promo-9x16');
    document.body.classList.remove('promo-16x9');
    const w = canvasContainer.clientWidth || window.innerWidth;
    const h = canvasContainer.clientHeight || window.innerHeight;
    camera.clearViewOffset();
    camera.aspect = w / Math.max(1, h);
    camera.up.set(0, 1, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    cacheLayoutMetrics();
  }

  // Event bindings
  extHud.querySelector('#pr-exit').addEventListener('click', () => stop());
  overlay.querySelector('#pr-try-3d').addEventListener('click', () => stop());
  overlay.querySelector('#pr-replay-end').addEventListener('click', () => {
    audio.ensureContext();
    paused = false;
    t = 0;
    lastT = -1;
    playBtnEl.textContent = '❚❚';
    audio.seekTo(0);
    audio.startAmbient(!audio.muted);
    bumpHudVisibility();
  });

  soundBtnEl.addEventListener('click', () => {
    if (audio.ctx && audio.ctx.state === 'suspended' && !audio.muted) {
      audio.ensureContext();
      if (!paused) audio.startAmbient(true);
      setTimeout(syncSoundBtnLabel, 60);
      bumpHudVisibility();
      return;
    }
    const muted = audio.toggleMute();
    if (!muted && !paused) audio.startAmbient(true);
    syncSoundBtnLabel();
    bumpHudVisibility();
  });

  playBtnEl.addEventListener('click', () => {
    audio.ensureContext();
    if (t >= DURATION - 0.05) {
      t = 0;
      lastT = -1;
      paused = false;
      audio.seekTo(0);
      audio.startAmbient(!audio.muted);
    } else {
      paused = !paused;
      if (paused) {
        audio.stopOneshots();
        audio.startAmbient(false);
      } else {
        audio.seekTo(t);
        audio.startAmbient(!audio.muted);
      }
    }
    playBtnEl.textContent = paused ? '▶' : '❚❚';
    bumpHudVisibility();
  });

  overlay.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    audio.ensureContext();
    if (!paused && !audio.muted) audio.startAmbient(true);
    bumpHudVisibility();
  });

  chapterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.ensureContext();
      const ch = PROMO_CHAPTERS[Number(btn.dataset.ch)];
      if (ch) {
        t = toPlay(ch.t0) + 0.01;
        lastT = -1;
        if (paused) {
          paused = false;
          playBtnEl.textContent = '❚❚';
          audio.startAmbient(!audio.muted);
        }
        audio.seekTo(t);
        applyDirectorFrame(t);
        bumpHudVisibility();
      }
    });
  });

  scrubberEl.addEventListener('pointerdown', () => {
    isScrubbing = true;
    audio.stopOneshots();
  });
  window.addEventListener('pointerup', () => {
    if (isScrubbing) {
      isScrubbing = false;
      if (!paused) audio.seekTo(t);
    }
  });
  scrubberEl.addEventListener('input', (e) => {
    t = (Number(e.target.value) / 1000) * (DURATION - 0.01);
    applyDirectorFrame(t);
  });

  // ── Preload ALL 3D Rigs, Fonts & Viral Reels Pro Studio SFX ──
  async function ensureAllPreloadedAndCompiled(showLoader, hideLoader) {
    if (preloaded) return;
    showLoader('Предкомпиляция 3D-сцен и студийных звуков Viral Reels Pro…');

    if (document.fonts && document.fonts.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
    }
    await Promise.all([ensureCakeLoaded(false), audio.preloadAll()]);
    const catalog = await buildCatalog6CakesRig(gltfLoader, maxAniso);
    const heroCake = await buildContinuousHeroCakeRig(gltfLoader, maxAniso, upgradePastryScene);
    const ing = await builders.createSpongeIngredientsScene(gltfLoader, maxAniso, spongeLayer);
    const [whip, fold] = await Promise.all([
      builders.createSpongeWhipScene(gltfLoader, maxAniso),
      builders.createSpongeFoldScene(gltfLoader, maxAniso),
    ]);
    const [bake, slice] = await Promise.all([
      builders.createSpongeBakeScene(gltfLoader, maxAniso),
      builders.createSpongeSliceScene(gltfLoader, maxAniso),
    ]);

    ing.matCache = cacheGroupMaterials(ing.root);
    whip.matCache = cacheGroupMaterials(whip.root);
    fold.matCache = cacheGroupMaterials(fold.root);
    bake.matCache = cacheGroupMaterials(bake.root);
    slice.matCache = cacheGroupMaterials(slice.root);
    const cakeRootMatCache = cacheGroupMaterials(cakeRoot);

    preloaded = { catalog, heroCake, ing, whip, fold, bake, slice, cakeRootMatCache };

    while (stepStageRoot.children.length > 0) stepStageRoot.remove(stepStageRoot.children[0]);
    stepStageRoot.add(
      catalog.root,
      heroCake.root,
      heroCake.dockedHolder,
      ing.root,
      whip.root,
      fold.root,
      bake.root,
      slice.root
    );

    const { cake270Group } = getCakeGroups();
    cakeRoot.visible = true;
    if (cake270Group) cake270Group.visible = true;

    ing.setProgress(1.0);
    whip.setPromoProgress(0.35);
    fold.setPromoProgress(0.55);
    bake.setPromoProgress(0.80);
    slice.setPromoProgress(0.50);

    // Staggered 1-rig-per-frame GPU warm-up: prevents mobile WebKit GPU watchdog timeout & VRAM spike!
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const warmRigs = [
      catalog.root,
      heroCake.root,
      heroCake.dockedHolder,
      ing.root,
      whip.root,
      fold.root,
      bake.root,
      slice.root,
      cakeRoot,
    ];
    warmRigs.forEach((r) => { r.visible = false; });
    camera.position.set(0, 0.3, 1.0);
    camera.lookAt(0, 0.06, 0);

    for (let wi = 0; wi < warmRigs.length; wi++) {
      const r = warmRigs[wi];
      r.visible = true;
      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      r.visible = false;
      await nextFrame();
    }

    hideLoader();
  }

  function hideAndResetAll3DGroups() {
    cakeRoot.visible = false;
    cakeRoot.position.set(0, 0, 0);
    cakeRoot.rotation.set(0, 0, 0);
    cakeRoot.scale.set(1, 1, 1);
    if (!preloaded) return;
    setCachedMaterialsAlpha(preloaded.cakeRootMatCache, 1.0);
    [
      [preloaded.catalog.root, null],
      [preloaded.heroCake.root, null],
      [preloaded.heroCake.dockedHolder, preloaded.heroCake.dockedMatCache],
      [preloaded.ing.root, preloaded.ing.matCache],
      [preloaded.whip.root, preloaded.whip.matCache],
      [preloaded.fold.root, preloaded.fold.matCache],
      [preloaded.bake.root, preloaded.bake.matCache],
      [preloaded.slice.root, preloaded.slice.matCache],
    ].forEach(([g, mc]) => {
      g.visible = false;
      g.position.set(0, 0, 0);
      g.rotation.set(0, 0, 0);
      g.scale.set(1, 1, 1);
      if (mc) setCachedMaterialsAlpha(mc, 1.0);
    });
  }

  function resetAllDOMLayers() {
    cabTopbarEl.style.opacity = '0';
    stageMatEl.style.opacity = '0';
    searchBarEl.style.opacity = '0';
    searchBarEl.classList.remove('focused');
    resCards.forEach((c) => { c.style.opacity = '0'; });
    backCards.forEach((bc) => { bc.style.opacity = '0'; });
    catHeaderEl.style.opacity = '0';
    catSlots.forEach((s) => { s.style.opacity = '0'; });
    tcHeaderEl.style.opacity = '0';
    tcSheetEl.style.opacity = '0';
    spongeHudEl.style.opacity = '0';
    stepBarEl.style.opacity = '0';
    rippleEl.style.opacity = '0';
    [catWordEls, stackWordEls, layersWordEls, finWordEls].forEach((arr) => {
      arr.forEach((el) => { el.style.opacity = '0'; });
    });
    finaleEl.style.opacity = '0';
    finaleEl.classList.remove('interactive');
  }

  function applyStudioLighting(warmth = 0.0, catMix = 0.0) {
    scene.background = null;
    keyLight.intensity = lerp(2.12 + 0.20 * warmth, 2.04, catMix);
    fillLight.intensity = lerp(0.68 - 0.14 * warmth, 0.45, catMix);
    rimLight.intensity = lerp(1.18 + 0.28 * warmth, 1.46, catMix);
    hemiLight.intensity = lerp(0.46 - 0.08 * warmth, 0.36, catMix);
    scene.environmentIntensity = lerp(0.74 - 0.05 * warmth, 0.52, catMix);
    renderer.toneMappingExposure = lerp(1.13, 1.06, catMix);
  }

  function solveEditorialCamVectors(pose) {
    const {
      azim = 0.55,
      elev = 0.50,
      spanW = 0.152,
      spanH = 0.165,
      centerX = 0.0,
      centerY = 0.052,
      centerZ = 0.0,
      fov = 26,
      topSafe = 0.24,
      botSafe = 0.15,
      sideSafe = 0.24,
      dolly = 1.0,
    } = pose;

    const halfTanV = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    const halfTanH = halfTanV * Math.max(0.4, camera.aspect);

    const availH = Math.max(0.24, 1.0 - topSafe - botSafe);
    const availW = Math.max(0.24, 1.0 - 2.0 * sideSafe);

    const distH = (spanH / availH) / (2.0 * halfTanV);
    const distW = (spanW / availW) / (2.0 * halfTanH);
    const dist = Math.max(distH, distW) * dolly;

    const visWorldH = 2.0 * dist * halfTanV;
    const opticalShiftY = (topSafe - botSafe) * 0.5 * visWorldH * Math.cos(elev * 0.65);

    const lookX = centerX;
    const lookY = centerY + opticalShiftY;
    const lookZ = centerZ;

    const horizDist = dist * Math.cos(elev);
    return {
      fov,
      px: lookX + Math.sin(azim) * horizDist,
      py: lookY + dist * Math.sin(elev),
      pz: lookZ + Math.cos(azim) * horizDist,
      tx: lookX,
      ty: lookY,
      tz: lookZ,
    };
  }

  function lerpCamVectors(a, b, k) {
    return {
      fov: lerp(a.fov, b.fov, k),
      px: lerp(a.px, b.px, k),
      py: lerp(a.py, b.py, k),
      pz: lerp(a.pz, b.pz, k),
      tx: lerp(a.tx, b.tx, k),
      ty: lerp(a.ty, b.ty, k),
      tz: lerp(a.tz, b.tz, k),
    };
  }

  // ==========================================================================
  // UNBROKEN CONTINUOUS HERMITE CAMERA SPLINE (`keys()` + QUINTIC `go()`!)
  // ==========================================================================
  function applyUnifiedContinuousCamera(time, explodeAmt) {
    const vCat = { fov: 22, px: 0, py: 0, pz: 1.65, tx: 0, ty: 0, tz: 0 };

    const expClamped = clamp01(explodeAmt);
    const vHero = solveEditorialCamVectors({
      azim: keys(time, 8.40, 0.60, 10.80, 0.52, 14.60, 0.44),
      elev: 0.51 - 0.02 * expClamped,
      spanW: 0.152 + expClamped * 0.030,
      spanH: 0.162 + expClamped * 0.115,
      centerY: 0.052 + expClamped * 0.045,
      fov: 26,
      topSafe: 0.21,
      botSafe: 0.16 + expClamped * 0.02,
      sideSafe: 0.245,
      dolly: keys(time, 8.40, 1.04, 10.80, 0.99, 14.60, 0.98),
    });

    const vIng = solveEditorialCamVectors({
      azim: keys(time, 14.60, 0.20, ST.ing[1], 0.10),
      elev: 0.58,
      spanW: 0.96,
      spanH: 0.32,
      centerY: 0.046,
      fov: 27,
      topSafe: 0.325,
      botSafe: 0.155,
      sideSafe: 0.128,
      dolly: keys(time, 14.60, 1.02, 17.25, 0.95, ST.ing[1], 0.80),
    });

    const vWhip = solveEditorialCamVectors({
      azim: keys(time, ST.whip[0], -0.45, ST.whip[1], -0.30),
      elev: 0.45,
      spanW: 0.55,
      spanH: 0.44,
      centerX: -0.042,
      centerY: 0.118,
      centerZ: 0.028,
      fov: 26,
      topSafe: 0.325,
      botSafe: 0.145,
      sideSafe: 0.125,
      dolly: keys(time, ST.whip[0], 1.02, ST.whip[1], 0.96),
    });

    const vFold = solveEditorialCamVectors({
      azim: keys(time, ST.fold[0], -0.35, ST.fold[1], -0.16),
      elev: 0.57,
      spanW: 0.56,
      spanH: 0.34,
      centerX: -0.012,
      centerY: 0.068,
      centerZ: 0.014,
      fov: 26,
      topSafe: 0.325,
      botSafe: 0.150,
      sideSafe: 0.125,
      dolly: keys(time, ST.fold[0], 1.02, ST.fold[1], 0.96),
    });

    const vBake = solveEditorialCamVectors({
      azim: keys(time, ST.bake[0], 0.43, ST.bake[1], 0.29),
      elev: 0.48,
      spanW: 0.51,
      spanH: 0.29,
      centerY: 0.052,
      fov: 26,
      topSafe: 0.325,
      botSafe: 0.150,
      sideSafe: 0.125,
      dolly: keys(time, ST.bake[0], 1.02, ST.bake[1], 0.96),
    });

    const vSlice = solveEditorialCamVectors({
      azim: keys(time, ST.slice[0], -0.38, ST.slice[1], -0.20),
      elev: 0.50,
      spanW: 0.51,
      spanH: 0.26,
      centerY: 0.046,
      centerZ: -0.008,
      fov: 26,
      topSafe: 0.325,
      botSafe: 0.155,
      sideSafe: 0.125,
      dolly: keys(time, ST.slice[0], 1.02, ST.slice[1], 0.96),
    });

    const vFinale = solveEditorialCamVectors({
      azim: keys(time, FIN, 0.46, STORY_END, 0.58),
      elev: 0.50,
      spanW: 0.156,
      spanH: 0.162,
      centerY: 0.054,
      fov: 26,
      topSafe: 0.355,
      botSafe: 0.135,
      sideSafe: 0.255,
      dolly: keys(time, FIN, 1.04, STORY_END, 0.99),
    });

    // Plush 0.56s quintic `go()` camera blends — zero velocity jerks!
    let cam = vCat;
    // Camera re-frames exactly in the empty beat between Out and In (no double exposure)
    cam = lerpCamVectors(cam, vHero,   go(time, 8.40, 8.95));
    cam = lerpCamVectors(cam, vIng,    go(time, 14.42, 15.08));
    cam = lerpCamVectors(cam, vWhip,   go(time, ST.whip[0] - 0.12, ST.whip[0] + 0.34));
    cam = lerpCamVectors(cam, vFold,   go(time, ST.fold[0] - 0.12, ST.fold[0] + 0.34));
    cam = lerpCamVectors(cam, vBake,   go(time, ST.bake[0] - 0.12, ST.bake[0] + 0.34));
    cam = lerpCamVectors(cam, vSlice,  go(time, ST.slice[0] - 0.12, ST.slice[0] + 0.34));
    cam = lerpCamVectors(cam, vFinale, go(time, FIN - 0.12, FIN + 0.50));

    if (Math.abs(camera.fov - cam.fov) > 0.02) {
      camera.fov = cam.fov;
      camera.updateProjectionMatrix();
    }
    camera.up.set(0, 1, 0);
    camera.position.set(cam.px, cam.py, cam.pz);
    controls.target.set(cam.tx, cam.ty, cam.tz);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    camera.updateMatrixWorld();
  }

  // V9 strict Out-Then-In stage relay: stage lives only in [tIn, tEnd).
  // Outgoing fully gone AT tEnd, incoming starts AT tEnd — zero frames of two rigs stacked.
  // V10 Stage relay with directed hand-off modes (reference-driven: the object itself is the transition).
  //   inMode : 'whip' (whips in from camera-right) | 'zoom' (grows out of a convergence point) | 'rise'
  //   outMode: 'whip' (accelerates out to camera-left) | 'hold' (stays, its own animation ends it)
  const relayRight = new THREE.Vector3();
  function applySilkyStageRelay(sceneObj, time, tIn, tEnd, opts = {}) {
    const { root: grp, matCache, shadowY: shY } = sceneObj;
    const inMode = opts.inMode || 'whip';
    const outMode = opts.outMode || 'whip';
    if (time < tIn || time >= tEnd) {
      grp.visible = false;
      setCachedMaterialsAlpha(matCache, 1.0);
      return 0.0;
    }

    const me = camera.matrixWorld.elements;
    relayRight.set(me[0], me[1], me[2]).normalize();

    let alpha = 1.0;
    let sc = 1.0;
    let rotY = 0.0;
    let off = 0.0;
    let dy = 0.0;

    if (inMode === 'whip') {
      const k = 1.0 - land(time, tIn, tIn + 0.36);
      off += 0.50 * k;
      rotY += 0.20 * k;
      alpha *= go(time, tIn, tIn + 0.10);
    } else if (inMode === 'zoom') {
      const sp = Math.min(1.06, springCurve(time, tIn, 165, 15.5));
      sc *= 0.26 + 0.74 * sp;
      rotY += (1.0 - Math.min(1.0, sp)) * -0.55;
      alpha *= go(time, tIn, tIn + 0.12);
    } else {
      const k = 1.0 - land(time, tIn, tIn + 0.45);
      sc *= 0.93 + 0.07 * (1.0 - k);
      dy -= 0.016 * k;
      alpha *= go(time, tIn, tIn + 0.24);
    }

    if (outMode === 'whip') {
      const u = go(time, tEnd - 0.24, tEnd);
      const e = u * u * u;
      off -= 0.56 * e;
      rotY -= 0.22 * e;
      alpha *= 1.0 - go(time, tEnd - 0.08, tEnd);
    } else {
      alpha *= 1.0 - go(time, tEnd - 0.12, tEnd);
    }

    if (alpha <= 0.004) {
      grp.visible = false;
      setCachedMaterialsAlpha(matCache, 1.0);
      return 0.0;
    }

    grp.visible = true;
    setCachedMaterialsAlpha(matCache, alpha);
    grp.position.set(relayRight.x * off, relayRight.y * off + dy, relayRight.z * off);
    grp.rotation.y = rotY;
    grp.scale.setScalar(Math.max(0.001, sc));

    if (alpha > 0.52) {
      shadowFloor.position.y = shY;
    }
    return alpha;
  }

  // Shockwave rings (reference 2: radial pulse on every story hit) + whip light streak (reference 1 motion-blur swipe)
  const SHOCKS = [
    { t: 5.58, x: 0.80, y: 0.37, s: 1.6 },
    { t: 10.84, x: 0.50, y: 0.58, s: 2.6 },
    { t: 14.42, x: 0.50, y: 0.70, s: 2.2 },
    { t: 18.12, x: 0.50, y: 0.60, s: 3.0 },
    { t: FIN + 0.48, x: 0.50, y: 0.64, s: 3.2 },
  ];
  const STREAKS = [ST.fold[0], ST.bake[0], ST.slice[0], FIN];

  function paintShock(el, time, delay) {
    for (let i = 0; i < SHOCKS.length; i++) {
      const ev = SHOCKS[i];
      const dt = time - ev.t - delay;
      if (dt >= 0.0 && dt <= 0.72) {
        const u = dt / 0.72;
        const grow = 1.0 - Math.pow(1.0 - u, 3.0);
        const sc = 0.18 + grow * ev.s;
        el.style.opacity = ((1.0 - u) * (delay > 0 ? 0.32 : 0.55)).toFixed(3);
        el.style.transform = `translate3d(${(cachedW * ev.x - 80).toFixed(1)}px, ${(cachedH * ev.y - 80).toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
        return;
      }
    }
    el.style.opacity = '0';
  }

  function updateShockAndStreak(time) {
    paintShock(shockEl, time, 0.0);
    paintShock(shockEl2, time, 0.11);
    const streakEl = overlay.querySelector('#lm-whip-streak');
    for (let i = 0; i < STREAKS.length; i++) {
      const T = STREAKS[i];
      const dt = time - (T - 0.20);
      if (dt >= 0.0 && dt <= 0.40) {
        const u = dt / 0.40;
        const x = 115 - 245 * (u * u * (3.0 - 2.0 * u));
        streakEl.style.opacity = (Math.sin(u * Math.PI) * 0.85).toFixed(3);
        streakEl.style.transform = `translate3d(${x.toFixed(1)}%, 0, 0) skewX(-14deg)`;
        return;
      }
    }
    streakEl.style.opacity = '0';
  }

  const TACTILE_RIPPLES = [
    { t: 2.12, getPos: (W, H) => ({ x: W * 0.865, y: H * 0.445 + 23 }) },
    { t: 3.74, getPos: (W, H) => ({ x: W * 0.50,  y: H * 0.270 }) },
    { t: 5.56, getPos: (W, H) => ({ x: W * 0.80,  y: H * 0.37 }) },
    { t: 14.36, getPos: (W, H) => ({ x: W * 0.50, y: H * 0.715 }) },
    { t: ST.whip[0] - 0.04, getPos: () => cachedCircleCenters[1] },
    { t: ST.fold[0] - 0.04, getPos: () => cachedCircleCenters[2] },
    { t: ST.bake[0] - 0.04, getPos: () => cachedCircleCenters[3] },
    { t: ST.slice[0] - 0.04, getPos: () => cachedCircleCenters[4] },
  ];

  function updateTactileRipple(time, W, H) {
    for (let i = 0; i < TACTILE_RIPPLES.length; i++) {
      const ev = TACTILE_RIPPLES[i];
      const dt = time - ev.t;
      if (dt >= 0.0 && dt <= 0.44) {
        const u = dt / 0.44;
        const pos = ev.getPos(W, H);
        const sc = 0.45 + (1.0 - Math.pow(1.0 - u, 3.0)) * 1.55;
        const op = (1.0 - u) * 0.78;
        rippleEl.style.opacity = op.toFixed(3);
        rippleEl.style.transform = `translate3d(${(pos.x - 22).toFixed(2)}px, ${(pos.y - 22).toFixed(2)}px, 0) scale(${sc.toFixed(3)})`;
        return;
      }
    }
    rippleEl.style.opacity = '0';
  }

  // ==========================================================================
  // MASTER DETERMINISTIC V8 FRAME EVALUATOR (60–120 FPS LOCKED, ZERO REFLOW!)
  // ==========================================================================
  function applyDirectorFrame(playT) {
    const time = toStory(playT);
    hideAndResetAll3DGroups();
    resetAllDOMLayers();
    updateShockAndStreak(time);

    const W = cachedW;
    const H = cachedH;

    // Living atmospheric parallax
    sageDriftEl.style.transform = `translate3d(${(Math.sin(time * 0.38) * 14.0).toFixed(2)}px, ${(Math.cos(time * 0.30) * 11.0).toFixed(2)}px, 0)`;

    const auraVis = time >= 8.30 ? go(time, 8.30, 8.95) : (time < 2.20 ? 0.45 : 0.0);
    focalAuraEl.style.opacity = (auraVis * 0.85).toFixed(3);
    focalAuraEl.style.transform = `translate3d(-50%, -50%, 0) scale(${(1.0 + Math.sin(time * 1.25) * 0.030).toFixed(4)})`;

    const matAlpha = go(time, 8.45, 8.95) * (1.0 - go(time, FIN - 0.34, FIN));
    if (matAlpha > 0.004) {
      stageMatEl.style.opacity = matAlpha.toFixed(3);
      stageMatEl.style.transform = `scale(${(0.975 + 0.025 * matAlpha).toFixed(4)})`;
    }

    const catLightMix = go(time, 4.00, 4.55) * (1.0 - go(time, 5.62, 5.98));
    const ovenWarmMix = go(time, ST.bake[0], ST.bake[0] + 0.45) * (1.0 - go(time, ST.bake[1] - 0.25, ST.bake[1]));
    applyStudioLighting(ovenWarmMix * 0.62, catLightMix);

    shadowFloor.visible = time >= 8.42;
    if (time >= 8.42 && time < 14.80) shadowFloor.position.y = -0.0022;

    // Studio-spring cake rebound curve (`10.86s+`)
    const cakeExplode = (time >= 10.86 && time < 15.10)
      ? springCurve(time, 10.86, 108, 17.2)
      : 0.0;

    applyUnifiedContinuousCamera(time, cakeExplode);

    // ── Persistent Mobile Personal Cabinet Top Bar (`4.05s -> 24.95s`) ──
    const cabIn = go(time, 4.20, 4.70);
    const cabOut = go(time, FIN - 0.34, FIN);
    const cabAlpha = cabIn * (1.0 - cabOut);
    if (cabAlpha > 0.004) {
      cabTopbarEl.style.opacity = cabAlpha.toFixed(3);
      cabTopbarEl.style.transform = `translate3d(0, ${((1.0 - cabIn) * -12.0 - cabOut * 10.0).toFixed(2)}px, 0)`;
    }

    // ────────────────────────────────────────────────────────────────────────
    // ACT 1 (0.00 .. 4.45s):
    // UNHURRIED SEARCH UNFOLD -> RHYTHMIC TYPING -> CONTINUOUS RIBBON -> Z-PORTAL!
    // ────────────────────────────────────────────────────────────────────────
    if (time < 4.48) {
      const unfold = land(time, 0.02, 0.72);
      const portalDive = go(time, 3.74, 4.42);
      // Continuous Fritsch-Carlson Hermite Y trajectory (NEVER hits velocity = 0!)
      const sbYFrac = keys(time,
        0.00, 0.478,
        0.75, 0.456,
        2.10, 0.444,
        2.95, 0.094,
        3.74, 0.078,
        4.42, -0.045
      );
      const sbY = H * sbYFrac;
      const sbAlpha = go(time, 0.02, 0.34) * (1.0 - go(time, 3.78, 4.08));
      const wipeRightPct = ((1.0 - unfold) * 100.0).toFixed(2);
      const sbScX = lerp(0.86, 1.0, unfold) * (1.0 + portalDive * 0.14);
      const sbScY = lerp(0.94, 1.0, unfold) * (1.0 + portalDive * 0.14);

      searchBarEl.style.opacity = clamp01(sbAlpha).toFixed(3);
      searchBarEl.style.clipPath = unfold < 0.998 ? `inset(-8px ${wipeRightPct}% -16px -8px round 16px)` : 'none';
      searchBarEl.style.transform = `translate3d(0, ${sbY.toFixed(2)}px, 0) scale(${sbScX.toFixed(4)}, ${sbScY.toFixed(4)})`;
      searchBarEl.classList.toggle('focused', time >= 0.48 && time < 2.35);

      const goPulse = pulse(time, 2.16, 0.11);
      searchGoEl.style.transform = `scale(${(1.0 - 0.12 * goPulse).toFixed(4)})`;

      const query = 'торт библиотека кондитера';
      let typedLen = 0;
      if (time >= 0.60) {
        typedLen = Math.min(query.length, Math.floor(clamp01((time - 0.60) / 1.52) * query.length) + 1);
      }
      searchTypedEl.textContent = query.slice(0, typedLen);
      searchPhEl.style.display = (typedLen > 0 || time >= 0.54) ? 'none' : 'inline';
      searchCaretEl.style.opacity = (time >= 0.52 && time < 2.18) ? '1' : '0';

      // Connected upward scroll ribbon (`2.16s+`) + Z-Portal Zoom-Through (`3.74s+`)
      if (time >= 2.16) {
        const pushFollow = Math.max(0.0, sbY - H * 0.094);
        const continuousScrollDrift = keys(time, 2.16, 26.0, 2.95, 2.0, 3.74, -6.0, 4.42, -18.0);
        const focusAmt = go(time, 2.92, 3.48);
        const pressCush = pulse(time, 3.78, 0.10);

        resCards.forEach((card, idx) => {
          const cardIn = land(time, 2.18 + idx * 0.10, 2.76 + idx * 0.10);
          if (cardIn <= 0.002) return;
          const isHero = idx === 0;
          const fadeOut = isHero
            ? (1.0 - go(time, 3.90, 4.20))
            : (1.0 - go(time, 3.72, 4.02));

          // Reel_07 Z-Portal Dive: Hero card expands smoothly forward as we enter the app!
          const zPortalSc = isHero
            ? (1.0 + focusAmt * 0.025 - pressCush * 0.045 + portalDive * 0.58)
            : (1.0 - portalDive * 0.08);
          const yOff = pushFollow + continuousScrollDrift + (1.0 - cardIn) * 42.0 + (!isHero ? portalDive * 36.0 : 0.0);
          const sc = (0.93 + 0.07 * cardIn) * zPortalSc;

          card.style.opacity = clamp01(go(time, 2.18 + idx * 0.10, 2.52 + idx * 0.10) * fadeOut).toFixed(3);
          card.style.transform = `translate3d(0, ${yOff.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
          if (isHero) {
            card.style.boxShadow = focusAmt > 0.04
              ? `0 22px 44px -12px rgba(60, 32, 38, ${(0.11 + 0.15 * focusAmt).toFixed(2)}), 0 0 0 1.8px rgba(122, 46, 46, ${(0.38 * focusAmt).toFixed(2)})`
              : '';
          }
        });
      }
    }

    // ────────────────────────────────────────────────────────────────────────
    // ACT 2 (4.02 .. 6.00 story): CABINET -> FAST 01->03 FOCUS -> PRESS -> CAKE SHOOTS UP OUT OF ITS CARD
    // (match-on-action: it leaves through the top edge, its layers fall back in from the top in Act 3)
    // ────────────────────────────────────────────────────────────────────────
    if (time >= 4.02 && time < 6.02) {
      const cat = preloaded.catalog;
      cat.root.visible = true;

      const catIn = go(time, 4.20, 4.72);
      const catOut = go(time, 5.60, 5.95);
      const catHeadAlpha = catIn * (1.0 - catOut);
      catHeaderEl.style.opacity = catHeadAlpha.toFixed(3);
      catHeaderEl.style.transform = `translate3d(0, ${((1.0 - catIn) * 12.0 - catOut * 16.0).toFixed(2)}px, 0)`;
      animateWordTokensGPU(catWordEls, time, 4.10, 5.58, 0.07);

      const CAT_FOV = 22;
      const CAT_DIST = 1.65;
      const halfTanV = Math.tan(THREE.MathUtils.degToRad(CAT_FOV * 0.5));
      const halfTanH = halfTanV * camera.aspect;

      const colCenters = [0.055 + 0.89 * 0.162, 0.50, 0.945 - 0.89 * 0.162];
      const rowTops = [0.232, 0.232 + 0.284];
      const cardHFrac = 0.268;

      const worldZoom = keys(time, 4.02, 0.90, 4.85, 1.00, 5.55, 1.025, 6.00, 1.10);
      // Fast decisive focus: 01 -> 02 -> 03 in ~0.75s, then lock on the target
      const catWavePos = keys(time,
        4.78, -0.60,
        5.06,  0.70,
        5.34,  1.70,
        5.52,  2.00
      );
      const pressT = pulse(time, 5.56, 0.09);
      const shootE = Math.pow(go(time, 5.60, 5.98), 2.2);

      cat.items.forEach((item, idx) => {
        const pIn = land(time, 4.22 + idx * 0.06, 4.82 + idx * 0.06);
        if (pIn <= 0.002) {
          item.holder.visible = false;
          return;
        }

        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const isTarget = idx === CAT_TARGET;

        const wave = time >= 4.75 ? pulse(catWavePos, idx, 0.55) : 0.0;
        const pressAmt = isTarget ? pressT : 0.0;
        const alphaIn = go(time, 4.22 + idx * 0.06, 4.56 + idx * 0.06);
        const alpha = isTarget ? alphaIn * (1.0 - go(time, 5.88, 5.99)) : alphaIn * (1.0 - catOut);

        // Non-target cards are pushed radially away from the chosen card
        const dCol = col - (CAT_TARGET % 3);
        const dRow = row - Math.floor(CAT_TARGET / 3);
        const dLen = Math.max(0.001, Math.hypot(dCol, dRow));
        const scatter = isTarget ? 0.0 : catOut * catOut * 150.0;

        const radX = (col - 1) * ((worldZoom - 1.0) * 85.0 - 18.0 * (1.0 - pIn)) + (dCol / dLen) * scatter;
        const radY = (row - 0.5) * ((worldZoom - 1.0) * 95.0 - 18.0 * (1.0 - pIn)) - wave * 6.0 + pressAmt * 2.5
          + (dRow / dLen) * scatter - (isTarget ? shootE * H * 0.42 : 0.0);
        const cardRot = item.meta.tilt * (1.0 - pIn) + (isTarget ? 0.0 : (dCol >= 0 ? 1 : -1) * catOut * 9.0);
        const cardSc = (0.86 + 0.14 * pIn) * worldZoom * (1.0 + wave * 0.05 - pressAmt * 0.07)
          * (isTarget ? 1.0 + 0.10 * shootE : 1.0 - 0.18 * catOut);

        const bCard = backCards[idx];
        const fSlot = catSlots[idx];
        const tfStr = `translate3d(${radX.toFixed(2)}px, ${radY.toFixed(2)}px, 0) scale(${cardSc.toFixed(4)}) rotate(${cardRot.toFixed(2)}deg)`;
        const cardAlpha = isTarget ? alphaIn * (1.0 - catOut) : alpha;

        bCard.style.opacity = cardAlpha.toFixed(3);
        bCard.style.transform = tfStr;
        bCard.style.boxShadow = wave > 0.06
          ? `0 20px 38px -10px rgba(60, 32, 38, ${(0.11 + 0.16 * wave).toFixed(2)}), 0 0 0 1.8px rgba(122, 46, 46, ${(0.45 * wave).toFixed(2)})`
          : '';

        fSlot.style.opacity = cardAlpha.toFixed(3);
        fSlot.style.transform = tfStr;

        const screenXFrac = colCenters[col] + (radX / W);
        const screenYFrac = rowTops[row] + cardHFrac * 0.36 + (radY / H);
        const ndcX = screenXFrac * 2.0 - 1.0;
        const ndcY = 1.0 - screenYFrac * 2.0;

        const worldX = ndcX * CAT_DIST * halfTanH;
        const worldY = ndcY * CAT_DIST * halfTanV;
        const cardWorldW = (0.89 / 3.0) * 2.0 * CAT_DIST * halfTanH;
        const baseScale = (cardWorldW * 0.76) / 0.172;
        const cakeScale = baseScale
          * Math.max(0.01, 0.74 + 0.26 * pIn)
          * worldZoom
          * (1.0 + 0.12 * wave - 0.07 * pressAmt)
          * (isTarget ? 1.0 + 0.55 * shootE : 1.0);

        if (alpha <= 0.008) {
          item.holder.visible = false;
          setCachedMaterialsAlpha(item.matCache, 1.0);
        } else {
          item.holder.visible = true;
          setCachedMaterialsAlpha(item.matCache, alpha);
          item.holder.position.set(worldX, worldY - 0.030 * cakeScale, 0);
          item.holder.scale.setScalar(cakeScale);
          item.model.rotation.set(0, time * 0.92 + idx * 0.95 + wave * 0.32 + (isTarget ? shootE * 5.0 : 0.0), 0);
        }
      });
    }

    // ────────────────────────────────────────────────────────────────────────
    // ACT 3 (8.36 .. 15.10s):
    // SILKY 2.2s MULTI-TIER WATERFALL -> CUSHION -> STUDIO-SPRING REBOUND -> WAVE 7..1!
    // ────────────────────────────────────────────────────────────────────────
    const heroCake = preloaded.heroCake;
    if (time >= 8.36 && time < 15.12) {
      heroCake.root.visible = true;

      const tcIn = go(time, 8.46, 8.96);
      const tcOut = go(time, 14.30, 14.62);
      const tcAlpha = tcIn * (1.0 - tcOut);
      tcHeaderEl.style.opacity = tcAlpha.toFixed(3);
      tcHeaderEl.style.transform = `translate3d(0, ${((1.0 - tcIn) * 12.0 - tcOut * 10.0).toFixed(2)}px, 0)`;

      animateWordTokensGPU(stackWordEls, time, 8.44, 10.74, 0.08);
      animateWordTokensGPU(layersWordEls, time, 11.18, 14.20, 0.08);

      tcSheetEl.style.opacity = tcAlpha.toFixed(3);
      tcSheetEl.style.transform = `translate3d(0, ${((1.0 - tcIn) * 16.0 + tcOut * 14.0).toFixed(2)}px, 0)`;

      // Velvety 0.64s `land()` descent per tier with 0.22s stagger (3 tiers floating simultaneously!)
      const tierProgs = [0, 1, 2, 3, 4, 5, 6].map((i) => land(time, 8.56 + i * 0.22, 9.20 + i * 0.22));
      // Continuous downward Hermite wave across separated layers (`11.40 .. 14.36s`)
      const layerWavePos = keys(time,
        11.38, 6.45,
        11.92, 5.10,
        12.46, 3.80,
        13.00, 2.50,
        13.54, 1.25,
        14.04, 0.32,
        14.38, 0.00
      );
      const spongePressAmt = pulse(time, 14.42, 0.11);

      if (time < 11.20) {
        const landedCount = Math.max(1, tierProgs.filter((v) => v > 0.45).length);
        tcsMetaEl.textContent = `Послойная сборка · ярус ${landedCount} из 7`;
        tcsTitleEl.textContent = 'Малиновый Рафаэлло';
        tcsBtnEl.textContent = landedCount < 7 ? `${landedCount} / 7` : 'Разбор слоёв ↑';
        tcsBtnEl.classList.toggle('active', landedCount === 7);
        tcsBtnEl.style.transform = 'scale(1)';
      } else {
        const nearestIdx = Math.max(0, Math.min(6, Math.round(layerWavePos)));
        const trMeta = heroCake.tiers[nearestIdx];
        tcsMetaEl.textContent = trMeta.meta;
        tcsTitleEl.textContent = trMeta.label;
        const isSpongeTarget = nearestIdx === 0;
        tcsBtnEl.textContent = isSpongeTarget ? 'Открыть рецепт →' : 'Выбрать слой';
        tcsBtnEl.classList.toggle('active', isSpongeTarget);
        tcsBtnEl.style.transform = `scale(${(1.0 - spongePressAmt * 0.075).toFixed(4)})`;
      }

      // Plush elastic cushion (`10.52 .. 11.38s`) transitioning directly into `cakeExplode` rebound!
      const cakeSquash = keys(time, 10.50, 0.0, 10.84, 1.0, 11.38, 0.0);
      const upperOut = go(time, 14.46, 14.96);
      const upperAlpha = 1.0 - upperOut;
      const boardIn = land(time, 8.46, 8.98);

      heroCake.boardGrp.visible = upperAlpha > 0.005;
      setCachedMaterialsAlpha(heroCake.boardMatCache, boardIn * upperAlpha);
      heroCake.boardGrp.position.y = -0.020 * (1.0 - boardIn);
      heroCake.boardGrp.scale.setScalar(Math.max(0.001, 0.85 + 0.15 * boardIn));

      const rotY = keys(time, 8.40, -0.24, 11.20, 0.02, 14.80, 0.24);
      const sqY = 1.0 - 0.078 * cakeSquash;
      const sqXZ = 1.0 + 0.038 * cakeSquash;
      heroCake.root.rotation.y = rotY;
      heroCake.root.scale.set(sqXZ, sqY, sqXZ);

      const DROP_H = 0.078;
      heroCake.tiers.forEach((tr, i) => {
        const pDrop = tierProgs[i];
        // At t >= 14.46s, Tier 0 hands off seamlessly to `dockedHolder`!
        if (pDrop <= 0.002 || (i === 0 && time >= 14.46) || (i > 0 && upperAlpha <= 0.005)) {
          tr.holder.visible = false;
          setCachedMaterialsAlpha(tr.tierMatCache, 1.0);
          return;
        }
        tr.holder.visible = true;
        const tierInAlpha = go(time, 8.56 + i * 0.22, 8.86 + i * 0.22);
        setCachedMaterialsAlpha(tr.tierMatCache, tierInAlpha * (i > 0 ? upperAlpha : 1.0));

        const wave = time >= 11.35 ? pulse(layerWavePos, i, 0.58) : 0.0;
        const press = i === 0 ? spongePressAmt : 0.0;

        const pullDist = (i === 0 ? 0.017 : 0.0115) * wave;
        const rotAz = -rotY + 0.52;
        const pullX = Math.sin(rotAz) * pullDist;
        const pullZ = Math.cos(rotAz) * pullDist;

        const glide = 1.0 - pDrop;
        const breath = cakeExplode > 0.25 ? Math.sin(time * 2.4 + i * 0.7) * 0.0008 * cakeExplode : 0.0;
        const liftOut = i > 0 ? upperOut * (0.016 + i * 0.005) : 0.0;
        const yPos = Math.max(0, tr.baseRestY + DROP_H * glide + tr.explodeY * cakeExplode + breath + liftOut);

        tr.holder.position.set(pullX, yPos, pullZ);
        tr.holder.rotation.set(0, 0.16 * glide, 0);
        const scPop = (0.90 + 0.10 * pDrop) * (1.0 + wave * 0.028 - press * 0.05);
        tr.holder.scale.set(scPop, scPop * (1.0 - press * 0.035), scPop);

        tr.meshes.forEach((m) => {
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mt) => {
            if (mt.emissive) {
              mt.emissive.setHex(wave > 0.02 ? 0x4c2208 : 0x000000);
              mt.emissiveIntensity = wave * 0.44;
            }
          });
        });
      });
    }

    // ────────────────────────────────────────────────────────────────────────
    // ACT 4 (14.46 .. 25.05s):
    // 3D SPONGE FLIES TO TOP-CENTER RECIPE CARD + 5 CIRCLES + LIVE WAVEFORM + 3D STAGES!
    // ────────────────────────────────────────────────────────────────────────
    if (time >= 14.46 && time < FIN) {
      const hudIn = go(time, 14.64, 15.16);
      const hudOut = go(time, FIN - 0.34, FIN);
      const hudAlpha = hudIn * (1.0 - hudOut);
      if (hudAlpha > 0.004) {
        spongeHudEl.style.opacity = hudAlpha.toFixed(3);
        spongeHudEl.style.transform = `translate3d(0, ${((1.0 - hudIn) * -14.0 - hudOut * 12.0).toFixed(2)}px, 0)`;

        stepBarEl.style.opacity = hudAlpha.toFixed(3);
        stepBarEl.style.transform = `translate3d(0, ${((1.0 - hudIn) * 14.0 + hudOut * 12.0).toFixed(2)}px, 0)`;
      }

      // 1. Live 3D Coconut Sponge Shared-Element Levitation (`0.80s` plush `go()` glide!)
      const dockAlpha = 1.0 - hudOut;
      if (dockAlpha > 0.005) {
        heroCake.dockedHolder.visible = true;
        setCachedMaterialsAlpha(heroCake.dockedMatCache, dockAlpha);

        const ndcX = cachedMedXFrac * 2.0 - 1.0;
        const ndcY = 1.0 - cachedMedYFrac * 2.0;
        const D_MED = 0.72;
        const halfH = D_MED * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
        const halfW = halfH * camera.aspect;

        const me = camera.matrixWorld.elements;
        camRight.set(me[0], me[1], me[2]).normalize();
        camUp.set(me[4], me[5], me[6]).normalize();
        camBack.set(me[8], me[9], me[10]).normalize();

        dockTargetPos
          .copy(camera.position)
          .addScaledVector(camBack, -D_MED)
          .addScaledVector(camRight, ndcX * halfW)
          .addScaledVector(camUp, ndcY * halfH);

        const uDock = go(time, 14.46, 15.26);
        startSpongePos.set(0.010, 0.0, 0.013);
        heroCake.dockedHolder.position.lerpVectors(startSpongePos, dockTargetPos, uDock);
        heroCake.dockedHolder.position.addScaledVector(camBack, -Math.sin(uDock * Math.PI) * 0.055);

        const targetMedScale = ((52.0 / Math.max(240, W)) * (2.0 * halfW)) / 0.154;
        const curSc = lerp(1.0, targetMedScale, uDock) * (1.0 - hudOut * 0.15);
        heroCake.dockedHolder.scale.setScalar(Math.max(0.001, curSc));

        tmpEuler.set(0, 0.23, 0);
        tmpQuatA.setFromEuler(tmpEuler);
        tiltQuat.setFromAxisAngle(xAxis, 0.46);
        tmpQuatB.copy(camera.quaternion).multiply(tiltQuat);
        heroCake.dockedHolder.quaternion.slerpQuaternions(tmpQuatA, tmpQuatB, uDock);
        heroCake.dockedSpin.rotation.y = (time - 14.46) * 0.78;
      }

      // 2. 5 Circular Process Nodes + Monotonic Hermite Progress Line
      const activeStepIdx = time >= ST.slice[0] - 0.04 ? 4
        : (time >= ST.bake[0] - 0.04 ? 3
          : (time >= ST.fold[0] - 0.04 ? 2
            : (time >= ST.whip[0] - 0.04 ? 1 : 0)));

      const circleProgress = keys(time,
        14.80, 0.0,
        ST.whip[0] - 0.10, 0.0, ST.whip[0] + 0.30, 1.0,
        ST.fold[0] - 0.10, 1.0, ST.fold[0] + 0.30, 2.0,
        ST.bake[0] - 0.10, 2.0, ST.bake[0] + 0.30, 3.0,
        ST.slice[0] - 0.10, 3.0, ST.slice[0] + 0.30, 4.0
      );
      cTrackFillEl.style.transform = `scaleX(${clamp01(circleProgress / 4.0).toFixed(4)})`;

      const stepTriggerTimes = [14.85, ST.whip[0] - 0.04, ST.fold[0] - 0.04, ST.bake[0] - 0.04, ST.slice[0] - 0.04];
      cStepEls.forEach((stepEl, idx) => {
        stepEl.classList.toggle('done', idx < activeStepIdx);
        stepEl.classList.toggle('active', idx === activeStepIdx);
        const cPulse = pulse(time, stepTriggerTimes[idx] + 0.04, 0.09);
        cDotEls[idx].style.transform = cPulse > 0.005 ? `scale(${(1.0 - 0.13 * cPulse).toFixed(4)})` : 'scale(1)';
      });

      // 3. Ingredient cascade: each recipe chip lights up exactly when its bowl lands (no item-by-item tour)
      const ingLandT = (i) => 15.06 + i * 0.055;
      RECIPE_CHIPS.forEach((rc, chipI) => {
        const chipEl = recChipEls[chipI];
        const tl = ingLandT(rc.bowlIdx) + 0.12;
        const isFlash = activeStepIdx === 0 && time >= tl && time < tl + 0.26;
        const isChecked = activeStepIdx > 0 || time >= tl + 0.26;
        chipEl.classList.toggle('active', isFlash);
        chipEl.classList.toggle('checked', !isFlash && isChecked);
      });

      // 4. Bottom Live Step Strip + `Reel_04` Live 14-Bar Motion Waveform!
      const stMeta = CIRCLE_STEPS[activeStepIdx];
      sbarNumEl.textContent = `${stMeta.num} / 05`;
      if (activeStepIdx === 0) {
        sbarMetaEl.textContent = 'Мизансцена · всё по граммовкам';
        sbarTitleEl.textContent = '8 ингредиентов — 417 г';
      } else {
        sbarMetaEl.textContent = stMeta.meta;
        sbarTitleEl.textContent = stMeta.desc;
      }

      for (let wi = 0; wi < waveBars.length; wi++) {
        const amp = 0.24 + 0.76 * Math.abs(Math.sin(time * 5.2 + wi * 0.58) * Math.cos(time * 2.7 - wi * 0.31));
        waveBars[wi].style.transform = `scaleY(${amp.toFixed(3)})`;
      }

      // ── STAGE 01: SPRING CASCADE -> ONE RADIAL RIPPLE -> ALL 8 CONVERGE INTO ONE POINT ("all in one bowl") ──
      const vis1 = applySilkyStageRelay(preloaded.ing, time, ST.ing[0], ST.ing[1], { inMode: 'rise', outMode: 'hold' });
      if (vis1 > 0) {
        const ing = preloaded.ing;
        ing.root.rotation.y += -0.25 + (time - ST.ing[0]) * 0.05;
        const gridCoords = [
          [-0.330, -0.116], [-0.110, -0.116], [0.110, -0.116], [0.330, -0.116],
          [-0.330,  0.116], [-0.110,  0.116], [0.110,  0.116], [0.330,  0.116],
        ];
        const platMesh = ing.root.children[0];
        const itemHolders = ing.root.children.slice(1);
        const sinkK = go(time, 17.52, 18.06);
        platMesh.visible = true;
        platMesh.position.y = -0.07 * sinkK * sinkK;
        platMesh.scale.setScalar(1.0 - 0.18 * sinkK);

        itemHolders.forEach((holder, idx) => {
          const tl = ingLandT(idx);
          if (time < tl) {
            holder.visible = false;
            return;
          }
          const [gx, gz] = gridCoords[idx];
          // a) bouncy drop-in from above
          const sp = springCurve(time, tl, 175, 12.5);
          let y = Math.max(-0.003, (1.0 - sp) * 0.10);
          let s = 0.55 + 0.45 * Math.min(1.0, sp);
          // b) single radial ripple from the board centre outward
          const d = Math.min(1.0, Math.hypot(gx / 0.33, gz / 0.116) / Math.SQRT2);
          const rip = pulse(time, 15.95 + d * 0.40, 0.12);
          y += rip * 0.024;
          s *= 1.0 + 0.12 * rip;
          // c) convergence into one point, outer bowls first
          const tc0 = 17.12 + (1.0 - d) * 0.20 + idx * 0.016;
          const cu = go(time, tc0, tc0 + 0.66);
          if (cu >= 0.995) {
            holder.visible = false;
            return;
          }
          const ce = Math.pow(cu, 2.3);
          holder.visible = true;
          holder.position.set(gx * (1.0 - ce), y * (1.0 - ce) + 0.11 * ce + Math.sin(cu * Math.PI) * 0.07, gz * (1.0 - ce));
          holder.scale.setScalar(Math.max(0.001, s * (1.0 - 0.90 * ce)));
          holder.rotation.y = ce * 4.5;
        });
      }

      // ── STAGE 02 (17.64 .. 19.86s): PLANETARY STAND MIXER + 38° SUGAR STREAM ──
      const vis2 = applySilkyStageRelay(preloaded.whip, time, ST.whip[0], ST.whip[1], { inMode: 'zoom', outMode: 'whip' });
      if (vis2 > 0) {
        preloaded.whip.setPromoProgress(clamp01((time - ST.whip[0]) / (ST.whip[1] - ST.whip[0])));
      }

      // ── STAGE 03 (19.40 .. 21.60s): CREAMY-WHITE MILK POUR -> 36° SPATULA J-FOLDS ──
      const vis3 = applySilkyStageRelay(preloaded.fold, time, ST.fold[0], ST.fold[1], { inMode: 'whip', outMode: 'whip' });
      if (vis3 > 0) {
        preloaded.fold.setPromoProgress(clamp01((time - ST.fold[0]) / (ST.fold[1] - ST.fold[0])));
      }

      // ── STAGE 04 (21.14 .. 23.24s): 170 °C OVEN DOME RISE & BAMBOO SKEWER ──
      const vis4 = applySilkyStageRelay(preloaded.bake, time, ST.bake[0], ST.bake[1]);
      if (vis4 > 0) {
        preloaded.bake.setPromoProgress(clamp01((time - ST.bake[0]) / (ST.bake[1] - ST.bake[0])));
      }

      // ── STAGE 05 (22.80 .. 25.04s): SATIN-STEEL SAW SLICE & 4-DISC FAN ──
      const vis5 = applySilkyStageRelay(preloaded.slice, time, ST.slice[0], ST.slice[1], { inMode: 'whip', outMode: 'whip' });
      if (vis5 > 0) {
        preloaded.slice.setPromoProgress(clamp01((time - ST.slice[0]) / (ST.slice[1] - ST.slice[0])));
      }
    }

    // ────────────────────────────────────────────────────────────────────────
    // ACT 5 (24.56 .. 28.00s): MAGNETIC 270° CONVERGENCE + BRANDED FINALE
    // ────────────────────────────────────────────────────────────────────────
    if (time >= FIN) {
      shadowFloor.visible = true;
      shadowFloor.position.y = -0.0022;

      const alphaIn = go(time, FIN, FIN + 0.52);
      const spEnter = springCurve(time, FIN, 105, 17.5);
      const joinSp = springCurve(time, FIN + 0.08, 102, 18.0);
      const cush = pulse(time, FIN + 0.48, 0.16) * 0.45;

      cakeRoot.visible = true;
      setCachedMaterialsAlpha(preloaded.cakeRootMatCache, alphaIn);
      cakeRoot.position.set((1.0 - spEnter) * 0.08, -(1.0 - spEnter) * 0.018, 0);
      cakeRoot.rotation.y = keys(time, FIN, -0.30, STORY_END, 0.22);
      const baseSc = 0.88 + 0.12 * spEnter;
      cakeRoot.scale.set(
        baseSc * (1.0 + cush * 0.022),
        baseSc * (1.0 - cush * 0.034),
        baseSc * (1.0 + cush * 0.022)
      );

      const { cake360Group, cake270Group } = getCakeGroups();
      if (cake360Group) cake360Group.visible = false;
      if (cake270Group) {
        cake270Group.visible = true;
        const exp = Math.max(0.0, 0.22 * (1.0 - joinSp));
        cake270Group.traverse((c) => {
          if (!c.isMesh) return;
          if (c.userData.stepNum === 20) { c.visible = false; return; }
          c.visible = true;
          c.position.y = (c.userData.baseY || 0) + (c.userData.explodeLift || 0) * exp;
        });
      }

      finaleEl.style.opacity = '1';

      const brIn = go(time, FIN + 0.16, FIN + 0.56);
      const brSp = springCurve(time, FIN + 0.16, 120, 18.5);
      brandLockupEl.style.opacity = brIn.toFixed(3);
      brandLockupEl.style.transform = `translate3d(0, ${((1.0 - brSp) * 11.0).toFixed(2)}px, 0) scale(${(0.93 + 0.07 * brSp).toFixed(4)})`;

      animateWordTokensGPU(finWordEls, time, FIN + 0.32, 999, 0.09);

      const subIn = go(time, FIN + 0.86, FIN + 1.30);
      const subSp = springCurve(time, FIN + 0.86, 115, 19.0);
      finSubEl.style.opacity = subIn.toFixed(3);
      finSubEl.style.transform = `translate3d(0, ${((1.0 - subSp) * 9.0).toFixed(2)}px, 0)`;

      if (time >= STORY_END - 0.10) {
        finaleEl.classList.add('interactive');
      }
    }

    updateTactileRipple(time, W, H);

    if (!isScrubbing) {
      scrubberEl.value = String(Math.round((playT / DURATION) * 1000));
    }
    timeEl.textContent = `${formatMMSS(playT)} / ${formatMMSS(DURATION)}`;
    chapterBtns.forEach((btn, idx) => {
      const ch = PROMO_CHAPTERS[idx];
      btn.classList.toggle('active', Boolean(ch && time >= ch.t0 && time < ch.t1));
    });
  }

  // ==========================================================================
  // PUBLIC DIRECTOR LIFECYCLE API (`start`, `stop`, `update`, `isActive`)
  // ==========================================================================
  async function start(showLoader, hideLoader) {
    if (active) return;
    await ensureAllPreloadedAndCompiled(showLoader, hideLoader);

    active = true;
    paused = false;
    t = 0;
    lastT = -1;

    savedDpr = renderer.getPixelRatio();
    const isCoarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarse ? 1.15 : 1.55));
    savedBg = scene.background;
    controls.enabled = false;

    document.body.classList.add('promo-mode', 'promo-9x16');
    backdrop.classList.remove('hidden');
    overlay.classList.remove('hidden');
    extHud.classList.remove('hidden');
    playBtnEl.textContent = '❚❚';

    const hashMatch = (window.location.hash || '').match(/inspect=([0-9.]+)/);
    if (hashMatch) {
      t = Math.max(0, Math.min(DURATION, parseFloat(hashMatch[1]) || 0));
      paused = true;
      playBtnEl.textContent = '▶';
    }

    syncCinemaViewportSize();
    audio.ensureContext();
    audio.seekTo(t);
    if (!paused && !audio.muted) audio.startAmbient(true);
    setTimeout(syncSoundBtnLabel, 80);

    applyDirectorFrame(t);
    bumpHudVisibility();
  }

  function stop() {
    if (!active) return;
    active = false;
    paused = true;
    audio.shutdown();
    if (idleTimer) clearTimeout(idleTimer);

    hideAndResetAll3DGroups();
    resetAllDOMLayers();

    backdrop.classList.add('hidden');
    overlay.classList.add('hidden');
    extHud.classList.add('hidden');
    document.body.classList.remove('promo-mode', 'promo-9x16', 'promo-16x9');

    renderer.setPixelRatio(savedDpr);
    scene.background = savedBg;
    controls.enabled = true;

    const w = canvasContainer.clientWidth || window.innerWidth;
    const h = canvasContainer.clientHeight || window.innerHeight;
    camera.clearViewOffset();
    camera.fov = w <= 920 ? 48 : 31;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);

    if (typeof ctx.onExitToInteractive === 'function') {
      ctx.onExitToInteractive();
    }
  }

  function update(dt) {
    if (!active) return false;

    const hashMatch = (window.location.hash || '').match(/inspect=([0-9.]+)/);
    if (hashMatch) {
      const targetT = Math.max(0, Math.min(DURATION, parseFloat(hashMatch[1]) || 0));
      paused = true;
      playBtnEl.textContent = '▶';
      if (Math.abs(t - targetT) > 0.0005 || lastT < 0) {
        t = targetT;
        lastT = t;
        syncCinemaViewportSize();
        applyDirectorFrame(t);
      }
      return true;
    }

    if (!paused && !isScrubbing) {
      t += Math.min(dt, 0.05);
      if (t >= DURATION) {
        t = DURATION;
        paused = true;
        playBtnEl.textContent = '▶';
        audio.stopOneshots();
        audio.startAmbient(false);
        extHud.classList.remove('idle-hide');
      }
    }

    if (Math.abs(t - lastT) > 0.0001 || !paused) {
      lastT = t;
      applyDirectorFrame(t);
      audio.syncFrame(t, !paused && !isScrubbing);
    }
    return true;
  }

  const onPromoViewportResize = () => {
    if (active) {
      syncCinemaViewportSize();
      applyDirectorFrame(t);
    }
  };
  window.addEventListener('resize', onPromoViewportResize);
  window.addEventListener('orientationchange', () => setTimeout(onPromoViewportResize, 120));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onPromoViewportResize);
  }

  window.addEventListener('hashchange', () => {
    if (!active) return;
    const m = (window.location.hash || '').match(/inspect=([0-9.]+)/);
    if (m) {
      t = Math.max(0, Math.min(DURATION, parseFloat(m[1]) || 0));
      paused = true;
      playBtnEl.textContent = '▶';
      syncCinemaViewportSize();
      applyDirectorFrame(t);
    }
  });

  return {
    start,
    stop,
    update,
    isActive: () => active,
    setFormat: () => {
      if (active) {
        syncCinemaViewportSize();
        applyDirectorFrame(t);
      }
    },
  };
}
