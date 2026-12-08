# LAST STAND — GTA-style open-world war game (v1)

Single-page Three.js game. No login, no CDN, no external files.

## Run locally

```bash
cd game
python3 -m http.server 8902
# open http://localhost:8902/
```

(or open `index.html` directly — ES modules + GLB load from `file://` as well.)

## Map — dual path (works either way)

- If `../battlefield.glb` exists (the Meshy war-torn city environment, one
  folder up from `game/`), the game loads it as the map: the procedural city
  is hidden, collision + camera blockers are rebuilt from the GLB mesh
  bounding boxes, and the play area follows the GLB footprint. The HUD badge
  reads `MAP: MESHY BATTLEFIELD`.
- If it is missing (current state), the game uses the built-in procedural
  war-torn city (400×400 m — shrunk from 1000×1000 on 2026-12-07 because
  Dell's PC lagged with 168 Meshy buildings; now max 8 apartments + 40
  houses): damaged/intact buildings, rubble, wrecked cars, sandbags,
  central plaza, smoke columns. HUD badge reads `MAP: PROCEDURAL CITY`.
- Ground is flat y=0 in both modes (documented v1 assumption for the Meshy
  map — it is a street block).

## Controls

| PC | Mobile |
|---|---|
| WASD / arrows — move (camera-relative) | Left joystick — move (same axes) |
| Mouse drag — look & aim (up/down = pitch) | Drag on screen — look & aim |
| Click / hold — fire | FIRE button (hold) |
| Right mouse — scope (FOV zoom) | SCOPE button |
| R — reload | RELOAD button |
| Shift — run | RUN button |
| Wheel — zoom 4–12 m | Pinch — zoom |
| M — mute, P — pause | 🔊 button |

Mission: eliminate 10 enemies to secure the district. M4, 30-round mag,
auto reload on empty. Enemies patrol, then engage with line-of-sight
checks; kills, ammo, health and enemies-left are in the HUD.

## Soldier

`./soldier-new.glb` (16.9 MB, Meshy unarmed soldier, 1.80 m, 24 joints,
12 animations) + `./rifle.glb` (12.1 MB, separate M4 with telescopic
scope, 0.9 m after scale). The rifle is parented to the right-hand bone
(`mixamorigRightHand`) so it follows the hand in every clip; the Mixamo
armature is authored in centimetres (scale 0.01), so the rifle is scaled
37.2x to compensate. Face verified normal (no Pinocchio nose),
fingers/head/feet correct.

### Idle pose (2026-12-07 — Dell: tegap, M4 laras ke depan, dua tangan)
Idle is a **baked hybrid clip** (`buildIdleHybridClip`), not a single
frozen animation: the upper body comes from `Rifle_Charge` (right hand on
the pistol grip, left hand on the handguard, barrel dead ahead, scope on
top) and the hips/legs from `Rifle_Aim_Turn_Right` (standing stance, hips
tracks stripped so the body faces the camera heading and stays in place).
The hips rotation and spine chain come from `Rifle_Aim_Turn_Right`
(upright pelvis and spine). The charge clip's pelvis + spine lean the
torso ~22° forward (the soldier visibly hunched in game), and the aim
clip's own spine still leans ~10.9°, so the baked pose is straightened:
the Spine root is pitched back 10.9° and both shoulders forward 17.2°
so the hands stay on the rifle and the barrel stays level. Measured
(column-major matrices): torso lean 22.1° → 3.0°, muzzle direction
(−0.06, 0, 1.00), i.e. level and straight ahead, head level, neck height
unchanged. The pose is baked to a 1-key clip at load, so nothing animates
and no GLB is modified.

## Tests

```bash
node test-frontline.js   # 190 static checks: syntax, files, invariants
node shot-visual.js      # headless load + fresh title/gameplay screenshots
node test-move.js        # headless movement/fire/spawn regression check
node test-scope.js       # headless scope toggle / zoom 2x-6x check
node shot-titlebg.js     # headless title screenshot (map-preview-v6-titlebg.png)
```

## Visuals (overhaul 2026-12-07 — Dell: the flat boxes looked "jelek banget")

Procedural canvas textures, no external assets: tiled facade tiles with
lit/broken windows + emissive glow, UV-tiled per building so windows stay
sized; 2048 ground texture (cracked asphalt, sidewalks, patches, tire
tracks, sunset puddles); merged road markings (crosswalks, lane dashes);
glossy puddle meshes; vertex-colored rubble (tetra chunks + rebar);
rounded-sphere sandbags; wrecked cars (burnt patch, missing wheel, bent
antenna); merged rooftops (tanks/AC/antennas), street lamps (bent/headless/
lit), jersey barriers, debris scatter; dusk sky (gradient dome, sun glow,
drifting clouds, 3 big black smoke columns); hero camera closer/lower
(5.5 m default) with instant snap on START. Title overlay is translucent
so the cinematic city orbit shows through.

## Brightness pass (2026-12-07 — Dell: "warnanya gelaaaaaap, ga ada
## kreatifnya")

The dusk scene was too dark/murky. Now golden-hour: exposure 1.4→2.1, sun
raised to 42° elevation at intensity 5.0 (warm gold 0xffb347, so roads and
facades get real direct light), hemisphere 1.5→2.4 with a warm bounce
ground colour, warm fill 0.35→0.9 plus a cool sky-bounce fill (0xa8b8d8,
0.5) for golden-hour contrast, fog recolored to warm haze (0xc98a52,
55→950 m). Ground base lightened to warm gray-brown (#7d7264, roads
#4d453c), facades to light warm concrete/brick, puddles catch the orange
sky, sky horizon band widened/brighter with 3 extra low orange clouds.
New hero pieces: a leaning collapsed building over the plaza ring, a
burnt-out bus slewed across the central avenue, hanging shop banners
(TOKO / HOTEL / APOTEK) on the avenue lamp arms, a tattered red flag on
the plaza pole, and faded blue/teal wrecked cars for colour variety.
Gameplay screenshot now teleports to the hero street (avenue, south of
the bus) so the crosswalk, bus, banners and plaza are in frame; `snapCamera`
was added to `window.__fc` for that (debug hook only).

Fixed in the same pass (real bug found by the movement test): a wrecked
car randomly spawned ON the player spawn point (0, 392), trapping the
player — spawn now has a 14 m exclusion zone, and enemy spawns skip
points inside obstacles (corner points could sit inside a building,
which would make the mission unwinnable).

Headless-browser verification (puppeteer + SwiftShader) confirmed: soldier
loads, START enables, HUD/mission show, W walks toward the plaza,
drag orbits the camera, firing consumes ammo, an enemy shot damages the
player, reload refills the mag, scope narrows FOV, and killing the 10th
enemy shows the DISTRICT SECURED screen with stats + PLAY AGAIN.

## Sky change (2026-12-07, Dell: "ganti biru aja")
The bright golden-hour version was approved ("lumayan") but Dell disliked
the purple-orange sunset sky. The sky is now bright daytime BLUE (deep blue
zenith -> light blue horizon, white clouds, sun disc high in the sky).
Lighting shifted to match: high neutral-warm daylight sun, blue-sky
hemisphere, blue-grey haze fog; puddles reflect the blue sky; facade lit
windows dimmed (emissive 0.6 -> 0.35) so they read as interior lights, not
glowing. HUD sub-lines gained a dark text-shadow so they stay readable
against the bright sky. Screenshots for this version are the v4-biru files
(new filenames — Dell's client caches the old map-*.png files).

## Title / loading background (2026-12-07, Dell: opening/loading must show
## the Meshy soldier + the war atmosphere)
`title-bg.png` (1280×720, 647 KB) is the loading + title screen background,
like FISHING SURVIVAL's loading-bg.png. It is a composite of two real
in-game assets, not a stock photo: the Meshy soldier re-rendered from
`game/soldier.glb` (the OLD soldier — the title background still shows
him; Dell loved it and has not decided whether to replace it with the
new unarmed soldier) with a transparent background (`soldier-alpha.png`,
via `soldier-shot-alpha.html` + `render-soldier-alpha.js`), placed large
on the right aiming left across the frame, over a clean blue-sky city
frame captured headless from the game itself (`city-backdrop-raw.png`,
via `capture-city-bg.js`). Legibility gradients are baked into the image
(dark left/center for the title column, sky kept bright) and the CSS adds
only a mild extra gradient for odd aspect ratios, with `#1a0f0a` as the
fallback if the image ever fails. The soldier sits clear of the LAST
STAND title band (rifle below the title baseline). Rebuild with
`python3 make-title-bg.py`. START is still gated only on soldier.glb
loading — the background never blocks it. Tagline updated to match the
daytime sky ("under a bright blue sky", no stale "dusk").
