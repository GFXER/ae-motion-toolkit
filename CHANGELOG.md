# Changelog

## Unreleased

### Added

- `examples/unique_fx8_demo.jsx`, four demo comps, one per function in `effects/unique_fx8.jsx`. A grey copy of shot A
  stands in for the depth map.

### Fixed

- `depthLayerReveal()` stopped on its first key because it swept plain Levels, which a script can't key. It now uses
  Levels (Individual Controls). If only plain Levels can be added, the end value is set and logged.
- `keySlideEcho()` put Echo on an adjustment layer, where it has no earlier frames to repeat, so there was no trail.
  Echo now sits on a precomposed copy of the clip, and a slide keyed on the clip shows up in the trail. The function
  returns that layer, `FX_KEYECHO`, instead of `ADJ_ECHO`.
- `starPosterBW()` and the stock fallback of `grittyThreshold()` in `effects/naughtyyjuan_workflow.jsx` set the newer
  Threshold effect to 128 and 150. In that one 1 is white, so the picture went black. They now use the older 0-255
  Threshold, with the level converted when only the newer one is there.
- `starPosterBW()` left its star on screen after the clip had ended. The star now gets the clip's in and out points.
- `ballActionGlow()` never got its vignette reveal: the match name of CC Vignette is `CS Vignette`.
- `depthLayerReveal()` and `ballActionGlow()` picked the wrong Colorama palettes. They now use 8 (grey ramp) and 6
  (green ramp), the numbers tested for `studyCellReveal()`, and both take a `palette` option.
- The "small glow" in both was S_Glow at its defaults, which is very bright. It now has fixed, low values.

## v1.6.0 (2026-12-25)

Ten new demo scripts for the older transitions, JSDoc headers for the last six files in `transitions/`, and fixes for
the bugs found while writing them; `burnTransition()` got the most. Checked with Node stand-ins for the AE calls, not
run in AE yet.

### Added

- JSDoc headers for the six `study_*.jsx` files in `transitions/`, so every function in `transitions/` now has one.
  That covers 13 functions and the 17 shared `STU` helpers, which carry the same headers in all five copies so the
  copies stay identical. The headers list option defaults, whether frame counts scale with fps (`studyScanFlashV2()`
  scales from 25 fps, the others use comp frames as given), which layers and precomps each call adds, and which
  calls throw when Sapphire is missing.
- `examples/card_wipe_demo.jsx`, `examples/c_flash_cut_demo.jsx` and `examples/3d_slide_transition_demo.jsx`, two demo
  comps each. The flash cut demo makes its own cut-out subject from shot A, so no roto is needed to try it.
- `examples/a_blur_flash_demo.jsx`, `examples/c_prism_smear_demo.jsx` and `examples/c_scan_flash_demo.jsx`, two demo
  comps each. The scan flash demo cuts its subject out of shot B the same way.
- `examples/study_scan_flash_v2_demo.jsx`, two demo comps: one with the inverted flash frame on the cut, one without.
- `examples/a_flicker_inserts_demo.jsx`, `examples/a_silhouette_flicker_demo.jsx` and
  `examples/b_burn_transition_demo.jsx`, two demo comps each. The matte, the light leak and the fire clip they need
  are built from solids and shot A's letter.

### Fixed

- `burnTransition()` without a clip stopped on its first key: it swept Levels, and Levels parameters can't be keyed
  from a script. The sweep is now on Fractal Noise Brightness, with fixed Levels behind it.
- `burnTransition()` lost B again after the burn. The matte ended 0.3 s after it, or with the fire clip, and a layer
  is invisible once its matte ends. The matte now runs to the end of the comp and is fully white from the end of the
  burn, so no holes are left either.
- `burnTransition()` left A ending on the cut, so the part that hadn't burnt yet was empty. A is now extended to the
  end of the burn, B keeps its out point, and a missing handle is logged.
- `burnTransition()` eased the sweep the wrong way round. In the Node model half the frame had burnt at 73 % of the
  time, now it is at about 32 %. Start and end are snapped to whole frames, and the noise scale, which was never
  applied, is set.
- The `burnTransition()` edge covered everything that had burnt, so it tinted B. It is now a copy that runs a few
  frames ahead directly under B, and only the rim shows. A fire clip is scaled to cover the comp.
- `silhouetteFlicker()` put each matte copy below its fill. Before AE 23 a track matte has to be the layer above, so
  the fill took whatever sat there, a caption for example. The copies are now above and switched off.
- `crtOff()` and `burnTransition()` stopped with an error when neither stock Glow nor Sapphire was installed. They
  now log that and carry on without a glow.
- `studyScanFlashV2()` had two of the `cScanFlash()` problems listed below: with a short `frames` or more bars the
  last bars started after the end of the scan, and its matte layers were not switched off explicitly. Both are fixed
  the same way, and the default timing is unchanged.
- `cPrismSmear()` set Echo Operator to 5, which is Composite In Back, so the echoes sat hidden behind the opaque
  frame. It is now 2, Maximum, as the comment said. `trippyHalo()` in `effects/b_subject_bg_fx.jsx` had the same
  mix-up with 3, Minimum.
- `cPrismSmear()` eased its spikes the wrong way round: the smear slowed down into the cut instead of accelerating.
- `cScanFlash()` stopped with an error when neither stock Glow nor Sapphire was installed. It now logs that and
  carries on without a glow.
- `cScanFlash()` with a short `frames` or more bars started the last bars after the end of the scan, so part of the
  frame was never revealed. The steps now shrink to fit; the default timing is unchanged.
- `cScanFlash()` switches its matte layers off explicitly, so the white bars can't show over the picture.
- `cFlashCut()` without Sapphire faded B in underneath A, so the dissolve never showed. B now moves above A first.
- `cFlashCut()` read its Fill and glow as effects 1 and 2. On a subject that already had effects, Roto Brush for
  example, it set the wrong ones. It also stopped with an error when no glow effect was installed; it now logs that
  and keeps the plain white silhouette.
- `cardWipe()` and `cFlashCut()` pull B's in point back for the overlap, which can drag the out point along in AE 26.5
  and leave B short. The out point is now restored.
- `studyGlitchPlates()` in `transitions/study_glitch_slices.jsx` set Polar Coordinates parameter 1 to 1, as if it
  were Type of Conversion. Parameter 1 is Interpolation, in percent, so the sunburst plate was converted 1 % and
  stayed a field of vertical streaks. Both parameters are now set by name: Interpolation 100 %, Rect to Polar.

## v1.5.0 (2026-12-19)

Demo scripts for the last three ported transitions, JSDoc headers for every function in `effects/` and for most of
`transitions/`, and eight fixes found while writing them. Checked with Node stand-ins for the AE calls, not run in AE
yet.

### Added

- `examples/distort_transition_demo.jsx` builds two demo comps: the full lens warp and a subtle one (strength 0.6,
  no rotation). `examples/flash_strobe_demo.jsx` builds four: a camera flash with an exposure kick under a FLASH
  MASTER control, a flash pair, an 8 f negative strobe and an invert pre-lap. `examples/checker_wipe_demo.jsx` builds
  two: ink/paper tiles with red accents from the top left, and two colours with bigger tiles from the bottom right;
  the tile precomps go into the demo folder. With these, all twelve ported house transitions have a demo script.
- Every function in `effects/style_777/` (109 across the six script files) now has a JSDoc header: parameters,
  option fields with their defaults, units (comp frames, comp px, fractions of the comp size) and return values.
  Notes where a function needs Sapphire, ignores an option, or sets every key on a property, not just its own.
- JSDoc headers for the first twelve top-level files in `effects/` (`a_ink_halo.jsx` to `effect_ideas_p7.jsx`, 82
  functions, helpers included): options with defaults, units (seconds, frames, comp px), what each returns, which
  plugin is tried first and what the stock fallback leaves unset. The other eleven files come next.
- JSDoc headers for the other eleven top-level files in `effects/` (`expensive_finish.jsx` to `visualizer_3d.jsx`,
  91 functions), so every function in `effects/` now has one. The big ones, `swapCompare()` and `eyeFlicker()`,
  list each column / frame field. Menu indices that were never checked in AE are marked as unverified.
- JSDoc headers for twelve of the older files in `transitions/` (`a_blur_flash.jsx` to `timeremap_warp.jsx`,
  49 functions): options with defaults, units, return values, the layer and precomp names each one creates, and
  which shot needs handles. The remaining transition files come next.
- JSDoc headers for five more `transitions/` files (`3d_slide_transition.jsx`, `checker_wipe.jsx`,
  `distort_transition.jsx`, `flash_strobe.jsx`, `glitch_cut.jsx`, 47 functions): option defaults, the frame rate
  each frame count is given at (30, 50 or 60 fps) and how it scales, which layers each call makes or trims, and
  when it throws instead of logging. No code changes.
- JSDoc headers for `glow_dissolve.jsx`, `grid_reveal.jsx` (its helpers; the two public functions had them),
  `liquid_wipe.jsx`, `null_transition.jsx` and `one_two_rule.jsx`, 57 functions: option defaults, which frame rate
  the frame counts are given at, what each call trims or moves, and when it throws, logs or returns null.
- JSDoc headers for `page_peel.jsx`, `paper_tear.jsx` (its helpers), `slat_wipe.jsx`, `stretch_cut.jsx` and
  `transform_cut.jsx`, 31 functions: key shapes and ease influences, units, return fields and when they throw.
  `transformCut()` uses `tCut` as given, without snapping, so the jump still lands on an off-grid edit. No code
  changes. Only the six `study_*.jsx` files in `transitions/` are left without headers.

### Fixed

- `ntKeyBezier1D()` in `transitions/null_transition.jsx` took the absolute value of both key speeds. A falling move,
  like the documented exit zoom of `blurMoBookend()` (Z Dist 1.0 -> 0.745), got speeds pointing the wrong way, so the
  curve first went up past the start value and dropped below the end value before settling on it. The speeds now
  keep the sign of the move. Rising moves are unchanged.

- `blurFlash()` put its layer start and blur keys `frames * peakFrac` frames before the cut without rounding. With
  the default 5 f at 30 fps that is 2.5 f, so the layer started between frames and the ramp was uneven; any
  `peakFrac` other than 0.5 did the same. The frames before the cut are now rounded and kept between 1 and
  `frames - 2`, so the peak always sits on the cut inside the layer. 25 fps and 60 fps defaults are unchanged.
- `datamoshInsert()` set the frame-rate interpretation (`opts.fps`) after placing and trimming the layer, so the
  start, in and out points were worked out on the old interpretation. It is now set right after the import.

- `_v3lcd()` in `effects/visualizer_3d.jsx` set the grid colour as Grid parameter 8. That index is Feather > Width,
  because Feather is a group, so the call threw and the grey line colour was never applied (the grid stayed white).
  The colour is now looked up by name, in its own try block.

- `bulgeLand()` in `effects/b_card_hook.jsx` eased Scale with a single ease value. Scale needs one per dimension
  (three once `cardWobble()` has made the card 3D), so AE would have stopped on the first key. `_chEase()` now
  sizes the ease list from the key value and stays at one for 1D and spatial properties.

- `effects/style_777/wipe_777.jsx` held the same block of functions three times over (42 declarations, 16 distinct
  functions). In ExtendScript the last declaration wins, so the file now keeps just those last versions and is a
  third of the length. Nothing changes when it runs. Two older variants that could never be called are gone: a
  shape-matte `t777BandReveal()` and a `t777SqueezeLeft()` that set the width from the source size.

- `checkerWipe()` gave Scale two ease values because the tiles are keyed with `[x, y]`. Scale is a three-dimension
  property even on a 2D layer, so AE would have stopped on the first tile. The ease count now comes from the
  property type.
- `negStrobe()` with the default `every: 2` (frames at 50 fps) rounded to 1 f at 24-30 fps, so the 1 f hits ran
  together into one solid invert. Hits are now at least 2 f apart at any frame rate.

## v1.4.0 (2026-12-11)

A paper-tear transition, and `examples/`: nine scripts that build demo comps, so a transition can be tried without
footage. Checked with Node stand-ins for the AE calls, not run in AE yet.

### Added

- `transitions/paper_tear.jsx`: `paperTear()` rips shot A in two along a torn line and pulls the halves apart to show
  shot B. The line is seeded (slow waves plus jitter), so the same seed gives the same tear and two cuts can differ.
  Each half has a paper edge strip (masked solid, Roughen Edges, small shadow) parented to it and a drop shadow into
  the gap; the edges fade in over the first frames so the first frame still looks like A. The halves travel on the
  1:2 curve (a third of the way on the cut, off frame 2n frames later); the travel is computed from the line, the
  rotation, the drift and the shadow, so nothing is left on screen at the end. B settles from 106 % and -0.7 stops.
  `axis: "v"` tears top to bottom. Checks handles on both shots and precomposes A when it is transformed. Checked
  with a Node stand-in for the AE calls at 25, 30 and 60 fps, both axes, B above and below A, including a test that
  the two masks cover the frame exactly once and that both halves end off frame (456/456); not run in AE. Roughen
  Edges is set by property index (3 Border, 4 Edge Sharpness, 6 Scale, 9 Complexity); check those in AE.
- `examples/`: `demo_shots.jsx` builds a demo comp with two test shots (gradient, grid, a big letter, a moving dot;
  each its own precomp, so there are handles everywhere) and a hard cut, for trying a transition without footage.
  `paper_tear_demo.jsx` and `glitch_cut_demo.jsx` run from File > Scripts and put that transition on the cut.
  Stock AE only. Checked with a Node stand-in for the AE calls (both demos, the folder reused on a second run, cut
  snapping at 24/25/30/60 fps, paperTear on both axes over the demo shots; 37/37); not run in AE. Grid is set by
  property index (2 Size From, 3 Corner, 6 Border, 10 Color, 11 Opacity).
- `examples/glow_dissolve_demo.jsx` builds two demo comps, one with `glowDissolve()` and one with a white
  `dipToColor()` held 2 f at 30 fps; it says so when neither Sapphire nor stock Glow was found and the stock blur
  bloom was used. `examples/page_peel_demo.jsx` peels A off from the bottom-right corner on the cut (the demo shots
  are comp-sized, so A is not precomposed). Checked with the same Node stand-in: layer order, in/out points, the
  fade, dip and fold keys, and the no-glow-plugin fallback (55/55 with the earlier demos); not run in AE.
- `examples/stretch_cut_demo.jsx` builds two demo comps: `stretchCut()` to the right, and a vertical stretch from a
  line above the middle that turns round on the cut (`flipB`). `examples/liquid_wipe_demo.jsx` builds three: the
  straight wipe from the bottom, a blob opening from the lower right, and a blob closing onto the centre; the map
  comps go into the demo folder. Checked with a Node stand-in: layer order, key times and values, the direction flip
  on the cut, the map layer index, footage handles, blob radius and a second run (57/57); not run in AE.
- `examples/transform_cut_demo.jsx` builds four demo comps, one per `transformCut()` type (slide up, a 20 deg spin,
  zoom-through, zoom punch). `examples/grid_reveal_demo.jsx` builds two: B flipping in as nine tiles, and A breaking
  into nine tiles on the cut; the tile precomps go into the demo folder. `examples/slat_wipe_demo.jsx` builds two:
  dark vertical slats, and wider paper-coloured horizontal ones. Checked with a Node stand-in at 24, 25, 30 and
  60 fps: layer order, key times and values, the trimmed cut, tile coverage and sync, slat coverage, a second run and
  the error path (274/274); not run in AE.

## v1.3.0 (2026-12-08)

Four new transitions or modes (glitch, blob wipe, glow dissolve and dip, page peel), JSDoc for `text/` and `camera/`,
and two small fixes. All stock After Effects (the glow dissolve uses Sapphire when it is there), scaled to the comp
size and frame rate, checked with Node stand-ins for the AE calls, not run in AE yet.

### Added

- `transitions/glitch_cut.jsx`: `glitchCut()` puts a glitch hit on a hard cut. Each shot gets three trimmed channel
  copies on its side of the cut (green Normal, red and blue Add, pushed apart by Offset) for an RGB split, and an
  adjustment layer on top tears horizontal slices sideways with a square-wave Wave Warp. One "TR Amount" slider on
  that layer goes 0 -> 100 on the cut -> 0 on the 1:2 curve and drives everything; the random values jump every
  `step` frames, counted in whole frames so they stay on the frame grid. Optional exposure kick, `seed` for several
  cuts in one comp, `split: 0` or `slices: 0` to use one half only. The original layers are only trimmed to the cut.
  Checked with a Node stand-in for the AE calls (expressions evaluated too) at 25, 30 and 60 fps, B above and below
  A (252/252); not run in AE.
- `transitions/liquid_wipe.jsx`: blob mode (`dir: "blob"`). The map becomes a radial ramp from `origin` (default the
  comp centre, may sit off frame) to the farthest frame corner, so shot B swells out of that point as a wobbling
  liquid blob and always ends up covering the frame. `closing: true` turns it around so B closes in from the edges.
  Blob defaults to a firmer edge (softness 18 %, noise 42 %, displace 70); values you pass still win. A bad `origin`
  throws before anything is built. The straight wipe is unchanged. Checked with a Node stand-in for the AE calls at
  25, 30 and 60 fps (84/84); not run in AE.
- `transitions/glow_dissolve.jsx`: `glowDissolve()` fades the next shot in over the outgoing one (n frames before
  the cut, 2n after) while a glow bloom and an exposure kick peak on the cut. It uses Sapphire S_UltraGlow when
  installed, then stock Glow, then a plugin-free blur bloom. `dipToColor()` hides a hard cut under a white, black or
  any-colour solid, with an optional hold at full cover. Both check that the shots have media for the whole
  transition. Checked with a Node stand-in for the AE calls at 25, 30 and 60 fps, all three glow engines, B above
  and below A (393/393); not run in AE.
- `transitions/page_peel.jsx`: page-peel transition (stock CC Page Turn). Shot A curls off from a chosen corner and
  clears the frame, showing shot B underneath, with a paper-colour or footage back, a curl shadow and a small exposure
  lift on B. Checks that A (and B, if given) have media for the whole peel, and precomposes A when it is scaled, moved
  or not comp-sized. Checked with a Node stand-in for the AE calls at 25, 30 and 60 fps, all four corners (172/172);
  not run in AE.

### Changed

- Every public function in `text/` and `camera/` now has a JSDoc header (params, defaults, returns), with typedefs
  for the option and rig objects (`C3TOptions`, `MLOptions`, `NSCMove`, `PDDepthItem`, `PDRig`, `S3CRig`).

### Fixed

- `pixelMorphText()`: with `nests` left out, the loop never reached its last-pass check and made one extra empty
  precomp after the fourth Pixel Motion Blur. It also no longer picks up whatever layer happened to be selected after
  the first precompose; it finds the new layer by its source.
- `chrome3dText()`: the contrast value went to the wrong effect when neither S_Glow nor Glow was installed. It now
  targets the Brightness & Contrast effect directly and logs that no glow was added.

## v1.2.0 (2026-12-01)

Three new transitions, a cubic-bezier helper with a doc page, and JSDoc for `utils/`. The transitions are stock After
Effects, scale with the comp size and frame rate, and are syntax-checked but have not been run in AE yet.

### Added

- `transitions/grid_reveal.jsx`: 3x3 grid transition. The next shot flips or slides in as nine tiles and lands as one
  frame, or the outgoing shot breaks into nine tiles that swing away in 3D. The tiles and their camera live in their own
  precomp, so the main comp never gets a camera. Checked with a Node stand-in for the AE calls at 25, 30 and 60 fps
  (timing in whole frames, tiles rest on their cells, layer order and trims).
- `transitions/slat_wipe.jsx`: dark slats close over a cut and open onto the next shot.
- `transitions/stretch_cut.jsx`: pixel-stretch (CC Scale Wipe) through a cut, with an optional flip for the incoming side.
- `utils/graph_lib.jsx`: `bezierEase()`, `bezierToAE()`, `aeToBezier()` and `aeKeysToBezier()` convert between
  cubic-bezier numbers (Flow, CSS) and AE influence / speed, both ways.
- `docs/bezier_ease.md`: the conversion explained, with value and speed pictures of every ease family.
  `docs/tools/plot_eases.py` redraws them, `docs/tools/check_bezier_ease.js` checks the helpers in Node.

### Changed

- `glFam()` now throws on a curve that is not a family name or four numbers, and `bezierToAE()` (used by
  `glEaseInfo()`) throws when x1 or x2 is outside 0..1.
- Every public function in `utils/` now has a JSDoc header (params, defaults, returns, throws), with shared
  typedefs for curves (`GLCurve`), guide options (`PGOptions`) and glow settings (`SGOptions`). No code changed.
  Two behaviours are now written down: `glHold()` sets every key on the property to HOLD, not only the new ones,
  and `glStep()` adds a second `posterizeTime()` line if called twice.

## v1.1.0 (2026-11-25)

Six new transitions. All are stock After Effects and scale with the comp size and frame rate. They are syntax-checked
but have not been run in AE yet (see the Status column in the README), so expect to fix small things.

### Added

- `transitions/one_two_rule.jsx`: the 1:2 timing rule as helpers (presets, spike and travel curves, one-call transition).
- `transitions/distort_transition.jsx`: lens-warp distort through a cut.
- `transitions/transform_cut.jsx`: slide, spin, zoom-through and zoom punch on one adjustment layer.
- `transitions/flash_strobe.jsx`: camera flash, flash pair, negative / white strobes, invert pre-lap.
- `transitions/checker_wipe.jsx`: checkerboard tile wipe that never moves the frame.
- `transitions/liquid_wipe.jsx`: liquid gradient wipe between two overlapping layers. Its keyed curves were also checked
  outside AE (24 to 60 fps, monotonic, no overshoot).

## v1.0.0 (2026-11-12)

Initial release: transitions, effects, camera rigs, text animation and utilities.
