import * as THREE from 'three';

// ============================================================================
// SHARED PBR & SUBSURFACE SCATTERING UPGRADERS ("ГИБРИД МАКСИМУМ ★")
// ============================================================================
export const globalSunDirView = { value: new THREE.Vector3(-0.42, 0.62, 0.38).normalize() };

export function injectPastrySSS(mat, sssColorHex, sssStrength, rimPopStrength = 0.0, extraBeforeCompile = null) {
  const sssCol = new THREE.Color(sssColorHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSSSColor = { value: sssCol };
    shader.uniforms.uSSSStrength = { value: sssStrength };
    shader.uniforms.uRimPop = { value: rimPopStrength };
    shader.uniforms.uSunDirView = globalSunDirView;

    shader.fragmentShader =
      `uniform vec3 uSSSColor;\nuniform float uSSSStrength;\nuniform float uRimPop;\nuniform vec3 uSunDirView;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 nrmV = normalize(normal);
        vec3 viewV = normalize(vViewPosition);
        vec3 sunV = uSunDirView;
        float wrapDiff = clamp((dot(nrmV, sunV) + 0.55) / 1.55, 0.0, 1.0);
        float ndv = clamp(dot(nrmV, viewV), 0.0, 1.0);
        float backBase = clamp(dot(-sunV, viewV) * 0.5 + 0.5, 0.0, 1.0);
        float backGlow = (backBase * backBase) * (1.0 - ndv);
        vec3 safeBase = max(gl_FragColor.rgb, vec3(0.0));
        gl_FragColor.rgb = safeBase + uSSSColor * uSSSStrength * (0.42 * wrapDiff + 0.58 * backGlow) * safeBase;
        if (uRimPop > 0.0) {
          float omNdv = max(0.0, 1.0 - ndv);
          float fres = omNdv * omNdv * sqrt(omNdv);
          gl_FragColor.rgb += uSSSColor * (fres * uRimPop);
        }
        #include <dithering_fragment>
        `
      );
    if (extraBeforeCompile) extraBeforeCompile(shader);
  };
}

// ============================================================================
// REAL-TIME DYNAMIC LIQUID / GRANULAR POURING STREAM BUILDER (ZERO STATIC TUBES!)
// Recomputes a smooth cubic-Bezier tapered tube mesh every frame from the moving
// pouring lip down to the live deforming liquid/foam surface with head-fall & tail-drain!
// ============================================================================
function createDynamicPourStream(material, nAxial = 28, nRadial = 14) {
  const vertCount = (nAxial + 1) * nRadial + 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices = [];

  for (let i = 0; i < nAxial; i++) {
    const rA = i * nRadial;
    const rB = (i + 1) * nRadial;
    for (let k = 0; k < nRadial; k++) {
      const kn = (k + 1) % nRadial;
      // Outward-facing CCW triangle winding matching right-handed (tTmp, n1, n2) frame!
      indices.push(rA + k, rA + kn, rB + kn, rA + k, rB + kn, rB + k);
    }
  }
  const capStartIdx = (nAxial + 1) * nRadial;
  const capEndIdx = capStartIdx + 1;
  for (let k = 0; k < nRadial; k++) {
    const kn = (k + 1) % nRadial;
    indices.push(capStartIdx, k, kn);
    const lastRing = nAxial * nRadial;
    indices.push(capEndIdx, lastRing + kn, lastRing + k);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  mesh.visible = false;

  const pTmp = new THREE.Vector3();
  const tTmp = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();
  const refUp = new THREE.Vector3(0, 0, 1);
  const refAlt = new THREE.Vector3(1, 0, 0);

  function evalBezier(out, p0, p1, p2, p3, u) {
    const om = 1 - u;
    const om2 = om * om;
    const u2 = u * u;
    const b0 = om2 * om;
    const b1 = 3 * om2 * u;
    const b2 = 3 * om * u2;
    const b3 = u2 * u;
    out.set(
      b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
      b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y,
      b0 * p0.z + b1 * p1.z + b2 * p2.z + b3 * p3.z
    );
  }

  function updateStream(p0, p1, p2, p3, uStart, uEnd, baseRadius, timeSec, widenEnd = false) {
    if (uEnd - uStart < 0.025 || baseRadius <= 0.0001) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;

    for (let i = 0; i <= nAxial; i++) {
      const f = i / nAxial;
      const u = uStart + (uEnd - uStart) * f;
      evalBezier(pTmp, p0, p1, p2, p3, u);

      const uPrev = Math.max(0, u - 0.015);
      const uNext = Math.min(1, u + 0.015);
      evalBezier(n1, p0, p1, p2, p3, uPrev);
      evalBezier(n2, p0, p1, p2, p3, uNext);
      tTmp.subVectors(n2, n1).normalize();

      const ref = Math.abs(tTmp.z) < 0.88 ? refUp : refAlt;
      n1.crossVectors(tTmp, ref).normalize();
      n2.crossVectors(tTmp, n1).normalize();

      // Natural gravitational thinning (or slight granular dispersion for sugar!) + travelling Rayleigh surface wave
      const gravProfile = widenEnd ? (0.85 + 0.55 * u) : (1.0 - 0.40 * Math.sqrt(u));
      const endTaper = Math.sin(Math.min(1, f / 0.10) * Math.PI * 0.5) * (uEnd < 0.98 ? Math.sin(Math.min(1, (1 - f) / 0.14) * Math.PI * 0.5) : 1.0);
      const ripple = 1.0 + 0.065 * Math.sin(u * 18.0 - timeSec * 24.0);
      const rad = baseRadius * gravProfile * Math.max(0.08, endTaper) * ripple;

      const baseVi = i * nRadial;
      for (let k = 0; k < nRadial; k++) {
        const ang = (Math.PI * 2 * k) / nRadial;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const nx = n1.x * ca + n2.x * sa;
        const ny = n1.y * ca + n2.y * sa;
        const nz = n1.z * ca + n2.z * sa;
        const idx3 = (baseVi + k) * 3;
        positions[idx3] = pTmp.x + nx * rad;
        positions[idx3 + 1] = pTmp.y + ny * rad;
        positions[idx3 + 2] = pTmp.z + nz * rad;
        normals[idx3] = nx;
        normals[idx3 + 1] = ny;
        normals[idx3 + 2] = nz;
      }

      if (i === 0) {
        const c0 = capStartIdx * 3;
        positions[c0] = pTmp.x; positions[c0 + 1] = pTmp.y; positions[c0 + 2] = pTmp.z;
        normals[c0] = -tTmp.x; normals[c0 + 1] = -tTmp.y; normals[c0 + 2] = -tTmp.z;
      }
      if (i === nAxial) {
        const c1 = capEndIdx * 3;
        positions[c1] = pTmp.x; positions[c1 + 1] = pTmp.y; positions[c1 + 2] = pTmp.z;
        normals[c1] = tTmp.x; normals[c1 + 1] = tTmp.y; normals[c1 + 2] = tTmp.z;
      }
    }

    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
  }

  return { mesh, updateStream };
}

function clamp01(v) {
  return Math.min(1.0, Math.max(0.0, v));
}
function smooth01(v) {
  const c = clamp01(v);
  return c * c * (3.0 - 2.0 * c);
}

// ============================================================================
// CAKE LAYER CLASSIFICATION FOR RAYCAST HOVER & HIGHLIGHTING
// ============================================================================
export function classifyCakeMeshLayer(meshName) {
  const nm = meshName || '';
  if (nm.includes('Board')) return { id: 'board', label: 'Кондитерская подложка' };
  if (nm.includes('Sponge') || nm.includes('_Crumbs')) return { id: 'sponge', label: '01 · Кокосовый бисквит (5 3D-этапов)' };
  if (nm.includes('Raffaello')) return { id: 'raffaello', label: '02 · Начинка «Рафаэлло»' };
  if (nm.includes('Crunch')) return { id: 'crunch', label: '03 · Хрустящий миндальный слой' };
  if (nm.includes('Mousse')) return { id: 'mousse', label: '04 · Малиновый мусс' };
  if (nm.includes('Confit')) return { id: 'confit', label: '05 · Малиновое конфи' };
  if (nm.includes('Cream') || nm.includes('Border') || nm.includes('Seal') || nm.includes('CrumbCoat')) {
    return { id: 'cream', label: '06 · Кокосовый крем-чиз' };
  }
  return { id: 'sponge', label: '01 · Кокосовый бисквит' };
}

export function upgradePastryScene(gltf, maxAniso, doubleSide = false) {
  const group = gltf.scene;
  group.traverse((child) => {
    if (!child.isMesh) return;
    const nm = child.name || '';
    const isMicroDetail = nm.includes('Crumbs') || nm.includes('Chunks') || nm.includes('Slice') || nm.includes('Shred');
    child.castShadow = !isMicroDetail;
    child.receiveShadow = true;
    child.userData.baseY = child.position.y;

    const lMatch = nm.match(/_L(\d+)_/);
    if (lMatch) child.userData.layerNum = Number(lMatch[1]);
    const sMatch = nm.match(/^S(\d+)_/);
    if (sMatch) child.userData.stepNum = Number(sMatch[1]);

    const cls = classifyCakeMeshLayer(nm);
    child.userData.layerId = cls.id;
    child.userData.label = cls.label;

    const isBoard = cls.id === 'board';
    const isConfit = cls.id === 'confit';
    const isMousse = cls.id === 'mousse';
    const isRaff = cls.id === 'raffaello';
    const isCrunch = cls.id === 'crunch';
    const isCream = cls.id === 'cream';

    const upgradeMat = (oldM) => {
      const matName = oldM.name || '';
      ['map', 'normalMap', 'roughnessMap'].forEach((k) => {
        if (oldM[k]) {
          oldM[k].anisotropy = maxAniso;
          oldM[k].wrapS = THREE.RepeatWrapping;
          oldM[k].wrapT = THREE.RepeatWrapping;
          oldM[k].needsUpdate = true;
        }
      });

      const phys = new THREE.MeshPhysicalMaterial({
        color: oldM.map ? new THREE.Color(0xffffff) : (oldM.color ? oldM.color.clone() : new THREE.Color(0xffffff)),
        map: oldM.map || null,
        normalMap: oldM.normalMap || null,
        roughnessMap: oldM.roughnessMap || null,
        roughness: oldM.roughnessMap ? 1.0 : (oldM.roughness !== undefined ? oldM.roughness : 0.78),
        metalness: 0.0,
        ior: 1.40,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });

      if (isBoard) { phys.envMapIntensity = 0.45; return phys; }

      if (matName.includes('Shred')) {
        phys.color.set('#f7f5ee');
        phys.roughness = oldM.roughnessMap ? 1.0 : 0.54;
        if (phys.normalMap) phys.normalScale.set(1.15, 1.15);
        phys.envMapIntensity = 0.48;
        injectPastrySSS(phys, '#f7f0df', 0.08, 0.02);
        return phys;
      }
      if (matName.includes('AlmondSkin')) {
        phys.color.set('#f6ede0');
        phys.roughness = oldM.roughnessMap ? 1.0 : 0.58;
        if (phys.normalMap) phys.normalScale.set(1.35, 1.35);
        phys.envMapIntensity = 0.48;
        injectPastrySSS(phys, '#e8be84', 0.16, 0.015);
        return phys;
      }
      if (matName.includes('AlmondKernel')) {
        phys.color.set('#f6f0e4');
        phys.roughness = oldM.roughnessMap ? 1.0 : 0.54;
        if (phys.normalMap) phys.normalScale.set(1.35, 1.35);
        phys.envMapIntensity = 0.48;
        injectPastrySSS(phys, '#e8c48e', 0.14, 0.015);
        return phys;
      }
      if (matName.includes('Wafer')) {
        phys.roughness = oldM.roughnessMap ? 1.0 : 0.52;
        if (phys.normalMap) phys.normalScale.set(1.45, 1.45);
        phys.envMapIntensity = 0.50;
        injectPastrySSS(phys, '#f0c47d', 0.16, 0.015);
        return phys;
      }

      if (isConfit) {
        // Pure single-pass glossy ruby SSS shader (eliminates expensive dual-pass WebGL transmission FBO!)
        phys.normalScale.set(1.55, 1.55); phys.clearcoat = 0.58; phys.clearcoatRoughness = 0.15;
        phys.envMapIntensity = 1.08; phys.sheen = 0.34; phys.sheenColor = new THREE.Color('#ff4d79'); phys.sheenRoughness = 0.36;
        injectPastrySSS(phys, '#ff1850', 0.44, 0.06);
      } else if (isMousse) {
        phys.normalScale.set(1.25, 1.25); phys.envMapIntensity = 0.56;
        phys.sheen = 0.28; phys.sheenColor = new THREE.Color('#ffd6e4'); phys.sheenRoughness = 0.62;
        injectPastrySSS(phys, '#ff7a9e', 0.26, 0.03);
      } else if (isRaff) {
        phys.color.set('#f4f2eb');
        phys.normalScale.set(1.42, 1.42); phys.clearcoat = 0.22; phys.clearcoatRoughness = 0.24; phys.envMapIntensity = 0.50;
        injectPastrySSS(phys, '#f5efe0', 0.045, 0.015);
      } else if (isCrunch) {
        phys.color.set('#f5f0e6');
        phys.normalScale.set(1.45, 1.45); phys.clearcoat = 0.05; phys.clearcoatRoughness = 0.45; phys.envMapIntensity = 0.48;
        injectPastrySSS(phys, '#ebd5ad', 0.08, 0.015);
      } else if (isCream) {
        phys.color.set('#f2ece0');
        phys.normalScale.set(1.24, 1.24); phys.clearcoat = 0.22; phys.clearcoatRoughness = 0.25; phys.envMapIntensity = 0.50;
        if (nm.includes('CrumbCoat')) { phys.transparent = true; phys.opacity = 0.91; }
        injectPastrySSS(phys, '#efe2c6', 0.05, 0.015);
      } else {
        phys.normalScale.set(1.38, 1.38); phys.envMapIntensity = 0.50;
        phys.sheen = 0.20; phys.sheenColor = new THREE.Color('#ffe2a8'); phys.sheenRoughness = 0.80;
        injectPastrySSS(phys, '#ffb84d', 0.30, 0.04);
      }
      return phys;
    };

    child.material = Array.isArray(child.material) ? child.material.map(upgradeMat) : upgradeMat(child.material);
  });
  return group;
}

// ============================================================================
// INGREDIENT & BESPOKE ATELIER CULINARY PROCESS MATERIAL UPGRADER
// ============================================================================
export function upgradeIngredientOrProcessScene(gltf, maxAniso, dynamicUniforms = null) {
  const group = gltf.scene;
  group.traverse((child) => {
    if (!child.isMesh) return;
    const nm = child.name || '';
    const isGlass = nm.includes('GlassBowl') || (child.material && (child.material.name || '').includes('BorosilicateGlass'));
    const isBottleOil = nm.includes('BottleOilFill');

    child.castShadow = !(isGlass || isBottleOil);
    child.receiveShadow = !isGlass;

    const upgradeMat = (oldM) => {
      const matName = oldM.name || '';
      const isPkg = matName.includes('Pkg');
      ['map', 'normalMap', 'roughnessMap'].forEach((k) => {
        if (oldM[k]) {
          oldM[k].anisotropy = maxAniso;
          oldM[k].wrapS = (k === 'map' && isPkg) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
          oldM[k].wrapT = (k === 'map' && isPkg) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
          oldM[k].needsUpdate = true;
        }
      });

      if (isGlass || matName.includes('BorosilicateGlass')) {
        // Single-pass physical crystal glass: eliminates dual-pass full-screen transmission FBO lag on mobile/tablet GPUs!
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#f4f9fc'), roughness: 0.045, metalness: 0.04, ior: 1.50,
          transparent: true, opacity: 0.30, depthWrite: false,
          clearcoat: 1.0, clearcoatRoughness: 0.025, envMapIntensity: 1.48,
        });
      }

      if (matName.includes('GoldCap') || matName.includes('GoldLid') || matName.includes('Brass')) {
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(matName.includes('BrassRim') ? '#c9a463' : '#d8b46a'),
          roughness: 0.24, metalness: 0.88, clearcoat: 0.40, clearcoatRoughness: 0.16, envMapIntensity: 1.32,
          polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5,
        });
      }

      if (matName.includes('MixerEnamel')) {
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#24201e'),
          roughness: 0.24, metalness: 0.16, clearcoat: 0.55, clearcoatRoughness: 0.14, envMapIntensity: 1.10,
        });
      }

      if (matName.includes('Steel') || matName.includes('ChromeRack')) {
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#eceff3'),
          roughness: 0.26, metalness: 0.84,
          clearcoat: 0.32, clearcoatRoughness: 0.18, envMapIntensity: 1.28,
        });
      }

      if (matName.includes('CrinkledFoil')) {
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#e3e8ee'), roughness: 0.23, metalness: 0.94,
          clearcoat: 0.34, clearcoatRoughness: 0.20, envMapIntensity: 1.42,
        });
      }

      if (matName.includes('AnodizedBakingTray') || matName.includes('CoolingRackIron') || matName.includes('OvenGunmetalRail') || matName.includes('SieveWireMesh')) {
        const isScreen = matName.includes('SieveWireMesh');
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(isScreen ? '#8e939a' : '#26272b'),
          roughness: isScreen ? 0.36 : 0.35, metalness: isScreen ? 0.78 : 0.72, envMapIntensity: 0.98,
        });
      }

      if (matName.includes('CharcoalRibbedCap')) {
        return new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#232327'), roughness: 0.40, metalness: 0.06, envMapIntensity: 0.72,
        });
      }

      if (matName.includes('SiliconeSpatula')) {
        const sp = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#8e1f3a'), roughness: 0.26, metalness: 0.0,
          clearcoat: 0.45, clearcoatRoughness: 0.18, envMapIntensity: 0.85,
        });
        injectPastrySSS(sp, '#e0486c', 0.22, 0.03);
        return sp;
      }

      const phys = new THREE.MeshPhysicalMaterial({
        color: oldM.map ? new THREE.Color(0xffffff) : (oldM.color ? oldM.color.clone() : new THREE.Color(0xffffff)),
        map: oldM.map || null,
        normalMap: oldM.normalMap || null,
        roughnessMap: oldM.roughnessMap || null,
        roughness: oldM.roughnessMap ? 1.0 : (oldM.roughness !== undefined ? oldM.roughness : 0.65),
        metalness: 0.0,
        ior: 1.42,
      });

      if (matName.includes('ArtisanCeramicBowl') || matName.includes('CreamCeramicPitcher')) {
        if (phys.normalMap) phys.normalScale.set(1.45, 1.45);
        phys.clearcoat = 0.42; phys.clearcoatRoughness = 0.18; phys.envMapIntensity = 0.90;
        return phys;
      }

      // ── STEP 2 LIVE AERATION SHADER: Translucent amber raw egg + albumen -> swirled micro-bubbled champagne foam! ──
      if (matName.includes('WhippedFoam') && dynamicUniforms && dynamicUniforms.uWhipProgress) {
        if (phys.normalMap) phys.normalScale.set(1.65, 1.65);
        phys.clearcoat = 0.58; phys.clearcoatRoughness = 0.14; phys.envMapIntensity = 0.92;
        injectPastrySSS(phys, '#ffe08c', 0.28, 0.03, (shader) => {
          shader.uniforms.uWhipProg = dynamicUniforms.uWhipProgress;
          shader.uniforms.uFoamPhase = dynamicUniforms.uFoamPhase;
          shader.fragmentShader =
            `uniform float uWhipProg;\nuniform float uFoamPhase;\n` +
            shader.fragmentShader
              .replace(
                '#include <map_fragment>',
                `
                #ifdef USE_MAP
                  vec2 cUv = vMapUv - vec2(0.5);
                  float rUv = length(cUv);
                  float swirlA = uFoamPhase * (1.15 - 0.55 * smoothstep(0.0, 0.5, rUv));
                  float cs = cos(swirlA);
                  float sn = sin(swirlA);
                  vec2 rotUv = vec2(cUv.x * cs - cUv.y * sn, cUv.x * sn + cUv.y * cs) + vec2(0.5);
                  vec4 sampledDiffuseColor = texture2D( map, rotUv );
                  diffuseColor *= sampledDiffuseColor;
                #endif
                vec3 rawEggGold = vec3(0.92, 0.53, 0.07);
                vec3 midSabayon = vec3(0.96, 0.84, 0.54);
                float w1 = smoothstep(0.0, 0.48, uWhipProg);
                float w2 = smoothstep(0.38, 0.96, uWhipProg);
                vec3 stageCol = mix(rawEggGold * (0.80 + 0.26 * diffuseColor.r), midSabayon * (0.86 + 0.18 * diffuseColor.r), w1);
                diffuseColor.rgb = mix(stageCol, diffuseColor.rgb, w2);
                `
              )
              .replace(
                '#include <roughnessmap_fragment>',
                `
                #include <roughnessmap_fragment>
                roughnessFactor = mix(0.045, roughnessFactor, smoothstep(0.0, 0.92, uWhipProg));
                `
              );
        });
        return phys;
      }

      // ── STEP 3 LIVE MARBLING & FOLDING INCORPORATION SHADER:
      // Starts as aerated golden egg foam -> receives glossy white milk-oil-TiO2 pool + matte powdery sifted flour veil
      // -> physically swirls into marble veins as the spatula folds -> homogenizes into velvety ivory coconut batter! ──
      if (matName.includes('FoldedBatter') && dynamicUniforms && dynamicUniforms.uFoldHomog) {
        if (phys.normalMap) phys.normalScale.set(1.60, 1.60);
        phys.clearcoat = 0.40; phys.clearcoatRoughness = 0.18; phys.envMapIntensity = 0.86;
        injectPastrySSS(phys, '#fff1cc', 0.24, 0.025, (shader) => {
          shader.uniforms.uFoamTex = dynamicUniforms.uFoamTex;
          shader.uniforms.uFlourTex = dynamicUniforms.uFlourTex;
          shader.uniforms.uMilkPool = dynamicUniforms.uMilkPool;
          shader.uniforms.uFlourDust = dynamicUniforms.uFlourDust;
          shader.uniforms.uSwirlAng = dynamicUniforms.uSwirlAng;
          shader.uniforms.uFoldHomog = dynamicUniforms.uFoldHomog;

          shader.fragmentShader =
            `uniform sampler2D uFoamTex;\nuniform sampler2D uFlourTex;\nuniform float uMilkPool;\nuniform float uFlourDust;\nuniform float uSwirlAng;\nuniform float uFoldHomog;\n` +
            shader.fragmentShader
              .replace(
                '#include <map_fragment>',
                `
                #ifdef USE_MAP
                vec2 pUv = vMapUv - vec2(0.5);
                #else
                vec2 pUv = vec2(0.0);
                #endif
                float rP = length(pUv);
                // Differential pastry-folding advection: center & mid-annulus twist into spiral marble ribbons!
                float twist = uSwirlAng * (1.12 - 0.65 * smoothstep(0.0, 0.52, rP)) + 0.38 * sin(rP * 14.0 - uSwirlAng * 1.4) * smoothstep(0.0, 0.8, uSwirlAng);
                float ct = cos(twist);
                float st = sin(twist);
                vec2 advUv = vec2(pUv.x * ct - pUv.y * st, pUv.x * st + pUv.y * ct) + vec2(0.5);

                vec3 foamCol = texture2D(uFoamTex, advUv).rgb * vec3(0.99, 0.94, 0.82);
                vec3 batterCol = texture2D(map, advUv).rgb;
                vec2 cleanFlourUv = vec2(0.32) + vec2(0.36) * fract(advUv * 1.8);
                vec3 flourGrain = max(texture2D(uFlourTex, cleanFlourUv).rgb, vec3(0.93, 0.91, 0.87));

                // 1. Glossy snow-white milk + oil + TiO2 emulsion pool poured onto right quadrant (advected into marble ribbons!)
                float dMilk = length(advUv - vec2(0.68, 0.44));
                float milkNoise = 0.06 * sin(advUv.x * 22.0 + advUv.y * 17.0);
                float milkMask = smoothstep(0.30 * uMilkPool + milkNoise, 0.04, dMilk) * smoothstep(0.0, 0.15, uMilkPool);

                // 2. Matte powdery sifted flour + baking powder veil dusted onto left-center (advected into marble streaks!)
                float dFlour = length(advUv - vec2(0.37, 0.53));
                float flourNoise = 0.08 * (flourGrain.r - 0.5);
                float flourMask = smoothstep(0.34 * uFlourDust + flourNoise, 0.05, dFlour) * smoothstep(0.0, 0.12, uFlourDust);

                vec3 unmixed = foamCol;
                unmixed = mix(unmixed, vec3(0.992, 0.988, 0.976), milkMask * 0.92);
                unmixed = mix(unmixed, flourGrain * vec3(0.99, 0.975, 0.94), flourMask * 0.90);

                // Progressive homogenization across the 4 J-fold spatula strokes!
                float homog = smoothstep(0.0, 0.96, uFoldHomog);
                diffuseColor.rgb = mix(unmixed, batterCol, homog);
                vFlourMaskOut = flourMask * (1.0 - homog);
                vMilkMaskOut = milkMask * (1.0 - homog);
                `
              )
              .replace(
                'void main() {',
                'float vFlourMaskOut = 0.0;\nfloat vMilkMaskOut = 0.0;\nvoid main() {'
              )
              .replace(
                '#include <roughnessmap_fragment>',
                `
                #include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, 0.07, vMilkMaskOut * 0.85);
                roughnessFactor = mix(roughnessFactor, 0.90, vFlourMaskOut * 0.90);
                `
              );
        });
        return phys;
      }

      // ── STEP 4 LIVE GPU VERTEX OVEN-RISE + RIM-TO-CENTER 170 °C MAILLARD BAKING SHADER (0.00 ms CPU!) ──
      if (nm.includes('P04_SpongeLoaf270') && dynamicUniforms && dynamicUniforms.uBakeProgress) {
        const isCutWall = matName.includes('BakedSpongeCut');
        const isTopDome = matName.includes('BakedDomeCrust');
        if (phys.normalMap) phys.normalScale.set(1.45, 1.45);
        phys.envMapIntensity = 0.52;
        phys.sheen = 0.20; phys.sheenColor = new THREE.Color('#ffe2a8'); phys.sheenRoughness = 0.78;
        injectPastrySSS(phys, '#ffb84d', 0.28, 0.035, (shader) => {
          shader.uniforms.uBakeProg = dynamicUniforms.uBakeProgress;
          shader.uniforms.uRiseMorph = dynamicUniforms.uRiseMorph || { value: 1.0 };
          shader.vertexShader =
            `uniform float uRiseMorph;\nvarying vec3 vBakeLocalPos;\n` +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              `
              #include <begin_vertex>
              vBakeLocalPos = position;
              float rfBake = clamp(length(position.xz) / 0.070, 0.0, 1.0);
              float rf2 = rfBake * rfBake;
              float estCrown = 0.0068 * (1.0 - rf2);
              float zfBake = clamp((position.y - 0.0017) / max(0.01, 0.0603 + estCrown), 0.0, 1.0);
              float rawY = 0.0017 + zfBake * (0.0315 + 0.0016 * (rf2 * rf2 * rfBake));
              transformed.y = mix(rawY, position.y, uRiseMorph);
              `
            );
          const rawVec = isCutWall ? 'vec3(0.965, 0.935, 0.855)' : (isTopDome ? 'vec3(0.972, 0.945, 0.870)' : 'vec3(0.955, 0.915, 0.825)');
          shader.fragmentShader =
            `uniform float uBakeProg;\nvarying vec3 vBakeLocalPos;\n` +
            shader.fragmentShader
              .replace(
                '#include <map_fragment>',
                `
                #include <map_fragment>
                float radF = clamp(length(vBakeLocalPos.xz) / 0.070, 0.0, 1.0);
                float topF = clamp(vBakeLocalPos.y / 0.062, 0.0, 1.0);
                float heatExposure = max(radF * 0.78, topF * 0.92);
                float localBake = smoothstep(0.04, 0.88, uBakeProg * 1.18 - (1.0 - heatExposure) * 0.22);
                vec3 rawBatter = ${rawVec} * (0.95 + 0.06 * diffuseColor.g);
                diffuseColor.rgb = mix(rawBatter, diffuseColor.rgb, localBake);
                `
              )
              .replace(
                '#include <roughnessmap_fragment>',
                `
                #include <roughnessmap_fragment>
                roughnessFactor = mix(0.14, roughnessFactor, smoothstep(0.05, 0.82, uBakeProg));
                `
              );
        });
        return phys;
      }

      if (matName.includes('SilpatMat')) {
        if (phys.normalMap) phys.normalScale.set(0.95, 0.95);
        phys.clearcoat = 0.25; phys.clearcoatRoughness = 0.24; phys.envMapIntensity = 0.62;
      } else if (matName.includes('EggYolk')) {
        phys.color.set('#ff8205'); phys.roughness = 0.04; phys.clearcoat = 1.0; phys.clearcoatRoughness = 0.02; phys.envMapIntensity = 1.24;
        injectPastrySSS(phys, '#ff4d00', 0.44, 0.04);
      } else if (matName.includes('EggAlbumen')) {
        phys.roughness = 0.035; phys.clearcoat = 1.0; phys.clearcoatRoughness = 0.02; phys.envMapIntensity = 1.12;
        injectPastrySSS(phys, '#fff3c4', 0.16, 0.02);
      } else if (matName.includes('EggShell')) {
        if (phys.normalMap) phys.normalScale.set(1.45, 1.45); phys.envMapIntensity = 0.56;
        injectPastrySSS(phys, '#e89b68', 0.16, 0.02);
      } else if (matName.includes('Sugar3DFacets')) {
        phys.color.set('#fcfbf8'); phys.roughness = 0.06; phys.clearcoat = 1.0; phys.clearcoatRoughness = 0.03; phys.ior = 1.54; phys.envMapIntensity = 1.35;
      } else if (matName.includes('SugarCrystals')) {
        if (phys.normalMap) phys.normalScale.set(1.85, 1.85); phys.clearcoat = 0.48; phys.clearcoatRoughness = 0.12; phys.envMapIntensity = 0.95;
        injectPastrySSS(phys, '#fffdf7', 0.05, 0.02);
      } else if (matName.includes('MilkLiquid')) {
        phys.color.set('#fcfaf5'); phys.roughness = 0.05; phys.clearcoat = 0.96; phys.clearcoatRoughness = 0.04; phys.envMapIntensity = 0.92;
        injectPastrySSS(phys, '#fff8e8', 0.14, 0.02);
      } else if (matName.includes('GoldenOil')) {
        phys.roughness = 0.03; phys.clearcoat = 1.0; phys.clearcoatRoughness = 0.02; phys.ior = 1.47; phys.envMapIntensity = 1.24;
        injectPastrySSS(phys, '#ffc41c', 0.44, 0.04);
      } else if (matName.includes('SiftedFlour')) {
        if (phys.normalMap) phys.normalScale.set(1.95, 1.95); phys.envMapIntensity = 0.38;
        phys.sheen = 0.22; phys.sheenColor = new THREE.Color('#fffdf8'); phys.sheenRoughness = 0.86;
        injectPastrySSS(phys, '#f7ecd8', 0.04, 0.01);
      } else if (matName.includes('CoconutShredDeep')) {
        phys.color.set('#cfc5b0'); phys.roughness = 0.72; phys.envMapIntensity = 0.36;
      } else if (matName.includes('CoconutShred') || matName.includes('CoconutMound')) {
        phys.color.set('#faf8f0');
        if (phys.normalMap) phys.normalScale.set(1.45, 1.45); phys.envMapIntensity = 0.48;
        injectPastrySSS(phys, '#f7f0df', 0.07, 0.02);
      } else if (matName.includes('BakingPowderFill') || matName.includes('TiO2SnowPowder')) {
        if (phys.normalMap) phys.normalScale.set(1.85, 1.85); phys.roughness = 0.88; phys.envMapIntensity = 0.40;
      } else if (matName.includes('Walnut')) {
        if (phys.normalMap) phys.normalScale.set(1.35, 1.35); phys.clearcoat = 0.20; phys.clearcoatRoughness = 0.26; phys.envMapIntensity = 0.64;
      } else if (matName.includes('TravertineCoaster')) {
        if (phys.normalMap) phys.normalScale.set(0.95, 0.95); phys.clearcoat = 0.20; phys.clearcoatRoughness = 0.26; phys.envMapIntensity = 0.54;
      } else if (matName.includes('Sponge') || matName.includes('BakedDome')) {
        if (phys.normalMap) phys.normalScale.set(1.42, 1.42); phys.envMapIntensity = 0.52;
        phys.sheen = 0.20; phys.sheenColor = new THREE.Color('#ffe2a8'); phys.sheenRoughness = 0.80;
        injectPastrySSS(phys, '#ffb84d', 0.28, 0.035);
      } else {
        if (phys.normalMap) phys.normalScale.set(1.35, 1.35); phys.envMapIntensity = 0.46;
        injectPastrySSS(phys, '#ebd9be', 0.03, 0.008);
      }
      return phys;
    };

    child.material = Array.isArray(child.material) ? child.material.map(upgradeMat) : upgradeMat(child.material);
  });
  return group;
}

// ============================================================================
// STEP 01/05: МИЗАНСЦЕНА — 8 ОТМЕРЕННЫХ 3D-ИНГРЕДИЕНТОВ В КЕРАМИКЕ
// ============================================================================
let cachedIngAssets = null;

export async function createSpongeIngredientsScene(gltfLoader, maxAniso, layer) {
  const root = new THREE.Group();
  const gridCoords = [
    [-0.330, 0, -0.116], [-0.110, 0, -0.116], [0.110, 0, -0.116], [0.330, 0, -0.116],
    [-0.330, 0,  0.116], [-0.110, 0,  0.116], [0.110, 0,  0.116], [0.330, 0,  0.116],
  ];

  if (!cachedIngAssets) {
    const allUrls = [
      '../glb_ingredients/patisserie_platform.glb?v=26',
      '../glb_ingredients/ingredient_coaster.glb?v=26',
      ...layer.ingredients.map((i) => i.file),
    ];
    const loadedAll = [];
    for (let i = 0; i < allUrls.length; i += 3) {
      const chunk = allUrls.slice(i, i + 3);
      const res = await Promise.all(chunk.map((u) => gltfLoader.loadAsync(u)));
      loadedAll.push(...res);
    }
    const [platG, coastG, ...ingGs] = loadedAll;
    cachedIngAssets = {
      platform: upgradeIngredientOrProcessScene(platG, maxAniso),
      coaster: upgradeIngredientOrProcessScene(coastG, maxAniso),
      models: ingGs.map((g) => upgradeIngredientOrProcessScene(g, maxAniso)),
    };
  }

  const platform = cachedIngAssets.platform.clone(true);
  root.add(platform);

  const items = [];
  const anchors = [];
  const hitMeshes = [];

  layer.ingredients.forEach((ing, idx) => {
    const holder = new THREE.Group();
    const coaster = cachedIngAssets.coaster.clone(true);
    const model = cachedIngAssets.models[idx].clone(true);
    model.position.set(0, 0.0038, 0);
    holder.add(coaster, model);

    holder.traverse((c) => {
      if (c.isMesh) {
        c.material = Array.isArray(c.material) ? c.material.map((m) => m.clone()) : c.material.clone();
        c.userData.ingIdx = idx;
        hitMeshes.push(c);
      }
    });

    const isFront = idx >= 4;
    const anchorObj = new THREE.Object3D();
    anchorObj.position.set(0, isFront ? -0.004 : 0.142, isFront ? 0.112 : -0.005);
    holder.add(anchorObj);

    const [gx, , gz] = gridCoords[idx];
    holder.position.set(gx, 0, gz);
    root.add(holder);

    items.push({ holder, gx, gz, idx, delay: 0.14 + idx * 0.12, phase: idx * 0.85 });
    anchors.push({
      object: anchorObj,
      title: `0${idx + 1} · ${ing.name}`,
      sub: ing.amount,
      index: idx,
      placement: isFront ? 'bottom' : 'top',
    });
  });

  const DURATION = 3.2;
  let elapsed = 0;
  let idleTime = 0;
  let highlightedIdx = -1;
  let soloIdx = -1;
  let soloElapsed = 0;

  function applyAtTime(tNow, dt) {
    idleTime += dt;
    if (soloIdx >= 0) {
      soloElapsed += dt;
      platform.visible = false;
      items.forEach((it) => {
        const active = it.idx === soloIdx;
        it.holder.visible = active;
        if (active) {
          const pop = Math.min(1, soloElapsed / 0.40);
          const sp = pop >= 1 ? 1 : Math.max(0.02, 1 - Math.exp(-7.2 * pop) * Math.cos(pop * Math.PI * 2.0));
          it.holder.position.set(0, 0.012, 0);
          it.holder.scale.setScalar(sp * 2.35);
          it.holder.rotation.y = Math.sin(idleTime * 0.55) * 0.22;
        }
      });
      return;
    }

    platform.visible = true;
    const pt = clamp01(tNow / 0.38);
    const pEase = 1 - Math.pow(1 - pt, 3);
    platform.position.y = -0.024 * (1 - pEase);
    platform.scale.setScalar(0.91 + 0.09 * pEase);

    items.forEach((it) => {
      const t = tNow - it.delay;
      if (t <= 0) {
        it.holder.visible = false;
        return;
      }
      it.holder.visible = true;
      const pop = clamp01(t / 0.52);
      const spring = pop >= 1 ? 1 : Math.max(0.01, 1 - Math.exp(-7.2 * pop) * Math.cos(pop * Math.PI * 2.15));
      const dropY = pop >= 1 ? 0 : Math.max(0, 0.036 * Math.exp(-6.5 * pop) * Math.cos(pop * Math.PI * 1.4));
      const spinIn = pop >= 1 ? 0 : -0.24 * Math.pow(1 - pop, 2.3);

      const isHi = highlightedIdx === it.idx;
      it.holder.scale.setScalar(Math.max(0.001, spring * (isHi ? 1.10 : 1.0)));
      it.holder.position.set(it.gx, dropY + (isHi ? 0.015 : 0.0), it.gz);
      it.holder.rotation.y = spinIn + Math.sin(idleTime * 0.65 + it.phase) * 0.026 * clamp01(t);
    });
  }

  applyAtTime(0, 0);

  return {
    root,
    anchors,
    hitMeshes,
    duration: DURATION,
    shadowY: -0.0224,
    camPos: [0.0, 0.54, 0.92],
    camTgt: [0.0, 0.03, 0.015],
    getProgress() { return clamp01(elapsed / DURATION); },
    setProgress(p01) {
      soloIdx = -1;
      elapsed = clamp01(p01) * DURATION;
      applyAtTime(elapsed, 0);
    },
    highlightIngredient(idx) { highlightedIdx = idx; },
    toggleSolo(idx) {
      soloIdx = (soloIdx === idx) ? -1 : idx;
      soloElapsed = 0;
      return soloIdx;
    },
    replay() {
      soloIdx = -1;
      elapsed = 0;
      applyAtTime(0, 0);
    },
    update(dt, paused = false) {
      if (!paused && elapsed < DURATION) {
        elapsed = Math.min(DURATION, elapsed + dt);
      }
      applyAtTime(elapsed, dt);
    },
  };
}

// ============================================================================
// STEP 02/05: ПЛАНЕТАРНАЯ АЭРАЦИЯ ЯИЦ С САХАРОМ (Blender 5.3 Atelier Stand Mixer)
// - Sculpted stand mixer with planetary gear hub + two-tone stoneware bowl (z0 = 0.0112)
// - Lip-pivoted ceramic sugar bowl pouring a live Bezier sugar stream + sparkling crystals
// - Moving-whisk vortex deformation tracking the exact instantaneous (wx, wz) bulb center!
// ============================================================================
function innerBowlRadiusLocal(hAboveBase) {
  const t = clamp01((hAboveBase - 0.010) / 0.078);
  return 0.0620 + (0.1095 - 0.0620) * Math.pow(t, 0.68);
}

export async function createSpongeWhipScene(gltfLoader, maxAniso) {
  const root = new THREE.Group();
  const dyn = {
    uWhipProgress: { value: 0.0 },
    uFoamPhase: { value: 0.0 },
  };

  const gltf = await gltfLoader.loadAsync('../glb_processes/proc_02_whip_eggs_sugar.glb?v=26');
  const model = upgradeIngredientOrProcessScene(gltf, maxAniso, dyn);

  const byName = {};
  model.traverse((c) => { if (c.name) byName[c.name] = c; });
  if (byName['P02_WorkBoard']) {
    byName['P02_WorkBoard'].scale.set(0.85, 1.0, 0.87);
  }
  root.add(model);

  const foam = byName['P02_FoamSurface'];
  const yolk1 = byName['P02_Yolk1'];
  const yolk2 = byName['P02_Yolk2'];
  const rotor = byName['P02_PlanetaryRotor'];
  const whisk = byName['P02_BalloonWhisk'];
  const pourBowl = byName['P02_PourBowl_CeramicBowl'];
  const pourSug = byName['P02_PourSugarMound'];
  const crystUnit = byName['P02_SugarCrystalUnit'];

  let foamPos = null;
  let foamNrm = null;
  const foamBase = [];
  if (foam && foam.geometry) {
    foam.geometry = foam.geometry.clone();
    foamPos = foam.geometry.attributes.position;
    foamNrm = foam.geometry.attributes.normal;
    for (let i = 0; i < foamPos.count; i++) {
      const x = foamPos.getX(i);
      const y = foamPos.getY(i);
      const z = foamPos.getZ(i);
      foamBase.push({ x, y, z, r: Math.hypot(x, z), a: Math.atan2(z, x), isTop: y > -0.008 });
    }
  }

  // Planetary whisk orbit group (shaft stays cleanly inside the planetary turret hub y = 0.158..0.190!)
  const whiskOrbit = new THREE.Group();
  if (whisk) {
    whisk.position.set(0, 0, 0);
    whisk.rotation.set(0, 0, 0);
    whiskOrbit.add(whisk);
  }
  root.add(whiskOrbit);

  // Lip-pivoted ceramic sugar bowl: local (0, 0, 0) IS its +X front pouring lip!
  const pourPivot = new THREE.Group();
  if (pourBowl) { pourBowl.position.set(0, 0, 0); pourBowl.rotation.set(0, 0, 0); pourPivot.add(pourBowl); }
  if (pourSug) { pourSug.position.set(0, 0, 0); pourSug.rotation.set(0, 0, 0); pourPivot.add(pourSug); }
  root.add(pourPivot);

  // Live dynamic tapered crystalline sugar ribbon stream + sparkling faceted crystal grains!
  const sugarStreamMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#faf1e2'),
    emissive: new THREE.Color('#2b1e0d'),
    emissiveIntensity: 0.14,
    roughness: 0.20,
    clearcoat: 0.88,
    clearcoatRoughness: 0.08,
    ior: 1.52,
    envMapIntensity: 1.15,
  });
  const sugarStream = createDynamicPourStream(sugarStreamMat, 24, 12);
  root.add(sugarStream.mesh);

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const p3 = new THREE.Vector3();

  const sugarCrystals = [];
  if (crystUnit) {
    crystUnit.visible = false;
    for (let i = 0; i < 64; i++) {
      const m = crystUnit.clone();
      m.visible = false;
      root.add(m);
      sugarCrystals.push({
        mesh: m,
        offset: i / 64,
        jx: (Math.random() - 0.5) * 0.009,
        jz: (Math.random() - 0.5) * 0.009,
        sc: 0.60 + Math.random() * 0.75,
      });
    }
  }

  const BOWL_Z0 = 0.0112;
  const DURATION = 10.6;
  let t = 0;

  function applyFrame(time, forceWhip = null) {
    const whipEase = forceWhip !== null ? forceWhip : smooth01((time - 1.4) / 7.2);
    dyn.uWhipProgress.value = whipEase;
    dyn.uFoamPhase.value = time * 2.35;

    // 1. Volume expansion up the stoneware bowl (3.4 cm raw egg -> 7.1 cm billowy pale champagne foam!)
    const localFillH = 0.034 + 0.037 * whipEase;
    const fillY = BOWL_Z0 + localFillH;
    const rCur = innerBowlRadiusLocal(localFillH) + 0.0005;
    const rScale = rCur / 0.102;

    // 2. Planetary stand-mixer gear kinematics: rotating planetary rotor drum + eccentric bayonet socket + counter-spinning whisk!
    const orbAng = time * 3.8;
    const orbR = 0.0165;
    const wx = Math.cos(orbAng) * orbR;
    const wz = Math.sin(orbAng) * orbR;
    if (rotor) {
      rotor.position.set(0, 0, 0);
      rotor.rotation.set(0, -orbAng, 0);
    }
    whiskOrbit.position.set(wx, BOWL_Z0 + 0.015, wz);
    if (whisk) whisk.rotation.y = -time * 19.5;

    // 3. Moving-whisk 3D vortex depression & aerated sabayon ribbon waves on P02_FoamSurface (Fast analytical normals — 0.2ms CPU!)
    if (foam && foamPos) {
      foam.position.y = fillY;
      foam.scale.set(rScale, 1.0, rScale);
      foam.rotation.y = 0;

      const ribbonAmp = 0.0016 + 0.0038 * whipEase;
      const foamHeightAt = (lx, lz, lr, la) => {
        const rn = Math.min(1.0, lr / 0.102);
        const wallDamp = 1.0 - Math.pow(rn, 5.5);
        const dxW = lx * rScale - wx;
        const dzW = lz * rScale - wz;
        const dWhisk2 = dxW * dxW + dzW * dzW;
        const whiskFunnel = -0.0095 * Math.exp(-dWhisk2 / 0.00095) * (1.0 - 0.28 * whipEase);
        const wakeAng = Math.atan2(dzW, dxW) - orbAng;
        const whiskWake = 0.0046 * Math.exp(-dWhisk2 / 0.0022) * Math.sin(wakeAng) * (0.4 + 0.6 * whipEase);
        const spiralRibbons = Math.sin(la * 4.0 - rn * 14.0 + time * 7.8) * ribbonAmp * Math.sin(rn * Math.PI);
        return (whiskFunnel + whiskWake + spiralRibbons) * wallDamp;
      };

      const eps = 0.0025;
      for (let i = 0; i < foamBase.length; i++) {
        const b = foamBase[i];
        if (!b.isTop) continue;
        const h0 = foamHeightAt(b.x, b.z, b.r, b.a);
        foamPos.setY(i, b.y + h0);
        if (foamNrm) {
          const hx = foamHeightAt(b.x + eps, b.z, Math.hypot(b.x + eps, b.z), Math.atan2(b.z, b.x + eps));
          const hz = foamHeightAt(b.x, b.z + eps, Math.hypot(b.x, b.z + eps), Math.atan2(b.z + eps, b.x));
          const nx = -(hx - h0) / eps;
          const nz = -(hz - h0) / eps;
          const invL = 1.0 / Math.hypot(nx, 1.0, nz);
          foamNrm.setXYZ(i, nx * invL, invL, nz * invL);
        }
      }
      foamPos.needsUpdate = true;
      if (foamNrm) foamNrm.needsUpdate = true;
    }

    // 4. Two glossy whole farm egg yolks caught by the whisk & drawn into the vortex (0.0s .. 2.7s)
    [yolk1, yolk2].forEach((yk, idx) => {
      if (!yk) return;
      const yFade = clamp01(1.0 - time / 2.6);
      yk.visible = yFade > 0.02;
      if (yk.visible) {
        const a = time * (3.1 + idx * 0.5) + idx * Math.PI;
        const rad = (0.033 - idx * 0.005) * (0.35 + 0.65 * yFade);
        yk.position.set(Math.cos(a) * rad, fillY - 0.003, Math.sin(a) * rad);
        yk.scale.set(0.65 + 0.35 * yFade, 0.30 + 0.70 * yFade, 0.65 + 0.35 * yFade);
      }
    });

    // 5. Lip-pivoted ceramic sugar bowl gliding in, tilting over rim, pouring cohesive stream, then setting away!
    const bowlActive = time > 1.0 && time < 4.9;
    pourPivot.visible = bowlActive;
    let tiltRad = 0;
    const lipWorld = p0.set(-0.084, 0.134, 0.024);

    if (bowlActive) {
      const enter = smooth01((time - 1.0) / 0.55);
      const exit = time > 4.25 ? smooth01((4.9 - time) / 0.65) : 1.0;
      const presence = enter * exit;
      const pourWindow = (time > 1.45 && time < 4.25) ? Math.sin(((time - 1.45) / 2.80) * Math.PI) : 0.0;
      tiltRad = 0.08 + 0.66 * Math.pow(pourWindow, 0.65);

      lipWorld.set(-0.084 - (1 - presence) * 0.045, 0.134 + (1 - presence) * 0.022, 0.024);
      pourPivot.position.copy(lipWorld);
      pourPivot.scale.setScalar(Math.max(0.001, presence));
      // Negative Z rotation lifts the -X bowl body around the +X pouring lip at local (0,0,0)!
      pourPivot.rotation.set(0, 0, -tiltRad);

      if (pourSug) {
        const drained = smooth01((time - 1.75) / 2.15);
        pourSug.scale.set(1.0, 1.0 - 0.78 * drained, 1.0);
      }
    }

    // Sugar stream lifecycle: starts pouring ONLY once tilt exceeds 0.36 rad (t = 1.72s .. 3.98s)!
    const T_POUR_ON = 1.72;
    const T_POUR_OFF = 3.82;
    const T_DRAIN_END = 4.08;

    if (time >= T_POUR_ON && time <= T_DRAIN_END) {
      const uStart = time > T_POUR_OFF ? smooth01((time - T_POUR_OFF) / (T_DRAIN_END - T_POUR_OFF)) : 0.0;
      const uEnd = smooth01((time - T_POUR_ON) / 0.26);
      const flowStr = Math.sin(clamp01((time - T_POUR_ON) / (T_POUR_OFF - T_POUR_ON)) * Math.PI);

      p1.set(lipWorld.x + 0.022, lipWorld.y - 0.006, lipWorld.z - 0.004);
      p2.set(-0.046, fillY + 0.042, 0.014);
      p3.set(-0.038, fillY - 0.002, 0.010);

      sugarStream.updateStream(p0, p1, p2, p3, uStart, uEnd, 0.0036 * (0.72 + 0.40 * flowStr), time, true);

      sugarCrystals.forEach((d) => {
        const u = ((time - T_POUR_ON) * 1.9 + d.offset) % 1.0;
        if (u < uStart || u > uEnd) {
          d.mesh.visible = false;
          return;
        }
        d.mesh.visible = true;
        const om = 1 - u;
        const bx = om * om * om * p0.x + 3 * om * om * u * p1.x + 3 * om * u * u * p2.x + u * u * u * p3.x;
        const by = om * om * om * p0.y + 3 * om * om * u * p1.y + 3 * om * u * u * p2.y + u * u * u * p3.y;
        const bz = om * om * om * p0.z + 3 * om * om * u * p1.z + 3 * om * u * u * p2.z + u * u * u * p3.z;
        d.mesh.position.set(bx + d.jx * (0.25 + u), by, bz + d.jz * (0.25 + u));
        d.mesh.rotation.set(time * 6 + d.offset * 10, time * 8, d.offset * 7);
        d.mesh.scale.setScalar(d.sc * 1.26);
      });
    } else {
      sugarStream.mesh.visible = false;
      sugarCrystals.forEach((d) => { d.mesh.visible = false; });
    }
  }

  applyFrame(0);

  return {
    root,
    anchors: [],
    duration: DURATION,
    shadowY: -0.0184,
    camPos: [-0.275, 0.252, 0.365],
    camTgt: [-0.012, 0.106, 0.018],
    getProgress() { return clamp01(t / DURATION); },
    setProgress(p01) {
      t = clamp01(p01) * (DURATION - 0.001);
      applyFrame(t);
    },
    // Promo: real-time (~1.05x) sugar pour + whisk, foam rises smoothly to full volume
    setPromoProgress(u01) {
      const u = clamp01(u01);
      t = 1.10 + u * 3.60;
      applyFrame(t, 0.12 + 0.86 * smooth01(u));
    },
    replay() {
      t = 0;
      applyFrame(0);
    },
    update(dt, paused = false) {
      if (!paused) t = (t + dt) % DURATION;
      applyFrame(t);
    },
  };
}

// ============================================================================
// STEP 03/05: 3-ФАЗНОЕ ОБЪЕДИНЕНИЕ ТЕСТА, БЕЛОЙ ЭМУЛЬСИИ, МУКИ И КОКОСА
// - Act 1 (0.0..3.6s): Spouted porcelain carafe tilts around exact spout tip (0,0,0),
//   pouring a LIVE Bezier glossy white milk+oil+TiO2 jet that blooms a glossy white pool!
// - Act 2 (3.5..6.3s): Tambour sieve lifts from left coaster, sifts powdery flour veil,
//   then stoneware coconut bowl sprinkles 105 sculpted 3D coconut shreds!
// - Act 3 (6.1..12.6s): French silicone spatula executes 4 true 3D J-fold scooping strokes
//   while the bowl turns & our GLSL shader marbles and homogenizes the batter texture!
// ============================================================================
let cachedFoldTextures = null;

export async function createSpongeFoldScene(gltfLoader, maxAniso) {
  const root = new THREE.Group();
  const texLoader = new THREE.TextureLoader();

  if (!cachedFoldTextures) {
    const [foamTex, flourTex] = await Promise.all([
      texLoader.loadAsync('../textures_ultra/processes_pbr/whipped_foam_albedo.png?v=26'),
      texLoader.loadAsync('../textures_ultra/ingredients_pbr/fill_flour_albedo.png?v=26'),
    ]);
    [foamTex, flourTex].forEach((tx) => {
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.wrapS = THREE.RepeatWrapping;
      tx.wrapT = THREE.RepeatWrapping;
      tx.anisotropy = maxAniso;
    });
    cachedFoldTextures = { foamTex, flourTex };
  }

  const dyn = {
    uFoamTex: { value: cachedFoldTextures.foamTex },
    uFlourTex: { value: cachedFoldTextures.flourTex },
    uMilkPool: { value: 0.0 },
    uFlourDust: { value: 0.0 },
    uSwirlAng: { value: 0.0 },
    uFoldHomog: { value: 0.0 },
  };

  const gltf = await gltfLoader.loadAsync('../glb_processes/proc_03_fold_batter_coconut.glb?v=26');
  const model = upgradeIngredientOrProcessScene(gltf, maxAniso, dyn);

  const byName = {};
  model.traverse((c) => { if (c.name) byName[c.name] = c; });
  if (byName['P02_WorkBoard']) {
    byName['P02_WorkBoard'].scale.set(0.85, 1.0, 0.87);
  }
  root.add(model);

  const mixBowl = byName['P03_MixingBowl'];
  const batter = byName['P03_BatterSurface'];
  const spatula = byName['P03_SiliconeSpatula'];
  const sifter = byName['P03_FlourSifter'];
  const pitcher = byName['P03_MilkPitcher'];
  const cocBowl = byName['P03_CoconutBowl_CeramicBowl'];
  const cocMound = byName['P03_CoconutMound'];
  const shredUnit = byName['P03_CoconutShredUnit'];

  // Group coconut prep bowl + mound so they lift & tilt together from the right travertine coaster!
  const cocPivot = new THREE.Group();
  if (cocBowl) { cocBowl.position.set(0, 0, 0); cocBowl.rotation.set(0, 0, 0); cocPivot.add(cocBowl); }
  if (cocMound) { cocMound.position.set(0, 0, 0); cocMound.rotation.set(0, 0, 0); cocPivot.add(cocMound); }
  root.add(cocPivot);

  let batPos = null;
  let batNrm = null;
  const batBase = [];
  if (batter && batter.geometry) {
    batter.geometry = batter.geometry.clone();
    batPos = batter.geometry.attributes.position;
    batNrm = batter.geometry.attributes.normal;
    for (let i = 0; i < batPos.count; i++) {
      const x = batPos.getX(i);
      const y = batPos.getY(i);
      const z = batPos.getZ(i);
      batBase.push({ x, y, z, r: Math.hypot(x, z), a: Math.atan2(z, x), isTop: y > -0.008 });
    }
  }

  // LIVE Dynamic Bezier Emulsion Stream (Milk + Oil + TiO2) — warm luminous creamy-white (never dark mirror!)
  const milkStreamMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fcf9f2'),
    emissive: new THREE.Color('#4f473c'),
    emissiveIntensity: 0.30,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.38,
    clearcoatRoughness: 0.14,
    ior: 1.44,
    envMapIntensity: 0.52,
  });
  injectPastrySSS(milkStreamMat, '#fff9eb', 0.16, 0.02);
  const milkStream = createDynamicPourStream(milkStreamMat, 28, 16);
  root.add(milkStream.mesh);

  const mp0 = new THREE.Vector3();
  const mp1 = new THREE.Vector3();
  const mp2 = new THREE.Vector3();
  const mp3 = new THREE.Vector3();

  // Soft sifted flour veil particles (110 fine particles falling from vibrating steel mesh screen)
  const flourGeo = new THREE.IcosahedronGeometry(0.00125, 0);
  const flourMat = new THREE.MeshStandardMaterial({ color: 0xfaf6ec, roughness: 0.94 });
  const flourDrops = [];
  for (let i = 0; i < 110; i++) {
    const m = new THREE.Mesh(flourGeo, flourMat);
    m.visible = false;
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * 0.038;
    flourDrops.push({
      mesh: m,
      offset: i / 110,
      dx: Math.cos(ang) * rad,
      dz: Math.sin(ang) * rad,
      sc: 0.50 + Math.random() * 0.80,
    });
    root.add(m);
  }

  // 105 sculpted 3D curved coconut shreds: shower in during Act 2, then ride & fold into the batter in Act 3!
  const surfaceShreds = [];
  const fallingShreds = [];
  if (shredUnit) {
    shredUnit.visible = false;
    for (let i = 0; i < 105; i++) {
      const m = shredUnit.clone();
      m.visible = false;
      root.add(m);
      const rad = 0.008 + Math.sqrt(i / 105) * 0.084;
      surfaceShreds.push({
        mesh: m,
        baseR: rad,
        baseA: i * 2.39996,
        rotY: Math.random() * Math.PI * 2,
        appearAt: 4.85 + (i / 105) * 1.15,
        embedDepth: (i % 5) * 0.00028,
      });
    }
    for (let i = 0; i < 48; i++) {
      const m = shredUnit.clone();
      m.visible = false;
      root.add(m);
      fallingShreds.push({
        mesh: m,
        offset: i / 48,
        jx: (Math.random() - 0.5) * 0.044,
        jz: (Math.random() - 0.5) * 0.044,
      });
    }
  }

  const BAT_Y = 0.064;
  const DURATION = 12.6;
  let t = 0;

  function applyFrame(time, promo = false) {
    // ── ACT 1 (0.0s .. 3.6s): Spouted Porcelain Carafe Pouring White Milk-Oil-TiO2 Emulsion ──
    // Resting home position: spout at (0.132, 0.072, -0.105) behind right coaster; pouring spout at (0.076, 0.144, -0.014)
    const act1Approach = smooth01((time - 0.10) / 0.55);
    const act1Retreat = time > 3.05 ? smooth01((time - 3.05) / 0.60) : 0.0;
    const carafeActive = act1Approach * (1.0 - act1Retreat);
    const pourBell = (time > 0.45 && time < 3.15) ? Math.sin(((time - 0.45) / 2.70) * Math.PI) : 0.0;
    const carafeTilt = 0.62 * Math.pow(pourBell, 0.68);

    const spoutX = 0.145 * (1 - carafeActive) + 0.076 * carafeActive;
    const spoutY = 0.074 * (1 - carafeActive) + 0.144 * carafeActive;
    const spoutZ = -0.115 * (1 - carafeActive) - 0.014 * carafeActive;

    if (pitcher) {
      pitcher.visible = time < 3.75;
      pitcher.position.set(spoutX, spoutY, spoutZ);
      // Local (0,0,0) IS the -X pouring V-spout lip; +Z rotation lifts the +X body/handle around the spout!
      pitcher.rotation.set(0, 0, carafeTilt);
      const endFade = time > 3.40 ? clamp01((3.75 - time) / 0.35) : 1.0;
      pitcher.scale.setScalar(Math.max(0.001, endFade));
    }

    // Live Bezier Emulsion Stream from spout (spoutX, spoutY, spoutZ) -> batter impact (0.036, BAT_Y, -0.012)
    const M_ON = 0.66;
    const M_OFF = 2.86;
    const M_DRAIN = 3.14;
    let impactStrength = 0.0;

    if (time >= M_ON && time <= M_DRAIN) {
      const uStart = time > M_OFF ? smooth01((time - M_OFF) / (M_DRAIN - M_OFF)) : 0.0;
      const uEnd = smooth01((time - M_ON) / 0.26);
      const jetStr = Math.sin(clamp01((time - M_ON) / (M_OFF - M_ON)) * Math.PI);
      impactStrength = (uEnd > 0.92 && uStart < 0.85) ? (0.4 + 0.6 * jetStr) : 0.0;

      mp0.set(spoutX, spoutY - 0.0008, spoutZ);
      mp1.set(spoutX - 0.022 - 0.008 * jetStr, spoutY - 0.008, spoutZ + 0.001);
      mp2.set(0.041, BAT_Y + 0.042, -0.012);
      mp3.set(0.036, BAT_Y - 0.0025, -0.012);

      milkStream.updateStream(mp0, mp1, mp2, mp3, uStart, uEnd, 0.0033 * (0.62 + 0.42 * jetStr), time, false);
    } else {
      milkStream.mesh.visible = false;
    }

    dyn.uMilkPool.value = smooth01((time - 0.88) / 2.05);

    // ── ACT 2 (3.4s .. 6.2s): Tambour Flour Sieve Sifting + Coconut Shred Bowl Sprinkling ──
    // Left coaster in Three.js is at (-0.156, 0.0045, -0.068)
    if (sifter) {
      const siftLift = promo ? 0.0 : smooth01((time - 3.35) / 0.50) * (1.0 - smooth01((time - 5.35) / 0.55));
      const tapShake = (!promo && time > 3.80 && time < 5.35) ? Math.sin(time * 28.0) : 0.0;
      sifter.position.set(
        -0.148 * (1 - siftLift) + (-0.024 + tapShake * 0.0048) * siftLift,
        0.0048 * (1 - siftLift) + 0.142 * siftLift,
        -0.064 * (1 - siftLift) + 0.008 * siftLift
      );
      // Angle wooden sifter handle inward along walnut board diagonal when resting so it never protrudes past board edge!
      sifter.rotation.set(0, 1.38 * (1 - siftLift) + 0.35 * siftLift, tapShake * 0.035 * siftLift);
    }

    flourDrops.forEach((fd) => {
      if (promo || time < 3.82 || time > 5.42) {
        fd.mesh.visible = false;
        return;
      }
      const u = ((time - 3.82) * 1.35 + fd.offset) % 1.0;
      fd.mesh.visible = true;
      fd.mesh.position.set(-0.024 + fd.dx, 0.140 - (0.140 - BAT_Y) * u, 0.008 + fd.dz);
      fd.mesh.scale.setScalar(fd.sc * (1.0 - 0.20 * u));
    });

    dyn.uFlourDust.value = promo ? 1.0 : smooth01((time - 3.92) / 1.45);

    // Coconut prep bowl on right coaster (0.158, 0.0045, -0.058) lifts at 4.65s..6.15s to shower 3D coconut shreds!
    const cocLift = promo ? 0.0 : smooth01((time - 4.60) / 0.42) * (1.0 - smooth01((time - 5.85) / 0.45));
    const cocTilt = (!promo && time > 4.85 && time < 5.90) ? Math.sin(((time - 4.85) / 1.05) * Math.PI) : 0.0;
    cocPivot.position.set(
      0.158 * (1 - cocLift) + 0.082 * cocLift,
      0.0045 * (1 - cocLift) + 0.138 * cocLift,
      -0.058 * (1 - cocLift) + 0.016 * cocLift
    );
    cocPivot.rotation.set(0, 0, 0.68 * cocTilt);
    if (cocMound) {
      const cocUsed = promo ? 1.0 : smooth01((time - 4.90) / 1.0);
      cocMound.scale.set(1.0, 1.0 - 0.65 * cocUsed, 1.0);
    }

    fallingShreds.forEach((fs) => {
      if (promo || time < 4.85 || time > 5.95) {
        fs.mesh.visible = false;
        return;
      }
      const u = ((time - 4.85) * 1.45 + fs.offset) % 1.0;
      fs.mesh.visible = true;
      fs.mesh.position.set(0.036 + fs.jx * (0.4 + 0.6 * u), 0.132 - (0.132 - BAT_Y) * u, 0.012 + fs.jz * (0.4 + 0.6 * u));
      fs.mesh.rotation.set(u * 4.5, fs.offset * 12.0 + time * 2.5, u * 3.2);
    });

    // ── ACT 3 (5.95s .. 12.6s): Authentic 3D J-Fold Silicone Spatula Kinematics + Marbling Shader! ──
    const foldWindow = clamp01((time - 6.05) / 5.80); // 4 crisp J-fold strokes over 5.8s!
    const nStrokes = 4.0;
    const strokePos = foldWindow * nStrokes;
    const strokeIdx = Math.min(3, Math.floor(strokePos));
    const sPhase = strokePos - Math.floor(strokePos); // 0..1 inside each J-fold stroke

    // Gentle chef quarter-turn rotation of the stoneware bowl as strokes progress!
    const bowlTurn = smooth01(foldWindow) * 1.15;
    if (mixBowl) mixBowl.rotation.y = bowlTurn;

    // Live GLSL marbling advection & progressive homogenization!
    dyn.uSwirlAng.value = Math.pow(smooth01(foldWindow), 0.88) * 5.4;
    dyn.uFoldHomog.value = smooth01((time - 6.35) / 5.30);

    let spX = 0.115;
    let spY = 0.155;
    let spZ = 0.045;
    let activeCrest = 0.0;

    if (spatula) {
      if (time < 5.75) {
        // Poised cleanly outside the rim while milk pours & flour sifts (zero tool collisions!)
        spatula.visible = false;
      } else if (time < 6.05) {
        spatula.visible = true;
        const enter = smooth01((time - 5.75) / 0.30);
        spatula.position.set(0.110 * (1 - enter) + 0.015 * enter, 0.175 * (1 - enter) + 0.112 * enter, -0.058 * enter);
        spatula.rotation.set(-0.22 * enter, 0.25, -0.15);
      } else if (time <= 11.85) {
        spatula.visible = true;
        // True J-Fold Path:
        // sPhase 0.0..0.24: Slice down along back wall (z = -0.058 -> -0.042)
        // sPhase 0.24..0.72: Sweep under across center toward front-left (z = -0.042 -> +0.054), lifting & turning wrist 105°!
        // sPhase 0.72..1.00: Fold wave crest over top & arc back above surface to back wall!
        const strokeAz = strokeIdx * 0.28 - 0.35;
        const caS = Math.cos(strokeAz);
        const saS = Math.sin(strokeAz);

        let localAlong = 0;
        let localLat = 0;
        let bladeLift = 0;
        let wristFlip = 0;

        if (sPhase < 0.72) {
          const u = sPhase / 0.72;
          const easeU = smooth01(u);
          localAlong = -0.054 + 0.108 * easeU;
          localLat = Math.sin(u * Math.PI) * 0.024;
          // Chef 36-deg inclined J-fold scoop keeping 60% of the bordeaux silicone blade & batter crest visible!
          bladeLift = 0.098 - 0.009 * Math.sin(u * Math.PI) + 0.022 * Math.pow(u, 1.8);
          wristFlip = 0.42 + 0.72 * Math.pow(easeU, 1.35);
          activeCrest = Math.sin(u * Math.PI);
        } else {
          const u = (sPhase - 0.72) / 0.28;
          const easeU = smooth01(u);
          localAlong = 0.054 - 0.108 * easeU;
          localLat = -Math.sin(u * Math.PI) * 0.028;
          bladeLift = 0.120 + 0.020 * Math.sin(u * Math.PI) - 0.022 * easeU;
          wristFlip = 1.14 - 0.72 * easeU;
          activeCrest = 0.0;
        }

        spX = localLat * caS - localAlong * saS;
        spZ = localLat * saS + localAlong * caS;
        spY = bladeLift;

        spatula.position.set(spX, spY, spZ);
        spatula.rotation.set(wristFlip, -strokeAz + 0.25, -0.52 + 0.24 * Math.sin(sPhase * Math.PI));
      } else {
        // 11.85..12.6s: Withdraw spatula cleanly upward to admire the silky homogenized coconut batter!
        const out = smooth01((time - 11.85) / 0.60);
        spatula.visible = out < 0.98;
        spatula.position.set(0.025 + 0.075 * out, 0.105 + 0.075 * out, 0.025);
        spatula.rotation.set(0.65, 0.2, -0.25);
      }
    }

    // ── Live 3D Surface Deformation on P03_BatterSurface (Milk Impact Ripples + Sculptural Spatula J-Fold Wave!) ──
    const waveHeightAt = (x, z) => {
      const rn = Math.min(1.0, Math.hypot(x, z) / 0.100);
      const wallPin = 1.0 - Math.pow(rn, 5.0);
      let h = 0.0;

      // Capillary concentric ripples around live pouring milk jet at (0.036, -0.012)
      if (impactStrength > 0.01) {
        const dImp = Math.hypot(x - 0.036, z + 0.012);
        const dimple = -0.0045 * Math.exp(-(dImp * dImp) / 0.00022);
        const ringWave = 0.0020 * Math.sin(dImp * 145.0 - time * 18.0) * Math.exp(-dImp * 26.0);
        h += (dimple + ringWave) * impactStrength;
      }

      // Lush 3D folding batter ribbon lifted ahead of the silicone spatula blade + gentle folded ridges!
      if (activeCrest > 0.01) {
        const dx = x - spX;
        const dz = z - spZ;
        const d2 = dx * dx + dz * dz;
        const crest = 0.0135 * Math.exp(-d2 / 0.00145) * activeCrest;
        const trough = -0.0055 * Math.exp(-((dx + 0.018) ** 2 + (dz + 0.018) ** 2) / 0.0012) * activeCrest;
        h += crest + trough;
      }

      const residualFold = 0.0022 * Math.sin(Math.atan2(z, x) * 2.0 + rn * 8.0 - dyn.uSwirlAng.value) * Math.sin(rn * Math.PI) * smooth01((time - 6.0) / 1.2);
      return (h + residualFold) * wallPin;
    };

    if (batter && batPos) {
      const epsB = 0.0026;
      for (let i = 0; i < batBase.length; i++) {
        const b = batBase[i];
        if (!b.isTop) continue;
        const h0 = waveHeightAt(b.x, b.z);
        batPos.setY(i, b.y + h0);
        if (batNrm) {
          const hx = waveHeightAt(b.x + epsB, b.z);
          const hz = waveHeightAt(b.x, b.z + epsB);
          const nx = -(hx - h0) / epsB;
          const nz = -(hz - h0) / epsB;
          const invL = 1.0 / Math.hypot(nx, 1.0, nz);
          batNrm.setXYZ(i, nx * invL, invL, nz * invL);
        }
      }
      batPos.needsUpdate = true;
      if (batNrm) batNrm.needsUpdate = true;
    }

    // 105 3D Coconut Shreds riding & folding into the velvety batter!
    const homogen = dyn.uFoldHomog.value;
    surfaceShreds.forEach((sh) => {
      const vis = promo ? 1.0 : (time >= sh.appearAt ? smooth01((time - sh.appearAt) / 0.35) : 0.0);
      sh.mesh.visible = vis > 0.02;
      if (sh.mesh.visible) {
        const a = sh.baseA + dyn.uSwirlAng.value * (0.82 - 0.38 * (sh.baseR / 0.095));
        const sx = Math.cos(a) * sh.baseR;
        const sz = Math.sin(a) * sh.baseR;
        const sink = sh.embedDepth * homogen;
        sh.mesh.position.set(sx, BAT_Y + waveHeightAt(sx, sz) + 0.0011 - sink, sz);
        sh.mesh.rotation.set(0.22 * Math.sin(a * 2.0), sh.rotY - a, 0.18 * Math.cos(a * 2.0));
        sh.mesh.scale.setScalar(vis * (1.0 - 0.15 * homogen));
      }
    });
  }

  applyFrame(0);

  return {
    root,
    anchors: [],
    duration: DURATION,
    shadowY: -0.0184,
    camPos: [-0.215, 0.255, 0.340],
    camTgt: [0.000, 0.065, 0.010],
    getProgress() { return clamp01(t / DURATION); },
    setProgress(p01) {
      t = clamp01(p01) * (DURATION - 0.001);
      applyFrame(t);
    },
    // Promo: sifter & coconut bowl stay calmly on coasters (flour + coconut pre-added),
    // calm milk pour (~1.6x) then 2 slow J-fold strokes (~1.3x). Zero jumping tools.
    setPromoProgress(u01) {
      const u = clamp01(u01);
      if (u < 0.48) {
        t = 0.40 + (u / 0.48) * 3.36;
      } else {
        t = 5.80 + ((u - 0.48) / 0.52) * 3.15;
      }
      applyFrame(t, true);
    },
    replay() {
      t = 0;
      applyFrame(0);
    },
    update(dt, paused = false) {
      if (!paused) t = (t + dt) % DURATION;
      applyFrame(t);
    },
  };
}

// ============================================================================
// STEP 04/05: ВЫПЕЧКА В ВЫСОКОМ КОЛЬЦЕ ПРИ 170 °C (30–35 МИН ДО СУХОЙ ШПАЖКИ)
// - Convection oven chrome wire rack deck + anodized tray + Silpat + 265° ring & foil
// - True vertex-morphing oven rise (flat raw batter meniscus -> tall crowned baked sponge)
// - Rim-to-center progressive Maillard caramelization shader + bamboo skewer test!
// ============================================================================
export async function createSpongeBakeScene(gltfLoader, maxAniso) {
  const root = new THREE.Group();
  const dyn = {
    uBakeProgress: { value: 0.0 },
    uRiseMorph: { value: 0.0 },
  };

  const gltf = await gltfLoader.loadAsync('../glb_processes/proc_04_bake_170c.glb?v=26');
  const model = upgradeIngredientOrProcessScene(gltf, maxAniso, dyn);

  const byName = {};
  model.traverse((c) => {
    if (c.name) byName[c.name] = c;
    if (c.isMesh && (c.name.includes('Ring270') || c.name.includes('Loaf270') || c.name.includes('FoilWrap270'))) {
      const mats = Array.isArray(c.material) ? c.material : [c.material];
      mats.forEach((m) => { m.side = THREE.DoubleSide; });
    }
  });
  root.add(model);

  const skewer = byName['P04_BambooSkewer'];
  if (skewer) {
    skewer.scale.set(2.60, 1.16, 2.60);
    skewer.traverse((sc) => {
      if (sc.isMesh) {
        sc.castShadow = true;
        sc.material = new THREE.MeshStandardMaterial({ color: 0x9b6026, roughness: 0.40 });
      }
    });
  }

  // Subtle 170 °C convection oven amber glow beneath chrome wire rack
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256; glowCanvas.height = 256;
  const gCtx = glowCanvas.getContext('2d');
  const grad = gCtx.createRadialGradient(128, 128, 25, 128, 128, 126);
  grad.addColorStop(0.0, 'rgba(255, 138, 42, 0.22)');
  grad.addColorStop(0.58, 'rgba(255, 124, 24, 0.28)');
  grad.addColorStop(1.0, 'rgba(255, 140, 44, 0.0)');
  gCtx.fillStyle = grad;
  gCtx.fillRect(0, 0, 256, 256);

  const heatHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.28),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glowCanvas), transparent: true, depthWrite: false })
  );
  heatHalo.rotation.x = -Math.PI / 2;
  heatHalo.position.y = -0.0075;
  root.add(heatHalo);

  const DURATION = 10.8;
  let t = 0;

  function applyFrame(time) {
    // 100% GPU Vertex-Shader Thermal Oven Rise (0.00 ms CPU!)
    const riseEase = smooth01((time - 0.35) / 5.75);
    const ovenSpring = (time > 4.6 && time < 7.0) ? 0.035 * Math.sin(((time - 4.6) / 2.4) * Math.PI) : 0.0;
    dyn.uRiseMorph.value = riseEase + ovenSpring;

    // Rim-to-center Maillard caramelization (1.3s .. 7.4s)
    dyn.uBakeProgress.value = smooth01((time - 1.30) / 6.10);

    heatHalo.material.opacity = time < 7.6 ? (0.72 + 0.22 * Math.sin(time * 4.2)) : clamp01(1.0 - (time - 7.6) / 2.0);

    // 7.6s .. 10.1s: Dry bamboo skewer test ("проба на сухую шпажку")
    if (skewer) {
      if (time < 7.55 || time > 10.15) {
        skewer.visible = false;
      } else {
        skewer.visible = true;
        const u = (time - 7.55) / 2.60;
        let tipY = 0.118;
        if (u < 0.36) {
          tipY = 0.118 - (0.118 - 0.015) * smooth01(u / 0.36);
        } else if (u < 0.54) {
          tipY = 0.015;
        } else {
          tipY = 0.015 + (0.118 - 0.015) * smooth01((u - 0.54) / 0.46);
        }
        skewer.position.set(0.0, tipY, 0.0);
        skewer.rotation.set(0.0, 0.0, 0.04);
      }
    }
  }

  applyFrame(0);

  return {
    root,
    anchors: [],
    duration: DURATION,
    shadowY: -0.0096,
    camPos: [0.215, 0.195, 0.305],
    camTgt: [0.000, 0.038, 0.000],
    getProgress() { return clamp01(t / DURATION); },
    setProgress(p01) {
      t = clamp01(p01) * (DURATION - 0.001);
      applyFrame(t);
    },
    // Promo: smooth oven time-lapse rise, then calm skewer test
    setPromoProgress(u01) {
      const u = clamp01(u01);
      if (u < 0.55) {
        t = 0.35 + smooth01(u / 0.55) * 7.15;
      } else {
        t = 7.55 + ((u - 0.55) / 0.45) * 2.60;
      }
      applyFrame(t);
    },
    replay() {
      t = 0;
      applyFrame(0);
    },
    update(dt, paused = false) {
      if (!paused) t = (t + dt) % DURATION;
      applyFrame(t);
    },
  };
}

// ============================================================================
// STEP 05/05: СТАБИЛИЗАЦИЯ НА РЕШЁТКЕ И РАСПИЛ НОЖОМ-ПИЛОЙ НА 4 РОВНЫХ КОРЖА
// - Sponge stack centered on cooling rack at z_th = -0.018 (r = 0.070 -> z in [-0.088 .. +0.052])
// - Uncut layers stay flush at gap = 0 until the 32 cm serrated blade finishes each horizontal cut!
// - Knife rests flat on front walnut apron (z_th = +0.116), 3.6 cm clear of wire cooling rack!
// ============================================================================
export async function createSpongeSliceScene(gltfLoader, maxAniso) {
  const root = new THREE.Group();
  const gltf = await gltfLoader.loadAsync('../glb_processes/proc_05_slice_4_layers.glb?v=26');
  const model = upgradeIngredientOrProcessScene(gltf, maxAniso);

  const byName = {};
  model.traverse((c) => { if (c.name) byName[c.name] = c; });
  if (byName['P02_WorkBoard']) {
    byName['P02_WorkBoard'].scale.set(0.85, 1.0, 0.87);
  }
  root.add(model);

  const layers = [
    byName['P05_SpongeLayer1'],
    byName['P05_SpongeLayer2'],
    byName['P05_SpongeLayer3'],
    byName['P05_SpongeLayer4'],
  ].filter(Boolean);

  const knife = byName['P05_SerratedKnife'];
  const crumbUnit = byName['P05_SpongeCrumbUnit'];

  const SPONGE_Z = -0.018;
  const BASE_Y = [0.0090, 0.0238, 0.0386, 0.0534];

  const crumbs = [];
  if (crumbUnit) {
    crumbUnit.visible = false;
    for (let i = 0; i < 22; i++) {
      const m = crumbUnit.clone();
      m.visible = false;
      root.add(m);
      const cutIdx = Math.floor(i / 8);
      const frac = (i % 8) / 8;
      // Organic radial scatter around sponge perimeter (zero straight soldier lines!)
      const ang = i * 2.39996 + (i % 3) * 0.42;
      const rad = 0.073 + ((i * 37) % 19) * 0.0021;
      crumbs.push({
        mesh: m,
        cutIdx: Math.min(2, cutIdx),
        frac,
        landX: Math.cos(ang) * rad,
        landZ: SPONGE_Z + Math.sin(ang) * (rad * 0.88),
        sc: 0.48 + ((i * 17) % 11) * 0.065,
        rot: [i * 1.7, i * 2.3, i * 1.1],
      });
    }
  }

  const DURATION = 11.4;
  let t = 0;

  function applyFrame(time) {
    // 3 horizontal saw cuts from back (z = -0.100) -> front (z = +0.066), teeth facing +Z into cut!
    // Cut 1 (1.5 cm level): 1.2s .. 3.1s
    // Cut 2 (3.0 cm level): 3.6s .. 5.5s
    // Cut 3 (4.5 cm level): 6.0s .. 7.9s
    // Showcase Fan-Out of 4 Even Sponge Layers: 8.2s .. 11.4s
    const sep1 = smooth01((time - 2.35) / 0.85);
    const sep2 = smooth01((time - 4.75) / 0.85);
    const sep3 = smooth01((time - 7.15) / 0.85);
    const fan = smooth01((time - 8.20) / 1.15);

    const gap1 = 0.0038 * sep1 + 0.0095 * fan;
    const gap2 = 0.0038 * sep2 + 0.0095 * fan;
    const gap3 = 0.0038 * sep3 + 0.0095 * fan;
    const yOff = [0, gap1, gap1 + gap2, gap1 + gap2 + gap3];

    layers.forEach((ly, i) => {
      ly.position.y = BASE_Y[i] + yOff[i];
      const staggerX = (i - 1.5) * 0.0135 * fan;
      const staggerZ = (i - 1.5) * 0.0075 * fan;
      ly.position.x = staggerX;
      ly.position.z = SPONGE_Z + staggerZ;
    });

    if (knife) {
      const seamY1 = BASE_Y[1] + gap1 * 0.30;
      const seamY2 = BASE_Y[2] + gap1 + gap2 * 0.30;
      const seamY3 = BASE_Y[3] + gap1 + gap2 + gap3 * 0.30;
      const Z_BACK = SPONGE_Z - 0.084; // -0.102 (behind Ø 14 cm sponge back edge -0.088)
      const Z_FRONT = SPONGE_Z + 0.086; // +0.068 (clear in front of sponge front edge +0.052)

      knife.rotation.set(0, 0, 0);

      if (time < 0.45) {
        // Resting cleanly flat on front walnut apron (z = +0.118, y = 0.0028 — zero wire rack overlap!)
        knife.position.set(-0.045, 0.0028, 0.118);
      } else if (time < 1.20) {
        // Lift & arc outside right (r > 16.5 cm) to Z_BACK at Seam 1!
        const p = smooth01((time - 0.45) / 0.75);
        const arcX = -0.045 * (1 - p) - 0.008 * p + Math.sin(p * Math.PI) * 0.165;
        knife.position.set(arcX, 0.0028 * (1 - p) + seamY1 * p, 0.118 + (Z_BACK - 0.118) * p);
      } else if (time < 3.10) {
        // Cut 1 reciprocating saw strokes!
        const u = (time - 1.20) / 1.90;
        knife.position.set(-0.008 + Math.sin(time * 32.0) * 0.021, seamY1, Z_BACK + (Z_FRONT - Z_BACK) * u);
      } else if (time < 3.60) {
        // Arc cleanly outside right (x up to +0.175 > 0.070 sponge radius!) back to Z_BACK at Seam 2!
        const p = smooth01((time - 3.10) / 0.50);
        knife.position.set(-0.008 + Math.sin(p * Math.PI) * 0.178, seamY1 + (seamY2 - seamY1) * p, Z_FRONT + (Z_BACK - Z_FRONT) * p);
      } else if (time < 5.50) {
        // Cut 2 reciprocating saw strokes!
        const u = (time - 3.60) / 1.90;
        knife.position.set(-0.008 + Math.sin(time * 32.0) * 0.021, seamY2, Z_BACK + (Z_FRONT - Z_BACK) * u);
      } else if (time < 6.00) {
        // Arc cleanly outside right back to Z_BACK at Seam 3!
        const p = smooth01((time - 5.50) / 0.50);
        knife.position.set(-0.008 + Math.sin(p * Math.PI) * 0.178, seamY2 + (seamY3 - seamY2) * p, Z_FRONT + (Z_BACK - Z_FRONT) * p);
      } else if (time < 7.90) {
        // Cut 3 reciprocating saw strokes!
        const u = (time - 6.00) / 1.90;
        knife.position.set(-0.008 + Math.sin(time * 32.0) * 0.021, seamY3, Z_BACK + (Z_FRONT - Z_BACK) * u);
      } else {
        // Place serrated knife gently flat onto the front walnut apron (z = +0.118, clear of wire cooling rack!)
        const p = smooth01((time - 7.90) / 0.75);
        knife.position.set(-0.008 * (1 - p) - 0.045 * p, seamY3 * (1 - p) + 0.0028 * p, Z_FRONT * (1 - p) + 0.118 * p);
      }
    }

    const cutStarts = [1.20, 3.60, 6.00];
    const cutHeights = [BASE_Y[1], BASE_Y[2] + 0.0038, BASE_Y[3] + 0.0076];
    crumbs.forEach((cr) => {
      const spawnT = cutStarts[cr.cutIdx] + cr.frac * 1.75;
      if (time < spawnT) {
        cr.mesh.visible = false;
        return;
      }
      cr.mesh.visible = true;
      const dtC = clamp01((time - spawnT) / 0.52);
      const startX = cr.landX > 0 ? 0.068 : -0.068;
      const startY = cutHeights[cr.cutIdx];
      const onRack = Math.abs(cr.landX) < 0.140 && cr.landZ > (SPONGE_Z - 0.095) && cr.landZ < (SPONGE_Z + 0.095);
      const landY = onRack ? 0.0088 : 0.0016;
      cr.mesh.position.set(
        startX + (cr.landX - startX) * dtC,
        startY + 0.011 * Math.sin(dtC * Math.PI) - (startY - landY) * (dtC * dtC),
        cr.landZ
      );
      cr.mesh.rotation.set(cr.rot[0] * dtC, cr.rot[1] * dtC, cr.rot[2] * dtC);
      cr.mesh.scale.setScalar(cr.sc);
    });
  }

  applyFrame(0);

  return {
    root,
    anchors: [],
    duration: DURATION,
    shadowY: -0.0184,
    camPos: [-0.235, 0.215, 0.335],
    camTgt: [0.000, 0.042, -0.012],
    getProgress() { return clamp01(t / DURATION); },
    setProgress(p01) {
      t = clamp01(p01) * (DURATION - 0.001);
      applyFrame(t);
    },
    // Promo: real-time (1.0x) last saw pass, knife set down, 4 discs fan out
    setPromoProgress(u01) {
      t = 5.80 + clamp01(u01) * 3.60;
      applyFrame(t);
    },
    replay() {
      t = 0;
      applyFrame(0);
    },
    update(dt, paused = false) {
      if (!paused) t = (t + dt) % DURATION;
      applyFrame(t);
    },
  };
}
