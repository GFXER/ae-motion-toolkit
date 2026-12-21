// study_glitch_slices.jsx : horizontal slice bands filled with FOREIGN textures, reshuffled every 2-3 f
// (ref Video-98127 moto edit; private study notes).
//
//   studyGlitchPlates(comp, srcItems, t0, dur, o) -> builds 3 procedural/foreign plates (orange-cyan fractal
//        texture, kaleido of a clip, radial sunburst) and returns their layers (add the next shot yourself).
//   studyGlitchSlices(comp, plates, t0, dur, o)   -> every plate gets an expression-driven band matte;
//        each step (stepF frames) every band picks a random plate (or none = base shows through).
// Params: bands 8, stepF 2 (=16ths at ~160 BPM @30), minH 0.04, maxH 0.15 (of H), gap 0.35 (chance a band is
//        empty), jitter 30 px horizontal per step, seed.
// Use: 0.5-2.5 s bursts on intros / drops (fast, fast/diecast, trendy glitch). Never on dialogue.
// SFX: a glitch tick on EVERY reshuffle step (same grid, -26 dB) + soft sub slams on picture slams (-8 dB).
//      No whoosh involved, so it also fits no-whoosh projects.

// ---- STU helpers (shared by every study_*.jsx; guarded, identical copy in each file) ----
if (typeof STU === "undefined") { var STU = {}; }
if (!STU.ok) {
  STU.ok = true;
  /**
   * Option lookup: o[k] unless it is undefined (null is returned as is), else the default.
   * @param {Object} [o]  Options object (may be null/undefined).
   * @param {string} k    Key.
   * @param {*} d         Default.
   * @returns {*}
   */
  STU.o = function (o, k, d) { return (o && o[k] !== undefined) ? o[k] : d; };
  /**
   * Logs through a global log() when one exists, else $.writeln. Never throws.
   * @param {string} s
   * @returns {void}
   */
  STU.log = function (s) { try { if (typeof log === "function") log(s); else $.writeln(s); } catch (e) {} };
  /**
   * Adds an effect by match name at the bottom of the layer's effect stack.
   * @param {AVLayer} L
   * @param {string} mn  Effect match name, e.g. "ADBE Tritone", "S_Glow".
   * @returns {PropertyGroup}  The new effect.
   * @throws {Error} When the effect is not installed (AE: "Can not add a property").
   */
  STU.fx = function (L, mn) { return L.property("ADBE Effect Parade").addProperty(mn); };
  /**
   * @param {Layer} L
   * @returns {PropertyGroup}  The layer's Transform group.
   */
  STU.tr = function (L) { return L.property("ADBE Transform Group"); };
  /**
   * Finds an effect parameter. A number is used as a 1-based index as is (no check). A string is matched
   * case-insensitively against match names and display names, then against display names that contain it.
   * Logs the effect's parameter list when nothing matches.
   * @param {PropertyGroup} fx
   * @param {number|string} key
   * @returns {?Property}  null when no name matches.
   */
  STU.prm = function (fx, key) {
    if (typeof key === "number") return fx.property(key);
    var k = String(key).toLowerCase(), j, q;
    for (j = 1; j <= fx.numProperties; j++) { q = fx.property(j); if (q.matchName.toLowerCase() === k || q.name.toLowerCase() === k) return q; }
    for (j = 1; j <= fx.numProperties; j++) { q = fx.property(j); if (q.name.toLowerCase().indexOf(k) >= 0) return q; }
    var names = []; for (j = 1; j <= fx.numProperties; j++) names.push(fx.property(j).name);
    STU.log("STU.prm: no '" + key + "' in " + fx.matchName + " [" + names.join("|") + "]"); return null;
  };
  /**
   * Sets a parameter found with STU.prm; a failed setValue is logged, not thrown.
   * @param {PropertyGroup} fx
   * @param {number|string} key  See STU.prm.
   * @param {*} v
   * @returns {?Property}  The parameter, or null when not found.
   */
  STU.set = function (fx, key, v) { var q = STU.prm(fx, key); if (q) { try { q.setValue(v); } catch (e) { STU.log("STU.set " + key + " fail: " + String(e.message)); } } return q; };
  /**
   * Puts an expression on a parameter found with STU.prm; a failure is logged, not thrown.
   * @param {PropertyGroup} fx
   * @param {number|string} key  See STU.prm.
   * @param {string} s           Expression text.
   * @returns {?Property}  The parameter, or null when not found.
   */
  STU.expr = function (fx, key, s) { var q = STU.prm(fx, key); if (q) { try { q.expression = s; } catch (e) { STU.log("STU.expr " + key + " fail: " + String(e.message)); } } return q; };
  /**
   * Logs "index:name" for every parameter of an effect (use it to find indices on a new plugin build).
   * @param {PropertyGroup} fx
   * @returns {void}
   */
  STU.dump = function (fx) { var n = []; for (var j = 1; j <= fx.numProperties; j++) n.push(j + ":" + fx.property(j).name); STU.log(fx.matchName + " -> " + n.join(" | ")); };
  /**
   * Sets keys and makes every key on the property HOLD (keys that were already there too).
   * @param {Property} prop
   * @param {Array<Array>} kv  [[time in comp seconds, value], ...].
   * @returns {void}
   */
  STU.hold = function (prop, kv) {
    for (var j = 0; j < kv.length; j++) prop.setValueAtTime(kv[j][0], kv[j][1]);
    for (var k = 1; k <= prop.numKeys; k++) prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
  };
  /**
   * Trims a layer to [a, b). In point first, then out point: on AE 26.5 setting the in point moves the out point.
   * @param {Layer} L
   * @param {number} a  In point, comp seconds.
   * @param {number} b  Out point, comp seconds.
   * @returns {void}
   */
  STU.inout = function (L, a, b) { L.inPoint = a; L.outPoint = b; };
  /**
   * Adds a comp-sized solid (pixel aspect 1, full comp duration) at the top of the comp.
   * @param {CompItem} comp
   * @param {Array<number>} col  [r, g, b] 0..1.
   * @param {string} name
   * @returns {AVLayer}
   */
  STU.solid = function (comp, col, name) { return comp.layers.addSolid(col, name, comp.width, comp.height, 1, comp.duration); };
  /**
   * Adds a comp-sized white adjustment layer (label 3) at the top of the comp.
   * @param {CompItem} comp
   * @param {string} name
   * @returns {AVLayer}
   */
  STU.adj = function (comp, name) { var L = STU.solid(comp, [1, 1, 1], name); L.adjustmentLayer = true; try { L.label = 3; } catch (e) {} return L; };
  /**
   * Scales a 2D layer uniformly so its source covers w x h, and centres it. Needs a layer with a source.
   * @param {AVLayer} L
   * @param {number} w  Width to cover, px.
   * @param {number} h  Height to cover, px.
   * @returns {void}
   */
  STU.cover = function (L, w, h) {
    var s = Math.max(w / L.source.width, h / L.source.height) * 100;
    STU.tr(L).property("ADBE Scale").setValue([s, s]); STU.tr(L).property("ADBE Position").setValue([w / 2, h / 2]);
  };
  /**
   * Turns time remap on with a ping-pong expression, so a short clip plays forward and back and never goes
   * blank. Time counts from the layer's in point; the loop length is the source duration minus 0.06 s.
   * @param {AVLayer} L
   * @param {number} [off=0]  Source offset, seconds.
   * @returns {void}
   */
  STU.loop = function (L, off) {
    L.timeRemapEnabled = true;
    L.property("ADBE Time Remapping").expression = "var d=thisLayer.source.duration-0.06; var t=time-thisLayer.inPoint+" + (off || 0) + "; t=t%(2*d); t>d?2*d-t:t;";
  };
  /**
   * Adds a footage item to the comp, cover-fitted, ping-pong looped (STU.loop), start time 0, trimmed to [a, b),
   * label 8.
   * @param {CompItem} comp
   * @param {FootageItem|CompItem} item
   * @param {number} a          In point, comp seconds.
   * @param {number} b          Out point, comp seconds.
   * @param {number} [off=0]    Source offset, seconds.
   * @param {string} [name]     Layer name; the item name when omitted.
   * @returns {AVLayer}
   */
  STU.place = function (comp, item, a, b, off, name) {
    var L = comp.layers.add(item); STU.cover(L, comp.width, comp.height);
    STU.loop(L, off || 0); L.startTime = 0; STU.inout(L, a, b); if (name) L.name = name; try { L.label = 8; } catch (e) {} return L;
  };
  /**
   * Expression helpers to prepend to expression text: eo(p) expo-out, cin(p) cubic-in, cout(p) cubic-out; each
   * clamps p to 0..1.
   * @type {string}
   */
  STU.EO = "function eo(p){p=Math.max(0,Math.min(1,p));return p>=1?1:1-Math.pow(2,-10*p);} function cin(p){p=Math.max(0,Math.min(1,p));return p*p*p;} function cout(p){p=Math.max(0,Math.min(1,p));return 1-Math.pow(1-p,3);} ";
  /**
   * Adds a group with a rectangle and a fill to a shape layer.
   * @param {ShapeLayer} S
   * @param {string} name
   * @param {Array<number>} size     [w, h] px.
   * @param {Array<number>} pos      [x, y] px in layer space (a default shape layer has [0, 0] at the comp centre).
   * @param {Array<number>} [col]    Fill [r, g, b] 0..1, white when omitted.
   * @param {number} [round]         Roundness px; set only when truthy.
   * @returns {PropertyGroup}  The new group (fetched again from the root, as adding properties can invalidate refs).
   */
  STU.rect = function (S, name, size, pos, col, round) {
    var g = S.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group"); g.name = name;
    var c = g.property("ADBE Vectors Group");
    c.addProperty("ADBE Vector Shape - Rect"); c.addProperty("ADBE Vector Graphic - Fill");
    var r = c.property(1); r.property("ADBE Vector Rect Size").setValue(size); r.property("ADBE Vector Rect Position").setValue(pos);
    if (round) r.property("ADBE Vector Rect Roundness").setValue(round);
    c.property(2).property("ADBE Vector Fill Color").setValue(col || [1, 1, 1]);
    return S.property("ADBE Root Vectors Group").property(S.property("ADBE Root Vectors Group").numProperties);
  };
  /**
   * Puts matte M directly above L and sets L's track matte with the legacy trackMatteType API.
   * @param {AVLayer} L
   * @param {Layer} M
   * @param {TrackMatteType} [type=TrackMatteType.ALPHA]
   * @returns {void}
   */
  STU.matte = function (L, M, type) { M.moveBefore(L); L.trackMatteType = type || TrackMatteType.ALPHA; };
}
// ---- end STU helpers ----

/**
 * Builds the foreign-texture plates for studyGlitchSlices, each trimmed to [t0, t0 + dur) and added at the top
 * of the comp: FX_GLITCH_TEX (stretched fractal noise stepping 15 times a second, orange / cyan / purple
 * Tritone), FX_GLITCH_KALEIDO (only when srcItems is not empty: srcItems[0] placed with STU.place at a 0.3 s
 * offset, CC Kaleida, Master Hue +140 deg) and FX_GLITCH_SUNBURST (thin vertical noise streaks wrapped Rect to
 * Polar into rays, warm Tritone).
 * @param {CompItem} comp
 * @param {Array<FootageItem>} srcItems  Only the first item is used.
 * @param {number} t0     Start, comp seconds.
 * @param {number} dur    Length, seconds.
 * @param {Object} [o]    Not used.
 * @returns {Array<AVLayer>}  2 or 3 plate layers, in build order.
 */
function studyGlitchPlates(comp, srcItems, t0, dur, o) {
  var W = comp.width, H = comp.height, out = [], L, f;
  // 1 fractal texture tinted orange / cyan / purple
  L = STU.solid(comp, [0, 0, 0], "FX_GLITCH_TEX"); try { L.label = 5; } catch (e) {}
  f = STU.fx(L, "ADBE Fractal Noise"); STU.set(f, "Fractal Type", 9); STU.set(f, "Contrast", 260); STU.set(f, "Complexity", 3);
  STU.set(f, "Uniform Scaling", false); STU.set(f, "Scale Width", 900); STU.set(f, "Scale Height", 60);
  STU.expr(f, "Evolution", "Math.floor(time*15)*47;");
  f = STU.fx(L, "ADBE Tritone"); STU.set(f, 1, [1, 0.62, 0.12]); STU.set(f, 2, [0.05, 0.75, 0.95]); STU.set(f, 3, [0.25, 0.02, 0.35]);
  STU.inout(L, t0, t0 + dur); out.push(L);
  // 2 kaleido of a clip (mirror pattern)
  if (srcItems.length > 0) {
    L = STU.place(comp, srcItems[0], t0, t0 + dur, 0.3, "FX_GLITCH_KALEIDO");
    f = STU.fx(L, "CC Kaleida"); STU.set(f, "Size", 35);
    f = STU.fx(L, "ADBE HUE SATURATION"); try { f.property(4).setValue(140); } catch (e) {}
    out.push(L);
  }
  // 3 radial sunburst (stretched noise -> polar)
  L = STU.solid(comp, [0, 0, 0], "FX_GLITCH_SUNBURST"); try { L.label = 5; } catch (e) {}
  f = STU.fx(L, "ADBE Fractal Noise"); STU.set(f, "Contrast", 300); STU.set(f, "Brightness", -20);
  STU.set(f, "Uniform Scaling", false); STU.set(f, "Scale Width", 18); STU.set(f, "Scale Height", 4000); STU.expr(f, "Evolution", "time*900;");
  f = STU.fx(L, "ADBE Polar Coordinates"); STU.set(f, "Interpolation", 100); STU.set(f, "Type of Conversion", 1);
  f = STU.fx(L, "ADBE Tritone"); STU.set(f, 1, [1, 0.95, 0.75]); STU.set(f, 2, [0.95, 0.35, 0.55]); STU.set(f, 3, [0.08, 0.02, 0.2]);
  STU.inout(L, t0, t0 + dur); out.push(L);
  return out;
}

/**
 * Slices the plates into horizontal bands: one shape matte per plate (MATTE_SLICES_i, N bands each, set as its
 * alpha track matte). Every stepF frames each band index picks a new height, y and owner by seeded random:
 * empty with chance gap, else one plate, so a band shows at most one plate and the base shows through the
 * rest. Each plate also jumps sideways by up to +-jitter px per step. Mattes are trimmed to [t0, t0 + dur).
 * @param {CompItem} comp
 * @param {Array<AVLayer>} plates  From studyGlitchPlates (or your own layers).
 * @param {number} t0     Start, comp seconds.
 * @param {number} dur    Length, seconds.
 * @param {Object} [o]    bands 8, stepF 2 (comp frames), minH 0.04, maxH 0.15 (band height as a share of comp
 *                        height), gap 0.35, jitter 30 (px), seed 11.
 * @returns {{mattes: Array<ShapeLayer>, steps: number}}  steps = reshuffles in dur (one SFX tick each).
 */
function studyGlitchSlices(comp, plates, t0, dur, o) {
  var N = STU.o(o, "bands", 8), stepF = STU.o(o, "stepF", 2), minH = STU.o(o, "minH", 0.04), maxH = STU.o(o, "maxH", 0.15);
  var gap = STU.o(o, "gap", 0.35), jit = STU.o(o, "jitter", 30), seed = STU.o(o, "seed", 11), P = plates.length, W = comp.width, H = comp.height;
  var mattes = [];
  for (var pi = 0; pi < P; pi++) {
    var M = comp.layers.addShape(); M.name = "MATTE_SLICES_" + pi; try { M.label = 7; } catch (e) {}
    for (var k = 0; k < N; k++) {
      var g = STU.rect(M, "band" + k, [W + 80, 10], [0, 0], [1, 1, 1]);
      var r = g.property("ADBE Vectors Group").property(1);
      var core = "var fd=thisComp.frameDuration; var st=Math.floor((time-" + t0 + ")/(fd*" + stepF + ")); seedRandom(" + seed + "+st*131+" + k + "*17,true);" +
        "var h=" + H + "*(" + minH + "+random()*" + (maxH - minH) + "); var y=random()*" + H + "; var r=random(); var ch=(r<" + gap + ")?-1:Math.floor((r-" + gap + ")/" + (1 - gap) + "*" + P + ");";
      r.property("ADBE Vector Rect Size").expression = core + "[" + (W + 80) + ", (ch==" + pi + ")?h:0];";
      r.property("ADBE Vector Rect Position").expression = core + "[0, y-" + (H / 2) + "];";
    }
    STU.inout(M, t0, t0 + dur);
    STU.tr(plates[pi]).property("ADBE Position").expression = "var fd=thisComp.frameDuration; var st=Math.floor((time-" + t0 + ")/(fd*" + stepF + ")); seedRandom(" + (seed + 999) + "+st*7+" + pi + ",true); value+[(random()-0.5)*" + (2 * jit) + ",0];";
    STU.matte(plates[pi], M, TrackMatteType.ALPHA); mattes.push(M);
  }
  return { mattes: mattes, steps: Math.ceil(dur / (comp.frameDuration * stepF)) };
}
