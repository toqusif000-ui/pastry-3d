import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { DRACOLoader } from './vendor/DRACOLoader.js';
import { CATALOG_GALLERY_CAKES, CAKE_META, LAYERS, ASSEMBLY_STEPS } from './techcard-data.js?v=31';
import {
  globalSunDirView,
  upgradePastryScene,
  createSpongeIngredientsScene,
  createSpongeWhipScene,
  createSpongeFoldScene,
  createSpongeBakeScene,
  createSpongeSliceScene,
} from './process-scenes.js?v=31';
import { createKeynotePromoDirector } from './promo-reel.js?v=28';

// ── Monoline Cozy Patisserie Icons ──
const ICONS = {
  layers: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 6L9 2.8L15.4 6L9 9.2L2.6 6Z"/><path d="M2.6 9.8L9 13L15.4 9.8"/><path d="M2.6 13.3L9 16.2L15.4 13.3"/></svg>`,
  explode: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.5v4"/><polyline points="6.8 4.5 9 2.3 11.2 4.5"/><path d="M9 15.5v-4"/><polyline points="6.8 13.5 9 15.7 11.2 13.5"/><line x1="3.5" y1="9" x2="14.5" y2="9"/></svg>`,
  assembly: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><ellipse cx="9" cy="5.4" rx="5.8" ry="2.2"/><path d="M3.2 5.4V12.6C3.2 13.9 5.8 14.9 9 14.9C12.2 14.9 14.8 13.9 14.8 12.6V5.4"/><path d="M3.2 9C3.2 10.3 5.8 11.3 9 11.3C12.2 11.3 14.8 10.3 14.8 9"/></svg>`,
  bowl: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 8.2h12.4c-.4 3.8-2.8 6.2-6.2 6.2S3.2 12 2.8 8.2Z"/><path d="M6.2 4.8c0-1 .8-1.7 1.8-1.7s1.8.7 1.8 1.7"/></svg>`,
  chef: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 14.5h7v-3.2c1.4-.5 2.3-1.8 2.3-3.2 0-1.9-1.5-3.3-3.3-3.3-.4-1.2-1.4-2-2.5-2s-2.1.8-2.5 2c-1.8 0-3.3 1.4-3.3 3.3 0 1.4.9 2.7 2.3 3.2v3.2Z"/></svg>`,
  play: `<svg viewBox="0 0 16 16" fill="currentColor"><polygon points="4.5,2.8 13.2,8 4.5,13.2"/></svg>`,
  pause: `<svg viewBox="0 0 16 16" fill="currentColor"><rect x="3.8" y="3" width="3" height="10" rx="0.8"/><rect x="9.2" y="3" width="3" height="10" rx="0.8"/></svg>`,
  replay: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3.8 9a5.2 5.2 0 1 0 1.5-3.7"/><polyline points="3.5 2.6 3.6 5.6 6.6 5.5"/></svg>`,
  arrowRight: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="8" x2="13" y2="8"/><polyline points="9 4 13 8 9 12"/></svg>`,
  arrowLeft: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><line x1="13" y1="8" x2="3" y2="8"/><polyline points="7 4 3 8 7 12"/></svg>`,
};

function ruPlural(n, forms) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return forms[2];
  if (b > 1 && b < 5) return forms[1];
  if (b === 1) return forms[0];
  return forms[2];
}

// ── DOM References ──
const appShell = document.getElementById('app-shell');
const topbarEl = document.querySelector('.cz-topbar');
const canvasContainer = document.getElementById('canvas-container');
const calloutsLayer = document.getElementById('callouts-layer');
const hoverPillEl = document.getElementById('hover-pill');
const hoverPillTitle = document.getElementById('hover-pill-title');
const hoverPillSub = document.getElementById('hover-pill-sub');
const loaderEl = document.getElementById('stage-loader');
const loaderTextEl = document.getElementById('stage-loader-text');

const cozyUiEl = document.getElementById('cozy-ui');
const scrimEl = document.getElementById('cz-scrim');
const backBtnEl = document.getElementById('cz-back-btn');
const backLabelEl = document.getElementById('cz-back-label');
const identityBtnEl = document.getElementById('cz-identity-btn');
const idBadgeEl = document.getElementById('cz-id-badge');
const idKickerEl = document.getElementById('cz-id-kicker');
const idTitleEl = document.getElementById('cz-id-title');

const cakesBtnEl = document.getElementById('cz-cakes-btn');
const econBtnEl = document.getElementById('cz-econ-btn');
const btnPromo = document.getElementById('btn-promo');

const zoomInBtn = document.getElementById('cz-zoom-in');
const zoomOutBtn = document.getElementById('cz-zoom-out');
const zoomPctEl = document.getElementById('cz-zoom-pct');
const camResetBtn = document.getElementById('cz-cam-reset');
const btnAutorotate = document.getElementById('btn-autorotate');
const cutawayPodBtn = document.getElementById('cz-cutaway-pod');
const cutawayLblEl = document.getElementById('cz-cutaway-lbl');

const layerDrawerEl = document.getElementById('cz-layer-drawer');
const layerListEl = document.getElementById('cz-layer-list');
const stackBackWholeBtn = document.getElementById('cz-stack-back-whole');
const cakesDrawerEl = document.getElementById('cz-cakes-drawer');
const cakesGridEl = document.getElementById('cz-cakes-grid');
const econModalEl = document.getElementById('cz-econ-modal');
const econBodyEl = document.getElementById('cz-econ-body');
const bottomDockEl = document.getElementById('cz-bottom-dock');

// ── Cozy Art-Gallery State ──
const state = {
  mode: 'cake', // 'cake' | 'gallery_cake' | 'layer' | 'assembly'
  galleryCakeId: 'raffaello',
  activeLayerId: null,
  layerSubView: 'overview', // 'overview' | 'ingredients' | 'cook'
  activeStepIdx: 0,
  activeCamId: 'hero',
  soloIngIdx: -1,
  checkedIngs: {}, // { [layerId]: Set<number> }
  paused: false,
  assemblyStepIdx: 0,
  explodeTarget: 0.16,
  explodeCur: 0.16,
  cutaway: true,
  autoRotate: false,
  highlightedLayerId: null,
  activeDrawer: null, // 'layers' | 'cakes' | 'econ' | null
  interactedOnce: false,
};

// ── Three.js Hardware-MSAA Renderer (60–120 FPS Tablet & Desktop) ──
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
scene.background = null; // Reveal warm sunlit cozy gallery backdrop!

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

// Full-Screen Unobstructed Camera with Aspect-Aware FOV (fits Portrait & Landscape identically!)
const camera = new THREE.PerspectiveCamera(27, 1, 0.005, 14.0);
camera.position.set(0.22, 0.19, 0.30);
let promoDirector = null;

function computeResponsiveGalleryFov(w, h) {
  const aspect = w / Math.max(1, h);
  const baseFov = 27.5;
  if (aspect < 1.15) {
    // Reserve generous horizontal gallery margins & right-edge Zoom Pod clearance on Portrait tablets & phones!
    const targetHalfTan = Math.tan(THREE.MathUtils.degToRad(baseFov * 0.5)) * 1.32;
    return THREE.MathUtils.clamp(
      THREE.MathUtils.radToDeg(2 * Math.atan(targetHalfTan / Math.max(0.42, aspect))),
      27.5,
      58
    );
  }
  return baseFov;
}

function updateCameraViewportOffset() {
  const w = canvasContainer.clientWidth || window.innerWidth;
  const h = canvasContainer.clientHeight || window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  const inPromo = promoDirector && promoDirector.isActive();
  if (inPromo) {
    camera.clearViewOffset();
  } else {
    camera.fov = computeResponsiveGalleryFov(w, h);
    // Measure actual live topbar and bottom-dock heights so 3D subject is ALWAYS centered in the open window between them!
    const topH = (topbarEl && topbarEl.offsetHeight) ? topbarEl.offsetHeight + 16 : 58;
    const botH = (bottomDockEl && bottomDockEl.offsetHeight) ? bottomDockEl.offsetHeight + 18 : 84;
    const shiftY = THREE.MathUtils.clamp(Math.round((botH - topH) * 0.50), 0, Math.round(h * 0.24));
    camera.setViewOffset(w, h, 0, shiftY, w, h);
  }
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.rotateSpeed = 0.85;
controls.zoomSpeed = 1.12;
controls.minDistance = 0.065;
controls.maxDistance = 1.75;
controls.maxPolarAngle = Math.PI * 0.90;
controls.minPolarAngle = 0.06;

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
  shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), sMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.set(0.010, -0.0022, 0.008);
} else {
  const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.15 });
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
const galleryCakeCache = {};

let activeStepController = null;
let activeStepDef = null;
let calloutElements = [];
let loadToken = 0;

let scrubberInputEl = null;
let phaseCaptionEl = null;
let phasePctEl = null;
let isUserScrubbing = false;

// ── Smooth Camera Fly & Dedicated Zoom Pod Controller ──
const camGoal = {
  pos: new THREE.Vector3(0.22, 0.19, 0.30),
  tgt: new THREE.Vector3(0, 0.056, 0),
  active: false,
};
let heroRefPos = new THREE.Vector3(0.22, 0.19, 0.30);
let heroRefTgt = new THREE.Vector3(0, 0.056, 0);
let baseCamDist = heroRefPos.distanceTo(heroRefTgt);
let zoomTargetDist = null; // smooth dolly distance target
let zoomHoldDir = 0; // +1 zoom in, -1 zoom out while holding button

function flyCamera(px, py, pz, tx = 0, ty = 0.055, tz = 0, saveAsResetRef = true) {
  camGoal.pos.set(px, py, pz);
  camGoal.tgt.set(tx, ty, tz);
  camGoal.active = true;
  zoomTargetDist = null;
  if (saveAsResetRef) {
    heroRefPos.copy(camGoal.pos);
    heroRefTgt.copy(camGoal.tgt);
    baseCamDist = Math.max(0.05, heroRefPos.distanceTo(heroRefTgt));
  }
}

controls.addEventListener('start', () => {
  camGoal.active = false;
  zoomTargetDist = null;
  if (!state.interactedOnce) {
    state.interactedOnce = true;
    const hint = bottomDockEl.querySelector('.cz-micro-hint');
    if (hint) hint.style.display = 'none';
  }
});

function nudgeZoomByFactor(factor) {
  camGoal.active = false;
  const curDist = zoomTargetDist ?? camera.position.distanceTo(controls.target);
  zoomTargetDist = THREE.MathUtils.clamp(curDist * factor, controls.minDistance, controls.maxDistance);
}

function bindHoldZoom(btn, dir) {
  let holdStarted = false;
  let holdTimer = null;
  const stopHold = () => {
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = null;
    if (!holdStarted && zoomHoldDir === 0) return;
    zoomHoldDir = 0;
    holdStarted = false;
  };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    camGoal.active = false;
    holdStarted = false;
    nudgeZoomByFactor(dir > 0 ? 0.80 : 1.25);
    holdTimer = setTimeout(() => {
      holdStarted = true;
      zoomTargetDist = null;
      zoomHoldDir = dir;
    }, 180);
  });
  window.addEventListener('pointerup', stopHold);
  btn.addEventListener('pointercancel', stopHold);
  btn.addEventListener('pointerleave', stopHold);
}
bindHoldZoom(zoomInBtn, +1);
bindHoldZoom(zoomOutBtn, -1);

camResetBtn.addEventListener('click', () => {
  flyCamera(heroRefPos.x, heroRefPos.y, heroRefPos.z, heroRefTgt.x, heroRefTgt.y, heroRefTgt.z, false);
});

btnAutorotate.addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  controls.autoRotateSpeed = 1.05;
  btnAutorotate.classList.toggle('active', state.autoRotate);
});

cutawayPodBtn.addEventListener('click', async () => {
  if (state.mode !== 'cake' && state.mode !== 'assembly') return;
  state.cutaway = !state.cutaway;
  if (!state.cutaway) await ensureCakeLoaded(true);
  syncTopAndPodUI();
  renderBottomDock();
});

function updateZoomReadout() {
  const d = Math.max(0.03, camera.position.distanceTo(controls.target));
  let pct = THREE.MathUtils.clamp(Math.round((baseCamDist / d) * 100), 35, 380);
  if (Math.abs(pct - 100) <= 1 && zoomTargetDist === null && zoomHoldDir === 0) pct = 100;
  const txt = `${pct}%`;
  if (zoomPctEl.textContent !== txt) zoomPctEl.textContent = txt;
}

// ── Lighting & Loader Helpers ──
function applyLightingProfile(profile, warmBoost = 0.0) {
  if (profile === 'process') {
    keyLight.intensity = 2.18 + warmBoost * 0.16;
    fillLight.intensity = 0.46 - warmBoost * 0.08;
    hemiLight.intensity = 0.34;
    rimLight.intensity = 1.32 + warmBoost * 0.22;
    scene.environmentIntensity = 0.68;
    renderer.toneMappingExposure = 1.10;
  } else {
    keyLight.intensity = 2.08 + warmBoost * 0.14;
    fillLight.intensity = 0.74 - warmBoost * 0.08;
    hemiLight.intensity = 0.48;
    rimLight.intensity = 1.18 + warmBoost * 0.18;
    scene.environmentIntensity = 0.76;
    renderer.toneMappingExposure = 1.14;
  }
}

function showLoader(msg) {
  loaderTextEl.textContent = msg;
  loaderEl.classList.remove('hidden');
}
function hideLoader() {
  loaderEl.classList.add('hidden');
}

// ── Whole Hero Cake Loading & Explosion Targets ──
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
    showLoader('Загрузка 3D-торта «Малиновый Рафаэлло»…');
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
  const isCakeShown = state.mode === 'cake' || state.mode === 'assembly';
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
        m.emissive.setHex(isHi ? 0x421808 : 0x000000);
        m.emissiveIntensity = isHi ? 0.45 : 0.0;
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

function cakeCamForExplode(exp, saveRef = true) {
  // Full-cake gallery framing: guarantees >= 85px clearance below topbar & above bottom dock at 0%..100% explode!
  flyCamera(
    0.292 + exp * 0.175,
    0.218 + exp * 0.145,
    0.405 + exp * 0.285,
    0,
    0.055 + exp * 0.082,
    0,
    saveRef
  );
}

// ============================================================================
// POPOVER / DRAWER MANAGEMENT (Cascading 7-Layer Stack, 6 Cakes, Economics)
// ============================================================================
function setDrawer(name) {
  state.activeDrawer = state.activeDrawer === name ? null : name;
  const isSidePeek = state.activeDrawer === 'layers' && state.mode === 'cake' && window.innerWidth >= 960;
  cozyUiEl.classList.toggle('cz-drawer-open', Boolean(state.activeDrawer));
  scrimEl.classList.toggle('hidden', !state.activeDrawer || isSidePeek);
  layerDrawerEl.classList.toggle('hidden', state.activeDrawer !== 'layers');
  layerDrawerEl.classList.toggle('cake-side-peek', state.mode === 'cake');
  cakesDrawerEl.classList.toggle('hidden', state.activeDrawer !== 'cakes');
  econModalEl.classList.toggle('hidden', state.activeDrawer !== 'econ');

  cakesBtnEl.classList.toggle('active', state.activeDrawer === 'cakes');
  econBtnEl.classList.toggle('active', state.activeDrawer === 'econ');
  const openLayersBtn = bottomDockEl.querySelector('#cz-open-layers');
  if (openLayersBtn) openLayersBtn.classList.toggle('open', state.activeDrawer === 'layers');

  if (state.activeDrawer === 'layers') renderLayerStackDrawer();
  if (state.activeDrawer === 'cakes') renderCakesGalleryDrawer();
  if (state.activeDrawer === 'econ') renderEconModal();
}

function closeAllDrawers() {
  if (!state.activeDrawer) return;
  state.activeDrawer = null;
  cozyUiEl.classList.remove('cz-drawer-open');
  scrimEl.classList.add('hidden');
  layerDrawerEl.classList.add('hidden');
  cakesDrawerEl.classList.add('hidden');
  econModalEl.classList.add('hidden');
  cakesBtnEl.classList.remove('active');
  econBtnEl.classList.remove('active');
  const openLayersBtn = bottomDockEl.querySelector('#cz-open-layers');
  if (openLayersBtn) openLayersBtn.classList.remove('open');
}

scrimEl.addEventListener('click', closeAllDrawers);
document.getElementById('cz-close-layers').addEventListener('click', closeAllDrawers);
document.getElementById('cz-close-cakes').addEventListener('click', closeAllDrawers);
document.getElementById('cz-close-econ').addEventListener('click', closeAllDrawers);

cakesBtnEl.addEventListener('click', () => setDrawer('cakes'));
econBtnEl.addEventListener('click', () => setDrawer('econ'));

identityBtnEl.addEventListener('click', () => {
  // When inside a solo layer, tapping the top-left pill opens the 7-Layer switcher; on whole cake, opens 6-Cake Gallery!
  if (state.mode === 'layer') setDrawer('layers');
  else setDrawer('cakes');
});

backBtnEl.addEventListener('click', () => {
  closeAllDrawers();
  if (state.mode === 'layer' && state.layerSubView !== 'overview') {
    openLayerOverview(state.activeLayerId);
  } else {
    openCakeMode();
  }
});

stackBackWholeBtn.addEventListener('click', () => {
  closeAllDrawers();
  openCakeMode();
});

function renderLayerStackDrawer() {
  stackBackWholeBtn.classList.toggle('hidden', state.mode === 'cake');
  layerListEl.innerHTML = LAYERS.map((l, idx) => {
    const isAct = state.mode === 'layer' && state.activeLayerId === l.id;
    return `
      <button class="cz-layer-item ${isAct ? 'active' : ''}" data-layer="${l.id}" style="animation-delay:${idx * 26}ms" type="button">
        <span class="cz-li-num">${l.num}</span>
        <span class="cz-li-swatch" style="background:${l.accent}"></span>
        <div class="cz-li-body">
          <div class="cz-li-title-row">
            <span class="cz-li-name">${l.name}</span>
            ${l.hasProcesses ? `<span class="cz-li-tag3d">3D-процессы</span>` : ''}
          </div>
          <div class="cz-li-sub">${l.badge}</div>
        </div>
        <span class="cz-li-right">${l.cost} <span>→</span></span>
      </button>
    `;
  }).join('');

  layerListEl.querySelectorAll('.cz-layer-item').forEach((btn) => {
    const lid = btn.dataset.layer;
    btn.addEventListener('mouseenter', () => {
      if (state.mode === 'cake') state.highlightedLayerId = lid;
    });
    btn.addEventListener('mouseleave', () => {
      if (state.highlightedLayerId === lid) state.highlightedLayerId = null;
    });
    btn.addEventListener('click', () => {
      state.highlightedLayerId = null;
      closeAllDrawers();
      openLayerOverview(lid);
    });
  });
}

function renderCakesGalleryDrawer() {
  cakesGridEl.innerHTML = CATALOG_GALLERY_CAKES.map((ck) => {
    const isAct = (state.mode !== 'gallery_cake' && ck.id === 'raffaello') || (state.mode === 'gallery_cake' && state.galleryCakeId === ck.id);
    const palHtml = (ck.palette || []).map((hex) => `<i style="background:${hex}"></i>`).join('');
    return `
      <button class="cz-cake-card ${isAct ? 'active' : ''}" data-cake="${ck.id}" type="button">
        <div class="cz-cc-top">
          <span class="cz-cc-num">Торт ${ck.num}</span>
          <span class="cz-cc-badge ${ck.isInteractiveHero ? 'hero' : ''}">${ck.isInteractiveHero ? '★ Послойный 3D' : '3D-витрина'}</span>
        </div>
        <strong class="cz-cc-title">${ck.title}</strong>
        <span class="cz-cc-sub">${ck.sub}</span>
        <div class="cz-cc-foot">
          <span class="cz-cc-pal">${palHtml}</span>
          <span>${ck.dims} · ${ck.cost}</span>
        </div>
      </button>
    `;
  }).join('');

  cakesGridEl.querySelectorAll('.cz-cake-card').forEach((card) => {
    card.addEventListener('click', () => {
      const cid = card.dataset.cake;
      closeAllDrawers();
      if (cid === 'raffaello') openCakeMode();
      else openGalleryPreviewCake(cid);
    });
  });
}

function renderEconModal() {
  econBodyEl.innerHTML = `
    <div class="calc-cards" style="margin-bottom:12px">
      <div class="calc-card wide">
        <small>Себестоимость продуктов на торт (${CAKE_META.weight} · ${CAKE_META.dimensions})</small>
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

// ============================================================================
// TOP BAR & ZOOM POD UI SYNC
// ============================================================================
function syncTopAndPodUI() {
  const showCutBtn = state.mode === 'cake' || state.mode === 'assembly';
  cutawayPodBtn.classList.toggle('hidden', !showCutBtn);
  cutawayPodBtn.classList.toggle('active', state.cutaway);
  cutawayLblEl.textContent = state.cutaway ? 'Разрез' : 'Целый';
  cutawayPodBtn.title = state.cutaway ? 'Сейчас разрез 270° — нажми для целого 360°' : 'Сейчас целый торт — нажми для разреза 270°';

  // Hide Raffaello's 1 102 ₽ pill when previewing another cake from the 6-cake gallery so prices never conflict!
  econBtnEl.classList.toggle('hidden', state.mode === 'gallery_cake');

  if (state.mode === 'cake') {
    backBtnEl.classList.add('hidden');
    idBadgeEl.textContent = 'Б';
    idBadgeEl.style.background = '';
    idBadgeEl.style.color = '';
    idKickerEl.textContent = `Библиотека кондитера · ${CAKE_META.dimensions} · ${CAKE_META.weight}`;
    idTitleEl.textContent = CAKE_META.title;
  } else if (state.mode === 'assembly') {
    backBtnEl.classList.remove('hidden');
    backLabelEl.textContent = 'Весь торт';
    idBadgeEl.textContent = 'Б';
    idBadgeEl.style.background = '';
    idBadgeEl.style.color = '';
    idKickerEl.textContent = `Пошаговая сборка · ${state.assemblyStepIdx + 1} / ${ASSEMBLY_STEPS.length}`;
    idTitleEl.textContent = CAKE_META.title;
  } else if (state.mode === 'gallery_cake') {
    const ck = CATALOG_GALLERY_CAKES.find((x) => x.id === state.galleryCakeId) || CATALOG_GALLERY_CAKES[0];
    backBtnEl.classList.remove('hidden');
    backLabelEl.textContent = 'К Рафаэлло';
    idBadgeEl.textContent = ck.num;
    idBadgeEl.style.background = '';
    idBadgeEl.style.color = '';
    idKickerEl.textContent = `3D-коллекция · ${ck.dims}`;
    idTitleEl.textContent = ck.title;
  } else if (state.mode === 'layer') {
    const layer = LAYERS.find((l) => l.id === state.activeLayerId) || LAYERS[0];
    backBtnEl.classList.remove('hidden');
    backLabelEl.textContent = state.layerSubView === 'overview' ? 'Весь торт' : 'К слою';
    idBadgeEl.textContent = layer.num;
    idBadgeEl.style.background = layer.accent;
    idBadgeEl.style.color = (layer.id === 'confit') ? '#fff5f7' : '#221719';
    const subTag = state.layerSubView === 'ingredients'
      ? 'Разбор ингредиентов'
      : (state.layerSubView === 'cook' ? `Приготовление · шаг ${state.activeStepIdx + 1} из ${layer.steps.length}` : `Слой ${layer.num} из 07 · выбрать другой`);
    idKickerEl.textContent = subTag;
    idTitleEl.textContent = layer.name;
  }
}

// ============================================================================
// NAVIGATION MODES: WHOLE CAKE / 6-CAKE GALLERY / SOLO LAYER / INGREDIENTS / COOK
// ============================================================================
async function openCakeMode() {
  loadToken++;
  await ensureCakeLoaded();
  clearStepStage();

  state.mode = 'cake';
  state.galleryCakeId = 'raffaello';
  state.activeLayerId = null;
  state.highlightedLayerId = null;
  hoverPillEl.classList.remove('visible');

  applyLightingProfile('cake');
  shadowFloor.visible = true;
  shadowFloor.position.y = -0.0022;

  cakeCamForExplode(state.explodeTarget, true);
  syncTopAndPodUI();
  renderBottomDock();
}

async function openGalleryPreviewCake(cakeId) {
  const ck = CATALOG_GALLERY_CAKES.find((c) => c.id === cakeId);
  if (!ck || ck.id === 'raffaello') return openCakeMode();

  const myToken = ++loadToken;
  state.mode = 'gallery_cake';
  state.galleryCakeId = cakeId;
  state.activeLayerId = null;
  cakeRoot.visible = false;
  hoverPillEl.classList.remove('visible');
  clearStepStage();
  syncTopAndPodUI();
  renderBottomDock();

  applyLightingProfile('cake');
  showLoader(`Загрузка 3D-торта «${ck.title}»…`);
  if (!galleryCakeCache[ck.id]) {
    const g = await gltfLoader.loadAsync(ck.glb);
    const upg = upgradePastryScene(g, maxAniso, false);
    if (ck.id === 'snickers') {
      const peanutMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#c88b47'),
        roughness: 0.44,
        metalness: 0.0,
        clearcoat: 0.18,
        clearcoatRoughness: 0.36,
        sheen: 0.20,
        sheenColor: new THREE.Color('#f2c88b'),
      });
      const nuts = [];
      upg.traverse((m) => {
        if (m.isMesh && m.name && m.name.startsWith('Cat2_Nut_')) nuts.push(m);
      });
      nuts.forEach((m, idx) => {
        m.material = peanutMat;
        m.scale.set(m.scale.x * 1.04, m.scale.y * 2.55, m.scale.z * 1.06);
        m.position.y -= 0.0006;
        m.rotation.x += ((idx % 3) - 1) * 0.11;
        m.rotation.z += (((idx + 1) % 3) - 1) * 0.09;
      });
      if (nuts[0] && nuts[0].parent) {
        const parent = nuts[0].parent;
        const extraAngles = [0.25, 1.05, 1.85, 2.55, 3.35, 4.12, 4.88, 5.62];
        extraAngles.forEach((ang, k) => {
          const extra = nuts[k % nuts.length].clone();
          const rad = 0.044 + (k % 3) * 0.0075;
          extra.position.set(Math.cos(ang) * rad, 0.0978, Math.sin(ang) * rad);
          extra.rotation.set(((k % 3) - 1) * 0.13, ang + 0.7, (((k + 2) % 3) - 1) * 0.10);
          parent.add(extra);
        });
      }
    }
    galleryCakeCache[ck.id] = upg;
  }
  if (myToken !== loadToken) return;
  hideLoader();

  const clone = galleryCakeCache[ck.id].clone(true);
  stepStageRoot.add(clone);
  shadowFloor.visible = true;
  shadowFloor.position.y = -0.0022;
  activeStepController = {
    root: clone,
    update(dt) { clone.rotation.y += dt * 0.24; },
  };
  flyCamera(0.270, 0.208, 0.365, 0, 0.048, 0, true);
}

async function openAssemblyMode(stepIdx = 0) {
  loadToken++;
  await ensureCakeLoaded();
  clearStepStage();

  state.mode = 'assembly';
  state.activeLayerId = null;
  state.assemblyStepIdx = Math.max(0, Math.min(stepIdx, ASSEMBLY_STEPS.length - 1));
  state.explodeTarget = 0.0;
  state.explodeCur = 0.0;
  hoverPillEl.classList.remove('visible');

  applyLightingProfile('cake');
  shadowFloor.visible = true;
  shadowFloor.position.y = -0.0022;

  flyCamera(0.285, 0.215, 0.395, 0, 0.054, 0, true);
  syncTopAndPodUI();
  renderBottomDock();
}

async function mountStandaloneLayerMesh(layer, myToken) {
  showLoader(`Подача слоя «${layer.name}»…`);
  if (!standalonePartCache[layer.id]) {
    const holder = new THREE.Group();
    const gMain = await gltfLoader.loadAsync(layer.previewGlb);
    const mainMesh = upgradePastryScene(gMain, maxAniso, false);
    if (layer.extraGlb) {
      const gExtra = await gltfLoader.loadAsync(layer.extraGlb);
      const extraMesh = upgradePastryScene(gExtra, maxAniso, false);
      mainMesh.position.y = 0.0026;
      holder.add(extraMesh, mainMesh);
    } else {
      holder.add(mainMesh);
    }
    standalonePartCache[layer.id] = holder;
  }
  if (myToken !== loadToken) return null;
  hideLoader();

  const clone = standalonePartCache[layer.id].clone(true);
  // Gentle elevated gallery float so you can admire top, side, and underside 360°!
  clone.position.y = 0.010;
  stepStageRoot.add(clone);
  shadowFloor.visible = true;
  shadowFloor.position.y = -0.0015;

  let floatPhase = 0;
  activeStepController = {
    root: clone,
    update(dt) {
      floatPhase += dt;
      clone.rotation.y += dt * 0.20;
      clone.position.y = 0.010 + Math.sin(floatPhase * 1.6) * 0.0018;
    },
  };
  return clone;
}

// 1. ISOLATED SINGLE 3D LAYER GALLERY OVERVIEW (Immediate action card: «Разобрать ингредиенты» & «Приготовить»)
async function openLayerOverview(layerId) {
  const layer = LAYERS.find((l) => l.id === layerId);
  if (!layer) return;

  const myToken = ++loadToken;
  state.mode = 'layer';
  state.activeLayerId = layerId;
  state.layerSubView = 'overview';
  state.activeCamId = 'hero';
  state.soloIngIdx = -1;
  state.highlightedLayerId = null;
  hoverPillEl.classList.remove('visible');

  cakeRoot.visible = false;
  clearStepStage();
  applyLightingProfile('cake');

  syncTopAndPodUI();
  renderBottomDock();

  const mounted = await mountStandaloneLayerMesh(layer, myToken);
  if (!mounted) return;

  const sc = layer.soloCam || { pos: [0.155, 0.142, 0.215], tgt: [0, 0.014, 0] };
  flyCamera(sc.pos[0], sc.pos[1], sc.pos[2], sc.tgt[0], sc.tgt[1] + 0.010, sc.tgt[2], true);
}

// 2. INTERACTIVE INGREDIENT BREAKDOWN («Разобрать ингредиенты»)
async function openLayerIngredients(layerId) {
  const layer = LAYERS.find((l) => l.id === layerId);
  if (!layer) return;

  // For Coconut Sponge: load the full 3D 8-Bowl Walnut Mise-en-Scène Board!
  if (layer.hasProcesses) {
    return openSponge3DStep(0, 'ingredients');
  }

  const myToken = ++loadToken;
  state.mode = 'layer';
  state.activeLayerId = layerId;
  state.layerSubView = 'ingredients';
  state.soloIngIdx = -1;
  if (!state.checkedIngs[layerId]) state.checkedIngs[layerId] = new Set();

  cakeRoot.visible = false;
  clearStepStage();
  applyLightingProfile('cake');

  syncTopAndPodUI();
  renderBottomDock();

  const mounted = await mountStandaloneLayerMesh(layer, myToken);
  if (!mounted) return;

  const base = layer.soloCam || { pos: [0.16, 0.145, 0.22], tgt: [0, 0.008, 0] };
  flyCamera(base.pos[0] * 1.22, base.pos[1] * 1.24, base.pos[2] * 1.22, 0, (base.tgt[1] || 0.006) + 0.008, 0, true);
}

// 3. STEP-BY-STEP LAYER COOKING («Приготовить»)
async function openLayerCooking(layerId, stepIdx = 0) {
  const layer = LAYERS.find((l) => l.id === layerId);
  if (!layer) return;

  // For Coconut Sponge: launch 3D animated culinary process steps (starting at step 1 Whip if coming from overview/ingredients, or stepIdx)!
  if (layer.hasProcesses) {
    return openSponge3DStep(stepIdx, 'cook');
  }

  const myToken = ++loadToken;
  state.mode = 'layer';
  state.activeLayerId = layerId;
  state.layerSubView = 'cook';
  state.activeStepIdx = Math.max(0, Math.min(stepIdx, layer.steps.length - 1));

  const step = layer.steps[state.activeStepIdx];
  applyLightingProfile('cake', step.isWarm ? 0.8 : 0.0);

  // Reuse already mounted solo mesh if same layer is already on stage, otherwise mount it cleanly!
  if (!activeStepController || !stepStageRoot.children.length) {
    cakeRoot.visible = false;
    clearStepStage();
    const mounted = await mountStandaloneLayerMesh(layer, myToken);
    if (!mounted) return;
  }

  const rawCm = step.cam || [0.155, 0.145, 0.218, 0, 0.006, 0];
  const dist = Math.hypot(rawCm[0], rawCm[1], rawCm[2]);
  const boost = dist < 0.235 ? (0.245 / Math.max(0.05, dist)) : 1.05;
  flyCamera(rawCm[0] * boost, rawCm[1] * boost, rawCm[2] * boost, rawCm[3], rawCm[4] + 0.008, rawCm[5], true);
  syncTopAndPodUI();
  renderBottomDock();
}

// Full 3D Process Studio for «01 · Кокосовый бисквит»
async function openSponge3DStep(stepIdx = 0, subMode = 'cook') {
  const layer = LAYERS.find((l) => l.id === 'sponge');
  const myToken = ++loadToken;

  state.mode = 'layer';
  state.activeLayerId = 'sponge';
  state.layerSubView = subMode;
  state.activeStepIdx = Math.max(0, Math.min(stepIdx, layer.steps.length - 1));
  state.activeCamId = 'hero';
  state.soloIngIdx = -1;
  state.paused = false;
  hoverPillEl.classList.remove('visible');

  cakeRoot.visible = false;
  clearStepStage();

  const step = layer.steps[state.activeStepIdx];
  activeStepDef = step;
  applyLightingProfile('process', step.isWarm ? 0.75 : 0.0);

  syncTopAndPodUI();
  renderBottomDock();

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
  shadowFloor.visible = true;
  shadowFloor.position.y = ctrl.shadowY ?? -0.018;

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
      el.addEventListener('click', () => toggleSpongeSoloIng(a.index));
      calloutsLayer.appendChild(el);
      calloutElements.push({ el, object: a.object, index: a.index });
    });
    calloutsLayer.style.display = 'block';
  }

function adaptProcessCamForAspect(pos, tgt) {
  const w = canvasContainer.clientWidth || window.innerWidth;
  const h = canvasContainer.clientHeight || window.innerHeight;
  const aspect = w / Math.max(1, h);
  if (aspect >= 1.05) return pos;
  const pull = 1.19;
  return [
    tgt[0] + (pos[0] - tgt[0]) * pull,
    tgt[1] + (pos[1] - tgt[1]) * pull,
    tgt[2] + (pos[2] - tgt[2]) * pull,
  ];
}

  const heroPreset = (step.cameras && step.cameras[0]) || { pos: ctrl.camPos, tgt: ctrl.camTgt };
  const adjPos = adaptProcessCamForAspect(heroPreset.pos, heroPreset.tgt);
  flyCamera(...adjPos, ...heroPreset.tgt, true);
  renderBottomDock();
}

function toggleSpongeSoloIng(idx) {
  if (!activeStepController || !activeStepController.toggleSolo) return;
  const solo = activeStepController.toggleSolo(idx);
  state.soloIngIdx = solo;
  calloutsLayer.style.display = solo >= 0 ? 'none' : 'block';
  bottomDockEl.querySelectorAll('[data-ing-chip]').forEach((c) => {
    c.classList.toggle('solo-active', Number(c.dataset.ingChip) === solo);
  });
}

function syncIngHighlightUI(idx) {
  calloutElements.forEach((c) => c.el.classList.toggle('highlighted', c.index === idx));
  bottomDockEl.querySelectorAll('[data-ing-chip]').forEach((ch) => {
    ch.classList.toggle('hovered', Number(ch.dataset.ingChip) === idx);
  });
}

// ============================================================================
// COZY BOTTOM DOCK RENDERER (Adapts cleanly to Whole Cake / Solo Layer / Prep / Cook)
// ============================================================================
function renderBottomDock() {
  scrubberInputEl = null;
  phaseCaptionEl = null;
  phasePctEl = null;

  // ── 1. WHOLE CAKE VIEW ──
  if (state.mode === 'cake') {
    const pct = Math.round(state.explodeTarget * 100);
    const dotsHtml = LAYERS.slice(0, 5).map((l) => `<i style="background:${l.accent}"></i>`).join('');
    bottomDockEl.innerHTML = `
      ${!state.interactedOnce ? `<div class="cz-micro-hint">Тапни на любой слой прямо на 3D-торте или открой стопку слоёв снизу</div>` : ''}
      <div class="cz-dock-pill">
        <button class="cz-btn-layers-trigger" id="cz-open-layers" type="button">
          ${ICONS.layers}
          <span>Выбрать слой · 7</span>
          <span class="cz-swatch-dots">${dotsHtml}</span>
        </button>

        <div class="cz-explode-inline">
          <label for="cz-exp-slider" id="cz-exp-toggle" title="Разнести или собрать ярусы">Разнести</label>
          <input class="atelier-range" id="cz-exp-slider" type="range" min="0" max="100" value="${pct}" />
          <span id="cz-exp-pct">${pct}%</span>
        </div>

        <button class="cz-dock-btn" id="cz-go-assembly" type="button">
          ${ICONS.assembly}
          <span>Сборка · 10</span>
        </button>
      </div>
    `;

    bottomDockEl.querySelector('#cz-open-layers').addEventListener('click', () => setDrawer('layers'));
    const slider = bottomDockEl.querySelector('#cz-exp-slider');
    const pctEl = bottomDockEl.querySelector('#cz-exp-pct');
    slider.addEventListener('input', (e) => {
      const val = Number(e.target.value) / 100;
      state.explodeTarget = val;
      state.explodeCur = val;
      pctEl.textContent = `${Math.round(val * 100)}%`;
      cakeCamForExplode(val, true);
    });
    bottomDockEl.querySelector('#cz-exp-toggle').addEventListener('click', () => {
      const next = state.explodeTarget > 0.15 ? 0.0 : 0.72;
      state.explodeTarget = next;
      slider.value = String(Math.round(next * 100));
      pctEl.textContent = `${Math.round(next * 100)}%`;
      cakeCamForExplode(next, true);
    });
    bottomDockEl.querySelector('#cz-go-assembly').addEventListener('click', () => openAssemblyMode(0));
    return;
  }

  // ── 2. 6-CAKE ART-GALLERY PREVIEW (Snickers, Medovik, etc.) ──
  if (state.mode === 'gallery_cake') {
    const ck = CATALOG_GALLERY_CAKES.find((c) => c.id === state.galleryCakeId) || CATALOG_GALLERY_CAKES[1];
    bottomDockEl.innerHTML = `
      <div class="cz-layer-card">
        <div class="cz-lc-top">
          <div class="cz-lc-title-wrap">
            <span class="cz-lc-num">Торт ${ck.num}</span>
            <strong class="cz-lc-name">${ck.title}</strong>
          </div>
          <span class="cz-lc-meta-pill">${ck.dims} · ${ck.cost}</span>
        </div>
        <p class="cz-lc-desc">${ck.sub}. Вращай и приближай 3D-витрину — полный интерактивный разбор по всем слоям открыт для торта «Малиновый Рафаэлло».</p>
        <div class="cz-lc-actions">
          <button class="cz-dock-btn primary" id="cz-back-raff" type="button">
            <span>★ Открыть послойный разбор «Малиновый Рафаэлло»</span>
          </button>
          <button class="cz-dock-btn" id="cz-other-cakes" type="button">
            <span>Все торты · 6 ▴</span>
          </button>
        </div>
      </div>
    `;
    bottomDockEl.querySelector('#cz-back-raff').addEventListener('click', () => openCakeMode());
    bottomDockEl.querySelector('#cz-other-cakes').addEventListener('click', () => setDrawer('cakes'));
    return;
  }

  // ── 3. STEP-BY-STEP CAKE ASSEMBLY (10 TIERS) ──
  if (state.mode === 'assembly') {
    const idx = state.assemblyStepIdx;
    const total = ASSEMBLY_STEPS.length;
    const st = ASSEMBLY_STEPS[idx];
    bottomDockEl.innerHTML = `
      <div class="cz-layer-card">
        <div class="cz-step-pills-row">
          ${ASSEMBLY_STEPS.map((s, i) => `
            <button class="cz-step-pill ${i === idx ? 'active' : (i < idx ? 'done' : '')}" data-astep="${i}" type="button">
              ${i < idx ? '✓' : String(s.step).padStart(2, '0')}
            </button>
          `).join('')}
        </div>
        <div class="cz-lc-top">
          <div class="cz-lc-title-wrap">
            <span class="cz-lc-num">Ярус ${String(st.step).padStart(2, '0')} / ${total}</span>
            <strong class="cz-lc-name">${st.title}</strong>
          </div>
        </div>
        <p class="cz-lc-desc">${st.text}</p>
        <div class="cz-lc-actions">
          <button class="cz-dock-btn" id="cz-as-prev" ${idx === 0 ? 'disabled' : ''} type="button">${ICONS.arrowLeft}<span>Назад</span></button>
          ${idx < total - 1
            ? `<button class="cz-dock-btn primary" id="cz-as-next" type="button"><span>Следующий ярус</span>${ICONS.arrowRight}</button>`
            : `<button class="cz-dock-btn sage" id="cz-as-done" type="button"><span>✓ Торт собран · К обзору</span></button>`}
          <button class="cz-dock-btn" id="cz-as-inspect" type="button"><span>Открыть этот слой</span></button>
        </div>
      </div>
    `;
    bottomDockEl.querySelectorAll('[data-astep]').forEach((b) => {
      b.addEventListener('click', () => openAssemblyMode(Number(b.dataset.astep)));
    });
    bottomDockEl.querySelector('#cz-as-prev').addEventListener('click', () => { if (idx > 0) openAssemblyMode(idx - 1); });
    const nextBtn = bottomDockEl.querySelector('#cz-as-next');
    if (nextBtn) nextBtn.addEventListener('click', () => openAssemblyMode(idx + 1));
    const doneBtn = bottomDockEl.querySelector('#cz-as-done');
    if (doneBtn) doneBtn.addEventListener('click', () => openCakeMode());
    bottomDockEl.querySelector('#cz-as-inspect').addEventListener('click', () => openLayerOverview(st.highlightId));
    return;
  }

  // ── 4. ISOLATED LAYER MODES (OVERVIEW / INGREDIENTS / COOK) ──
  if (state.mode === 'layer') {
    const layer = LAYERS.find((l) => l.id === state.activeLayerId) || LAYERS[0];

    // 4A: SOLO LAYER OVERVIEW («Единственный слой на экране + Разобрать ингредиенты / Приготовить»)
    if (state.layerSubView === 'overview') {
      const cams = layer.soloCams || [];
      bottomDockEl.innerHTML = `
        <div class="cz-layer-card">
          <div class="cz-lc-top">
            <div class="cz-lc-title-wrap">
              <span class="cz-lc-dot" style="background:${layer.accent}"></span>
              <span class="cz-lc-num">${layer.num}</span>
              <strong class="cz-lc-name">${layer.name}</strong>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              ${cams.length ? `
                <div class="cam-pills">
                  ${cams.map((cm) => `<button class="cam-pill ${state.activeCamId === cm.id ? 'active' : ''}" data-scam="${cm.id}" type="button">${cm.label}</button>`).join('')}
                </div>
              ` : ''}
              <span class="cz-lc-meta-pill">${layer.weightOut || layer.badge} · ${layer.cost}</span>
            </div>
          </div>
          <p class="cz-lc-desc">${layer.summary}</p>
          <div class="cz-lc-actions">
            <button class="cz-dock-btn" id="cz-act-ing" type="button">
              ${ICONS.bowl}
              <span>Разобрать ингредиенты (${layer.ingredients.length})</span>
            </button>
            <button class="cz-dock-btn primary" id="cz-act-cook" type="button">
              ${ICONS.chef}
              <span>Приготовить (${layer.steps.length} ${ruPlural(layer.steps.length, layer.hasProcesses ? ['3D-этап', '3D-этапа', '3D-этапов'] : ['этап', 'этапа', 'этапов'])})</span>
            </button>
            <button class="cz-dock-btn" id="cz-act-switch" type="button" style="flex:0 0 auto">
              ${ICONS.layers}
              <span>Слои ▴</span>
            </button>
          </div>
        </div>
      `;

      bottomDockEl.querySelector('#cz-act-ing').addEventListener('click', () => openLayerIngredients(layer.id));
      // When clicking «Приготовить» on Coconut Sponge from Overview, jump directly to Step 02 (Stand Mixer Whip) or Step 01! Starting at Step 02 (Whip) immediately shows cooking action, while Step 01 is still 1 tap away in the stepper!
      bottomDockEl.querySelector('#cz-act-cook').addEventListener('click', () => {
        openLayerCooking(layer.id, layer.hasProcesses ? 1 : 0);
      });
      bottomDockEl.querySelector('#cz-act-switch').addEventListener('click', () => setDrawer('layers'));
      bottomDockEl.querySelectorAll('[data-scam]').forEach((pill) => {
        pill.addEventListener('click', () => {
          const found = cams.find((c) => c.id === pill.dataset.scam);
          if (found) {
            state.activeCamId = found.id;
            flyCamera(found.pos[0], found.pos[1], found.pos[2], found.tgt[0], found.tgt[1] + 0.010, found.tgt[2], false);
            bottomDockEl.querySelectorAll('[data-scam]').forEach((p) => p.classList.toggle('active', p.dataset.scam === found.id));
          }
        });
      });
      return;
    }

    // 4B: INGREDIENT BREAKDOWN («Разобрать ингредиенты»)
    if (state.layerSubView === 'ingredients') {
      if (layer.hasProcesses) {
        // 3D 8-Bowl Walnut Board for Coconut Sponge
        bottomDockEl.innerHTML = `
          <div class="cz-layer-card">
            <div class="cz-lc-top">
              <div class="cz-lc-title-wrap">
                <span class="cz-lc-dot" style="background:${layer.accent}"></span>
                <strong class="cz-lc-name">3D-мизансцена · ${layer.ingredients.length} продуктов</strong>
              </div>
              <span class="cz-lc-meta-pill">${state.soloIngIdx >= 0 ? 'Тапни повторно, чтобы вернуть всю доску' : 'Тапни на чашу или карточку для 360°-осмотра'}</span>
            </div>
            <div class="cz-ing-grid">
              ${layer.ingredients.map((ing, i) => `
                <button class="cz-ing-chip ${state.soloIngIdx === i ? 'solo-active' : ''}" data-ing-chip="${i}" type="button">
                  <div class="cz-ic-row">
                    <span class="cz-ic-name"><i class="cz-ic-dot" style="background:${ing.color}"></i>${ing.name}</span>
                    <span class="cz-ic-wt">${ing.amount}</span>
                  </div>
                  <span class="cz-ic-note">${ing.note || ''}</span>
                </button>
              `).join('')}
            </div>
            <div class="cz-lc-actions">
              <button class="cz-dock-btn" id="cz-ing-back" type="button">${ICONS.arrowLeft}<span>К слою</span></button>
              ${state.soloIngIdx >= 0 ? `<button class="cz-dock-btn" id="cz-ing-all" type="button"><span>Показать все 8 чаш</span></button>` : ''}
              <button class="cz-dock-btn primary" id="cz-ing-gocook" type="button">${ICONS.chef}<span>Начать готовить (Взбивание) →</span></button>
            </div>
          </div>
        `;
        bottomDockEl.querySelectorAll('[data-ing-chip]').forEach((chip) => {
          const idx = Number(chip.dataset.ingChip);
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
          chip.addEventListener('click', () => {
            toggleSpongeSoloIng(idx);
            renderBottomDock();
          });
        });
        const allBtn = bottomDockEl.querySelector('#cz-ing-all');
        if (allBtn) allBtn.addEventListener('click', () => { toggleSpongeSoloIng(state.soloIngIdx); renderBottomDock(); });
        bottomDockEl.querySelector('#cz-ing-back').addEventListener('click', () => openLayerOverview(layer.id));
        bottomDockEl.querySelector('#cz-ing-gocook').addEventListener('click', () => openLayerCooking(layer.id, 1));
        return;
      }

      // Interactive Tap-to-Weigh Checklist for Layers 02..07
      const set = state.checkedIngs[layer.id] || (state.checkedIngs[layer.id] = new Set());
      const doneCount = set.size;
      const allDone = doneCount === layer.ingredients.length;
      bottomDockEl.innerHTML = `
        <div class="cz-layer-card">
          <div class="cz-lc-top">
            <div class="cz-lc-title-wrap">
              <span class="cz-lc-dot" style="background:${layer.accent}"></span>
              <strong class="cz-lc-name">Состав слоя · ${doneCount} из ${layer.ingredients.length} отвешено</strong>
            </div>
            <button class="cam-pill" id="cz-check-all" type="button" style="border:1px solid var(--cz-border)">
              ${allDone ? 'Сбросить отметки' : '✓ Отметить всё'}
            </button>
          </div>
          <div class="cz-ing-grid">
            ${layer.ingredients.map((ing, i) => {
              const isChk = set.has(i);
              return `
                <button class="cz-ing-chip ${isChk ? 'checked' : ''}" data-chk-ing="${i}" type="button" style="border-left:3.5px solid ${ing.color}">
                  <div class="cz-ic-row">
                    <span class="cz-ic-name"><span class="cz-check-circle">✓</span><span>${ing.name}</span></span>
                    <span class="cz-ic-wt">${ing.amount}</span>
                  </div>
                  <span class="cz-ic-note">${ing.note || ''}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="cz-lc-actions">
            <button class="cz-dock-btn" id="cz-ing-back" type="button">${ICONS.arrowLeft}<span>К слою</span></button>
            <button class="cz-dock-btn primary" id="cz-ing-gocook" type="button">${ICONS.chef}<span>Перейти к приготовлению (${layer.steps.length} ${ruPlural(layer.steps.length, ['шаг', 'шага', 'шагов'])}) →</span></button>
          </div>
        </div>
      `;
      bottomDockEl.querySelectorAll('[data-chk-ing]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const idx = Number(chip.dataset.chkIng);
          if (set.has(idx)) set.delete(idx);
          else set.add(idx);
          renderBottomDock();
        });
      });
      bottomDockEl.querySelector('#cz-check-all').addEventListener('click', () => {
        if (allDone) set.clear();
        else layer.ingredients.forEach((_, i) => set.add(i));
        renderBottomDock();
      });
      bottomDockEl.querySelector('#cz-ing-back').addEventListener('click', () => openLayerOverview(layer.id));
      bottomDockEl.querySelector('#cz-ing-gocook').addEventListener('click', () => openLayerCooking(layer.id, 0));
      return;
    }

    // 4C: STEP-BY-STEP COOKING («Приготовить» — 3D Animated on Sponge, Guided 3D-Angle Cards on Layers 02..07)
    const idx = state.activeStepIdx;
    const total = layer.steps.length;
    const step = layer.steps[idx];

    if (layer.hasProcesses) {
      const cams = step.cameras || [];
      const initPhase = (step.phases && step.phases[0] && step.phases[0].label) || step.title;
      bottomDockEl.innerHTML = `
        <div class="cz-layer-card">
          <div class="cz-step-pills-row">
            ${layer.steps.map((s, i) => `
              <button class="cz-step-pill ${i === idx ? 'active' : (i < idx ? 'done' : '')}" data-pstep="${i}" type="button">
                ${i < idx ? `✓ ${s.tag}` : `${s.num} · ${s.tag}`}
              </button>
            `).join('')}
          </div>

          <div class="cz-lc-top">
            <div class="cz-lc-title-wrap">
              <span class="cz-lc-num">Этап ${step.num} / 0${total}</span>
              <strong class="cz-lc-name">${step.title}</strong>
            </div>
            ${cams.length ? `
              <div class="cam-pills">
                ${cams.map((cm) => `<button class="cam-pill ${state.activeCamId === cm.id ? 'active' : ''}" data-cam="${cm.id}" type="button">${cm.label}</button>`).join('')}
              </div>
            ` : ''}
          </div>
          ${step.text ? `<p class="cz-lc-desc">${step.text}</p>` : ''}

          <div class="timeline-bar" style="min-width:0;padding-bottom:6px">
            <button class="play-toggle" id="b-play" type="button" title="Пауза / Воспроизведение">${state.paused ? ICONS.play : ICONS.pause}</button>
            <div class="scrubber-col">
              <div class="scrubber-meta">
                <span class="phase-caption" id="b-phase-caption">${initPhase}</span>
                <span class="phase-pct" id="b-phase-pct">0%</span>
              </div>
              <input class="atelier-range" id="b-scrubber" type="range" min="0" max="1000" value="0" />
            </div>
            <button class="cz-icon-close" id="b-replay" type="button" title="Повторить анимацию">${ICONS.replay}</button>
          </div>

          <div class="cz-lc-actions">
            <button class="cz-dock-btn" id="b-prev" type="button">${ICONS.arrowLeft}<span>${idx === 0 ? 'К слою' : 'Шаг назад'}</span></button>
            ${idx < total - 1
              ? `<button class="cz-dock-btn primary" id="b-next" type="button"><span>Следующий этап</span>${ICONS.arrowRight}</button>`
              : `<button class="cz-dock-btn sage" id="b-finish" type="button"><span>✓ Бисквит готов · К торту</span></button>`}
          </div>
        </div>
      `;

      scrubberInputEl = bottomDockEl.querySelector('#b-scrubber');
      phaseCaptionEl = bottomDockEl.querySelector('#b-phase-caption');
      phasePctEl = bottomDockEl.querySelector('#b-phase-pct');

      bottomDockEl.querySelectorAll('[data-pstep]').forEach((b) => {
        b.addEventListener('click', () => openSponge3DStep(Number(b.dataset.pstep), 'cook'));
      });

      const playBtn = bottomDockEl.querySelector('#b-play');
      playBtn.addEventListener('click', () => {
        state.paused = !state.paused;
        playBtn.innerHTML = state.paused ? ICONS.play : ICONS.pause;
      });

      scrubberInputEl.addEventListener('pointerdown', () => { isUserScrubbing = true; });
      scrubberInputEl.addEventListener('input', (e) => {
        const p01 = Number(e.target.value) / 1000;
        if (activeStepController && activeStepController.setProgress) {
          activeStepController.setProgress(p01);
          calloutsLayer.style.display = 'block';
        }
        updateTimelineHUD(p01);
      });

      bottomDockEl.querySelector('#b-replay').addEventListener('click', () => {
        state.paused = false;
        playBtn.innerHTML = ICONS.pause;
        if (activeStepController && activeStepController.replay) {
          activeStepController.replay();
          calloutsLayer.style.display = 'block';
        }
      });

      bottomDockEl.querySelector('#b-prev').addEventListener('click', () => {
        if (idx === 0) openLayerOverview(layer.id);
        else openSponge3DStep(idx - 1, 'cook');
      });
      const nextBtn = bottomDockEl.querySelector('#b-next');
      if (nextBtn) nextBtn.addEventListener('click', () => openSponge3DStep(idx + 1, 'cook'));
      const finBtn = bottomDockEl.querySelector('#b-finish');
      if (finBtn) finBtn.addEventListener('click', () => openCakeMode());

      bottomDockEl.querySelectorAll('[data-cam]').forEach((pill) => {
        pill.addEventListener('click', () => {
          const cid = pill.dataset.cam;
          const found = cams.find((c) => c.id === cid);
          if (found) {
            state.activeCamId = cid;
            const w = canvasContainer.clientWidth || window.innerWidth;
            const h = canvasContainer.clientHeight || window.innerHeight;
            const pull = (w / Math.max(1, h)) < 1.05 ? 1.19 : 1.0;
            const px = found.tgt[0] + (found.pos[0] - found.tgt[0]) * pull;
            const py = found.tgt[1] + (found.pos[1] - found.tgt[1]) * pull;
            const pz = found.tgt[2] + (found.pos[2] - found.tgt[2]) * pull;
            flyCamera(px, py, pz, ...found.tgt, false);
            bottomDockEl.querySelectorAll('[data-cam]').forEach((p) => p.classList.toggle('active', p.dataset.cam === cid));
          }
        });
      });
      return;
    }

    // Guided Interactive Chef Stepper for Layers 02..07
    bottomDockEl.innerHTML = `
      <div class="cz-layer-card">
        <div class="cz-step-pills-row">
          ${layer.steps.map((s, i) => `
            <button class="cz-step-pill ${i === idx ? 'active' : (i < idx ? 'done' : '')}" data-gstep="${i}" type="button">
              ${i < idx ? `✓ ${s.tag}` : `${s.num} · ${s.tag}`}
            </button>
          `).join('')}
        </div>
        <div class="cz-lc-top">
          <div class="cz-lc-title-wrap">
            <span class="cz-lc-num">Шаг ${step.num} / 0${total}</span>
            <strong class="cz-lc-name">${step.title}</strong>
          </div>
          <span class="cz-lc-meta-pill">${layer.weightOut || layer.badge}</span>
        </div>
        <p class="cz-lc-desc">${step.text || layer.summary}</p>
        <div class="cz-lc-actions">
          <button class="cz-dock-btn" id="cz-ck-prev" type="button">${ICONS.arrowLeft}<span>${idx === 0 ? 'К слою' : 'Назад'}</span></button>
          <button class="cz-dock-btn" id="cz-ck-ing" type="button">${ICONS.bowl}<span>Граммовки</span></button>
          ${idx < total - 1
            ? `<button class="cz-dock-btn primary" id="cz-ck-next" type="button"><span>Следующий шаг</span>${ICONS.arrowRight}</button>`
            : `<button class="cz-dock-btn sage" id="cz-ck-done" type="button"><span>✓ Слой готов · К торту</span></button>`}
        </div>
      </div>
    `;

    bottomDockEl.querySelectorAll('[data-gstep]').forEach((b) => {
      b.addEventListener('click', () => openLayerCooking(layer.id, Number(b.dataset.gstep)));
    });
    bottomDockEl.querySelector('#cz-ck-prev').addEventListener('click', () => {
      if (idx === 0) openLayerOverview(layer.id);
      else openLayerCooking(layer.id, idx - 1);
    });
    bottomDockEl.querySelector('#cz-ck-ing').addEventListener('click', () => openLayerIngredients(layer.id));
    const nxt = bottomDockEl.querySelector('#cz-ck-next');
    if (nxt) nxt.addEventListener('click', () => openLayerCooking(layer.id, idx + 1));
    const dn = bottomDockEl.querySelector('#cz-ck-done');
    if (dn) dn.addEventListener('click', () => openCakeMode());
  }
}

window.addEventListener('pointerup', () => { isUserScrubbing = false; });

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
// 3D RAYCASTING: TAP ANY LAYER ON CAKE -> ISOLATE THAT SINGLE LAYER!
// ============================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

function pickCakeLayer(clientX, clientY) {
  if (state.mode !== 'cake' || !cake270Loaded) return null;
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
  if (e.pointerType === 'touch' || e.buttons !== 0 || (promoDirector && promoDirector.isActive())) return;
  const nowMs = performance.now();
  if (nowMs - lastHoverRaycastMs < 55) return;
  lastHoverRaycastMs = nowMs;

  if (state.mode === 'cake') {
    const hit = pickCakeLayer(e.clientX, e.clientY);
    if (hit) {
      const layerObj = LAYERS.find((l) => l.id === hit.layerId);
      const rect = canvasContainer.getBoundingClientRect();
      hoverPillEl.style.left = `${e.clientX - rect.left}px`;
      hoverPillEl.style.top = `${e.clientY - rect.top}px`;
      hoverPillTitle.textContent = layerObj ? `${layerObj.num} · ${layerObj.name}` : hit.label;
      hoverPillSub.textContent = 'Изолировать 3D-слой · ингредиенты и приготовление';
      hoverPillEl.classList.add('visible');
      canvasContainer.classList.add('pointer-hit');
      state.highlightedLayerId = hit.layerId;
    } else {
      hoverPillEl.classList.remove('visible');
      canvasContainer.classList.remove('pointer-hit');
      state.highlightedLayerId = null;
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

  if (state.mode === 'cake') {
    const hit = pickCakeLayer(e.clientX, e.clientY);
    if (hit) {
      state.interactedOnce = true;
      openLayerOverview(hit.layerId);
    }
  } else if (state.mode === 'layer' && activeStepController && activeStepController.hitMeshes) {
    const idx = pickIngredientOnPlatform(e.clientX, e.clientY);
    if (idx >= 0) {
      toggleSpongeSoloIng(idx);
      if (state.layerSubView === 'ingredients') renderBottomDock();
    }
  }
});

// ── Keynote Promo Director Instance (100% compatible) ──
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
    scene.background = null;
    updateCameraViewportOffset();
    openCakeMode();
  },
});

async function launchPromoShowreel(fmt = '9:16') {
  closeAllDrawers();
  loadToken++;
  camGoal.active = false;
  zoomTargetDist = null;
  state.autoRotate = false;
  controls.autoRotate = false;
  btnAutorotate.classList.remove('active');
  await promoDirector.start(showLoader, hideLoader, fmt);
}

if (btnPromo) {
  btnPromo.addEventListener('click', () => launchPromoShowreel('9:16'));
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (promoDirector.isActive()) {
      promoDirector.stop();
      return;
    }
    if (state.activeDrawer) {
      closeAllDrawers();
      return;
    }
    if (state.mode === 'layer' && state.layerSubView !== 'overview') {
      openLayerOverview(state.activeLayerId);
      return;
    }
    if (state.mode !== 'cake') openCakeMode();
  } else if (promoDirector.isActive()) {
    return;
  } else if (e.key === '+' || e.key === '=') {
    nudgeZoomByFactor(0.82);
  } else if (e.key === '-' || e.key === '_') {
    nudgeZoomByFactor(1.22);
  }
});

window.addEventListener('resize', updateCameraViewportOffset);
window.addEventListener('orientationchange', () => setTimeout(updateCameraViewportOffset, 120));
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateCameraViewportOffset);
}
if (typeof ResizeObserver !== 'undefined') {
  const dockRo = new ResizeObserver(() => updateCameraViewportOffset());
  if (bottomDockEl) dockRo.observe(bottomDockEl);
  if (topbarEl) dockRo.observe(topbarEl);
}
updateCameraViewportOffset();

const clock = new THREE.Clock();
const tmpV = new THREE.Vector3();
const zoomDirVec = new THREE.Vector3();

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
    const k = Math.min(1, dt * 6.5);
    camera.position.lerp(camGoal.pos, k);
    controls.target.lerp(camGoal.tgt, k);
    if (camera.position.distanceTo(camGoal.pos) < 0.0018) {
      camera.position.copy(camGoal.pos);
      controls.target.copy(camGoal.tgt);
      camGoal.active = false;
    }
  } else if (zoomHoldDir !== 0) {
    zoomDirVec.subVectors(camera.position, controls.target);
    const curD = Math.max(0.01, zoomDirVec.length());
    const factor = zoomHoldDir > 0 ? Math.pow(0.42, dt) : Math.pow(2.38, dt);
    const nextD = THREE.MathUtils.clamp(curD * factor, controls.minDistance, controls.maxDistance);
    zoomDirVec.setLength(nextD);
    camera.position.copy(controls.target).add(zoomDirVec);
  } else if (zoomTargetDist !== null) {
    zoomDirVec.subVectors(camera.position, controls.target);
    const curD = Math.max(0.01, zoomDirVec.length());
    const nextD = curD + (zoomTargetDist - curD) * Math.min(1, dt * 10.5);
    zoomDirVec.setLength(nextD);
    camera.position.copy(controls.target).add(zoomDirVec);
    if (Math.abs(nextD - zoomTargetDist) < 0.001) zoomTargetDist = null;
  }

  state.explodeCur += (state.explodeTarget - state.explodeCur) * Math.min(1, dt * 8.5);
  updateCakeMeshes();

  if (activeStepController && activeStepController.update) {
    activeStepController.update(dt, state.paused || isUserScrubbing);
    if (activeStepController.getProgress && !isUserScrubbing) {
      updateTimelineHUD(activeStepController.getProgress());
    }
  }

  controls.update();
  updateZoomReadout();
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
  openCakeMode();
}
animate();
