# Frost / Form

An original creative coding experiment: create snow with your hands using a webcam, MediaPipe Hands and Canvas 2D. No film characters, music or visual assets are used.

## Run in Chrome

From the project folder:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Keep the terminal running and open http://127.0.0.1:8000 in Chrome. Do not double-click index.html: file:// blocks model loading. VS Code F5 launches the Chrome configuration on port 8000; it does not start the server. Do not run app.js with Node or Code Runner: it needs browser APIs.

After an update, use Command+Shift+R once to load the new version. Use ordinary reloads when comparing cached startup performance.

## Interaction

The introductory guide demonstrates gestures before requesting camera permission. Choose camera, mouse demo or skip. Reopen it with Gesture guide; reopening does not stop an active camera.

- One open palm: create free snow near the palm. Move to leave trails; close your hand to stop emission. Existing snow fades naturally. Single-hand snowball accumulation is disabled in the current version.
- Two open palms: bring them together briefly to form a snowball, then pull apart to enlarge it.
- Throw: push both palms toward the camera or move them quickly in a screen direction. Snow flies briefly, scatters softly and fades. Bring palms together after cooldown to begin again.
- Mouse: move inside the canvas to create snow; hold down or leave to stop. Two-hand actions require a camera.
- Start over clears particles. Turn off camera releases the video stream.

## Implementation and editable parameters

All main parameters are at the top of app.js. Units are seconds, pixels and pixels/second unless stated otherwise.

| Parameter | Purpose |
|---|---|
| maxParticles / maxOrbitParticles | Total and snowball particle limits |
| emission / motionEmission | Base and extra movement emission rates |
| size / depthScale / depthOpacity / depthSpeed | Snow size and simulated depth layers |
| lifetime / speed | Free snow persistence and initial motion |
| glowRadius / glowResponse | Palm glow size and transition |
| openRatio / closeRatio / stableTime | Finger extension hysteresis and gesture confirmation |
| trackingFPS | Maximum inference submission frequency |
| renderFollow / followResponse | Per-frame palm and snowball following response |
| pixelRatio | Canvas resolution cap |
| dualStable / dualMinGap / dualGrace | Two-hand entry, close distance and dropout tolerance |
| dualRadius / chargeTime | Snowball size and charge time |
| throwSpeed | Screen-plane throwing speed threshold in normalized distance/second |
| forwardThrowSpeed | Relative palm-size growth threshold for forward throwing |
| throwVelocity / burstDelay / burstSpeed | Flight speed, scatter delay and scatter strength |
| dualCooldown | Time before creating another snowball |

MediaPipe supplies landmarks; the project defines gesture rules. Finger tips are compared with intermediate joints relative to the wrist. Separate open/close thresholds reduce flicker. Two-hand motion uses sorted palm positions, a midpoint and separation. Apparent palm growth is a monocular forward-motion cue, not real depth measurement.

Canvas reuses three small radial-gradient sprites. Size, brightness, softness and movement simulate depth in 2D. Orbit particles form the snowball; free particles form trails. Throws scatter existing particles rather than adding unlimited particles. Rendering follows targets between inference results. This smooths appearance but does not remove inference blocking.

## Privacy and dependencies

Video is processed in the browser. The project has no recording, frame upload, analytics or persistent video storage code. Camera permission is requested only after an explicit click. Scripts, models and WASM load from this site under vendor/hands. System fonts are used.

- MediaPipe Hands 0.4.1675469240, downloaded from the jsDelivr npm mirror into vendor/hands. Keep the complete folder when deploying. Third-party information is included in vendor/hands/README.md and file headers.
- Official JavaScript documentation: https://chuoling.github.io/mediapipe/getting_started/javascript.html
- Zhang et al. (2020), *MediaPipe Hands: On-device Real-time Hand Tracking*: https://arxiv.org/abs/2006.10214
- Canvas 2D, getUserMedia and dialog are native browser APIs. Tutorial illustrations use CSS animation and system hand symbols. No external image or audio assets.

The paper supports the technical background; it does not establish this project's performance.

## Deployment

Upload index.html, style.css, app.js and the entire vendor folder to an HTTPS static host. GitHub Pages can host the project after Pages is configured; uploading a repository alone does not publish it. localhost/127.0.0.1 addresses only work on the visitor's own machine and cannot share your running project remotely. Relative model paths support subdirectory hosting. Test camera permission on the published HTTPS URL.

## Actual development record

These notes summarize real choices and user feedback. They do not invent personal experiences or claim unperformed camera tests.

1. Started from empty HTML/CSS files. Built bounded Canvas particles, one-hand rules, local video, error states and mouse demo. Deferred two-hand work until the core worked. Initial Node CLI check failed because Node was unavailable; later syntax checks used the available Node runtime tool.
2. User reported mouse snow worked but camera snow did not. Added explicit model initialization and diagnostics. Initial CDN requests timed out; downloaded the fixed model assets locally. Added file:// detection. HTTP model/script responses were verified as 200. Logs showed a script response after the former 12-second timeout; removed that short startup bottleneck.
3. User confirmed the camera experience worked after opening the HTTP localhost page. This verified the core route, not accuracy across lighting conditions or long-term performance. Fixed VS Code's initial 8080 URL to match the server's 8000 port.
4. Added palm glow, branched crystals and movement-interpolated trails. Simulated particle tests verified bounded emission and complete fade after stopping.
5. User preferred white snow dots and reported initial stutter. Replaced crystals with reusable depth-layer sprites, reduced ideal video input to 480x360 and moved first inference into preparation. User subsequently approved the visual direction.
6. Added single-hand accumulation and release. User found the difference too subtle; increased orbit participation, accumulation visibility and release strength. Later removed the release-ring decoration from the drawing path of normal two-hand throws.
7. Added two-hand shaping, connecting curves and orbit rings, with synthetic checks for stable entry, separation and release. User requested removal of curves/rings and directional throwing; removed those decorations and used midpoint motion.
8. Reduced particle/glow/snowball sizes after user feedback. Removed five serial model HEAD checks, overlapped camera authorization with model initialization, reused the same-page model and performed warmup only once. Initialization still requires reading model files and compiling WASM.
9. User requested smoother, cleaner visuals. Reduced particle cap from 650 to 320, orbit cap to 160, free lifetime to 2.1 seconds and emission rate. Added render interpolation and a 1.5 canvas pixel ratio cap. A simulated 20-second run stayed within limits and faded completely after release; this was not a real FPS measurement.
10. User found snowballs broke too easily and single-hand behavior conflicted with free snow. Added 0.55-second two-hand dropout tolerance. A stricter throwing threshold and confirmation proved too hard according to user feedback, so restored immediate threshold-based throwing. Single-hand accumulation was restored temporarily at the user's request, then combined with free trails, then explicitly removed again. Current behavior follows the latest request: single-hand free snow and trails only.
11. User wanted forward throws and softer scatter. Added palm-size growth as a forward cue. Reduced flight-to-scatter delay from 0.32 to 0.08 seconds, lowered throw thresholds to 0.42 and increased velocity sample responsiveness. User approved the faster behavior and asked for more agility: inference cap became 15Hz, renderFollow 34, followResponse 19 and throwVelocity 650. Increased inference frequency may increase CPU load.
12. Added real preparation states, contextual instructions, concise error messages, expandable error details and retry. Added a startup gesture-guide dialog with CSS illustrations, skip, camera and mouse choices. Synthetic state checks passed; visual layout and keyboard behavior still require Chrome testing.
13. Converted the website, runtime text, accessibility labels, code comments, VS Code launch name and this documentation to English. Removed the external Chinese font dependency. Gesture thresholds and animation parameters were preserved in this language update.

## Verification and remaining limitations

Completed checks include JavaScript parsing, HTTP 200 responses for local assets, and simulated Canvas/DOM tests for particle caps, fade, single-hand behavior, two-hand entry, dropout retention, throw detection, delayed scatter and guidance/error transitions. Synthetic landmarks are not a replacement for real hand tracking tests. User feedback confirms the local camera core worked and later interactions were usable; no measured Chrome FPS, startup timings or gesture accuracy statistics have been collected.

| Real-device test | Expected result | Status |
|---|---|---|
| Single-hand open/move/close | Snow, trail, then stop emission | Retest current version |
| Two-hand close/pull apart | Stable snowball with changing size | Retest current version |
| Forward and directional throw | Quick launch, soft scatter, cooldown | User-tested during tuning; retest current version |
| Brief hand occlusion | Snowball retained briefly without false throw | Synthetic checks passed; real test pending |
| Camera refusal or unavailable device | Clear instructions and mouse fallback | UI logic checked; real test pending |
| Five-minute run | Bounded particles and acceptable responsiveness | Pending |
| English guide/layout and narrow screens | Readable text, correct states, keyboard close | Pending |
| Published HTTPS URL | Models load and camera permission works | Pending deployment |

Limitations: palms turned sideways, overlapping hands and poor lighting can cause errors. Palm growth may also come from hand rotation and is not calibrated depth. Forward throws use a short screen-space flight as a visual metaphor. Video currently stretches to match the canvas aspect ratio. Main-thread inference may still stutter on slower computers. Mouse demo does not reproduce two-hand gestures. Record actual observations before writing a personal reflection.

## Interface update: camera preview and canvas
Expanded the desktop canvas relative to the introduction, with a single-column layout on smaller screens. Default camera preview is dimmed and desaturated. Hide camera / Show camera changes preview opacity only; tracking and the stream continue, with Camera active · Preview hidden explicitly shown. The toggle is disabled when no live stream exists. Turn off camera still releases the stream. No gesture thresholds changed. Syntax and simulated preview/indicator/off-state checks passed; real Chrome layout and visual contrast still need review. The UI remains English.

Preview color revision: changed the camera layer to full grayscale, opacity 0.72, brightness 0.95 and contrast 1.05 after user feedback on the tinted appearance. Snow colors and gesture logic are unchanged. Real Chrome appearance pending user review.

Preview revision: restored unfiltered camera colors at full opacity (filter: none; opacity: 1) at the user's request. Mirroring and preview visibility toggle remain. Snow effects are unchanged.

## Ice gate entrance
Added a full-screen procedural ice-door entrance. The existing guide is retained; visitors explicitly enable the camera, show both open palms, then push toward it. The gate records average apparent palm size and opens after a 20% increase with at least 0.15 seconds elapsed. Missing palms reset the baseline; a four-second window refreshes it. This is a monocular approximation, not physical door-force or depth sensing. A Gesture guide button and Enter without gesture fallback prevent camera restrictions from trapping visitors. Mouse demo selected in the guide also bypasses the gate. The same MediaStream is reused after entry, without a second permission request. Gate preview stream references are cleared on stop and after entry. Opening uses a 1.2-second transition; reduced-motion preferences disable panel animation.
Checks: JavaScript parses; synthetic landmark tests passed one-hand rejection, stationary-hand rejection, forward-growth opening, and handoff to the existing interaction. Actual Chrome entry animation, responsive layout and camera gestures remain to be tested. Existing hand effects and thresholds are unchanged.

## Immersive second screen
After gate entry, the interaction automatically fills the browser viewport. The introduction/header/footer collapse while camera status, preview visibility, gesture guidance, restart, camera stop and tutorial access remain. Window view / Immersive view switches layouts. Fullscreen requests browser fullscreen from an explicit button click; Exit fullscreen or Esc restores browser window mode. Automatic gesture entry does not request browser fullscreen because transient user activation is required. Fullscreen failure retains the window-filling layout. Syntax check passed; actual Chrome fullscreen permissions, responsive controls and video aspect ratio require visual review. Existing video-to-canvas coordinate alignment remains, including the known stretched-preview limitation.

## Minimal window layout
User requested a simpler Window view. Removed the large promotional heading, decorative intro copy, repeated three-step row and footer slogans. Window view now uses one centered canvas, compact camera/mouse controls, contextual guidance and a small action row. Privacy remains in a short footer; the full tutorial remains accessible. Immersive and gate layouts are retained. Verified all JavaScript-referenced IDs still exist and no IDs are duplicated. Visual Chrome review pending; no gesture or particle parameters changed.

## Start over behavior fix
The former Start over action only cleared particles; open-hand tracking immediately emitted new snow, making it appear ineffective. Start over now stops the camera, clears particles/gesture/charge state, closes the tutorial and returns to the ice gate. It cancels any pending gate-opening timer so a previous animation cannot hide the reset entrance. The loaded model remains available for reuse. Synthetic reset tests and syntax check passed; actual Chrome camera indicator and restart flow still need verification. This replaces the earlier documentation describing Start over as particle clearing only.

## Neutral palette and guide timing
Reworked the visual palette to frosted light gray doors and a charcoal interaction surface, neutral gray controls and sans-serif headings. Removed the entrance guide button and automatic startup dialog. Visitors see the ice gate first; the gesture guide opens after the door transition, including button-based entry. While the dialog is open, gesture results are ignored and existing gesture accumulation is stopped. Continue reuses an active camera instead of restarting it. Existing manual guide access remains. Syntax and simulated entrance-to-guide timing checks passed; actual Chrome layout/color review pending. One initial synthetic assertion failed because its mock reset dialog state on every element lookup; corrected the mock and the lifecycle check passed. Camera image remains unfiltered and gesture/particle parameters are unchanged.

Verification correction: the corrected synthetic lifecycle rerun did not execute because automatic approval review timed out; do not count the prior paragraph's claimed lifecycle pass as verified. A separate syntax/source-placement check was requested instead. Actual browser lifecycle review remains pending.

Typography revision: set all website text to bold (font-weight 700), including gate headings, controls, guidance, tutorial and small print. Updated the stylesheet cache key. No gesture or animation changes; visual review pending.

Ice-glass palette revision: user requested a less generic appearance with more ice/glass and a little blue. Added pale blue translucent door faces, asymmetric angular refraction lines, crisp inset edges and blue-gray glass controls. Retained bold typography, unfiltered video and all gesture behavior. Door facets are CSS-generated; no image assets or new libraries. Blur is limited to interface/door surfaces; actual Chrome appearance and compositing performance pending review.

## Camera aspect ratio correction
Changed interaction and gate previews to object-fit: contain, preserving the entire camera frame without stretching/cropping. Centered letterboxing appears when the viewport aspect differs from the stream. Added videoViewport/screenPoint mapping using actual videoWidth/videoHeight so mirrored palm positions, glow, trails and orbit centers align with the contained image. Mouse mode continues using the full canvas. Resize resets previous emission position to avoid long resize-induced trails. Gesture thresholds remain in original normalized image coordinates. Syntax and geometry checks passed for 4:3 video inside wide/tall viewports, corner mapping and unchanged mouse coordinates. Actual Chrome palm alignment and aspect transitions remain to be tested; this supersedes earlier notes about intentionally stretched video.
