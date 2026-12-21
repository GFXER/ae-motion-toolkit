// study_luma_dissolve.jsx : speed-ramp (fast-slow-fast) per clip + Sapphire S_DissolveLuma at the SPEED PEAK
// (ref Video-23280 desk-setup BTS; guide private study notes (not included) §12 + table #2).
//   studyRampRemap(L, a, b, srcStart, o)  -> Time Remap expression: speed vPeak at a and b, vMid in the middle
//        (v(u) = vMid + (vPeak-vMid)*(2u-1)^2, integrated); needs src length (b-a)*(vMid+(vPeak-vMid)/3).
//   studyLumaDissolve(comp, B, tCut, o)   -> S_DissolveLuma on the upper layer B, Dissolve Percent 100->0 over 8 f centred
//        on tCut (B must start 4 f before tCut, A must end 4 f after). Bright parts of B come through first.
// Params: vPeak 4.0, vMid 0.3, frames 8, softness 0.3, blend ("FRAME_MIX" default; "PIXEL_MOTION" = smoother, slower).
// Use: product B-roll, desk/product close-ups, showcase. SFX: none needed on music edits; else a soft air swell.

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
 * Fast-slow-fast speed ramp by Time Remap expression: speed vPeak at a and b, vMid halfway,
 * v(u) = vMid + (vPeak - vMid) * (2u - 1)^2, integrated, so source time stays continuous; outside [a, b] it runs
 * on at vPeak. Clamped to the source (minus 0.04 s). Turns on frame blending for the layer and its comp.
 * @param {AVLayer} L
 * @param {number} a          Ramp start, comp seconds.
 * @param {number} b          Ramp end, comp seconds.
 * @param {number} srcStart   Source time at a, seconds. The ramp uses (b - a) * (vMid + (vPeak - vMid) / 3) s.
 * @param {Object} [o]        vPeak 4.0, vMid 0.3, blend "FRAME_MIX" ("PIXEL_MOTION" = smoother, slower).
 * @returns {AVLayer}  L.
 */
function studyRampRemap(L, a, b, srcStart, o) {
  var vp = STU.o(o, "vPeak", 4.0), vm = STU.o(o, "vMid", 0.3);
  L.timeRemapEnabled = true;
  L.property("ADBE Time Remapping").expression = "var a=" + a + ", b=" + b + ", D=b-a; var u=Math.max(0,Math.min(1,(time-a)/D));" +
    "var F=" + vm + "*u+(" + (vp - vm) + ")*(Math.pow(2*u-1,3)+1)/6; var t=" + srcStart + "+D*F + (time>b?(time-b)*" + vp + ":0) + (time<a?(time-a)*" + vp + ":0);" +
    "Math.max(0, Math.min(thisLayer.source.duration-0.04, t));";
  var bt = STU.o(o, "blend", "FRAME_MIX");
  try { L.frameBlendingType = (bt == "PIXEL_MOTION") ? FrameBlendingType.PIXEL_MOTION : FrameBlendingType.FRAME_MIX; L.containingComp.frameBlending = true; } catch (e) {}
  return L;
}

/**
 * Sapphire S_DissolveLuma on the upper layer B, keyed over `frames` comp frames centred on tCut (B must start
 * frames/2 before tCut, A must end frames/2 after). Dissolve Percent max -> 0 (100 = B gone), ease
 * influences 33 % and 80 %, speed 0. The parameter is looked up as "Dissolve Percent", "Percent" or "Amount";
 * when none is found nothing is keyed.
 * @param {CompItem} comp
 * @param {AVLayer} B       Incoming shot, above A.
 * @param {number} tCut     Cut time, comp seconds.
 * @param {Object} [o]      frames 8, max 100, invert false (0 -> max instead), softness 0.3, dump false.
 * @returns {PropertyGroup}  The S_DissolveLuma effect.
 * @throws {Error} When Sapphire S_DissolveLuma is not installed.
 */
function studyLumaDissolve(comp, B, tCut, o) {
  var fr = STU.o(o, "frames", 8), fd = comp.frameDuration, t0 = tCut - fr / 2 * fd, t1 = tCut + fr / 2 * fd;
  var d = STU.fx(B, "S_DissolveLuma"); if (STU.o(o, "dump", false)) STU.dump(d);
  var p = STU.prm(d, "Dissolve Percent") || STU.prm(d, "Percent") || STU.prm(d, "Amount");
  var top = STU.o(o, "max", 100);
  if (p) {
    p.setValueAtTime(t0, STU.o(o, "invert", false) ? 0 : top); p.setValueAtTime(t1, STU.o(o, "invert", false) ? top : 0); // Sapphire: 100 = B gone, 0 = B fully on
    p.setTemporalEaseAtKey(1, [new KeyframeEase(0, 33)], [new KeyframeEase(0, 33)]); p.setTemporalEaseAtKey(2, [new KeyframeEase(0, 80)], [new KeyframeEase(0, 80)]);
  }
  STU.set(d, "Softness", STU.o(o, "softness", 0.3));
  return d;
}
