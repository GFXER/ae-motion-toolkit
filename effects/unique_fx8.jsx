// unique_fx8.jsx : 8bitbrain "These 5 Effects Made My Edits 10x Better | Unique Effects Part 8" (ES3 helpers)
// + the depth-map source from archduchy "How to make QUALITY depth maps quickly" (NH2jxCOrsM4).
// Guides: private study notes (not included), private study notes
//
//   depthLayerReveal(comp, clip, depthLayer, t0, t1, opts)  depth map -> Levels reveal -> Extract takeover,
//                                    Colorama Ramp Gray "stacked layers" (+Phase Shift drift), Mosaic, small glow,
//                                    clean duplicate underneath, top in Classic Difference          (effect 1)
//   starPosterBW(comp, clip, opts)   white-bg cut-out -> Tint (swapped) + Threshold B/W inside a star mask over a
//                                    dark-red tinted copy, Colorama flicker ("Chair" MV look)        (effect 2)
//   keySlideEcho(comp, clipB, t0, dur, opts)  Linear Color Key reveal of the next clip + a precomposed copy with Echo
//                                    (Minimum/Maximum/Screen), echoes drop to 1 at the end, opacity 0->100 (effect 4)
//   ballActionGlow(comp, clip, t0, opts)  CC Ball Action + Colorama Ramp Green + small glow, clean dup under,
//                                    Vignette radius reveal at the head of the chain                (effect 5)
//
// depthLayer = a footage layer of a grayscale depth map (white = near), same timing as clip. The tutorial used
// aescripts Depth Scanner (we don't own it). NH2jxCOrsM4's tool is Windows+NVIDIA (TensorRT) only, so on this
// Mac a map must come from elsewhere (see guide). Without one, pass null: the helper falls back to a luma map.
// NOTE: written 2026-10-20, NOT yet run in AE as a whole. Test once in a scratch comp before using in a build.
// 2026-12-26: settings corrected against effects that did run in AE 26.5 in other builds: keyable Levels, Threshold
// range, CC Vignette match name, Echo on a layer instead of an adjustment layer, Colorama palette numbers.
// Demo: examples/unique_fx8_demo.jsx.

var U8_LBL = (typeof LBL !== "undefined") ? LBL : {CONTROL:1,TEXT:2,ADJ:3,SHAPE:4,LIGHT:5,MATTE:7,VIDEO:8,STILL:9,PRECOMP:10};

/**
 * Option lookup: o[k] when it is defined, else the default.
 * @param {Object} [o]  Options object (may be null/undefined).
 * @param {string} k    Key.
 * @param {*} d         Default.
 * @returns {*}
 */
function _u8o(o, k, d) { return (o && o[k] !== undefined) ? o[k] : d; }
/**
 * Writes "[unique_fx8] msg" to the ExtendScript console; never throws.
 * @param {string} m  Message.
 * @returns {void}
 */
function _u8log(m) { try { $.writeln("[unique_fx8] " + m); } catch (e) {} }
/**
 * Formats a caught error as "message L<line>".
 * @param {Error} e
 * @returns {string}
 */
function _u8err(e) { return String(e.message) + " L" + e.line; }
/**
 * Adds the first effect in the list that this AE can add and returns its parade name (a stable handle:
 * fetch it again with _u8fx after further adds). Logs when none was added.
 * @param {AVLayer} L
 * @param {string[]} names  Match names, tried in order.
 * @returns {string|null} The effect's name, or null.
 */
function _u8add(L, names) {   // add first available effect; returns its name in the parade (stable handle)
    var fx = L.property("ADBE Effect Parade"), k;
    for (k = 0; k < names.length; k++) { try { var p = fx.addProperty(names[k]); return p.name; } catch (e) {} }
    _u8log("missing effects: " + names.join(", ")); return null;
}
/**
 * Fetches an effect by its parade name.
 * @param {AVLayer} L
 * @param {string|null} nm  Name from _u8add.
 * @returns {PropertyGroup|null} The effect, or null when nm is null.
 */
function _u8fx(L, nm) { return nm ? L.property("ADBE Effect Parade").property(nm) : null; }
/**
 * Sets the first parameter found among ids (names or 1-based indices); failures are logged, not thrown.
 * @param {PropertyGroup|null} fx  The effect; null = no-op.
 * @param {Array<string|number>} ids  Names or indices, tried in order.
 * @param {*} v                       Value.
 * @returns {boolean} true when a value was set.
 */
function _u8set(fx, ids, v) {
    var k, p;
    if (!fx) return false;
    for (k = 0; k < ids.length; k++) { try { p = fx.property(ids[k]); } catch (e) { p = null; } if (p) { try { p.setValue(v); return true; } catch (e2) { _u8log("set " + ids[k] + ": " + _u8err(e2)); } } }
    _u8log("param not found: " + ids.join("/")); return false;
}
/**
 * First parameter found among ids (names or 1-based indices).
 * @param {PropertyGroup|null} fx
 * @param {Array<string|number>} ids
 * @returns {Property|null}
 */
function _u8prop(fx, ids) { var k, p; if (!fx) return null; for (k = 0; k < ids.length; k++) { try { p = fx.property(ids[k]); } catch (e) { p = null; } if (p) return p; } return null; }
/**
 * Keys values at times, then gives every key of the property a speed-0 ease (one per value dimension, so use it
 * on non-spatial properties). Does nothing when p is null. A property AE can't animate (canVaryOverTime false, e.g.
 * the sliders of plain Levels) gets the last value instead, with a log line.
 * @param {Property|null} p
 * @param {number[]} ts      Key times, seconds.
 * @param {Array} vs         Key values.
 * @param {number} [outInf=40]  Out influence, %.
 * @param {number} [inInf=75]   In influence, %.
 * @returns {void}
 */
function _u8keys(p, ts, vs, outInf, inInf) {
    if (!p) return; var k;
    if (p.canVaryOverTime === false) {
        _u8log(p.name + " can't be keyed, set to its end value");
        try { p.setValue(vs[vs.length - 1]); } catch (e0) { _u8log(_u8err(e0)); }
        return;
    }
    for (k = 0; k < ts.length; k++) p.setValueAtTime(ts[k], vs[k]);
    for (k = 1; k <= p.numKeys; k++) { try { var n = (p.value instanceof Array) ? p.value.length : 1, a = [], b = [], j; for (j = 0; j < n; j++) { a.push(new KeyframeEase(0, inInf || 75)); b.push(new KeyframeEase(0, outInf || 40)); } p.setTemporalEaseAtKey(k, a, b); } catch (e) {} }
}
/**
 * Adds a small glow as the last effect: S_Glow (restrained, its defaults are far too hot), else stock Glow, else
 * nothing (logged).
 * @param {AVLayer} L
 * @param {number} radius  Glow size in px.
 * @returns {string|null} The effect's name, or null.
 */
function _u8glow(L, radius) {
    var nm = _u8add(L, ["S_Glow", "ADBE Glo2"]), g = _u8fx(L, nm);
    if (!g) return null;
    if (g.matchName === "S_Glow") { _u8set(g, ["Brightness"], 0.6); _u8set(g, ["Threshold"], 0.6); _u8set(g, ["Glow Width"], radius); }
    else { _u8set(g, ["Glow Radius"], radius); _u8set(g, ["Glow Intensity"], 0.5); }
    return nm;
}
/**
 * Sets a layer's trims. The out point is written last because AE 26.5 can drag it along with the in point.
 * @param {AVLayer} L
 * @param {number} t0  In point, seconds.
 * @param {number} t1  Out point, seconds.
 * @returns {void}
 */
function _u8trim(L, t0, t1) { L.inPoint = t0; L.outPoint = t1; }
/**
 * Removes every effect from a layer.
 * @param {AVLayer} L
 * @returns {void}
 */
function _u8stripFx(L) { var fx = L.property("ADBE Effect Parade"); while (fx.numProperties > 0) fx.property(1).remove(); }

// ---- effect 1 -------------------------------------------------------------------------------------------
/**
 * Depth "stacked layers" reveal (effect 1): on the depth map layer (or a Tint luma stand-in copy of the clip
 * when depthLayer is null) above the clean clip: Levels (Individual Controls; the plain one can't be keyed from a
 * script) input white 0.05 -> 1 until the middle (reveal),
 * Extract black point 0 -> 200 from the middle (takeover), Colorama gray ramp with Cycle Repetitions and a
 * Phase Shift drift (stacked bands), Mosaic (24 x 24 cells, sharp colours), a small glow, top layer in
 * Classic Difference.
 * @param {CompItem} comp
 * @param {AVLayer} clip                 Clean clip (stays underneath, untouched).
 * @param {AVLayer|null} depthLayer      Grayscale depth map footage (white = near), same timing as clip.
 * @param {number} t0                    Start, seconds.
 * @param {number} t1                    End, seconds.
 * @param {Object} [opts]
 * @param {number} [opts.reps=4]         Colorama Cycle Repetitions.
 * @param {number} [opts.palette=8]      Colorama "Use Preset Palette" menu index (8 = grey ramp).
 * @returns {{top: AVLayer, base: AVLayer}} The effect layer (FX_DEPTHLAYERS) and the clean clip.
 */
function depthLayerReveal(comp, clip, depthLayer, t0, t1, opts) {
    var tm = t0 + (t1 - t0) * 0.5;
    var base = clip;                               // clean clip stays underneath
    var top;
    if (depthLayer) { top = depthLayer; top.moveBefore(base); _u8trim(top, t0, t1); }
    else {                                         // no depth map: luma stand-in (Tint to gray)
        top = clip.duplicate(); _u8stripFx(top); top.moveBefore(base); _u8trim(top, t0, t1);
        _u8add(top, ["ADBE Tint"]);
        _u8log("no depth map: using a luma stand-in (weaker layering)");
    }
    top.name = "FX_DEPTHLAYERS"; top.label = U8_LBL.LIGHT;
    var nL = _u8add(top, ["ADBE Pro Levels2", "ADBE Easy Levels2"]);
    var nE = _u8add(top, ["ADBE Extract"]);
    var nC = _u8add(top, ["APC Colorama"]);
    var nM = _u8add(top, ["ADBE Mosaic"]);
    _u8glow(top, 10 * comp.width / 1080);
    // Levels: input white swept so the image "reveals itself" until the middle
    var lv = _u8fx(top, nL);
    _u8keys(_u8prop(lv, ["ADBE Pro Levels2-0005", "Input White"]), [t0, tm], [0.05, 1.0], 40, 80);
    // Extract: black point rises from the middle so it takes over by the end (values ours; panel unreadable)
    var ex = _u8fx(top, nE);
    _u8keys(_u8prop(ex, ["Black Point", 3]), [tm, t1], [0, 200], 40, 80);
    _u8set(ex, ["White Point", 4], 255);
    _u8set(ex, ["Black Softness", 5], 40);
    // Colorama: Ramp Gray + Cycle Repetitions up = stacked bands; Phase Shift drifts
    var co = _u8fx(top, nC);
    _u8set(co, ["Use Preset Palette"], _u8o(opts, "palette", 8));      // 8 = grey ramp, as in transitions/study_cell_reveal.jsx
    _u8set(co, ["Cycle Repetitions"], _u8o(opts, "reps", 4));
    var ph = _u8prop(co, ["Phase Shift"]); if (ph) ph.expression = "time*30";
    var mo = _u8fx(top, nM);
    _u8set(mo, [1], Math.round(comp.width / 24)); _u8set(mo, [2], Math.round(comp.height / 24)); _u8set(mo, [3], 1);   // sharp colours
    top.blendingMode = BlendingMode.CLASSIC_DIFFERENCE;
    return {top: top, base: base};
}

// ---- effect 2 -------------------------------------------------------------------------------------------
// clip shot on a white/bright background. opts.star = [cx, cy, rOuter] in comp px.
/**
 * B&W star poster (effect 2) for a clip shot on a white background: a dark-red tinted copy at the bottom, a
 * star shape above it, and the clip on top keyed on white (Linear Color Key) then Tint swapped (dark -> white)
 * + Threshold, so the subject reads as a B/W cutout over the star. Optional Colorama flicker on the cutout. The star
 * gets the clip's in and out points.
 * @param {CompItem} comp
 * @param {AVLayer} clip  Clip on a white or bright background (effects are added to it).
 * @param {Object} [opts]
 * @param {number} [opts.cx]                          Star centre x; default comp centre.
 * @param {number} [opts.cy]                          Star centre y; default 0.45 x comp height.
 * @param {number} [opts.r]                           Star outer radius; default 0.42 x comp width
 *                                                    (inner radius 0.58 x r).
 * @param {number} [opts.points=6]                    Star points.
 * @param {number[]} [opts.red=[0.45,0.02,0.03]]      Tint "Map White To" on the background copy.
 * @param {number[]} [opts.starColor=[0.86,0.05,0.05]] Star fill.
 * @param {number} [opts.level=128]                   Threshold level, 0-255.
 * @param {boolean} [opts.flicker=true]               Colorama phase flicker (8 fps random) at 0.85 blend.
 * @returns {{bg: AVLayer, star: ShapeLayer, cut: AVLayer}}
 */
function starPosterBW(comp, clip, opts) {
    var cx = _u8o(opts, "cx", comp.width / 2), cy = _u8o(opts, "cy", comp.height * 0.45), R = _u8o(opts, "r", comp.width * 0.42);
    var bg = clip.duplicate(); bg.name = "VID_STAR_BG"; bg.moveAfter(clip);
    var nT = _u8add(bg, ["ADBE Tint"]);
    _u8set(_u8fx(bg, nT), [1], [0, 0, 0]); _u8set(_u8fx(bg, nT), [2], _u8o(opts, "red", [0.45, 0.02, 0.03]));   // dark red
    // star shape layer between bg and cut-out
    var st = comp.layers.addShape(); st.name = "SHP_STAR"; st.label = U8_LBL.SHAPE; st.moveAfter(clip);
    _u8trim(st, clip.inPoint, clip.outPoint);
    var g = st.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var sr = g.property("ADBE Vectors Group").addProperty("ADBE Vector Shape - Star");
    sr.property("ADBE Vector Star Type").setValue(1);
    sr.property("ADBE Vector Star Points").setValue(_u8o(opts, "points", 6));
    sr.property("ADBE Vector Star Outer Radius").setValue(R);
    sr.property("ADBE Vector Star Inner Radius").setValue(R * 0.58);
    var fl = g.property("ADBE Vectors Group").addProperty("ADBE Vector Graphic - Fill");
    fl.property("ADBE Vector Fill Color").setValue(_u8o(opts, "starColor", [0.86, 0.05, 0.05]));
    st.property("ADBE Transform Group").property("ADBE Position").setValue([cx, cy]);
    // cut-out: Linear Color Key on white, then method 3 (fastest): Tint swapped + Threshold
    var nK = _u8add(clip, ["ADBE Linear Color Key2", "ADBE Linear Color Key"]);
    var nT2 = _u8add(clip, ["ADBE Tint"]);
    var nTh = _u8add(clip, ["ADBE Threshold", "ADBE Threshold2"]);
    var nCo = _u8o(opts, "flicker", true) ? _u8add(clip, ["APC Colorama"]) : null;
    var k = _u8fx(clip, nK);
    _u8set(k, ["Key Color", 3], [1, 1, 1]); _u8set(k, ["Matching Tolerance", 5], 0.26); _u8set(k, ["Matching Softness", 6], 0.10);
    var t = _u8fx(clip, nT2); _u8set(t, [1], [1, 1, 1]); _u8set(t, [2], [0, 0, 0]);   // swapped: dark -> white
    // the old Threshold takes 0-255; in the newer 32-bit one 1 = white, so 128 turned everything black there
    var th = _u8fx(clip, nTh), lvl = _u8o(opts, "level", 128);
    _u8set(th, [1], th && th.matchName === "ADBE Threshold2" ? lvl / 255 : lvl);
    if (nCo) {   // subtle colour flicker
        var c = _u8fx(clip, nCo), ph = _u8prop(c, ["Phase Shift"]);
        if (ph) ph.expression = "posterizeTime(8); random(0, 8)";
        _u8set(c, ["Blend With Original"], 0.85);
    }
    return {bg: bg, star: st, cut: clip};
}

// ---- effect 4 -------------------------------------------------------------------------------------------
// clipB sits above clipA and starts at t0. A colour key with rising tolerance eats B in, Echo smears it.
/**
 * Key-slide echo (effect 4): clipB (above clip A, starting at t0) gets a Linear Color Key whose tolerance
 * falls 1 -> 0 (fully keyed -> fully visible) over dur. A copy of it above, precomposed with its key and transform,
 * carries Echo and smears the reveal: echoes drop to 1 by the end, opacity 0 -> 100 in 4 f, gone after dur.
 * Echo needs the frames of its own layer, so it does nothing on an adjustment layer, and it doesn't see the
 * transform of the layer it sits on, hence the precomp. Animate clipB (a slide, for example) before calling this.
 * @param {CompItem} comp
 * @param {AVLayer} clipB  Incoming clip, not parented (the copy moves into a precomp).
 * @param {number} t0      Start, seconds.
 * @param {number} dur     Length, seconds.
 * @param {Object} [opts]
 * @param {number[]} [opts.keyColor=[0.5,0.45,0.4]]  Key colour (any colour from the shot works).
 * @param {number} [opts.echoes=8]                   Echo count at the start.
 * @param {number} [opts.operator=6]                 Echo Operator menu index (6 = Composite In Front,
 *                                                   unverified).
 * @returns {AVLayer} The Echo layer (FX_KEYECHO, source PC_KEYECHO_<clip name>), directly above clipB.
 */
function keySlideEcho(comp, clipB, t0, dur, opts) {
    var fd = comp.frameDuration;
    var nK = _u8add(clipB, ["ADBE Linear Color Key2", "ADBE Linear Color Key"]);
    var k = _u8fx(clipB, nK);
    _u8set(k, ["Key Color", 3], _u8o(opts, "keyColor", [0.5, 0.45, 0.4]));   // "sample a random colour"
    _u8keys(_u8prop(k, ["Matching Tolerance", 5]), [t0, t0 + dur], [1.0, 0.0], 40, 85);   // fully keyed -> fully visible
    var c = clipB.duplicate();
    c.moveBefore(clipB);
    var idx = c.index;
    comp.layers.precompose([idx], "PC_KEYECHO_" + clipB.name, true);
    var a = comp.layer(idx);
    a.name = "FX_KEYECHO"; a.label = U8_LBL.PRECOMP;
    _u8trim(a, t0, t0 + dur);
    var nE = _u8add(a, ["ADBE Echo"]);
    var e = _u8fx(a, nE);
    _u8set(e, [1], -2 * fd);                                                     // Echo Time (s)
    _u8keys(_u8prop(e, [2]), [t0, t0 + dur - fd], [_u8o(opts, "echoes", 8), 1], 40, 85);   // Number Of Echoes -> 1 at the end
    _u8set(e, [4], 0.7);                                                         // Decay
    _u8set(e, [5], _u8o(opts, "operator", 6));                                   // Echo Operator VERIFY: 1 Add 2 Max 3 Min 4 Screen 5 Composite Back 6 Composite Front 7 Blend
    _u8keys(a.property("ADBE Transform Group").property("ADBE Opacity"), [t0, t0 + 4 * fd], [0, 100], 33, 33);
    return a;
}

// ---- effect 5 -------------------------------------------------------------------------------------------
/**
 * Ball action glow (effect 5): a clean effect-free copy goes under the clip; the clip gets CC Vignette (amount
 * 100 -> 0 over 18 f, the reveal at the head of the chain), CC Ball Action, Colorama green ramp and a small glow.
 * @param {CompItem} comp
 * @param {AVLayer} clip  Clip (effects are added to it).
 * @param {number} t0     Reveal start, seconds.
 * @param {Object} [opts]
 * @param {number} [opts.grid=8]   CC Ball Action "Grid Spacing".
 * @param {number} [opts.ball=90]  CC Ball Action "Ball Size".
 * @param {number} [opts.reps=3]   Colorama Cycle Repetitions.
 * @param {number} [opts.palette=6] Colorama "Use Preset Palette" menu index (6 = green ramp).
 * @returns {{top: AVLayer, base: AVLayer}} The clip and the clean copy.
 */
function ballActionGlow(comp, clip, t0, opts) {
    var fd = comp.frameDuration;
    var base = clip.duplicate(); base.name = "VID_CLEAN_" + clip.name; _u8stripFx(base); base.moveAfter(clip);
    var nV = _u8add(clip, ["CS Vignette", "CC Vignette"]);      // CC Vignette (match name "CS Vignette"), head of the chain: reveal
    var nB = _u8add(clip, ["CC Ball Action"]);
    var nC = _u8add(clip, ["APC Colorama"]);
    _u8glow(clip, 10 * comp.width / 1080);
    var b = _u8fx(clip, nB);
    _u8set(b, ["Grid Spacing"], _u8o(opts, "grid", 8));
    _u8set(b, ["Ball Size"], _u8o(opts, "ball", 90));
    _u8set(b, ["Displace"], 89);                                  // shown on screen; Displace Property = Brightness
    _u8set(b, ["Scatter"], 0);
    var c = _u8fx(clip, nC);
    _u8set(c, ["Use Preset Palette"], _u8o(opts, "palette", 6));  // 6 = green ramp, as in transitions/study_cell_reveal.jsx
    _u8set(c, ["Cycle Repetitions"], _u8o(opts, "reps", 3));
    var v = _u8fx(clip, nV);
    _u8keys(_u8prop(v, ["Amount", 1]), [t0, t0 + 18 * fd], [100, 0], 33, 85);     // closed -> open over 18 f
    return {top: clip, base: base};
}
