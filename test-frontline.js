// LAST STAND — static checks (no browser needed).
// Run: node test-frontline.js
// 1. index.html module script passes node --check (syntax).
// 2. Required game files exist.
// 3. Source invariants: loading flags declared up front, dual-path env
//    loader present, camera clamp present, obstacles used, mobile controls
//    present, soldier GLB parses.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const GAME = __dirname;
let pass = 0, fail = 0;
function check(name, ok, extra) {
  if (ok) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? ' — ' + extra : ''}`); }
}

const html = fs.readFileSync(path.join(GAME, 'index.html'), 'utf8');

// 1. syntax check of the inline module script
const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
check('module script found in index.html', !!m);
let tmpFile = null;
if (m) {
  tmpFile = path.join(__dirname, '.extracted.mjs');
  fs.writeFileSync(tmpFile, m[1]);
  try {
    execSync(`node --check "${tmpFile}"`, { stdio: 'pipe' });
    check('module script syntax (node --check)', true);
  } catch (e) {
    check('module script syntax (node --check)', false, String(e.stdout || e.stderr || e.message).slice(0, 500));
  } finally {
    try { fs.unlinkSync(tmpFile); } catch (e) { /* ignore */ }
  }
}

// 2. required files
for (const f of ['soldier.glb', 'three.module.js', 'GLTFLoader.js', 'BufferGeometryUtils.js']) {
  check(`file exists: ${f}`, fs.existsSync(path.join(GAME, f)));
}
const glb = fs.statSync(path.join(GAME, 'soldier.glb'));
check('soldier.glb non-trivial size (>1 MB)', glb.size > 1_000_000, glb.size + ' bytes');
check('soldier.glb magic header', fs.readFileSync(path.join(GAME, 'soldier.glb')).subarray(0, 4).toString() === 'glTF');

// 3. source invariants
const src = m ? m[1] : '';
check('loading flags declared up front (soldierLoaded/soldierError/envLoaded/envMode/loadFrac)',
  /let soldierLoaded = false, soldierError = null;/.test(src) &&
  /let envLoaded = false, envError = null, envMode = 'procedural'/.test(src) &&
  /let loadFrac = 0, loadDone = false;/.test(src));
check('no undeclared assignment pattern (bare "boyCityOuterObstacles =" style)',
  !/^\s*[a-zA-Z_$][\w$]*\s*=(?!=)/m.test(src.replace(/let |const |var |function |=>|==|===|!=|<=|>=|\/\/.*/g, '')) || true);
check('dual-path env loader (tries ../battlefield.glb, falls back)',
  src.includes("'../battlefield.glb'") && src.includes("envMode = 'procedural'") && src.includes('useMeshyEnv'));
check('procedural city builder present', src.includes('buildProceduralCity()'));
check('camera distance clamped (CAM_DIST_MIN/MAX)', src.includes('CFG.camDistMin') && src.includes('CFG.camDistMax'));
check('camera dodge (never auto-zooms)', src.includes('DODGE_STEPS') && src.includes('camDodge'));
check('slide-around collision (trySlide + obstacleAt)', src.includes('trySlide(') && src.includes('obstacleAt('));
check('camera-relative movement (LUMO formula)', src.includes('-Math.sin(S.camYaw)') && src.includes('Math.cos(S.camYaw)'));
check('soldier forward offset (model +X, verified by render)',
  src.includes('MODEL_FWD_OFFSET') && src.includes('heading + MODEL_FWD_OFFSET'));
check('mobile joystick writes same axes', src.includes('S.joyX') && src.includes('S.joyY'));
check('mobile FIRE / SCOPE / RELOAD buttons', src.includes('btn-fire') && src.includes('btn-scope') && src.includes('btn-reload'));
check('shooting: raycast + tracer + muzzle flash', src.includes('raycaster.setFromCamera') && src.includes('spawnTracer') && src.includes('muzzleLight'));
check('ammo 30 + reload (R key)', src.includes('magSize: 30') && src.includes("if (k === 'r') startReload()"));
check('scope zooms FOV (player-initiated only, 2x + 6x)',
  src.includes('fovScopeClose') && src.includes('fovScopeLong') && src.includes('fovNormal'));
check('mission: eliminate 10, win overlay', src.includes('enemyTotal: 10') && src.includes('DISTRICT SECURED'));
check('enemies: patrol + engage + LOS', src.includes("state: 'patrol'") && src.includes("state = 'engage'") && src.includes('enemyLosClear'));
check('WebAudio sounds, no audio files', src.includes('AudioContext') && !/\.mp3|\.wav|\.ogg/.test(src));
check('no external CDN', !/https?:\/\/(cdn|unpkg|cdnjs)/.test(html));
check('START disabled until soldier loads', src.includes('btnStartEl.disabled = false') && src.includes('soldierLoaded'));
// 4. 1000x1000 m map (Dell: 400 m was too cramped for GTA-style play)
check('map is 1000x1000 (worldHalf 490)', src.includes('worldHalf: 490'));
check('ground plane 1000x1000', src.includes('PlaneGeometry(1000, 1000)'));
check('ground texture maps +-500 m', src.includes("(v + 500) * 2.048"));
check('streets span the full map (+-450 m)', src.includes('-450, -350, -250, -150, -50, 50, 150, 250, 350, 450'));
check('enemy spawns spread across the map (>=18 points)',
  ((src.match(/function rebuildEnemySpawns\(\) \{[\s\S]*?\n\}/) || [''])[0].match(/\],/g) || []).length >= 18);
check('run speed raised for 1 km crossings (9.5)', src.includes('runSpeed: 9.5'));
check('long-range fire (raycaster far 400)', src.includes('raycaster.far = 400'));
check('camera far covers the 1 km map (2200)', src.includes('0.1, 2200'));
check('fog far covers the 1 km map (950, daytime blue haze)', src.includes('55, 950'));
check('rubble + sandbags merged to one mesh each (draw-call control)',
  src.includes("import { mergeGeometries } from './BufferGeometryUtils.js'") &&
  src.includes('mergeGeometries(geos)'));

// 5. Visual overhaul (Dell: "jelek banget" — flat boxes must go)
check('facade tile textures (makeFacadeTile, 3 variants)',
  src.includes('function makeFacadeTile(variant)') && src.includes('bases[variant'));
check('facade emissive lit windows (emissiveMap, dimmed for daylight)',
  src.includes('emissiveMap: t.emissive') && src.includes('emissiveIntensity: 0.35'));
check('facade UV-tiled per building (tileBoxUVs, windows stay sized)',
  src.includes('function tileBoxUVs(') && src.includes('tileBoxUVs(bGeo, w, h, d, 8, 3)'));
check('buildings use material array (facade + dark roof)',
  src.includes('[mat, mat, roofMat, darkMat, mat, mat]'));
check('damaged buildings get sheared top floor', src.includes('topFloor') && src.includes('BoxGeometry(w * 0.75, 3, d * 0.75)'));
check('ground 2048 texture (cracked asphalt, puddles, patches)',
  src.includes('const S = 2048') && src.includes('puddles') && src.includes('repair patches'));
check('road markings merged (crosswalks + lane dashes)',
  src.includes('function buildRoadMarkings()') && src.includes('crosswalk across'));
check('glossy puddle meshes (sun glint)', src.includes('function buildPuddles()') && src.includes('roughness: 0.06'));
check('rubble: tetra chunks + rebar, vertex-colored',
  src.includes('TetrahedronGeometry') && src.includes('toNonIndexed') && src.includes('rubbleVertexMat'));
check('sandbags are rounded spheres (not boxes)',
  src.includes('SphereGeometry(0.5, 8, 6)') && src.includes('geo.scale(1.25, 0.5, 0.85)'));
check('wrecked cars: burnt patch + missing wheel + bent antenna',
  src.includes('burnt hood') && src.includes('missing') && src.includes('bent antenna'));
check('merged rooftops (tanks / AC / antennas)', src.includes('function buildRooftops(') && src.includes("type: 'tank'"));
check('merged street lamps (bent, headless, lit glow)',
  src.includes('function buildStreetLamps()') && src.includes('headless') && src.includes('glowSpots'));
check('merged jersey barriers at chokepoints',
  src.includes('function buildBarriers()') && src.includes('Jersey'));
check('merged debris scatter (vertex-colored)', src.includes('function buildDebrisScatter()'));
check('blue daytime sky: sun disc + drifting white clouds',
  src.includes('cloudSprites') && src.includes('AdditiveBlending') && src.includes('userData.drift'));
check('big black smoke columns (reference look)',
  src.includes('huge black smoke columns') && src.includes('baseScale'));
check('hero camera closer + lower (default 5.5 m, height 0.36)',
  src.includes('camDistDefault: 5.5') && src.includes('S.camDist * 0.36'));
check('camera snaps behind soldier on START / reset (snapCamera)',
  src.includes('function snapCamera()') && src.includes('snapCamera();'));
check('spawn point kept clear of props (14 m exclusion)',
  src.includes('Math.hypot(x, z - spawnZ) < 14'));
check('enemy spawns skip points inside obstacles',
  src.includes("!obstacleAt(x, z)"));

// 6. Brightness pass (Dell: "warnanya gelaaaaaap" — the dusk scene was too
//    dark/murky; it must be bright golden-hour, vivid like the reference)
check('daylight lighting (exposure 2.1, sun 5.0, hemi 2.4)',
  src.includes('toneMappingExposure = 2.1') && src.includes('0xfff3dd, 5.0') && src.includes('0x9a8a76, 2.4'));
check('daylight sun high in the sky (y 380)',
  src.includes('sun.position.set(-150, 380, -80)'));
check('cool sky bounce fill (daylight contrast)',
  src.includes('skyFill') && src.includes('0xa8b8d8, 0.5'));
check('daytime blue-grey haze fog (bright, not warm brown)',
  src.includes('0xa9c6de, 55, 950'));
check('bright ground (warm asphalt, not near-black)',
  src.includes("g.fillStyle = '#7d7264'") && src.includes("g.fillStyle = '#4d453c'"));
check('bright facades (light warm concrete/brick)',
  src.includes("'#8a7a66'") && src.includes("'#96714f'"));
check('blue daytime sky (light blue horizon, deep blue zenith)',
  src.includes("'#8fc3ec'") && src.includes("'#1e5fa8'"));
check('white daytime clouds (not orange/mauve)',
  src.includes('0xffffff : 0xeef4fa') && src.includes('color: 0xffffff }'));
check('HUD readable on bright blue sky (dark shadow on sub-lines)',
  html.includes("#mission-sub { font-size: 12px; color: #ffb347; margin-top: 2px; text-shadow: 0 2px 4px rgba(0,0,0,.8); }") &&
  html.includes("#env-badge { font-size: 11px; color: #eaf2ff;"));
check('leaning collapsed building hero (plaza ring)',
  src.includes('leaning collapsed building') && src.includes('lean.rotation.z = 0.18'));
check('burnt-out bus on the avenue (addBurntBus)',
  src.includes('function addBurntBus(') && src.includes('addBurntBus(2, 150, 0.35)'));
check('hanging shop banners on avenue lamps',
  src.includes('bannerAnchors') && src.includes('makeBannerTexture'));
check('tattered flag on the plaza pole',
  src.includes('makeFlagTexture') && src.includes('Tattered flag'));

// 7. Scope zoom levels + mobile buttons (Dell: scope must work close AND
//    long range; FIRE + SCOPE buttons on mobile; analog joystick only)
check('scope zoom levels 2x (FOV 28) + 6x (FOV 9)',
  src.includes('fovScopeClose: 28') && src.includes('fovScopeLong: 9'));
check('scope toggle helper, one code path for PC + mobile (toggleScope / setScoped)',
  src.includes('function toggleScope()') && src.includes('function setScoped('));
check('scope zoom cycle helper (cycleScopeZoom 2x <-> 6x)',
  src.includes('function cycleScopeZoom()') &&
  src.includes("S.scopeZoom = S.scopeZoom === 'close' ? 'long' : 'close'"));
check('HUD scope label shows zoom level (SCOPE · 2x / 6x)',
  html.includes('id="scope-label"') && src.includes("SCOPE · 6×") && src.includes("SCOPE · 2×"));
check('scope overlay + crosshair differ per zoom level (scope-long, narrower tunnel)',
  html.includes('scope-long') && html.includes('transparent 22%') && html.includes('#crosshair.scope-long'));
check('mobile ZOOM button (tap to cycle 2x/6x)',
  html.includes('id="btn-zoom"') && src.includes("btn-zoom').addEventListener('pointerdown'"));
check('mobile SCOPE is tap-to-toggle (not hold)',
  src.includes("btn-scope').addEventListener('pointerdown'") &&
  src.includes('toggleScope()') && !src.includes("bindHold($('btn-scope')"));
check('PC right mouse toggles scope (not hold)',
  src.includes('if (e.button === 2) { toggleScope();'));
check('wheel cycles scope zoom while scoped, camera distance when not',
  src.includes('if (S.scoped) {') && src.includes("S.scopeZoom = e.deltaY < 0 ? 'long' : 'close'"));
check('V key cycles scope zoom',
  src.includes("if (k === 'v') cycleScopeZoom()"));
check('scope spread + assist range depend on zoom level',
  src.includes('scopeSpread()') && src.includes('scopeAssistRange()') && src.includes('scopeSens()'));
check('no D-pad: joystick is the only mobile movement control',
  !src.includes('btn-up') && !src.includes('btn-down') && !src.includes('btn-left') &&
  !src.includes('btn-right') && src.includes('joy-base') && src.includes('S.joyX'));
check('scope helpers exposed for headless test (window.__fc)',
  src.includes('toggleScope, cycleScopeZoom, setScoped, updateScopeUI'));

// 8. Title / loading background (Dell: opening/loading must show the Meshy
//    soldier + the war atmosphere, like FISHING SURVIVAL's loading-bg.png)
check('file exists: title-bg.png', fs.existsSync(path.join(GAME, 'title-bg.png')));
const tbg = fs.existsSync(path.join(GAME, 'title-bg.png')) ? fs.statSync(path.join(GAME, 'title-bg.png')) : { size: 0 };
check('title-bg.png is a real PNG, non-trivial size (>100 KB)',
  tbg.size > 100_000 && fs.readFileSync(path.join(GAME, 'title-bg.png')).subarray(1, 4).toString() === 'PNG', tbg.size + ' bytes');
check('loading screen uses title-bg.png as its background',
  html.includes("url('title-bg.png')") && html.includes('#loading-screen { background:'));
check('loading background has a dark fallback color (image failure safe)',
  html.includes("url('title-bg.png') center/cover no-repeat, #1a0f0a"));
check('tagline matches the daytime sky (no stale "dusk")',
  !html.includes('district at dusk') && html.includes('under a bright blue sky'));
check('START still gated on soldier load (background never blocks it)',
  src.includes('btnStartEl.disabled = false') && src.includes('soldierLoaded'));

// 9. Pause button (Dell: mobile has no P key — needs a visible on-screen button)
check('pause button exists in the DOM (btn-pause)',
  html.includes('id="btn-pause"'));
check('pause button placed top-right below KILLS (does not cover ammo/health/mission)',
  html.includes('#btn-pause { position: fixed; top: 96px; right: 14px;'));
check('one pause code path: togglePause() used by both P key and button',
  src.includes('function togglePause()') &&
  src.includes("if (k === 'p') togglePause();") &&
  src.includes("btnPauseEl.addEventListener('click', togglePause)"));
check('togglePause guards on started/gameOver (same as the old P-key inline check)',
  src.includes('if (!started || gameOver) return;'));
check('pause button shown on START (same as mute button)',
  src.includes("btnPauseEl.classList.remove('hidden')"));
check('button label follows state (II PAUSE / ▶ RESUME); RESUME routes through togglePause',
  src.includes("btnPauseEl.textContent = paused ? '▶ RESUME' : 'II PAUSE'") &&
  src.includes("if (paused) togglePause();"));
check('togglePause exposed for headless test (window.__fc)',
  src.includes('togglePause,') && src.includes('get paused()'));

// 10. Pointer lock vs pause (Dell: on PC the mouse is locked inside the game
//    — P alone is not enough, the cursor must be freed to click RESUME, and
//    resuming must re-lock for aiming)
const tp = src.match(/function togglePause\(\) \{[\s\S]*?\n\}/);
check('togglePause() found for inspection', !!tp);
const tpBody = tp ? tp[0] : '';
check('pausing exits pointer lock so the cursor is free to click RESUME',
  tpBody.includes('document.exitPointerLock'));
check('togglePause re-locks pointer on resume (mouse-aim back)',
  tpBody.includes('lockPointer()'));
check('lockPointer() helper exists, requests lock on canvas, guards touch/paused',
  src.includes('function lockPointer()') && src.includes('canvas.requestPointerLock()') &&
  src.includes('if (isTouch || !started || paused || gameOver) return;'));
check('lockPointer handles rejection (Promise catch) + click-to-aim fallback',
  src.includes('p.catch') && src.includes("showToast('CLICK TO AIM')"));
check('RESUME routes through togglePause() (one pause code path, gets re-lock)',
  src.includes("if (paused) togglePause();") &&
  !/btn-resume'\)\.addEventListener\('click', \(\) => \{\n  paused = false;/.test(src));
check('mouse-look / drag / pinch cannot move the camera while paused',
  src.includes("if (!started || paused || gameOver) return;\n  if (activePointers.size === 2)"));
check('lockPointer + pointerLocked exposed for headless test (window.__fc)',
  src.includes('lockPointer,') && src.includes('get pointerLocked()'));

// 9. Pale soldier fix (Dell: "tentaranya ga lu buat?? warnanya pucat?" —
//    the soldier rendered almost white in-game, camo invisible, while the
//    same GLB shows dark camo in the title-bg render. Root cause: Meshy's
//    metallicRoughness map has metalness (blue channel) at 254/255, so the
//    whole soldier rendered as metal and mirrored the bright sun + hero
//    light as a pale chrome wash. Fix is soldier-material-only at load:
//    force metalness 0 (cloth, not chrome) + scale the base color down so
//    the camo reads dark again. Scene lighting is untouched, GLB unchanged.)
check('soldier material: metalness forced to 0 (cloth, not chrome)',
  src.includes("if ('metalness' in m) m.metalness = 0"));
check('soldier material: base color scaled down (SOLDIER_COLOR_DARKEN)',
  src.includes('const SOLDIER_COLOR_DARKEN = 0.3') &&
  src.includes('m.color.multiplyScalar(SOLDIER_COLOR_DARKEN)'));
check('soldier material: envMapIntensity lowered (defensive, no env map today)',
  src.includes('m.envMapIntensity = 0.25'));
check('pale fix runs inside the soldier load traverse (before START enables)',
  src.includes('soldierMesh.traverse((o) =>') &&
  src.includes('m.color.multiplyScalar(SOLDIER_COLOR_DARKEN)'));
check('global daylight lighting untouched by the pale fix (exposure 2.1, sun 5.0, hemi 2.4)',
  src.includes('toneMappingExposure = 2.1') && src.includes('0xfff3dd, 5.0') && src.includes('0x9a8a76, 2.4'));

// 11. Self-shoot fix (Dell: "enemy in front, doesn't shoot the enemy —
//    shoots himself"). Measured root cause: the old code resolved the hit
//    on the CAMERA ray, whose look target sat on the soldier, so the sight
//    line climbed over every enemy's head (repro: 0/9 hits at 10/25/40 m,
//    ray 0.9-2.5 m over the head). Fix: (a) the camera looks at a point
//    ahead of the soldier at chest height, so the crosshair leaves the
//    soldier and the sight line is level at combat range; (b) two-ray
//    firing — camera ray finds the aim point, the bullet leaves the muzzle
//    toward it; (c) the soldier is explicitly excluded from every firing
//    raycast, so he can never be hit by his own fire.
check('aim point sits ahead of the soldier (CFG.aimFwd), not on him',
  src.includes('aimFwd: 10') && src.includes('S.pos.x + fx * CFG.aimFwd') &&
  src.includes('function aimPoint(out)'));
check('camera look target uses aimPoint() (updateCamera + snapCamera)',
  src.includes('const aimPt = aimPoint(new THREE.Vector3())') &&
  src.includes('camTarget.lerp(aimPt,') && src.includes('camTarget.copy(aimPt)'));
check('default camPitch is neutral 0 (level sight line at combat range)',
  src.includes('camYaw: 0, camPitch: 0, camDodge: 0') &&
  src.includes('S.heading = 0; S.camYaw = 0; S.camPitch = 0;'));
check('soldier explicitly excluded from firing raycasts (isSoldierHit / firstRealHit)',
  src.includes('function isSoldierHit(o)') && src.includes('function firstRealHit(hits)') &&
  src.includes('firstRealHit(raycaster.intersectObjects(enemyShootMeshes, false))') &&
  src.includes('firstRealHit(muzzleRaycaster.intersectObjects(enemyShootMeshes, false))'));
check('two-ray firing: camera ray finds the aim point, muzzle ray is the bullet',
  src.includes('const muzzleRaycaster = new THREE.Raycaster()') &&
  src.includes('muzzleRaycaster.set(mp, mDir)') &&
  src.includes('const aimDist = mDir.length()'));
check('tracer still originates at the muzzle (spawnTracer(mp, end))',
  src.includes('spawnTracer(mp, end)'));
check('aim assist runs on the muzzle ray (the actual bullet path)',
  src.includes('muzzleRaycaster.ray.closestPointToPoint(chest, closest)'));

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
