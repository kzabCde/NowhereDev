# Playground — single draft PR
- M01: app routes, navigation, bilingual registry, metadata.
- M02: gallery, motion, filtering, responsive layout.
- M03: shared runtime, controls, presets, fullscreen.
- M04: Form & Formula and Type in Motion.
- M05: Fluid Dynamics and Particle Theory.
- M06: Sound Sculpture and Gravity Room.
- M07: Material Lab and Neural Lab.
- M08: exports, performance, mobile, accessibility, regression.

Keep all milestones on feat/interactive-playground in one draft PR. Verify each before moving to the next. Do not merge or deploy. Planned entries are not working experiments and must not be labeled ready until their real implementation is integrated. No database, login or server-side uploads are required.

## M02 implementation
- Editorial gallery with deterministic SVG concept art, bilingual filters, visible counts, and keyboard-accessible concept links. Planned entries remain explicitly unavailable for play.
- Responsive one/two/three-column layout, theme tokens, reduced-motion CSS, no WebGL or new runtime dependencies.
- Tailwind now scans features/ to include M01 and future Playground utilities.
- Test: npm run test:playground; npm run build. Manual browser checks: EN/TH, light/dark, widths 320/768/1440, all seven filters, concept navigation/back, keyboard focus, reduced motion, no horizontal overflow. Record actual results before marking release-ready.

## M03 implementation
- Shared typed parameter schema, normalization, randomize/reset, Canvas 2D renderer adapter with resize, DPR/pixel budget, pause/visibility/reduced-motion and dispose lifecycle. Renderer factories must be stable and own cleanup for resources they allocate.
- ExperimentShell integrates accessible controls, native fullscreen with expanded fallback, versioned local presets scoped by slug, no external requests. Use a stable schema/factory and key the shell by experiment slug when switching modules.
- Infrastructure-only /playground/engine-preview route is noindex and linked from planned detail pages; no experiment status changes. M04–M07 must implement actual renderers and register playable entries separately. Non-Canvas renderers can introduce adapters as needed.
- Test npm run test:playground and npm run build. Browser checklist: Play/Pause/Reset/Randomize, slider/checkbox/select/text, preset save/load/delete/reload and storage denial, native/fallback fullscreen, mobile layout, reduced motion, background tab pause, navigation and cleanup. Browser results must be verified separately.

## M04 implementation
- EXP.002 Form & Formula: four real parametric curve families, frequency, phase, amplitude, layers, stroke, palette and grid. Spirograph closes over the correct rational period. Bounded sampling.
- EXP.003 Type in Motion: user text, four motion patterns, font family and weight, scaling, layer count/spacing, strength/speed, outline and color inversion. Draw whole strings to preserve browser text shaping; no external font downloads.
- Both use shared M03 shell and lazy client modules, isolated presets and paused initial frame. Only these two entries are marked ready in the draft; remaining six stay planned. Ready routes enter sitemap.
- Automated model and mocked Canvas renderer tests added; GitHub Actions runs all Playground unit tests on PRs touching the feature. Browser verification (Thai rendering, text fit, presets, motion, mobile and fullscreen) remains a separate release gate. PNG/video export is M08, not M04.

## M05 implementation
- Fluid Dynamics: CPU stable-fluids approximation (implicit viscosity/dye diffusion, pressure projection, semi-Lagrangian advection, dye decay, bounded 32/48/64 square grids), pointer dye/momentum injection, palette and velocity overlay. The square simulated domain is stretched to the canvas; not engineering CFD.
- Particle Theory: up to 3000 CPU particles with spring-damped targets, sphere projection/ring/spiral/grid, attraction/repulsion, rotation, size and trails. Live morph while playing; paused shape changes snap. No GPU or WebGL claim.
- Shared pointer adapter supports one captured mouse/touch/pen pointer, normalized coordinates, release/cancel/blur/visibility cleanup, and keyboard-accessible center interaction. Existing noninteractive canvases unchanged. Paused interaction renders an explicit step without starting a loop.
- Four ready experiments in draft; other four remain planned. No dependencies or database added. Browser checks still needed for mobile pointer capture, real rendering, reduced motion and performance at maximum settings.

## M06 implementation
- Sound Sculpture: browser Web Audio analyser (FFT 2048), logarithmic spectrum, waveform and radial views; silent synthetic demo, local file playback (50 MB cap, browser-supported codecs), explicit microphone permission without speaker monitoring. Stop, source replacement, tab hide and unmount release media tracks, context and object URL; no recording/upload. Visual play/pause is separate from audio source controls.
- Gravity Room: bounded 2D circular rigid-body approximation, fixed-step gravity and pairwise impulse collisions, restitution, surface friction, drag, spawn/fling pointer and accessible center action. Not a general-purpose rigid-body engine.
- Shared workspace gains optional toolbar for source controls inside fullscreen. Existing modules keep prior behavior. Six entries ready in draft. No runtime dependencies or database added.
- Browser verification remains required for real audio decoding, permission denial/late grants, autoplay, tab cleanup, mobile pointer input, collision rendering and performance.

## M07 implementation
- Material Lab: bounded CPU procedural sphere shader (96/144/192 square pixels), chrome/glass/holographic/matte, environment rotation, roughness, metallic and glass IOR, Schlick Fresnel and front-surface Snell refraction approximation. Not full PBR, GPU WebGL, or physically accurate glass. Cached raster while stationary.
- Neural Lab: seeded synthetic binary datasets, actual single-hidden-layer MLP with BCE/sigmoid output, full-batch backpropagation, learning rate, hidden units, activation, noise, seed, bounded epochs and decision boundary from inference. Training accuracy is in-sample, not held-out evaluation. Structural dataset/model changes reinitialize training; presets store parameters only, not weights. Play trains; Pause freezes; explicit epoch step works even under reduced motion.
- All eight modules integrated via lazy routes and ready on draft. No dependencies, remote AI API, or DB. Browser rendering, mobile performance, accessibility and full release testing remain M08 gates.

## M08 implementation
- PNG via Canvas toBlob, video-only MediaRecorder (WebM preferred, MP4 fallback) with explicit start/stop, 15 s/40 MiB limits, local downloadable Blob URLs, cancellation on reset, hidden tab, error or unmount. No audio track, no upload.
- IntersectionObserver stops continuous offscreen rendering; 30 FPS cap for heavy CPU modules; max 4096 backing dimension and 4 MP budget. Pointer cancellation no longer spawns gravity bodies; pointerup samples final coordinates. Renderer failure disposes once.
- Expanded fullscreen fallback traps Tab focus, makes outside siblings inert, restores previous state on exit. Larger mobile control targets and narrower gutters; reduced motion and keyboard epoch step remain. Audio reset stops source and changes trigger paused redraw.
- Production-build browser regression added using pinned CI-only Playwright (Chromium and WebKit emulation), plus export and cancellation tests. Browser/device results must be read from CI, not inferred. Physical mobile devices, real mic permission/device, sustained FPS and screen-reader checks remain manual.
- Keep PR draft and production unchanged pending explicit approval.

## Immersive fullscreen follow-up
- Native element fullscreen and fixed viewport fallback show the existing canvas edge-to-edge, no toolbar, settings, presets, source controls or export UI. A single accessible exit icon is retained for touch users. Preserve canvas identity, renderer and control state; resize using the existing observer. Escape and focus restoration work in fallback; native browser Escape remains available. Browser chrome cannot be hidden on platforms without element fullscreen support. Browser regression covers all eight fallback routes and Chromium native fullscreen.

## Custom RGB palette follow-up
- Every shared workspace supports Custom RGB with primary, secondary and background colors, native swatches and independent 0–255 RGB sliders. Existing named palettes retained. Validated hex serialization; existing local presets gain defaults without migration. Randomize/reset and export use existing shared lifecycle. All eight real renderers and engine preview consume palette colors; neural class shapes remain distinguishable, material custom tint maps shading luminance to two colors. Palette controls remain hidden during immersive fullscreen. User may choose low-contrast colors; no automatic overrides.
- Unit tests exercise RGB conversion, schemas, legacy presets and real renderer mock drawing; browser cases verify actual Canvas background pixels, fullscreen and saved values.

## Gravity Room V2 — one PR, G01–G08
- G01: Replace circle solver with Matter.js 0.20.0 (types 0.20.2), fixed 120 Hz simulation with six-substep cap, fixed world coordinates, bounded dynamic bodies and normalized renderer snapshots, static walls, settings mapping and bounded collision start/end queue. No Matter Runner or second animation loop. Preserve V1 manual spawn eviction and 100-body cap; automatic multiplication is G02.
- G02: Collision-triggered multiplication, chance, cooldown, capacity and generation limits.
- G03: True rigid-body shapes and rotation, shape inheritance.
- G04: World boundaries, directional gravity, obstacles.
- G05: Interaction tools.
- G06: Visual styles and RGB behavior.
- G07: Mode presets, telemetry and history.
- G08: Mobile, performance, fullscreen, export and regression.
G01 changes dependency and lockfile only for Matter.js and its types. Browser and CI verification required; no production deployment. G02–G08 not started.

### G02 — Object Multiplication
- Optional and off by default (legacy presets unchanged). Wall/body/both collision-start triggers, 1–5 children per event, 0–100% chance, 0.1–3 s per-participant cooldown, minimum relative impact 0.05–3 room units/s, generation 0–12, child radius and launch speed.
- Fixed-step post-update rule processing: one batch per collision pair, lower-generation eligible parent, both participants cooldown even when chance fails, newborn cooldown, no spawning from persistent contact or queued previous frames. Child placement checks walls and existing circles with bounded local search; skip if crowded. No promise of exact exponential growth. Births are illustrative, not conservation of mass/energy.
- Existing 60 default and classic manual eviction retained. Hard cap 200; multiplication mode rejects manual and auto spawn at capacity, no automatic eviction. Explicitly lowering the limit removes oldest bodies. Maximum 10 child placement attempts and 12 eligible events per fixed step. Counter and generation summary in canvas; existing RGB, preset, export and fullscreen remain.
- No new dependencies; G03–G08 not started. Physical-device load and 200-body FPS to verify in G08.

### G03 — Object Shapes
- Nine shapes plus random; convex Matter polygons, star constructed from ten convex triangle parts, capsule approximated by a convex polygon. Renderer uses matching local outline and body angle. Circumradius semantics retained; density multiplier controls mass through area. Rotation lock and initial spin apply to new bodies; old bodies are unchanged. Child shape can inherit parent, use selected shape or random. Child density/rotation inherited. Compound contacts are aggregated by root-body pair; cooldown and conservative bounding-circle placement preserve G02 capacity. No new dependencies.

### G04 — World Configuration
- Square, 40-sided circle approximation, triangle, hexagon and open wrap-around; static convex wall ring (original square walls retained). Static orientation 0–360°, directional gravity (0 down, 90 right), horizontal wind, obstacle presets: none, ramps, pegs, divider. Obstacles participate in wall collision events and multiplication. Rebuild static geometry only on world/layout changes; keep dynamic body IDs, shape, generation and velocity, project centers inside where needed and suppress synthetic births on first step. Conservative obstacle AABB placement, no dynamic rotating walls or freehand obstacle editor (future G05/G08). Open wrap is center-based, not toroidal cross-edge collision. No new dependencies.

### G05 — Interaction Tools
- Nine tools, spawn/fling retains legacy gesture, grab temporarily locks a body, launch existing body, local attract/repel/wind velocity impulses, erase bodies/user walls, drag to create static wall, freeze/unfreeze. Selection persists through fullscreen; no new overlay controls. Pointer queue bounded, cancelled gestures release grab without spawning or drawing wall. New walls max 24, reject overlap/out-of-bound segments; reset clears walls, boundary changes remove walls outside new outline. User-created walls are session-only (presets store parameters), not freehand polylines. Freeze and grab cannot themselves parent births. No new dependencies.

### G06 — Visual System
- Outline (legacy default), Solid, Neon, Gradient, Glass (stylized), Trail; stroke width, opacity, glow, grid and independent motion-trail toggle. Alternating, stable ID-derived birth tint, collision parity, speed and generation RGB interpolation. Use distinct primary/secondary colors for visible color behavior. No physics changes or new dependencies. Trail samples bounded to 24 per active body (4800 at hard cap), cleared on world change/disable/dispose, break on large wrap jumps, no paused growth. Presets store settings only, not runtime history. PNG/video use actual drawn Canvas. Fullscreen remains canvas-only.

### G07 — Simulation Modes
Six built-in scenario presets restart and pause the world; manual controls remain editable. Central attraction is a bounded inward acceleration. Fragmentation requires multiplication enabled, at least two smaller children, generation/cooldown/impact/chance and capacity checks; atomic placement before removing parent, skips crowded/undersized bodies. Not a mass-conserving fracture solver. Real collision and split counters, fixed-step simulated seconds, approximate canvas draw FPS and 120-point history; toggle dashboard, hidden in fullscreen. Manual 120 Hz step supports reduced motion. No new dependency.

### G08 — Final Optimization
- Cache immutable boundary planes and normalized shape geometry; avoid empty collision rule work, adaptive visual quality reduces glow and trail draw calls for dense scenes/small viewports without altering simulation cap or selected colors. High/low override. Shared canvas measures layout on invalidation/resize/DPR change, retains offscreen/hidden/reduced-motion handling. Immediate gravity cancellation releases grabs. Native fullscreen false-success falls back; fullscreen hides Gravity HUD and dashboard; existing exit icon retained. Grouped collapsible gravity settings and sticky desktop canvas. Stress test mixed shapes at up to 200 bodies and final browser fullscreen/PNG coverage. No new dependencies. Physical device FPS/memory and browser support still require empirical verification; no merge/deploy.

### G08 regression follow-up
G08 PR run 48599566524: 78 passed, 2 skipped, 4 failed; push run 48599549757: 79 passed, 2 skipped, 3 failed. Unit/build/Vercel passed. Gravity motion timeouts are consistent with the enlarged scenario/telemetry toolbar placing canvas offscreen (offscreen suspension intentional). Explicit Play reveals a mostly offscreen canvas; motion test requires viewport visibility, >2px body displacement, and exact counts before/after reset. WebKit RGB tests intermittently failed after native color input fill; commit and blur inputs, scroll to fullscreen control, use touch tap on WebKit, assert immersive state and actual hidden settings, then recheck RGB. Native picker focus/scroll is a suspected cause, not confirmed. Multiplication fullscreen case now verifies fresh HUD removal and restored count rather than stale text. No new retries, skips or timeout increases. Full CI rerun required.

## MP4-only video export
All eight Playground routes share native MP4 recording (H.264 preferred, generic MP4 fallback), no WebM output or fake filename. Validate ISO BMFF ftyp/moov/mdat before download, keep 15-second/40 MiB/30 fps target, silent canvas, local-only processing and cancellation. Unsupported browsers keep PNG; no server transcode or new dependencies. Browser suite exercises all eight routes on Chromium/WebKit, genuine MP4 box structure or explicit unsupported state; WebM-only capability regression.

## Particle Theory V2 — P01–P08
- P01: reusable 30,000-slot typed-array XY/velocity/target pool, active views and prefix-preserving resize, fixed 120 Hz with six-substep cap, cached base formations, bounded uniform spatial hash for pointer impulses, seeded direction at coincident pointer, cancellation/manual step. Canvas UI limit 5,000 until GPU milestone. P03 adds Z; no emitters or image/text scope.
- P02: WebGL2 point renderer with Canvas 2D fallback and quality limits; preserve shared presentation canvas for export.
- P03–P08: XYZ formation, camera, force fields, persistent points, interaction tools, final regression.

### P02 — High-density GPU Renderer
WebGL2 draws point sprites from the CPU XY pool via reusable interleaved buffer and two RGB uniforms. Existing opaque Canvas 2D is the presentation/compositing surface, retaining export, trails, pointer and fullscreen. Canvas fallback cap 5,000; GPU auto 5,000 on small viewports / 15,000 otherwise; balanced 15,000, high 30,000, low 5,000. Actual vs requested count shown outside immersive mode. Missing/failed/lost GPU context falls back for the current renderer lifetime; reset retries. No new dependency. GPU rasterization only, not GPU physics or XYZ. Extra offscreen framebuffer/compositing cost; real FPS/device/MP4 verification outstanding. PR #13 MP4 remains separate. P03–P08 not started.

### P03 — 3D Coordinates & Formation
- Pooled XYZ positions/velocities/targets, normalized unit cube, spring/damping in all three axes, Y-axis rotation for 3D and legacy planar rotation for 2D. Ten deterministic formations: sphere/ring/spiral/grid/torus/cube/helix/galaxy/cylinder/cone. Ring, spiral, grid remain planar in 3D world; others have real depth. Legacy 2D default/presets preserved. Formation/dimension changes retain active particle state, morph on Play/Step; initial/reset snap only. Fixed perspective projection (same reusable buffers on GPU and Canvas fallback), depth-dependent point size, aspect-correct 3D. Pointer mapped onto camera center plane; spherical force in 3D, existing 2D spatial grid as broad-phase. No camera controls, depth sorting/occlusion or persistent forces yet. 30k cap unchanged; no dependency. Browser/physical device and combined MP4 verification pending.

### P04 — 3D Camera & Navigation
- Camera state (yaw, pitch, zoom, pan, projection, depth attenuation, auto orbit and speed) normalized with schema and persisted in local presets. Yaw wraps, pitch ±85°, zoom 0.5–3×, pan ±1 screen units. Orbit/pan vs particle force explicitly selected in 3D; optional shared navigation dispatch only for opt-in renderer, two pointers max, wheel/pinch zoom, one-pointer drag, cancel/release on blur/offscreen. Pointer force inverse maps to current camera center plane. Manual navigation disables auto orbit; automatic orbit offset is runtime-only and resets when yaw/auto changes. Camera reset changes camera parameters only, not particles or playback. Camera controls hidden in fullscreen, selected gestures remain active. Depth-dependent size and opacity (GPU per point, Canvas quantized four buckets); orthographic size independent of depth, no depth sorting/occlusion. CPU simulation unchanged; no dependencies. P05–P08 untouched. Physical touch/pinch, GPU FPS and combined MP4 validation still gates.

### P05 — 3D Force Field Engine
Six pointer force types: attraction, repulsion, vortex (axis cross radial), deterministic turbulence, directional wind and softened local gravity. Four falloff curves, azimuth measured from +X toward +Y, elevation toward +Z; planar vortex uses +Z in 2D. Optional center gravity independent of pointer, zero cohesion allowed. Shared reusable acceleration accumulator; up to eight prepared source fields per step plus pointer/center, external acceleration magnitude cap 12 normalized units/s², component velocity cap ±2. Fixed-step time drives turbulence. No per-particle force objects; O(N × sources) bounded. Existing pointer broad-phase for impulses, exact spherical radius in 3D. Local stylized fields, not gravitational N-body solver. P06 source editor/persistence follows. No dependency.

### P06 — Persistent Force Points
Eight stable numbered slots; each independent type, enable state, XYZ in [0,1], strength, radius, falloff and direction. Add center, move with coordinate sliders, edit/remove selected or clear all. Existing pointer configuration seeds new point; no automatic deletion or overwrite at cap. Canonical bounded JSON stored in a hidden schema text parameter and validated on read, survives existing local preset save/load and is preserved on randomize; reset clears points. No automatic working-scene persistence or backend. Projected labels and approximate influence circles are visual guides, hidden in immersive/export when immersive; points remain active. Marker toggle for clean capture in normal mode. 2D ignores Z, 3D uses actual world coordinates. P07 canvas placement/dragging tools remain separate. Fixed step bounded O(N×8) persistent fields plus optional pointer/center; actual physical-device performance unverified. No dependency.

### P07 — Interaction Tools
Eight tool choices (pointer force retains six force types), plus separate orbit/pan. Explosion radial one-shot impulse; brush append up to 128, erase compact up to 256 per processed stroke (minimum one), freeze/thaw local region, distort drag displacement, rebuild formation clears frozen state without changing population. Fixed pool, bounded queue, no per-particle object allocation, capacity 30k GPU / 5k CPU. Edited active population is session-only; requested count or renderer limit changes return to configured baseline, presets store settings rather than particle state. Interaction depth selects camera-facing plane, inverse perspective/orthographic ray-plane intersection; point marker hit test in screen space, drag preserves selected depth until world-bound clamp, new point on release, cancellation discards uncommitted point; renderer patches shared preset-backed values. Pointer indicators and force guides hidden immersive; no new dependencies. Browser synthetic touch only; actual device performance and final MP4/whole suite gates remain P08.

### P08 — Final Optimization & Regression
Sync already merged MP4-only main changes into the existing feature branch, preserving both sets of tests and documentation. All eight routes retain real MP4 validation or explicit unsupported state; no WebM. GPU resolution: high 100%, balanced 85%, low 65%, Auto 100/80/65% based on sustained frame interval and measured draw CPU cost (12 slow frames to lower, 90 fast to recover), without changing simulation population from frame timing. Not FPS guarantees; GPU work is asynchronous. Cache immutable prepared persistent fields and palette conversions, avoid pointer queue copy, release GPU on explicit CPU selection and retry on GPU selection. Preserve edited count across fullscreen/quality changes subject to cap and avoid viewport-driven cap changes in immersive. Clear trail on guide visibility transitions. Four collapsible particle settings groups and sticky desktop canvas. CI stress logs CPU-only elapsed time with fixed backing arrays; browser checks 3D fullscreen, adaptive override, native MP4 playback pixels (or explicit unsupported). Physical devices, thermal/memory profiling and final CI remain release gates. No new dependencies, no PR #14 merge or production deploy.

### P08 regression follow-up
Original 7cda72b: push suite 122 passed / 2 skipped; PR suite 121 passed / 2 skipped / 1 failed. Both unit jobs passed; all Particle P01–P08 browser cases passed. Failure: mobile WebKit Gravity multiplication checkbox after Body limit range fill, unstable/offscreen bounds and intercepted label, click did not change checked state. Global smooth scrolling is a plausible contributor, not independently proven. Disable smooth scroll only while an experiment workspace is mounted; use a native controlled checkbox in a full-row associated label with a 44px minimum touch target, nonshrinking input. Keep original real bounce/cap/fullscreen assertions; explicitly reveal checkbox and assert checked, add actual label touch/mouse and native Space/reset regression. No new skip/retry or timeout increase. Full CI rerun required.

### P08 regression follow-up 2
Commit df8f590: PR rerun and push suites each finished 122 passed / 2 skipped / 2 failed. Original Gravity checkbox/bounce/fullscreen test and all Particle P01–P08 cases passed on both projects. New label interaction test timed out before interaction on both projects because Playwright filter({has:toggle}) used a workspace-scoped inner locator, which is evaluated relative to each candidate label. Use page-level relative checkbox locator in has, assert exactly one label and real native label association; preserve actual label tap/click, keyboard Space, checkbox check and Reset. No product code changes, skipped tests, increased timeout, or retry policy. Previous next/font build failure did not recur on rerun. Full CI required.
