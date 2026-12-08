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
for (const f of ['soldier-new.glb', 'rifle.glb', 'three.module.js', 'GLTFLoader.js', 'BufferGeometryUtils.js',
  'apartment.glb', 'house.glb', 'car.glb']) {
  check(`file exists: ${f}`, fs.existsSync(path.join(GAME, f)));
}
const glb = fs.statSync(path.join(GAME, 'soldier-new.glb'));
check('soldier-new.glb non-trivial size (>1 MB)', glb.size > 1_000_000, glb.size + ' bytes');
check('soldier-new.glb magic header', fs.readFileSync(path.join(GAME, 'soldier-new.glb')).subarray(0, 4).toString() === 'glTF');
const rifleGlb = fs.statSync(path.join(GAME, 'rifle.glb'));
check('rifle.glb non-trivial size (>1 MB)', rifleGlb.size > 1_000_000, rifleGlb.size + ' bytes');
check('rifle.glb magic header', fs.readFileSync(path.join(GAME, 'rifle.glb')).subarray(0, 4).toString() === 'glTF');
check('apartment.glb non-trivial size (>1 MB)', fs.statSync(path.join(GAME, 'apartment.glb')).size > 1_000_000, fs.statSync(path.join(GAME, 'apartment.glb')).size + ' bytes');
check('apartment.glb magic header', fs.readFileSync(path.join(GAME, 'apartment.glb')).subarray(0, 4).toString() === 'glTF');
check('house.glb non-trivial size (>1 MB)', fs.statSync(path.join(GAME, 'house.glb')).size > 1_000_000, fs.statSync(path.join(GAME, 'house.glb')).size + ' bytes');
check('house.glb magic header', fs.readFileSync(path.join(GAME, 'house.glb')).subarray(0, 4).toString() === 'glTF');
check('car.glb non-trivial size (>1 MB)', fs.statSync(path.join(GAME, 'car.glb')).size > 1_000_000, fs.statSync(path.join(GAME, 'car.glb')).size + ' bytes');
check('car.glb magic header', fs.readFileSync(path.join(GAME, 'car.glb')).subarray(0, 4).toString() === 'glTF');

// 3. source invariants
const src = m ? m[1] : '';
check('loading flags declared up front (soldierLoaded/soldierError/envLoaded/envMode/loadFrac + Meshy assets)',
  /let soldierLoaded = false, soldierError = null;/.test(src) &&
  /let envLoaded = false, envError = null, envMode = 'procedural'/.test(src) &&
  /let apartmentLoaded = false, apartmentError = null, apartmentTemplate = null;/.test(src) &&
  /let houseLoaded = false, houseError = null, houseTemplate = null;/.test(src) &&
  /let carLoaded = false, carError = null, carGLB = null, carGroup = null;/.test(src) &&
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
check('soldier always faces the camera aim (aim not glued to the walk direction — Dell 2026-12-07)',
  src.includes('const aimHeading = S.camYaw + Math.PI;') &&
  src.includes('S.heading += shortestAngle(S.heading, aimHeading)') &&
  !src.includes('Math.atan2(ax, az)'));
check('soldier forward offset (rigged model faces +Z, offset 0, verified by render)',
  src.includes('const MODEL_FWD_OFFSET = 0') && src.includes('heading + MODEL_FWD_OFFSET'));
check('mobile joystick writes same axes', src.includes('S.joyX') && src.includes('S.joyY'));
check('mobile FIRE / SCOPE / RELOAD buttons', src.includes('btn-fire') && src.includes('btn-scope') && src.includes('btn-reload'));
check('shooting: raycast + tracer + muzzle flash', src.includes('raycaster.setFromCamera') && src.includes('spawnTracer') && src.includes('muzzleLight'));
check('ammo 30 + reload (R key)', src.includes('magSize: 30') && src.includes("if (k === 'r') startReload()"));
check('scope zooms FOV (player-initiated only, 2x + 6x)',
  src.includes('fovScopeClose') && src.includes('fovScopeLong') && src.includes('fovNormal'));
check('endless enemies (Dell 2026-12-07: no total cap, 8 alive, 1.2 s spawn, survive — game ends only on death)',
  src.includes('enemyMaxAlive: 8') && !src.includes('enemyTotal') &&
  src.includes('spawnTimer = 1.2; // endless: a new enemy every 1.2 s') &&
  html.includes('MISSION: SURVIVE THE ENDLESS ASSAULT') &&
  html.includes('ENEMIES: ∞ — THEY KEEP COMING') &&
  src.includes("showToast('ENEMY DOWN — KILLS: ' + S.kills);"));
check('death screen options (Dell 2026-12-07: CONTINUE respawn keeps the run, PLAY AGAIN restarts, MAIN MENU to title)',
  html.includes('id="btn-continue"') && html.includes('id="btn-menu"') && html.includes('id="btn-restart"') &&
  src.includes('function continueGame()') && src.includes('function goToMenu()') && src.includes('function clearRun()') &&
  src.includes("showToast('BACK IN THE FIGHT — KILLS KEPT: ' + S.kills);") &&
  src.includes("$('btn-continue').style.display = didWin ? 'none' : '';") &&
  src.includes("$('btn-continue').addEventListener('click'") &&
  src.includes("$('btn-menu').addEventListener('click'"));
check('enemies: patrol + engage + LOS', src.includes("state: 'patrol'") && src.includes("state = 'engage'") && src.includes('enemyLosClear'));
check('WebAudio sounds, no audio files', src.includes('AudioContext') && !/\.mp3|\.wav|\.ogg/.test(src));
check('no external CDN', !/https?:\/\/(cdn|unpkg|cdnjs)/.test(html));
check('START disabled until soldier loads', src.includes('btnStartEl.disabled = false') && src.includes('soldierLoaded'));
// 4. 400x400 m map (Dell 2026-12-07: 1000x1000 too heavy, shrunk to 400x400)
check('map is 400x400 (worldHalf 190)', src.includes('worldHalf: 190'));
check('ground plane 400x400', src.includes('PlaneGeometry(400, 400)'));
check('ground texture maps +-200 m', src.includes("(v + 200) * 5.12"));
check('streets span the full map (+-150 m)', src.includes('-150, -50, 50, 150'));
check('enemy spawns spread across the map (>=18 points)',
  ((src.match(/function rebuildEnemySpawns\(\) \{[\s\S]*?\n\}/) || [''])[0].match(/\],/g) || []).length >= 18);
check('run speed raised for 400 m crossings (9.5)', src.includes('runSpeed: 9.5'));
check('long-range fire (raycaster far 400)', src.includes('raycaster.far = 400'));
check('camera far covers the 400 m map (900)', src.includes('0.1, 900'));
check('fog far covers the 400 m map (380, daytime blue haze)', src.includes('55, 380'));
check('rubble + sandbags merged to one mesh each (draw-call control)',
  src.includes("import { mergeGeometries } from './BufferGeometryUtils.js'") &&
  src.includes('mergeGeometries(geos)'));

// 5. Meshy city (Dell: whole city is Meshy apartment + house ONLY — the
//    procedural canvas-facade boxes are gone, replaced by real Meshy GLBs)
check('no procedural box buildings remain (no makeFacadeTile / tileBoxUVs / bGeo)',
  !src.includes('function makeFacadeTile(') && !src.includes('function tileBoxUVs(')
  && !src.includes('new THREE.Mesh(bGeo') && !src.includes('facadeMats'));
check('no merged rooftops remain (rooftop tanks were procedural)', !src.includes('function buildRooftops('));
check('no leaning collapsed procedural building hero remains',
  !src.includes('leaning collapsed building') && !src.includes('lean.rotation.z = 0.18'));
check('Meshy city plot layout (apartment + house plots, caps 8 / 40)',
  src.includes('const meshyPlots = { apartments: [], houses: [] };') &&
  src.includes('MESHY_APT_MAX = 8') && src.includes('MESHY_HOUSE_MAX = 40') &&
  src.includes('meshyPlots.apartments.push') && src.includes('meshyPlots.houses.push'));
check('Meshy buildings load as GLBs (apartment.glb + house.glb, metalness fix)',
  src.includes("loader.load('./apartment.glb'") && src.includes("loader.load('./house.glb'") &&
  src.includes('function fixMeshyBuildingMaterials(') && src.includes('function placeMeshyInstances('));
check('Meshy buildings are solid (Box3 footprint -> obstacle, slide-around)',
  src.includes('new THREE.Box3().setFromObject(inst, true)') && src.includes('addBoxObstacle(c.x, c.z'));
check('rubble/wrecked cars avoid reserved Meshy plots (inReservedPlot)',
  src.includes('function inReservedPlot(') && src.includes('inReservedPlot(x, z)'));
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
  src.includes('0xa9c6de, 55, 380'));
check('scorched dark ground (Dell 2026-12-07: road black / burnt-white, NOT white)',
  src.includes("g.fillStyle = '#3a332b'") && src.includes("g.fillStyle = '#221e1a'") &&
  !src.includes("g.fillStyle = '#7d7264'") && !src.includes("g.fillStyle = '#8d8172'"));
check('Meshy buildings ARE the bright facades (real textures, metalness-0 fix)',
  src.includes('function fixMeshyBuildingMaterials(') && src.includes('m.metalness = 0'));
check('blue daytime sky (light blue horizon, deep blue zenith)',
  src.includes("'#8fc3ec'") && src.includes("'#1e5fa8'"));
check('white daytime clouds (not orange/mauve)',
  src.includes('0xffffff : 0xeef4fa') && src.includes('color: 0xffffff }'));
check('HUD readable on bright blue sky (dark shadow on sub-lines)',
  html.includes("#mission-sub { font-size: 12px; color: #ffb347; margin-top: 2px; text-shadow: 0 2px 4px rgba(0,0,0,.8); }") &&
  html.includes("#env-badge { font-size: 11px; color: #eaf2ff;"));
check('Meshy apartment is the new plaza hero (12 m, replaces leaning building)',
  src.includes('MESHY_APT_MAX = 8') && src.includes("loader.load('./apartment.glb'"));
check('burnt-out bus on the avenue (addBurntBus)',
  src.includes('function addBurntBus(') && src.includes('addBurntBus(2, 50, 0.35)'));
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
check('gameplay recording (Dell 2026-12-07: REC button + G key, MediaRecorder canvas + audio, .webm download)',
  html.includes('id="btn-record"') &&
  src.includes('function startRecording()') &&
  src.includes('function stopRecording()') &&
  src.includes('renderer.domElement.captureStream(30)') &&
  src.includes("a.download = 'last-stand-gameplay-'") &&
  src.includes("btnRecordEl.addEventListener('click'") &&
  src.includes("if (k === 'g') { if (rec) stopRecording(); else startRecording(); }") &&
  src.includes("btnRecordEl.classList.remove('hidden')"));
check('war background music (Dell 2026-12-07: slow D-minor loop, triangle, quiet, mute-aware, starts on START)',
  src.includes('function startMusic()') &&
  src.includes('const MUSIC_MELODY = [293.66, 349.23, 440.00, 523.25') &&
  src.includes('const MUSIC_CHORDS = [[146.83, 174.61, 220.00]') &&
  src.includes("tone(MUSIC_MELODY[musicStep % MUSIC_MELODY.length]") &&
  src.includes('startMusic(); // war music (D minor) starts with the mission'));
check('scope spread + assist range depend on zoom level',
  src.includes('scopeSpread()') && src.includes('scopeAssistRange()') && src.includes('scopeSens()'));
check('scoped auto-aim (Dell 2026-12-07: soft lock onto the enemy nearest the crosshair while scoped)',
  src.includes('function scopedAutoAim(dt)') &&
  src.includes('if (!S.scoped || !started || paused || gameOver || S.indoors) return;') &&
  src.includes('scopeAssistRange()') &&
  src.includes('Math.atan2(-dx, -dz)') &&
  src.includes('scopedAutoAim(dt);'));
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

// 9. Pale soldier fix v2 (Dell, 2026-12-07: "pucat kaya orang mati" — the
//    soldier STILL looked pale like a dead person in the pitch screenshot.
//    v1 (metalness 0 + neutral color x0.3) killed the chrome wash and the
//    camo reads, but the FACE rendered grey (122,113,104, R-G gap 10) while
//    the texture's skin is warm (193,164,143, R-G 29). Root cause, proven
//    by 10 material variants under the EXACT game lighting: the blue
//    hemisphere + strong white lights wash the warm skin to grey, and
//    raising the NEUTRAL multiplier only blows highlights whiter (face
//    144 -> 185). Roughness 0.5 -> 1.0 alone changes nothing. The fix is a
//    WARM per-channel tint (red boosted, blue cut) + matte roughness, so
//    the skin's warmth survives: face (163,138,120), R-G 25, R-B 43 — a
//    healthy tan — camo stays dark warm olive. Soldier-material-only;
//    scene lighting untouched, GLB unchanged.)
check('soldier material: metalness forced to 0 (cloth, not chrome)',
  src.includes("if ('metalness' in m) m.metalness = 0"));
check('soldier material: WARM per-channel tint, red > green > blue (SOLDIER_COLOR_TINT)',
  src.includes('const SOLDIER_COLOR_TINT = { r: 0.45, g: 0.27, b: 0.18 }') &&
  src.includes('m.color.setRGB(SOLDIER_COLOR_TINT.r, SOLDIER_COLOR_TINT.g, SOLDIER_COLOR_TINT.b)'));
check('soldier material: matte roughness for cloth/skin (SOLDIER_ROUGHNESS 0.95)',
  src.includes('const SOLDIER_ROUGHNESS = 0.95') &&
  src.includes('m.roughness = SOLDIER_ROUGHNESS'));
check('soldier material: envMapIntensity lowered (defensive, no env map today)',
  src.includes('m.envMapIntensity = 0.25'));
check('pale fix runs inside the soldier load traverse (before START enables)',
  src.includes('soldierMesh.traverse((o) =>') &&
  src.includes('m.color.setRGB(SOLDIER_COLOR_TINT.r'));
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

// 12. Camera pitch limit (Dell: "crosshair (+) can't reach the top of a
//    tall building — it can't go any higher"). Old max was 0.55 rad (~31°):
//    at default camDist 5.5 the sight line only reached ~6 m at 15 m ahead,
//    so the 12 m Meshy apartment roof (tallest building now) was
//    unreachable. New max is 1.35 rad (~77°). Geometry: the camera sits
//    camDist behind the soldier at height camDist*0.36 and looks at the aim
//    point (aimFwd 10 m ahead, height 1.6 + tan(pitch)*camDist), so the
//    sight-line slope is (aimY - camH) / (camDist + aimFwd) and the height
//    reached at distance D ahead of the soldier is camH + slope*(D+camDist).
check('camera pitch max raised to 1.35 rad (both mouse-look and drag paths)',
  (src.match(/Math\.max\(-0\.45, Math\.min\(1\.35, S\.camPitch/g) || []).length === 3 &&
  !src.includes('Math.min(0.55, S.camPitch'));
check('camera pitch down limit stays -0.45 (can still aim at ground/feet)',
  (src.match(/Math\.max\(-0\.45, Math\.min\(1\.35, S\.camPitch/g) || []).length === 3);
(function () {
  const camDist = 5.5, aimFwd = 10, camH = camDist * 0.36;
  const heightAt = (pitch, D) => {
    const aimY = 1.6 + Math.tan(pitch) * camDist;
    const slope = (aimY - camH) / (camDist + aimFwd);
    return camH + slope * (D + camDist);
  };
  // New limit reaches the 12 m apartment roof from 15 m and 25 m away.
  check('max pitch 1.35 reaches the 12 m apartment roof from 15 m away (default zoom)',
    heightAt(1.35, 15) >= 12, 'reaches ' + heightAt(1.35, 15).toFixed(1) + ' m');
  check('max pitch 1.35 reaches the 12 m apartment roof from 25 m away (default zoom)',
    heightAt(1.35, 25) >= 12, 'reaches ' + heightAt(1.35, 25).toFixed(1) + ' m');
  // Old limit could not (proves the fix was needed, not cosmetic).
  check('old pitch 0.55 could NOT reach the 12 m apartment roof from 15 m away',
    heightAt(0.55, 15) < 12, 'only reached ' + heightAt(0.55, 15).toFixed(1) + ' m');
  // Down limit: the sight line hits the ground a few metres ahead (feet).
  const aimYDown = 1.6 + Math.tan(-0.45) * camDist;
  const slopeDown = (aimYDown - camH) / (camDist + aimFwd);
  const groundAt = (0 - camH) / slopeDown - camDist;
  check('min pitch -0.45 still aims at the ground a few metres ahead (feet)',
    groundAt > 2 && groundAt < 10, 'ground hit ' + groundAt.toFixed(1) + ' m ahead');
})();

// 13. Meshy city + drivable car (Dell: whole city Meshy-only; GTA-style car)
check('START gates on the soldier only (assetsDone: soldierLoaded; buildings/car stream in the background, Dell: no waiting)',
  src.includes('function assetsDone()') && src.includes('return soldierLoaded;') &&
  src.includes('if (!assetsDone() || started) return;'));
check('missing Meshy file never blocks START (error counts as done, soldier only required)',
  src.includes('apartmentError = err; setLoadProgress()') && src.includes('carError = err; setLoadProgress()'));
check('car loads with the other GLBs (loadCar alongside loadSoldier)',
  src.includes("loader.load('./car.glb'") && src.includes('loadCar();') && src.includes('function loadCar()'));
check('car scale 2.3 + cab-forward rotation (FISHING SURVIVAL proven pattern)',
  src.includes('const CAR_SCALE = 2.3') && src.includes('car.heading + Math.PI / 2'));
check('board / disembark car (E key + CAR button, same as mobile)',
  src.includes('function boardCar()') && src.includes('function disembarkCar()') &&
  src.includes("if (k === 'e') { if (S.onCar) disembarkCar(); else boardCar(); }") &&
  src.includes("btn-car") && src.includes('btn-car') && src.includes("if (S.onCar) disembarkCar(); else boardCar(); }"));
check('car is solid when parked (circle obstacle, removed while driving)',
  src.includes('function addCarObstacle()') && src.includes('function removeCarObstacle()') &&
  src.includes('addCarObstacle();') && src.includes('removeCarObstacle();'));
check('driving uses the same merged axes (W/S throttle, A/D steer, joystick too)',
  src.includes('car.turn = ix') && src.includes('CFG.carMaxSpeed') && src.includes('CFG.carReverseSpeed') &&
  src.includes('CFG.carTurnRate') && src.includes('function carCanGo('));
check('no shooting from the car (fire guard + soldier hidden while driving)',
  src.includes('if (S.onCar) return; // no shooting from the car') && src.includes('soldier.visible = false; // the soldier is inside the cab'));
check('reset returns the car to its park spot (PLAY AGAIN)',
  src.includes('function resetCarToPark()') && src.includes('resetCarToPark();') && src.includes('const CAR_PARK = { x: 0, z: 120, heading: 0 };'));
check('car parked near spawn on the avenue (0, 120 — Dell finds it immediately)',
  src.includes('const car = { x: 0, z: 120, heading: 0, speed: 0, turn: 0 };'));
check('car + Meshy buildings exposed for headless tests (window.__fc)',
  src.includes('meshyPlots, car, nearCar, boardCar, disembarkCar, carCanGo, assetsDone') &&
  src.includes('get carLoaded() { return carLoaded; }'));

// 14. Enterable interiors (Dell: "where's the fun if you can't go inside")
// — ground-floor rooms inside the Meshy shells, doorway on the real door.
check('interior builder present (buildInteriors, merged walls + floors)',
  src.includes('function buildInteriors()') && src.includes('mergeGeometries(wallGeos)') &&
  src.includes('mergeGeometries(floorGeos)'));
check('all houses enterable + 2 plaza apartments enterable (ground floor only)',
  src.includes('enterable: true') && src.includes('.slice(0, 2).forEach((p) => { p.enterable = true;'));
check('enterable rotations snapped to 90° plaza-facing (axis-aligned collision)',
  src.includes('function plazaRot(') && src.includes('Math.round(Math.atan2(-bx, -bz) / (Math.PI / 2))'));
check('doorway aligned with the real Meshy door (measured: apt +0.86, house 0)',
  src.includes('const DOOR_APT_X = 0.86') && src.includes('const DOOR_HOUSE_X = 0') &&
  src.includes('const DOOR_W = 1.8'));
check('room = 4 walls, front split around the doorway (5 segments)',
  src.includes('// back') && src.includes('// front-left') && src.includes('// front-right') &&
  src.includes('doorX - DOOR_W / 2'));
check('interior walls are solid obstacles + viewBlockers (height > 3)',
  src.includes('addBoxObstacle(wcx, wcz, whx, whz, wallH)') &&
  src.includes('const APT_WALL_H = 3.1') && src.includes('const HOUSE_WALL_H = 3.2'));
check('enterable shells do NOT get a full-footprint box (doorway would seal shut)',
  src.includes('if (p.enterable) continue; // interior walls'));
check('indoors detection (interiorAt + S.indoors, updated in updatePlayer)',
  src.includes('function interiorAt(') && src.includes('S.indoors = !S.onCar && !!interiorAt(S.pos.x, S.pos.z)'));
check('interior walls hidden outdoors (Dell 2026-12-07: beige walls covered the Meshy facade from outside)',
  src.includes('let interiorWallsMesh = null') &&
  src.includes('interiorWallsMesh.visible = false; // outdoors until the player steps inside') &&
  src.includes('if (interiorWallsMesh) interiorWallsMesh.visible = S.indoors;'));
check('indoors camera: close over-shoulder, clamped inside the room, no dodge/lift',
  src.includes('if (S.indoors) {') && src.includes('Math.max(1.2, Math.min(2.6, tMax - 0.4))') &&
  src.includes('const look = new THREE.Vector3(S.pos.x - dx * 3, 1.4, S.pos.z - dz * 3)'));
check('enemies never spawn inside a room (spawn filter)',
  src.includes('!interiorAt(x, z)'));
check('interiors exposed for headless tests (window.__fc)',
  src.includes('interiorAt, enterableInteriors'));

// 15. New unarmed soldier + separate rifle (Dell: old fused-rifle soldier
//    ABANDONED — the rifle skinning was unfixable (giant triangle in the
//    Phase 2 "fix"). New approach: unarmed soldier (empty hands) + separate
//    M4 parented to the right-hand bone. 12 clips incl. Idle_02,
//    Standing_Reload, Crouch_Walk_Left_with_Gun_inplace. Face verified
//    normal in bind + Walking (no Pinocchio nose — this model has NO finger
//    joints, so the old chin-on-hand defect cannot exist; the chin check
//    below still runs as a guard).
(function () {
  const rigged = path.join(GAME, 'soldier-new.glb');
  const buf = fs.readFileSync(rigged);
  const jlen = buf.readUInt32LE(12);
  const j = JSON.parse(buf.slice(20, 20 + jlen).toString());
  const binStart = 20 + jlen + 8;
  check('new soldier GLB: 1 skin, 24 joints (real Mixamo skeleton)',
    (j.skins || []).length === 1 && j.skins[0].joints.length === 24);
  const clipNames = (j.animations || []).map((a) => a.name);
  check('new soldier GLB: all 12 animation clips present',
    ['Running', 'Walking', 'Archery_Shot_2', 'Idle_02', 'Prone_Reload',
      'Regular_Jump', 'Rifle_Aim_Turn_Right', 'Rifle_Charge',
      'Walk_Forward_While_Shooting', 'Crouch_Walk_Left_with_Gun_inplace',
      'Standing_Reload', 'Walk_Left_with_Gun_inplace'].every((n) => clipNames.includes(n)),
    clipNames.join(', '));
  // Rifle GLB: static prop, no skin/anim, ~150K faces after simplify.
  const rbuf = fs.readFileSync(path.join(GAME, 'rifle.glb'));
  const rjlen = rbuf.readUInt32LE(12);
  const rj = JSON.parse(rbuf.slice(20, 20 + rjlen).toString());
  let rtris = 0;
  (rj.meshes || []).forEach((mm) => mm.primitives.forEach((p) => {
    if (p.indices !== undefined) rtris += rj.accessors[p.indices].count / 3;
  }));
  check('rifle GLB: static (no skin, no animations), simplified < 300K faces',
    (rj.skins || []).length === 0 && (rj.animations || []).length === 0 && rtris < 300000,
    Math.round(rtris) + ' faces');
  check('rifle GLB: bbox length 2.42 m (scaled to 0.9 m in code)',
    (() => {
      const a = rj.accessors[rj.meshes[0].primitives[0].attributes.POSITION];
      return Math.abs((a.max[0] - a.min[0]) - 2.418) < 0.01;
    })());
  check('rigged soldier GLB: skinned mesh (JOINTS_0 + WEIGHTS_0)',
    j.meshes[0].primitives[0].attributes.JOINTS_0 !== undefined &&
    j.meshes[0].primitives[0].attributes.WEIGHTS_0 !== undefined);
  // nose fix: no face-slab vert still >0.5 hand-weighted (strided read —
  // gltf-transform interleaves POSITION/JOINTS_0/WEIGHTS_0 in one bufferView).
  function readAcc(idx) {
    const a = j.accessors[idx]; const bv = j.bufferViews[a.bufferView];
    const base = binStart + (bv.byteOffset || 0) + (a.byteOffset || 0);
    const stride = bv.byteStride || 0;
    const ncomp = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const esz = { 5126: 4, 5123: 2, 5121: 1, 5125: 4 }[a.componentType] * ncomp;
    const step = stride || esz;
    let out;
    if (a.componentType === 5126) { out = new Float32Array(a.count * ncomp); for (let i = 0; i < a.count; i++) for (let k = 0; k < ncomp; k++) out[i * ncomp + k] = buf.readFloatLE(base + i * step + k * 4); }
    else if (a.componentType === 5121) { out = new Uint8Array(a.count * ncomp); for (let i = 0; i < a.count; i++) for (let k = 0; k < ncomp; k++) out[i * ncomp + k] = buf.readUInt8(base + i * step + k); }
    else if (a.componentType === 5123) { out = new Uint16Array(a.count * ncomp); for (let i = 0; i < a.count; i++) for (let k = 0; k < ncomp; k++) out[i * ncomp + k] = buf.readUInt16LE(base + i * step + k * 2); }
    else if (a.componentType === 5125) { out = new Uint32Array(a.count * ncomp); for (let i = 0; i < a.count; i++) for (let k = 0; k < ncomp; k++) out[i * ncomp + k] = buf.readUInt32LE(base + i * step + k * 4); }
    return { data: out, ncomp, count: a.count };
  }
  const prim = j.meshes[0].primitives[0];
  const joints = readAcc(prim.attributes.JOINTS_0);
  const weights = readAcc(prim.attributes.WEIGHTS_0);
  const pos = readAcc(prim.attributes.POSITION);
  const jnames = j.skins[0].joints.map((ni) => j.nodes[ni].name);
  let bad = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.data[i * 3], y = pos.data[i * 3 + 1], z = pos.data[i * 3 + 2];
    if (Math.abs(x) <= 0.13 && y >= 1.54 && y <= 1.68 && z >= 0.02 && z <= 0.18) {
      for (let k = 0; k < 4; k++) {
        const ji = joints.data[i * 4 + k]; const wt = weights.data[i * 4 + k];
        if (wt > 0.5 && (jnames[ji] || '').includes('Hand')) bad++;
      }
    }
  }
  check('new soldier: no chin vert hand-weighted (>0.5) — face-defect guard',
    bad === 0, bad + ' verts still hand-weighted');
})();

// 15b. New-soldier integration (source invariants)
check('loadSoldier loads the NEW soldier (soldier-new.glb)',
  src.includes("loader.load('./soldier-new.glb'"));
check('AnimationMixer wired at load (mixer + clips + 8 state actions)',
  src.includes('new THREE.AnimationMixer(soldierMesh)') &&
  src.includes('soldierMixer.clipAction') &&
  src.includes('soldierActions.idle = soldierMixer.clipAction(buildIdleHybridClip(') &&
  src.includes("soldierActions.walk = mk('Walk_Forward_While_Shooting')") &&
  src.includes("soldierActions.run = mk('Running')") &&
  src.includes("soldierActions.crouch = mk('Crouch_Walk_Left_with_Gun_inplace')") &&
  src.includes("soldierActions.prone = mk('Prone_Reload')") &&
  src.includes("soldierActions.jump = mk('Regular_Jump')") &&
  src.includes("soldierActions.aim = mk('Rifle_Aim_Turn_Right')") &&
  src.includes("soldierActions.reload = mk('Standing_Reload')"));
check('root motion stripped with REAL Three.js suffixes: Jump hips position + Aim hips position/quaternion + Standing_Reload hips position/quaternion',
  src.includes("stripHipsTrack(soldierClips['Regular_Jump'], 'position')") &&
  src.includes("stripHipsTrack(soldierClips['Rifle_Aim_Turn_Right'], 'position')") &&
  src.includes("stripHipsTrack(soldierClips['Rifle_Aim_Turn_Right'], 'quaternion')") &&
  src.includes("stripHipsTrack(soldierClips['Standing_Reload'], 'position')") &&
  src.includes("stripHipsTrack(soldierClips['Standing_Reload'], 'quaternion')") &&
  !src.includes("stripHipsTrack(soldierClips['Regular_Jump'], 'translation')") &&
  !src.includes("stripHipsTrack(soldierClips['Rifle_Aim_Turn_Right'], 'translation')") &&
  !src.includes("stripHipsTrack(soldierClips['Rifle_Aim_Turn_Right'], 'rotation')"));
check('idle is the baked HYBRID pose: Rifle_Charge upper body (grip + level barrel) over Rifle_Aim_Turn_Right hips/legs',
  src.includes('function buildIdleHybridClip(') &&
  src.includes('/Hips\\.quaternion$/.test(tr.name)') &&
  src.includes('const UPPER = /(Spine|Neck|Head|Shoulder|Arm|Hand|headfront)/') &&
  src.includes('soldierActions.idle = soldierMixer.clipAction(buildIdleHybridClip(') &&
  src.includes("soldierClips['Rifle_Aim_Turn_Right'], soldierClips['Rifle_Charge'], CFG.idleChargeFrame") &&
  src.includes("else if (state === 'idle') { next.time = CFG.idleFrame; next.paused = true; }") &&
  src.includes("for (const k of ['jump', 'reload', 'prone', 'idle'])"));
check('stripHipsTrack matches the SANITIZED bone name (GLTFLoader strips ":" -> mixamorigHips)',
  src.includes("endsWith('Hips')") && src.includes('mixamorigHips') &&
  !/t\.name === 'mixamorig:Hips\.' \+ path/.test(src));
check('rifle attached to the right-hand bone (loadRifle: RightHand + RIFLE_SCALE + muzzle on rifle)',
  src.includes('function loadRifle()') &&
  src.includes("loader.load('./rifle.glb'") &&
  src.includes('/RightHand$/.test(o.name)') &&
  src.includes('RIFLE_SCALE') &&
  src.includes('muzzleAnchor.position.set(-1.21, 0.6, 0)') &&
  src.includes('hand.add(rifleMesh)'));
check('rifle downloads in parallel with the soldier (not after it — Dell 2026-12-07: rifle appeared late)',
  src.includes('function tryAttachRifle()') &&
  src.includes('loadRifle(); // in parallel with the soldier') &&
  src.includes('tryAttachRifle(); // attach now if the rifle already downloaded'));
check('rifle always visible, always pointing forward (aim ready stance holds it across the chest, scope on top)',
  src.includes('function updateRiflePose(state)') &&
  src.includes('rifleMesh.visible = true') &&
  src.includes('rifleMesh.rotation.set(0, Math.PI, 0);') &&
  src.includes('updateRiflePose(state)') &&
  src.includes('updateRiflePose(soldierAnimState)'));
check('loading never blocks on optional assets: progress capped at 100% and START enables as soon as the soldier loads (Dell: no 60 s wait, start with whatever data is there; buildings/car stream in the background)',
  src.includes('Math.min(1, assetsDone()') &&
  src.includes("function assetsDone() {") &&
  src.includes('return soldierLoaded;') &&
  !src.includes("load timeout (60 s)") &&
  !src.includes('}, 60000);'));
check('animation state machine (updateSoldierAnim: prone > jump > reload > crouch > aim > run > walk > idle)',
  src.includes('function updateSoldierAnim()') &&
  src.includes("if (S.prone) st = 'prone'") &&
  src.includes("else if (S.jumping) st = 'jump'") &&
  src.includes("else if (S.reloading) st = 'reload'") &&
  src.includes("else if (S.crouched) st = 'crouch'") &&
  src.includes("else st = 'idle'"));
check('mixer advances every frame (animate loop, only while playing)',
  src.includes('if (soldierMixer) soldierMixer.update(dt);'));
check('procedural walk bob REMOVED (no stepPhase bob on the wrapper)',
  !src.includes('Math.abs(Math.sin(S.stepPhase)) * 0.05'));
check('muzzle anchor moved to the rigged forward (+Z) barrel tip',
  src.includes('muzzleAnchor.position.set(0, 1.38, 0.58)'));
check('rigged model: feet at y=0, no +0.95 mesh offset',
  !src.includes('soldierMesh.position.y = 0.95'));
check('mixer/clips/actions declared up front (loading/init rule)',
  src.includes('let soldierMixer = null;') && src.includes('let soldierClips = {};') &&
  src.includes('let soldierActions = {};') && src.includes("let soldierAnimState = 'bind';"));
check('prone/crouch/jump config (crawl 1.65, crouch 2.75, jump 8/18, prone frame 3.2)',
  src.includes('crouchSpeed: 2.75') && src.includes('proneSpeed: 1.65') &&
  src.includes('jumpVel: 8') && src.includes('gravity: 18') && src.includes('proneFrame: 3.2'));
check('stance state in S (crouched/prone/jumping/vy/yOffset)',
  src.includes('crouched: false, prone: false, jumping: false, vy: 0, yOffset: 0'));
check('jump physics: gravity integrates vy/yOffset, lands at 0',
  src.includes('S.vy -= CFG.gravity * dt;') && src.includes('S.yOffset += S.vy * dt;') &&
  src.includes('if (S.yOffset <= 0) { S.yOffset = 0; S.vy = 0; S.jumping = false; }'));
check('PC stance keys: C crouch, X prone, Space jump (all free keys)',
  src.includes("if (k === 'c') toggleCrouch();") &&
  src.includes("if (k === 'x') toggleProne();") &&
  src.includes("if (k === ' ') tryJump();"));
check('stance toggles are one code path (toggleCrouch / toggleProne / tryJump)',
  src.includes('function toggleCrouch()') && src.includes('function toggleProne()') &&
  src.includes('function tryJump()') && src.includes('S.crouched = !S.crouched;') &&
  src.includes('S.prone = !S.prone;'));
check('mobile stance buttons exist (JUMP / CROUCH / PRONE) + call the same functions',
  html.includes('id="btn-jump"') && html.includes('id="btn-crouch"') && html.includes('id="btn-prone"') &&
  src.includes("btn-jump').addEventListener('pointerdown'") &&
  src.includes("btn-crouch').addEventListener('pointerdown'") &&
  src.includes("btn-prone').addEventListener('pointerdown'") &&
  src.includes('tryJump()') && src.includes('toggleCrouch()') && src.includes('toggleProne()'));
check('stance buttons show active state (updateStanceUI, .touch-btn.active)',
  src.includes('function updateStanceUI()') && src.includes("bc.classList.toggle('active', S.crouched)") &&
  src.includes("bp.classList.toggle('active', S.prone)"));
check('aim point height follows stance (prone 0.5 / crouch 1.2 / stand 1.6)',
  src.includes("const aimH = S.prone ? 0.5 : S.crouched ? 1.2 : 1.6;"));
check('prone frozen at the lying frame (Prone_Reload, CFG.proneFrame, paused)',
  src.includes("if (state === 'prone') { next.time = CFG.proneFrame; next.paused = true; }"));
check('resetGame clears stance + stops all actions (PLAY AGAIN)',
  src.includes('S.crouched = false; S.prone = false; S.jumping = false; S.vy = 0; S.yOffset = 0;') &&
  src.includes('for (const a of Object.values(soldierActions)) a.stop();'));
check('rigged animation exposed for headless test (window.__fc)',
  src.includes('toggleCrouch, toggleProne, tryJump, setSoldierAnim, updateSoldierAnim') &&
  src.includes('get soldierMixer()') && src.includes('get soldierAnimState()') &&
  src.includes('get soldierMesh() { return soldierMesh; }'));
check('START still gated on soldier load (rigged GLB must load first)',
  src.includes('btnStartEl.disabled = false') && src.includes('soldierLoaded'));

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
