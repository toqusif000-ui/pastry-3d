import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { DRACOLoader } from './vendor/DRACOLoader.js';
import { CAKE_META, LAYERS, ASSEMBLY_STEPS } from './techcard-data.js?v=26';
import {
  globalSunDirView,
  upgradePastryScene,
  createSpongeIngredientsScene,
  createSpongeWhipScene,
  createSpongeFoldScene,
  createSpongeBakeScene,
  createSpongeSliceScene,
} from './process-scenes.js?v=28';
import { createKeynotePromoDirector } from './promo-reel.js?v=28';

// ── Clean Monoline Atelier SVG Icons (Zero Cartoon Emojis) ──
const ICONS = {
  explode: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.45"><path d="M3 5.5L9 2.5L15 5.5L9 8.5L3 5.5Z"/><path d="M3 9.5L9 12.5L15 9.5"/><path d="M3 13L9 16L15 13"/></svg>`,
  assemble: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.45"><ellipse cx="9" cy="5.5" rx="6" ry="2.4"/><path d="M3 5.5V12.5C3 13.8 5.7 14.9 9 14.9C12.3 14.9 15 13.8 15 12.5V5.5"/><path d="M3 9C3 10.3 5.7 11.4 9 11.4C12.3 11.4 15 10.3 15 9"/></svg>`,
  cutaway: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.45"><path d="M9 9V3A6 6 0 1 0 15 9H9Z"/></svg>`,
  full360: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.45"><circle cx="9" cy="9" r="6"/><ellipse cx="9" cy="9" rx="6" ry="2.3"/></svg>`,
  play: `<svg viewBox="0 0 16 16" fill="currentColor"><polygon points="4.5,2.8 13.2,8 4.5,13.2"/></svg>`,
  pause: `<svg viewBox="0 0 16 16" fill="currentColor"><rect x="3.8" y="3" width="3" height="10" rx="0.8"/><rect x="9.2" y="3" width="3" height="10" rx="0.8"/></svg>`,
  replay: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3.8 9a5.2 5.2 0 1 0 1.5-3.7"/><polyline points="3.5 2.6 3.6 5.6 6.6 5.5"/></svg>`,
  arrowRight: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="3" y1="8" x2="13" y2="8"/><polyline points="9 4 13 8 9 12"/></svg>`,
  arrowLeft: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="13" y1="8" x2="3" y2="8"/><polyline points="7 4 3 8 7 12"/></svg>`,
};

// ── DOM References ──
const appShell = document.getElementById('app-shell');
const sidebarEl = document.getElementById('sidebar');
const canvasContainer = document.getElementById('canvas-container');
const bottomBarEl = document.getElementById('bottom-bar');
const stageBadgeEl = document.getElementById('stage-badge');
const stageHintEl = document.getElementById('stage-hint');
const hoverPillEl = document.getElementById('hover-pill');
const hoverPillTitle = document.getElementById('hover-pill-title');
const hoverPillSub = document.getElementById('hover-pill-sub');
const calloutsLayer = document.getElementById('callouts-layer');
const reelsFrame = document.getElementById('reels-frame');
const btnAutorotate = document.getElementById('btn-autorotate');
const btnReels = document.getElementById('btn-reels');
const btnPromo = document.getElementById('btn-promo');
const loaderEl = document.getElementById('stage-loader');
const loaderTextEl = document.getElementById('stage-loader-text');

// ── Application State ──
const state = {
  mode: 'cake', // 'cake' | 'layer' | 'assembly' | 'calc'
  activeLayerId: null,
  activeStepIdx: 0,
  activeCamId: 'hero',
  paused: false,
  assemblyStepIdx: ASSEMBLY_STEPS.length - 1,
  explodeTarget: 0.42,
  explodeCur: 0.42,
  cutaway: true,
  autoRotate: false,
  reelsMode: false,
  highlightedLayerId: null,
};

// ── Three.js Hardware-MSAA Renderer (Optimized for 60–120 FPS on Tablet Wi-Fi & Desktop!) ──
const IS_COARSE_TOUCH = (typeof window !== 'undefined') && (
  (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
  (navigator.maxTouchPoints > 0 && window.innerWidth <= 1366)
);
const OPTIMAL_DPR = Math.min(window.devicePixelRatio || 1, IS_COARSE_TOUCH ? 1.15 : 1.60);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(OPTIMAL_DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.14;
renderer.shadowMap.enabled = !IS_COARSE_TOUCH;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
canvasContainer.appendChild(renderer.domElement);

const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), IS_COARSE_TOUCH ? 2 : 8);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f6f2eb');

function createSunnyPatisserieEnv(pmremGen) {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#3e3934');
  const panel = (col, mult, pos, rot, w, h) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(mult), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.rotation.set(...rot);
    s.add(m);
  };
  panel('#fffdf9', 3.4, [-3.0, 4.2, 2.8], [Math.PI * 0.28, -Math.PI * 0.24, 0], 4.4, 3.2);
  panel('#fff4e4', 2.6, [2.8, 2.8, -3.4], [-Math.PI * 0.20, Math.PI * 0.76, 0], 4.8, 2.0);
  panel('#fdfcf8', 1.8, [4.4, 2.0, 1.8], [0, -Math.PI * 0.45, 0], 4.2, 3.2);
  panel('#f6f0e6', 1.2, [0, -2.2, 0], [-Math.PI / 2, 0, 0], 12, 12);
  return pmremGen.fromScene(s, 0.025).texture;
}

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = createSunnyPatisserieEnv(pmrem);
scene.environmentIntensity = 0.75;
pmrem.dispose();

// Frame 3D subject cleanly in the right ~64% of the full-bleed viewport using setViewOffset!
const camera = new THREE.PerspectiveCamera(31, 1, 0.005, 14.0);
camera.position.set(0.25, 0.22, 0.36);
let promoDirector = null;

function updateCameraViewportOffset() {
  const w = canvasContainer.clientWidth || window.innerWidth;
  const h = canvasContainer.clientHeight || window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  const inPromo = promoDirector && promoDirector.isActive();
  if (inPromo) {
    camera.clearViewOffset();
  } else if (w > 920) {
    // Desktop & Tablet Landscape: frame 3D subject cleanly to the right of the left folio
    camera.fov = 31;
    const folioW = (sidebarEl && sidebarEl.offsetWidth) ? sidebarEl.offsetWidth : 340;
    const folioShiftPx = Math.round((folioW + 20) * 0.48);
    camera.setViewOffset(w, h, -folioShiftPx, 0, w, h);
  } else {
    // Tablet Portrait & Mobile: widen vertical FOV so full exploded 19-layer cake fits cleanly
    // inside the upper open 3D window above the bottom console & folio sheet!
    camera.fov = 48;
    const verticalShiftPx = Math.round(h * 0.185);
    camera.setViewOffset(w, h, 0, verticalShiftPx, w, h);
  }
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minDistance = 0.07;
controls.maxDistance = 2.4;
controls.maxPolarAngle = Math.PI * 0.92;
controls.minPolarAngle = 0.05;

const KEY_POS = new THREE.Vector3(-0.42, 0.62, 0.38);
const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.05);
keyLight.position.copy(KEY_POS);
keyLight.castShadow = !IS_COARSE_TOUCH;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 0.05;
keyLight.shadow.camera.far = 6.0;
const sd = 0.65;
keyLight.shadow.camera.left = -sd;
keyLight.shadow.camera.right = sd;
keyLight.shadow.camera.top = sd;
keyLight.shadow.camera.bottom = -sd;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.radius = 2.5;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xfdfcf8, 0.72);
fillLight.position.set(0.48, 0.32, 0.34);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffe8c8, 1.15);
rimLight.position.set(0.10, 0.38, -0.48);
scene.add(rimLight);

const hemiLight = new THREE.HemisphereLight(0xfffcf7, 0xf2e4d4, 0.46);
scene.add(hemiLight);

let shadowFloor;
if (IS_COARSE_TOUCH) {
  // Zero-cost soft radial contact shadow disc for 60 FPS tablet/mobile GPUs (eliminates full-scene shadow depth pass!)
  const sc = document.createElement('canvas');
  sc.width = 128;
  sc.height = 128;
  const sctx = sc.getContext('2d');
  const sg = sctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  sg.addColorStop(0.0, 'rgba(38, 22, 18, 0.22)');
  sg.addColorStop(0.55, 'rgba(38, 22, 18, 0.11)');
  sg.addColorStop(1.0, 'rgba(38, 22, 18, 0.0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const sTex = new THREE.CanvasTexture(sc);
  const sMat = new THREE.MeshBasicMaterial({ map: sTex, transparent: true, depthWrite: false });
  shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), sMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.set(0.012, -0.0022, 0.010);
} else {
  const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.16 });
  shadowFloorMat.depthWrite = false;
  shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), shadowFloorMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -0.0022;
  shadowFloor.receiveShadow = true;
}
scene.add(shadowFloor);

const cakeRoot = new THREE.Group();
const stepStageRoot = new THREE.Group();
scene.add(cakeRoot, stepStageRoot);

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./vendor/draco/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

let cake360Group = null;
let cake270Group = null;
let cake270Loaded = false;
let cake360Loaded = false;
const standalonePartCache = {};

let activeStepController = null;
let activeStepDef = null;
let calloutElements = [];
let loadToken = 0;

// Live DOM refs inside timeline bar for 60fps scrubber sync without re-mounting DOM
let scrubberInputEl = null;
let phaseCaptionEl = null;
let phasePctEl = null;
let isUserScrubbing = false;

const camGoal = {
  pos: new THREE.Vector3(0.25, 0.22, 0.36),
  tgt: new THREE.Vector3(0, 0.06, 0),
  active: false,
};
function flyCamera(px, py, pz, tx = 0, ty = 0.055, tz = 0) {
  camGoal.pos.set(px, py, pz);
  camGoal.tgt.set(tx, ty, tz);
  camGoal.active = true;
}
controls.addEventListener('start', () => { camGoal.active = false; });

function applyLightingProfile(profile) {
  if (profile === 'process') {
    keyLight.intensity = 2.18;
    fillLight.intensity = 0.44;
    hemiLight.intensity = 0.32;
    rimLight.intensity = 1.32;
    scene.environmentIntensity = 0.68;
    renderer.toneMappingExposure = 1.09;
  } else {
    keyLight.intensity = 2.05;
    fillLight.intensity = 0.72;
    hemiLight.intensity = 0.46;
    rimLight.intensity = 1.14;
    scene.environmentIntensity = 0.75;
    renderer.toneMappingExposure = 1.14;
  }
}

function setStageBg(hex) {
  const c = hex || '#F6F2EB';
  appShell.style.backgroundColor = c;
  scene.background.set(c);
}

function setStageBadge(text, isWarm = false) {
  stageBadgeEl.textContent = text;
  stageBadgeEl.classList.toggle('warm', !!isWarm);
  stageBadgeEl.classList.toggle('hidden', !text);
}

function showLoader(msg) {
  loaderTextEl.textContent = msg;
  loaderEl.classList.remove('hidden');
}
function hideLoader() {
  loaderEl.classList.add('hidden');
}

function prepareCakeExplosionTargets(group) {
  const layerBounds = {};
  group.traverse((c) => {
    if (!c.isMesh || !c.geometry) return;
    const lNum = c.userData.layerNum;
    if (lNum === undefined) return;
    if (lNum === 0) { c.userData.explodeLift = 0; return; }
    c.geometry.computeBoundingBox();
    const bb = c.geometry.boundingBox;
    const y0 = bb.min.y + (c.userData.baseY || 0);
    const y1 = bb.max.y + (c.userData.baseY || 0);
    if (!layerBounds[lNum]) layerBounds[lNum] = { minY: y0, maxY: y1 };
    else {
      layerBounds[lNum].minY = Math.min(layerBounds[lNum].minY, y0);
      layerBounds[lNum].maxY = Math.max(layerBounds[lNum].maxY, y1);
    }
  });

  const layerDelta = {};
  let cursorY = 0.008;
  const AIR_GAP = 0.0072;
  for (let l = 1; l <= 19; l++) {
    if (!layerBounds[l]) continue;
    const h = Math.max(0.0022, layerBounds[l].maxY - layerBounds[l].minY);
    layerDelta[l] = cursorY - layerBounds[l].minY;
    cursorY += h + AIR_GAP;
  }

  group.traverse((c) => {
    if (!c.isMesh) return;
    const lNum = c.userData.layerNum;
    if (lNum && lNum >= 1) c.userData.explodeLift = layerDelta[lNum] || 0;
  });
}

async function ensureCakeLoaded(need360 = false) {
  if (!cake270Loaded) {
    showLoader('Загрузка 19-уровневой 3D-архитектуры «Малиновый Рафаэлло»…');
    const g270 = await gltfLoader.loadAsync('../glb_ultra/full_cake_canonical_270.glb?v=26');
    cake270Group = upgradePastryScene(g270, maxAniso, true);
    prepareCakeExplosionTargets(cake270Group);
    cakeRoot.add(cake270Group);
    cake270Loaded = true;
    hideLoader();
  }
  if (need360 && !cake360Loaded) {
    showLoader('Загрузка цельного 360°-вида торта…');
    const g360 = await gltfLoader.loadAsync('../glb_ultra/full_cake_canonical_360.glb?v=26');
    cake360Group = upgradePastryScene(g360, maxAniso, false);
    prepareCakeExplosionTargets(cake360Group);
    cakeRoot.add(cake360Group);
    cake360Loaded = true;
    hideLoader();
  }
}

function updateCakeMeshes() {
  if (!cake270Loaded) return;
  const isCakeShown = state.mode !== 'layer';
  cakeRoot.visible = isCakeShown;
  if (!isCakeShown) return;

  const showCutaway = state.cutaway || !cake360Loaded;
  cake270Group.visible = showCutaway;
  if (cake360Group) cake360Group.visible = !showCutaway;

  const activeGrp = showCutaway ? cake270Group : cake360Group;
  const maxL = state.mode === 'assembly' ? ASSEMBLY_STEPS[state.assemblyStepIdx].maxLayer : 19;
  const exp = state.mode === 'assembly' ? 0.0 : state.explodeCur;
  const hiId = state.mode === 'assembly' ? ASSEMBLY_STEPS[state.assemblyStepIdx].highlightId : state.highlightedLayerId;

  activeGrp.traverse((c) => {
    if (!c.isMesh) return;
    if (c.userData.stepNum === 20) { c.visible = false; return; }
    const lNum = c.userData.layerNum;
    if (lNum === 0) {
      c.visible = true;
      c.position.y = c.userData.baseY || 0;
      return;
    }
    if (lNum !== undefined) {
      c.visible = lNum <= maxL;
    }
    const isHi = hiId && (c.userData.layerId === hiId || (hiId === 'syrup' && c.userData.layerId === 'sponge'));
    c.position.y = (c.userData.baseY || 0) + (c.userData.explodeLift || 0) * exp;

    const mats = Array.isArray(c.material) ? c.material : [c.material];
    mats.forEach((m) => {
      if (m.emissive) {
        m.emissive.setHex(isHi ? 0x381508 : 0x000000);
        m.emissiveIntensity = isHi ? 0.42 : 0.0;
      }
    });
  });
}

function clearStepStage() {
  while (stepStageRoot.children.length > 0) {
    stepStageRoot.remove(stepStageRoot.children[0]);
  }
  activeStepController = null;
  activeStepDef = null;
  scrubberInputEl = null;
  phaseCaptionEl = null;
  phasePctEl = null;
  calloutsLayer.innerHTML = '';
  calloutElements = [];
}

function cakeCamForExplode(exp) {
  flyCamera(0.24 + exp * 0.13, 0.195 + exp * 0.12, 0.320 + exp * 0.25, 0, 0.056 + exp * 0.095, 0);
}

// ============================================================================
// NAVIGATION MODES
// ============================================================================
async function openCakeMode(tabMode = 'cake') {
  loadToken++;
  await ensureCakeLoaded();
  clearStepStage();

  state.mode = tabMode;
  state.activeLayerId = null;
  state.highlightedLayerId = null;
  hoverPillEl.classList.remove('visible');

  applyLightingProfile('cake');
  setStageBg('#F6F2EB');
  setStageBadge('АРХИТЕКТУРА ТОРТА · 19 УРОВНЕЙ · Ø 14 × 11 СМ');
  stageHintEl.textContent = 'Вращай сцену мышью · выбери слой «01 · Кокосовый бисквит» для интерактивных 3D-процессов';
  shadowFloor.position.y = -0.0022;

  cakeCamForExplode(state.explodeTarget);
  renderSidebar();
  renderBottomBar();
}

async function openAssemblyMode(stepIdx = 0) {
  loadToken++;
  await ensureCakeLoaded();
  clearStepStage();

  state.mode = 'assembly';
  state.activeLayerId = null;
  state.assemblyStepIdx = Math.max(0, Math.min(stepIdx, ASSEMBLY_STEPS.length - 1));
  state.explodeTarget = 0.0;
  hoverPillEl.classList.remove('visible');

  const st = ASSEMBLY_STEPS[state.assemblyStepIdx];
  applyLightingProfile('cake');
  setStageBg('#F6F2EB');
  setStageBadge(`СБОРКА ЯРУСОВ · ЭТАП ${String(st.step).padStart(2, '0')} ИЗ ${ASSEMBLY_STEPS.length}`);
  stageHintEl.textContent = 'Последовательная укладка всех 19 уровней снизу вверх в разрезе 270° или целом виде 360°';
  shadowFloor.position.y = -0.0022;

  flyCamera(0.235, 0.190, 0.315, 0, 0.054, 0);
  renderSidebar();
  renderBottomBar();
}

async function openLayerMode(layerId, stepIdx = 0) {
  const layer = LAYERS.find((l) => l.id === layerId);
  if (!layer) return;

  const myToken = ++loadToken;
  state.mode = 'layer';
  state.activeLayerId = layerId;
  state.activeStepIdx = layer.hasProcesses ? Math.max(0, Math.min(stepIdx, layer.steps.length - 1)) : 0;
  state.activeCamId = 'hero';
  state.paused = false;
  state.highlightedLayerId = null;
  hoverPillEl.classList.remove('visible');

  cakeRoot.visible = false;
  clearStepStage();

  renderSidebar();
  renderBottomBar();

  if (!layer.hasProcesses) {
    applyLightingProfile('cake');
    setStageBg('#F6F2EB');
    setStageBadge(`3D-ДЕТАЛЬ СЛОЯ · ${layer.name.toUpperCase()}`);
    stageHintEl.textContent = 'Эталонный 3D-элемент слоя · пошаговая 3D-режиссура открыта на «01 · Кокосовый бисквит»';

    showLoader(`Загрузка 3D-элемента «${layer.name}»…`);
    if (!standalonePartCache[layer.id]) {
      const g = await gltfLoader.loadAsync(layer.previewGlb);
      standalonePartCache[layer.id] = upgradePastryScene(g, maxAniso, false);
    }
    if (myToken !== loadToken) return;
    hideLoader();

    const clone = standalonePartCache[layer.id].clone(true);
    stepStageRoot.add(clone);
    shadowFloor.position.y = -0.0004;
    activeStepController = {
      root: clone,
      replay() { clone.rotation.y = 0; },
      update(dt) { clone.rotation.y += dt * 0.32; },
    };
    flyCamera(0.155, 0.165, 0.245, 0, 0.004, 0);
    return;
  }

  const step = layer.steps[state.activeStepIdx];
  activeStepDef = step;
  applyLightingProfile('process');
  setStageBg(step.bg || '#F6F2EB');
  setStageBadge(`ЭТАП ${step.num} / 05 · ${step.badge.toUpperCase()}`, !!step.isWarm);
  stageHintEl.textContent =
    step.scene === 'sponge_ingredients'
      ? 'Наведи или кликни на любой продукт на доске для изолированного макро-осмотра 360°'
      : 'Управляй временем на таймлайне внизу, меняй ракурс камеры или свободно вращай сцену мышью';

  showLoader(`Постановка 3D-сцены «${step.title}»…`);

  let ctrl = null;
  try {
    if (step.scene === 'sponge_ingredients') {
      ctrl = await createSpongeIngredientsScene(gltfLoader, maxAniso, layer);
    } else if (step.scene === 'sponge_whip') {
      ctrl = await createSpongeWhipScene(gltfLoader, maxAniso);
    } else if (step.scene === 'sponge_fold') {
      ctrl = await createSpongeFoldScene(gltfLoader, maxAniso);
    } else if (step.scene === 'sponge_bake') {
      ctrl = await createSpongeBakeScene(gltfLoader, maxAniso);
    } else if (step.scene === 'sponge_slice') {
      ctrl = await createSpongeSliceScene(gltfLoader, maxAniso);
    }
  } catch (err) {
    console.error(err);
    showLoader('Ошибка загрузки 3D-сцены: ' + err.message);
    return;
  }

  if (myToken !== loadToken || !ctrl) return;
  hideLoader();

  activeStepController = ctrl;
  stepStageRoot.add(ctrl.root);
  shadowFloor.position.y = ctrl.shadowY ?? -0.016;

  if (ctrl.anchors && ctrl.anchors.length) {
    ctrl.anchors.forEach((a) => {
      const el = document.createElement('div');
      el.className = `callout-3d ${a.placement === 'bottom' ? 'bottom' : ''}`;
      el.innerHTML = `<strong>${a.title}</strong><span>${a.sub}</span>`;
      el.addEventListener('mouseenter', () => {
        if (ctrl.highlightIngredient) ctrl.highlightIngredient(a.index);
        syncIngHighlightUI(a.index);
      });
      el.addEventListener('mouseleave', () => {
        if (ctrl.highlightIngredient) ctrl.highlightIngredient(-1);
        syncIngHighlightUI(-1);
      });
      el.addEventListener('click', () => {
        if (ctrl.toggleSolo) {
          const solo = ctrl.toggleSolo(a.index);
          calloutsLayer.style.display = solo >= 0 ? 'none' : 'block';
        }
      });
      calloutsLayer.appendChild(el);
      calloutElements.push({ el, object: a.object, index: a.index });
    });
    calloutsLayer.style.display = 'block';
  }

  const heroPreset = (step.cameras && step.cameras[0]) || { pos: ctrl.camPos, tgt: ctrl.camTgt };
  flyCamera(...heroPreset.pos, ...heroPreset.tgt);
  renderBottomBar();
}

function syncIngHighlightUI(idx) {
  calloutElements.forEach((c) => c.el.classList.toggle('highlighted', c.index === idx));
  sidebarEl.querySelectorAll('.formula-item').forEach((ch) => {
    ch.classList.toggle('active', Number(ch.dataset.ingIdx) === idx);
  });
}

// ============================================================================
// HAUTE-PÂTISSERIE ATELIER FOLIO & INTERACTIVE TIMELINE RENDERING
// ============================================================================
function renderSidebar() {
  if (state.mode === 'layer') {
    const layer = LAYERS.find((l) => l.id === state.activeLayerId);
    sidebarEl.innerHTML = `
      <div class="folio-head">
        <div class="drill-nav">
          <button class="back-link" id="btn-back-cake">${ICONS.arrowLeft} <span>Архитектура торта</span></button>
          <span class="drill-cost-pill">${layer.num} · ${layer.cost}</span>
        </div>
        <h1 class="folio-title" style="font-size:27px">${layer.name}</h1>
        <div class="drill-summary">${layer.summary}</div>
      </div>

      <div class="folio-scroll">
        ${!layer.hasProcesses ? `
          <div class="atelier-notice">
            <strong>3D-деталь этого слоя готова.</strong><br/>
            Полная интерактивная 3D-режиссура процессов сейчас собрана на примере базового слоя <strong>«01 · Кокосовый бисквит»</strong>.
            <button id="btn-jump-sponge">Открыть 5 3D-этапов Кокосового бисквита →</button>
          </div>
        ` : ''}

        <div class="section-overline">
          <span>Рецептурный формуляр</span>
          <span>${layer.ingredients.length} поз.</span>
        </div>
        <div class="formula-grid">
          ${layer.ingredients.map((i, idx) => `
            <div class="formula-item" data-ing-idx="${idx}">
              <span class="formula-name">
                <i class="formula-dot" style="background:${i.color}"></i>
                ${i.name}
              </span>
              <span class="formula-wt">${i.amount}</span>
            </div>
          `).join('')}
        </div>

        <div class="section-overline">
          <span>Технологический процесс</span>
          <span>${layer.hasProcesses ? `Этап 0${state.activeStepIdx + 1} / 0${layer.steps.length}` : `${layer.steps.length} этапов`}</span>
        </div>
        <div class="process-stepper">
          ${layer.steps.map((s, idx) => {
            const isActive = layer.hasProcesses && idx === state.activeStepIdx;
            const isDone = layer.hasProcesses && idx < state.activeStepIdx;
            const warmCls = s.isWarm ? 'warm-step' : '';
            const lockCls = !layer.hasProcesses ? 'locked' : '';
            return `
              <button class="step-entry ${isActive ? 'active' : ''} ${isDone ? 'done' : ''} ${warmCls} ${lockCls}" data-step="${idx}">
                <span class="step-index-ring">${isDone ? '✓' : s.num}</span>
                <div>
                  <div class="step-top-row">
                    <span class="step-heading">${s.title}</span>
                    <span class="step-micro-tag">${s.tag}</span>
                  </div>
                  ${isActive && s.text ? `<div class="step-notes">${s.text}</div>` : ''}
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    sidebarEl.querySelector('#btn-back-cake').addEventListener('click', () => openCakeMode('cake'));
    const jumpBtn = sidebarEl.querySelector('#btn-jump-sponge');
    if (jumpBtn) jumpBtn.addEventListener('click', () => openLayerMode('sponge', 0));

    if (layer.hasProcesses) {
      sidebarEl.querySelectorAll('.step-entry').forEach((btn) => {
        btn.addEventListener('click', () => openLayerMode(layer.id, Number(btn.dataset.step)));
      });
      sidebarEl.querySelectorAll('.formula-item').forEach((chip) => {
        const idx = Number(chip.dataset.ingIdx);
        chip.addEventListener('mouseenter', () => {
          if (activeStepController && activeStepController.highlightIngredient) {
            activeStepController.highlightIngredient(idx);
            syncIngHighlightUI(idx);
          }
        });
        chip.addEventListener('mouseleave', () => {
          if (activeStepController && activeStepController.highlightIngredient) {
            activeStepController.highlightIngredient(-1);
            syncIngHighlightUI(-1);
          }
        });
        chip.addEventListener('click', async () => {
          if (state.activeStepIdx !== 0) {
            await openLayerMode(layer.id, 0);
          } else if (activeStepController && activeStepController.toggleSolo) {
            const solo = activeStepController.toggleSolo(idx);
            calloutsLayer.style.display = solo >= 0 ? 'none' : 'block';
          }
        });
      });
    }
    return;
  }

  // ── MASTER FOLIO HEADER (CAKE / ASSEMBLY / CALC) ──
  const headHtml = `
    <div class="folio-head">
      <div class="brand-eyebrow-row">
        <span class="brand-kicker" id="kicker-home">${CAKE_META.author}</span>
        <span class="folio-edition">ТЕХКАРТА · 3D</span>
      </div>
      <h1 class="folio-title">${CAKE_META.title}</h1>
      <div class="folio-subtitle">${CAKE_META.subtitle}</div>

      <div class="spec-ledger">
        <div class="spec-cell"><small>Выход</small><strong>${CAKE_META.weight}</strong></div>
        <div class="spec-cell"><small>Формат</small><strong>${CAKE_META.dimensions}</strong></div>
        <div class="spec-cell"><small>Себестоимость</small><strong>${CAKE_META.costTotal}</strong></div>
      </div>

      <nav class="atelier-tabs">
        <button class="atelier-tab ${state.mode === 'cake' ? 'active' : ''}" data-tab="cake">Слои · 07</button>
        <button class="atelier-tab ${state.mode === 'assembly' ? 'active' : ''}" data-tab="assembly">Сборка · 10</button>
        <button class="atelier-tab ${state.mode === 'calc' ? 'active' : ''}" data-tab="calc">КБЖУ и с/с</button>
      </nav>
    </div>
  `;

  let bodyHtml = '';
  if (state.mode === 'cake') {
    bodyHtml = `
      <div class="folio-promo-row" style="grid-template-columns:1fr">
        <button class="folio-promo-banner vertical" id="folio-btn-promo-9x16">
          <div class="folio-promo-text">
            <small>9:16 REELS · ELEVENLABS MOTION SFX</small>
            <strong>Сценарный 3D промо-ролик (9:16)</strong>
          </div>
          <span class="folio-promo-play">${ICONS.play}</span>
        </button>
      </div>

      <div class="section-overline">
        <span>Рецептурные компоненты</span>
        <span>выбери уровень</span>
      </div>
      <div class="layer-index">
        ${LAYERS.map((l) => `
          <button class="layer-row ${l.hasProcesses ? 'is-interactive' : ''}" data-layer="${l.id}">
            <span class="layer-num">${l.num}</span>
            <span class="layer-bar" style="background:${l.accent}"></span>
            <div class="layer-main">
              <div class="layer-title-line">
                <span class="layer-name">${l.name}</span>
                ${l.hasProcesses
                  ? `<span class="badge-interactive">3D · 5 этапов</span>`
                  : `<span class="badge-part">3D-слой</span>`}
              </div>
              <div class="layer-sub">${l.badge}</div>
            </div>
            <div class="layer-cost-col">
              <span>${l.cost}</span>
              <span class="layer-arrow">→</span>
            </div>
          </button>
        `).join('')}
      </div>
    `;
  } else if (state.mode === 'assembly') {
    const pct = Math.round(((state.assemblyStepIdx + 1) / ASSEMBLY_STEPS.length) * 100);
    bodyHtml = `
      <div class="section-overline">
        <span>Порядок сборки ярусов</span>
        <span>${String(state.assemblyStepIdx + 1).padStart(2, '0')} / ${ASSEMBLY_STEPS.length}</span>
      </div>
      <div class="assembly-meter"><div class="assembly-meter-fill" style="width:${pct}%"></div></div>
      <div class="process-stepper">
        ${ASSEMBLY_STEPS.map((s, idx) => {
          const isActive = idx === state.assemblyStepIdx;
          const isDone = idx < state.assemblyStepIdx;
          return `
            <button class="step-entry ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}" data-astep="${idx}">
              <span class="step-index-ring">${isDone ? '✓' : String(s.step).padStart(2, '0')}</span>
              <div>
                <div class="step-heading">${s.title}</div>
                ${isActive ? `<div class="step-notes">${s.text}</div>` : ''}
              </div>
            </button>
          `;
        }).join('')}
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="section-overline"><span>Экономика и пищевая ценность</span></div>
      <div class="calc-cards">
        <div class="calc-card wide">
          <small>Себестоимость продуктов на торт 1,5 кг</small>
          <strong>${CAKE_META.costTotal}</strong>
          <span>${CAKE_META.costPerKg} · расчёт по закупочным ценам техкарты</span>
        </div>
        <div class="calc-card">
          <small>На 100 г</small>
          <strong>${CAKE_META.nutrition.per100g.kcal}</strong>
          <span>Б ${CAKE_META.nutrition.per100g.p} · Ж ${CAKE_META.nutrition.per100g.f} · У ${CAKE_META.nutrition.per100g.c}</span>
        </div>
        <div class="calc-card">
          <small>Порция ${CAKE_META.nutrition.slice.weight}</small>
          <strong>${CAKE_META.nutrition.slice.kcal}</strong>
          <span>Б ${CAKE_META.nutrition.slice.p} · Ж ${CAKE_META.nutrition.slice.f} · У ${CAKE_META.nutrition.slice.c}</span>
        </div>
      </div>
      <div class="section-overline"><span>Структура себестоимости по слоям</span></div>
      <div class="cost-breakdown">
        ${CAKE_META.costsByLayer.map((c) => `
          <div>
            <div class="cost-row-head"><span>${c.name}</span><strong>${c.cost} · ${c.share}</strong></div>
            <div class="cost-bar-bg"><div class="cost-bar-fill" style="width:${c.share}"></div></div>
          </div>
        `).join('')}
      </div>
    `;
  }

  sidebarEl.innerHTML = `${headHtml}<div class="folio-scroll">${bodyHtml}</div>`;

  sidebarEl.querySelector('#kicker-home').addEventListener('click', () => openCakeMode('cake'));
  const btn16 = sidebarEl.querySelector('#folio-btn-promo-16x9');
  const btn9 = sidebarEl.querySelector('#folio-btn-promo-9x16');
  if (btn16) btn16.addEventListener('click', () => launchPromoShowreel('16:9'));
  if (btn9) btn9.addEventListener('click', () => launchPromoShowreel('9:16'));
  sidebarEl.querySelectorAll('.atelier-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const t = tab.dataset.tab;
      if (t === 'cake') openCakeMode('cake');
      else if (t === 'assembly') openAssemblyMode(0);
      else openCakeMode('calc');
    });
  });

  sidebarEl.querySelectorAll('.layer-row').forEach((card) => {
    const id = card.dataset.layer;
    card.addEventListener('mouseenter', () => { state.highlightedLayerId = id; });
    card.addEventListener('mouseleave', () => { if (state.highlightedLayerId === id) state.highlightedLayerId = null; });
    card.addEventListener('click', () => openLayerMode(id, 0));
  });

  sidebarEl.querySelectorAll('[data-astep]').forEach((btn) => {
    btn.addEventListener('click', () => openAssemblyMode(Number(btn.dataset.astep)));
  });
}

function renderBottomBar() {
  scrubberInputEl = null;
  phaseCaptionEl = null;
  phasePctEl = null;

  if (state.mode === 'cake' || state.mode === 'calc') {
    const isExp = state.explodeTarget > 0.05;
    const pct = Math.round(state.explodeTarget * 100);
    bottomBarEl.innerHTML = `
      <div class="console-dock">
        <div class="console-row">
          <button class="c-btn ${isExp ? 'active' : ''}" id="b-explode">${ICONS.explode}<span>Разнести слои</span></button>
          <button class="c-btn ${!isExp ? 'active' : ''}" id="b-compact">${ICONS.assemble}<span>Собрать</span></button>
          <div class="range-group">
            <input class="atelier-range" id="b-exp-range" type="range" min="0" max="100" value="${pct}" />
            <span id="b-exp-val">${pct}%</span>
          </div>
          <div class="c-divider"></div>
          <button class="c-btn" id="b-cutaway">${state.cutaway ? ICONS.full360 : ICONS.cutaway}<span>${state.cutaway ? 'Целый 360°' : 'Разрез 270°'}</span></button>
          <button class="c-btn cta" id="b-open-sponge"><span>01 · Бисквит: 3D-процессы</span>${ICONS.arrowRight}</button>
        </div>
      </div>
    `;

    bottomBarEl.querySelector('#b-explode').addEventListener('click', () => {
      state.explodeTarget = 0.85;
      cakeCamForExplode(0.85);
      renderBottomBar();
    });
    bottomBarEl.querySelector('#b-compact').addEventListener('click', () => {
      state.explodeTarget = 0.0;
      cakeCamForExplode(0.0);
      renderBottomBar();
    });
    bottomBarEl.querySelector('#b-exp-range').addEventListener('input', (e) => {
      const nextVal = Number(e.target.value) / 100;
      state.explodeTarget = nextVal;
      state.explodeCur = nextVal;
      cakeCamForExplode(nextVal);
      bottomBarEl.querySelector('#b-exp-val').textContent = `${Math.round(nextVal * 100)}%`;
      bottomBarEl.querySelector('#b-explode').classList.toggle('active', nextVal > 0.05);
      bottomBarEl.querySelector('#b-compact').classList.toggle('active', nextVal <= 0.05);
    });
    bottomBarEl.querySelector('#b-cutaway').addEventListener('click', async () => {
      state.cutaway = !state.cutaway;
      if (!state.cutaway) await ensureCakeLoaded(true);
      renderBottomBar();
    });
    bottomBarEl.querySelector('#b-open-sponge').addEventListener('click', () => openLayerMode('sponge', 0));
    return;
  }

  if (state.mode === 'layer') {
    const layer = LAYERS.find((l) => l.id === state.activeLayerId);
    if (!layer.hasProcesses) {
      bottomBarEl.innerHTML = `
        <div class="console-dock">
          <div class="console-row">
            <button class="c-btn" id="b-back">${ICONS.arrowLeft}<span>К архитектуре торта</span></button>
            <button class="c-btn cta" id="b-go-sponge"><span>01 · Кокосовый бисквит (5 3D-процессов)</span>${ICONS.arrowRight}</button>
          </div>
        </div>
      `;
      bottomBarEl.querySelector('#b-back').addEventListener('click', () => openCakeMode('cake'));
      bottomBarEl.querySelector('#b-go-sponge').addEventListener('click', () => openLayerMode('sponge', 0));
      return;
    }

    const total = layer.steps.length;
    const idx = state.activeStepIdx;
    const step = layer.steps[idx];
    const cams = step.cameras || [];
    const initPhase = (step.phases && step.phases[0] && step.phases[0].label) || step.title;

    bottomBarEl.innerHTML = `
      <div class="console-dock">
        <div class="timeline-bar">
          <button class="play-toggle" id="b-play" title="Пауза / Воспроизведение">${state.paused ? ICONS.play : ICONS.pause}</button>
          <div class="scrubber-col">
            <div class="scrubber-meta">
              <span class="phase-caption" id="b-phase-caption">${initPhase}</span>
              <span class="phase-pct" id="b-phase-pct">0%</span>
            </div>
            <input class="atelier-range" id="b-scrubber" type="range" min="0" max="1000" value="0" />
          </div>
        </div>

        <div class="console-row">
          <button class="c-btn" id="b-prev" ${idx === 0 ? 'disabled' : ''}>${ICONS.arrowLeft}<span>Назад</span></button>
          <span class="step-counter-label">Этап 0${idx + 1} / 0${total}</span>
          <button class="c-btn cta" id="b-next" ${idx >= total - 1 ? 'disabled' : ''}><span>Далее</span>${ICONS.arrowRight}</button>
          <button class="c-btn" id="b-replay" title="Начать этап сначала">${ICONS.replay}</button>
          ${cams.length ? `
            <div class="c-divider"></div>
            <div class="cam-pills">
              ${cams.map((cm) => `<button class="cam-pill ${state.activeCamId === cm.id ? 'active' : ''}" data-cam="${cm.id}">${cm.label}</button>`).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    scrubberInputEl = bottomBarEl.querySelector('#b-scrubber');
    phaseCaptionEl = bottomBarEl.querySelector('#b-phase-caption');
    phasePctEl = bottomBarEl.querySelector('#b-phase-pct');

    const playBtn = bottomBarEl.querySelector('#b-play');
    playBtn.addEventListener('click', () => {
      state.paused = !state.paused;
      playBtn.innerHTML = state.paused ? ICONS.play : ICONS.pause;
    });

    scrubberInputEl.addEventListener('pointerdown', () => { isUserScrubbing = true; });
    window.addEventListener('pointerup', () => { isUserScrubbing = false; }, { once: false });
    scrubberInputEl.addEventListener('input', (e) => {
      const p01 = Number(e.target.value) / 1000;
      if (activeStepController && activeStepController.setProgress) {
        activeStepController.setProgress(p01);
        calloutsLayer.style.display = 'block';
      }
      updateTimelineHUD(p01);
    });

    bottomBarEl.querySelector('#b-prev').addEventListener('click', () => {
      if (idx > 0) openLayerMode(layer.id, idx - 1);
    });
    bottomBarEl.querySelector('#b-next').addEventListener('click', () => {
      if (idx < total - 1) openLayerMode(layer.id, idx + 1);
    });
    bottomBarEl.querySelector('#b-replay').addEventListener('click', () => {
      state.paused = false;
      playBtn.innerHTML = ICONS.pause;
      if (activeStepController && activeStepController.replay) {
        activeStepController.replay();
        calloutsLayer.style.display = 'block';
      }
    });

    bottomBarEl.querySelectorAll('.cam-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const cid = pill.dataset.cam;
        const found = cams.find((c) => c.id === cid);
        if (found) {
          state.activeCamId = cid;
          flyCamera(...found.pos, ...found.tgt);
          bottomBarEl.querySelectorAll('.cam-pill').forEach((p) => p.classList.toggle('active', p.dataset.cam === cid));
        }
      });
    });
    return;
  }

  if (state.mode === 'assembly') {
    const total = ASSEMBLY_STEPS.length;
    const idx = state.assemblyStepIdx;
    bottomBarEl.innerHTML = `
      <div class="console-dock">
        <div class="console-row">
          <button class="c-btn" id="b-prev" ${idx === 0 ? 'disabled' : ''}>${ICONS.arrowLeft}<span>Шаг назад</span></button>
          <span class="step-counter-label">${String(idx + 1).padStart(2, '0')} / ${total}</span>
          <button class="c-btn cta" id="b-next" ${idx >= total - 1 ? 'disabled' : ''}><span>Следующий ярус</span>${ICONS.arrowRight}</button>
          <div class="c-divider"></div>
          <button class="c-btn" id="b-cutaway">${state.cutaway ? ICONS.full360 : ICONS.cutaway}<span>${state.cutaway ? 'Целый 360°' : 'Разрез 270°'}</span></button>
        </div>
      </div>
    `;
    bottomBarEl.querySelector('#b-prev').addEventListener('click', () => {
      if (idx > 0) openAssemblyMode(idx - 1);
    });
    bottomBarEl.querySelector('#b-next').addEventListener('click', () => {
      if (idx < total - 1) openAssemblyMode(idx + 1);
    });
    bottomBarEl.querySelector('#b-cutaway').addEventListener('click', async () => {
      state.cutaway = !state.cutaway;
      if (!state.cutaway) await ensureCakeLoaded(true);
      renderBottomBar();
    });
  }
}

function updateTimelineHUD(p01) {
  if (!scrubberInputEl || !activeStepDef) return;
  if (!isUserScrubbing) {
    scrubberInputEl.value = String(Math.round(p01 * 1000));
  }
  if (phasePctEl) {
    phasePctEl.textContent = `${Math.round(p01 * 100)}%`;
  }
  if (phaseCaptionEl && activeStepDef.phases) {
    const ph = activeStepDef.phases.find((x) => p01 <= x.until) || activeStepDef.phases[activeStepDef.phases.length - 1];
    if (ph && phaseCaptionEl.textContent !== ph.label) {
      phaseCaptionEl.textContent = ph.label;
    }
  }
}

// ============================================================================
// 3D RAYCASTING ON CANONICAL CAKE & STEP 1 INGREDIENTS PLATFORM
// ============================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

function pickCakeLayer(clientX, clientY) {
  if ((state.mode !== 'cake' && state.mode !== 'calc') || !cake270Loaded) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const grp = (state.cutaway || !cake360Loaded) ? cake270Group : cake360Group;
  const hits = raycaster.intersectObjects(grp.children, true);
  for (const hit of hits) {
    if (!hit.object.visible) continue;
    const lid = hit.object.userData.layerId;
    if (lid && lid !== 'board') {
      return { layerId: lid, label: hit.object.userData.label };
    }
  }
  return null;
}

function pickIngredientOnPlatform(clientX, clientY) {
  if (state.mode !== 'layer' || !activeStepController || !activeStepController.hitMeshes) return -1;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(activeStepController.hitMeshes, false);
  for (const h of hits) {
    if (h.object.visible && h.object.parent && h.object.parent.visible) {
      return h.object.userData.ingIdx ?? -1;
    }
  }
  return -1;
}

let lastHoverRaycastMs = 0;

renderer.domElement.addEventListener('pointermove', (e) => {
  // Zero-lag guard: never raycast 300k-triangle meshes during touch drag, mouse drag, or promo playback!
  if (e.pointerType === 'touch' || e.buttons !== 0 || (promoDirector && promoDirector.isActive())) return;
  const nowMs = performance.now();
  if (nowMs - lastHoverRaycastMs < 55) return;
  lastHoverRaycastMs = nowMs;

  if (state.mode === 'cake' || state.mode === 'calc') {
    const hit = pickCakeLayer(e.clientX, e.clientY);
    if (hit) {
      const rect = canvasContainer.getBoundingClientRect();
      hoverPillEl.style.left = `${e.clientX - rect.left}px`;
      hoverPillEl.style.top = `${e.clientY - rect.top}px`;
      hoverPillTitle.textContent = hit.label;
      hoverPillSub.textContent = hit.layerId === 'sponge'
        ? 'Нажми, чтобы открыть 5 интерактивных 3D-процессов'
        : 'Нажми, чтобы открыть рецептурный формуляр и 3D-деталь';
      hoverPillEl.classList.add('visible');
      canvasContainer.classList.add('pointer-hit');
      state.highlightedLayerId = hit.layerId;
      sidebarEl.querySelectorAll('.layer-row').forEach((b) => b.classList.toggle('hovered', b.dataset.layer === hit.layerId));
    } else {
      hoverPillEl.classList.remove('visible');
      canvasContainer.classList.remove('pointer-hit');
      state.highlightedLayerId = null;
      sidebarEl.querySelectorAll('.layer-row.hovered').forEach((b) => b.classList.remove('hovered'));
    }
    return;
  }

  hoverPillEl.classList.remove('visible');
  if (state.mode === 'layer' && activeStepController && activeStepController.hitMeshes) {
    const idx = pickIngredientOnPlatform(e.clientX, e.clientY);
    activeStepController.highlightIngredient(idx);
    syncIngHighlightUI(idx);
    canvasContainer.classList.toggle('pointer-hit', idx >= 0);
  } else {
    canvasContainer.classList.remove('pointer-hit');
  }
}, { passive: true });

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
}, { passive: true });

renderer.domElement.addEventListener('pointerup', (e) => {
  if (promoDirector && promoDirector.isActive()) return;
  const tapTol = e.pointerType === 'touch' ? 14 : 6;
  if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > tapTol) return;
  if (state.mode === 'cake' || state.mode === 'calc') {
    const hit = pickCakeLayer(e.clientX, e.clientY);
    if (hit) openLayerMode(hit.layerId, 0);
  } else if (state.mode === 'layer' && activeStepController && activeStepController.hitMeshes) {
    const idx = pickIngredientOnPlatform(e.clientX, e.clientY);
    if (idx >= 0 && activeStepController.toggleSolo) {
      const solo = activeStepController.toggleSolo(idx);
      calloutsLayer.style.display = solo >= 0 ? 'none' : 'block';
    }
  }
});

// ── Keynote Promo Director Instance ──
promoDirector = createKeynotePromoDirector({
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
  getCakeGroups: () => ({ cake360Group, cake270Group }),
  gltfLoader,
  maxAniso,
  spongeLayer: LAYERS.find((l) => l.id === 'sponge'),
  upgradePastryScene,
  builders: {
    createSpongeIngredientsScene,
    createSpongeWhipScene,
    createSpongeFoldScene,
    createSpongeBakeScene,
    createSpongeSliceScene,
  },
  onExitToInteractive() {
    updateCameraViewportOffset();
    openCakeMode('cake');
  },
});

async function launchPromoShowreel(fmt = null) {
  loadToken++;
  camGoal.active = false;
  state.autoRotate = false;
  controls.autoRotate = false;
  btnAutorotate.classList.remove('active');
  await promoDirector.start(showLoader, hideLoader, fmt);
}

if (btnPromo) {
  btnPromo.addEventListener('click', () => launchPromoShowreel('9:16'));
}

// ── Utilities & Keyboard Shortcuts ──
btnAutorotate.addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  controls.autoRotateSpeed = 0.85;
  btnAutorotate.classList.toggle('active', state.autoRotate);
});

btnReels.addEventListener('click', () => {
  state.reelsMode = !state.reelsMode;
  reelsFrame.classList.toggle('visible', state.reelsMode);
  btnReels.classList.toggle('active', state.reelsMode);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (promoDirector.isActive()) {
      promoDirector.stop();
      return;
    }
    if (state.mode !== 'cake') openCakeMode('cake');
  } else if (promoDirector.isActive()) {
    return;
  } else if (e.key === ' ' && state.mode === 'layer' && scrubberInputEl) {
    e.preventDefault();
    const playBtn = bottomBarEl.querySelector('#b-play');
    if (playBtn) playBtn.click();
  } else if (e.key === 'ArrowRight') {
    if (state.mode === 'layer') {
      const layer = LAYERS.find((l) => l.id === state.activeLayerId);
      if (layer && layer.hasProcesses && state.activeStepIdx < layer.steps.length - 1) {
        openLayerMode(layer.id, state.activeStepIdx + 1);
      }
    } else if (state.mode === 'assembly' && state.assemblyStepIdx < ASSEMBLY_STEPS.length - 1) {
      openAssemblyMode(state.assemblyStepIdx + 1);
    }
  } else if (e.key === 'ArrowLeft') {
    if (state.mode === 'layer' && state.activeStepIdx > 0) {
      openLayerMode(state.activeLayerId, state.activeStepIdx - 1);
    } else if (state.mode === 'assembly' && state.assemblyStepIdx > 0) {
      openAssemblyMode(state.assemblyStepIdx - 1);
    }
  }
});

window.addEventListener('resize', updateCameraViewportOffset);
window.addEventListener('orientationchange', () => setTimeout(updateCameraViewportOffset, 120));
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateCameraViewportOffset);
}
updateCameraViewportOffset();

const clock = new THREE.Clock();
const tmpV = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());

  if (promoDirector.isActive()) {
    promoDirector.update(dt);
    camera.updateMatrixWorld();
    globalSunDirView.value.copy(KEY_POS).normalize().transformDirection(camera.matrixWorldInverse);
    renderer.render(scene, camera);
    return;
  }

  if (camGoal.active) {
    const k = Math.min(1, dt * 6.0);
    camera.position.lerp(camGoal.pos, k);
    controls.target.lerp(camGoal.tgt, k);
    if (camera.position.distanceTo(camGoal.pos) < 0.0025) camGoal.active = false;
  }

  state.explodeCur += (state.explodeTarget - state.explodeCur) * Math.min(1, dt * 8.0);
  updateCakeMeshes();

  if (activeStepController && activeStepController.update) {
    activeStepController.update(dt, state.paused || isUserScrubbing);
    if (activeStepController.getProgress && !isUserScrubbing) {
      updateTimelineHUD(activeStepController.getProgress());
    }
  }

  controls.update();
  camera.updateMatrixWorld();
  globalSunDirView.value.copy(KEY_POS).normalize().transformDirection(camera.matrixWorldInverse);

  if (calloutElements.length && calloutsLayer.style.display !== 'none') {
    const w = canvasContainer.clientWidth;
    const h = canvasContainer.clientHeight;
    calloutElements.forEach(({ el, object }) => {
      const parentVis = object.parent ? object.parent.visible : true;
      if (!parentVis) { el.style.opacity = '0'; return; }
      object.getWorldPosition(tmpV);
      tmpV.project(camera);
      const vis = tmpV.z < 1;
      el.style.opacity = vis ? '1' : '0';
      if (vis) {
        el.style.left = `${(tmpV.x * 0.5 + 0.5) * w}px`;
        el.style.top = `${(-tmpV.y * 0.5 + 0.5) * h}px`;
      }
    });
  }

  renderer.render(scene, camera);
}

const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('promo') === '1') {
  launchPromoShowreel(urlParams.get('fmt') === '9:16' ? '9:16' : '16:9');
} else {
  openCakeMode('cake');
}
animate();
