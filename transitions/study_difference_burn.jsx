// study_difference_burn.jsx : procedural film-burn overlay in DIFFERENCE mode for 2-4 f on a jump cut
// (ref Video-52042 effect 3; guide private study notes §40). No burn footage needed:
// Fractal Noise (turbulent, animated fast) -> Tritone (orange / purple / black) -> Fast Box Blur, blend Difference.
// Black areas leave the picture untouched, the orange/purple blobs flip into thermal / psychedelic colours.
//   studyDifferenceBurn(comp, tCut, o)  -> overlay from tCut - preF to tCut + frames - preF
// Params: frames 3, preF 1, hi [1,.55,.1], mid [.55,.1,.85], sh [0,0,0], blur 40 (@1080), scale 500, seed.
// Use: talking-head jump cuts (1 per 8-10 s max), event-recap cuts (not on faces' key moments).
// SFX: short filmy crackle / tape stop flick at -22 dB; no whoosh.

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
 * Procedural film burn on a cut: a black solid with turbulent Fractal Noise (fast Evolution and drifting
 * Offset), Tritone and Fast Box Blur, in Difference mode, so black leaves the picture alone and the blobs flip
 * its colours. Added at the top of the comp and trimmed to [tCut - preF, tCut + frames - preF) frames. Scale
 * and blur are given at 1080 px wide and scaled by comp width; frame counts are not scaled by fps.
 * @param {CompItem} comp
 * @param {number} tCut   Cut time, comp seconds.
 * @param {Object} [o]    frames 3, preF 1 (frames before the cut), name "FX_BURN_DIFF", contrast 170,
 *                        brightness -10, scale 500, seed 3, hi / mid / sh (Tritone colours), blur 40.
 * @returns {AVLayer}  The burn layer.
 */
function studyDifferenceBurn(comp, tCut, o) {
  var fd = comp.frameDuration, fr = STU.o(o, "frames", 3), pre = STU.o(o, "preF", 1), sc = comp.width / 1080;
  var L = STU.solid(comp, [0, 0, 0], STU.o(o, "name", "FX_BURN_DIFF")); try { L.label = 5; } catch (e) {}
  var f = STU.fx(L, "ADBE Fractal Noise"); STU.set(f, "Fractal Type", 9); STU.set(f, "Noise Type", 3);
  STU.set(f, "Contrast", STU.o(o, "contrast", 170)); STU.set(f, "Brightness", STU.o(o, "brightness", -10));
  STU.set(f, "Scale", STU.o(o, "scale", 500) * sc); STU.set(f, "Complexity", 4);
  STU.expr(f, "Evolution", "time*2400+" + (STU.o(o, "seed", 3) * 90) + ";");
  STU.expr(f, "Offset Turbulence", "[thisComp.width*0.5+" + (STU.o(o, "seed", 3) * 160) + "+time*900, thisComp.height*0.5-time*1400];");
  f = STU.fx(L, "ADBE Tritone"); STU.set(f, 1, STU.o(o, "hi", [1, 0.55, 0.1])); STU.set(f, 2, STU.o(o, "mid", [0.55, 0.1, 0.85])); STU.set(f, 3, STU.o(o, "sh", [0, 0, 0]));
  f = STU.fx(L, "ADBE Box Blur2"); STU.set(f, 1, STU.o(o, "blur", 40) * sc); STU.set(f, 2, 2);
  L.blendingMode = BlendingMode.DIFFERENCE;
  STU.inout(L, tCut - pre * fd, tCut + (fr - pre) * fd);
  return L;
}
