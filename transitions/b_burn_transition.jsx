// b_burn_transition.jsx : "burn transition" (ref Video-22812, Premiere tutorial rebuilt for AE).
// Guide: private study notes (not included) (22812)
//
// Ref recipe: fire/burn overlay clip (black bg) on top of the cut, start ~0.25 s before it.
//   1) B gets the overlay as a LUMA track matte -> B is revealed where the fire is bright (fire "eats" A).
//   2) a 2nd copy of the overlay sits on top in Screen (or Color Dodge) so the flame edge glows.
//   Burn lasts ~1.1 s (ref 0.75 -> 1.875 s @30), fire tinted purple/orange to match the grade.
// Two modes:
//   overlay  : pass a fire/burn FootageItem (Envato packs in <asset-library>) -> exact ref method
//   procedural (no overlay): Fractal Noise matte with its Brightness swept up = spreading burn, plus a hot edge: a
//            tinted copy that runs a few frames ahead, under B, so only the rim shows (Tint + Glow, Add). Sapphire
//            S_FilmBurnTransition is a 1-effect alt.
// Both modes end with the matte fully white, and it stays white to the end of the comp, so B never loses it.
//
// Usage:
//   #include "b_burn_transition.jsx"
//   burnTransition(comp, layerA, layerB, tCut, {overlay: fireItem, lead: 0.25, dur: 1.1, tint: [0.75,0.2,1]});
//   burnTransition(comp, layerA, layerB, tCut, {dur: 1.0});            // procedural
// Handles: A must reach the end of the burn (tCut - lead + dur), B must start lead seconds before the cut.
// Fast start, long settle on the sweep. Not yet run in AE. Demo: examples/b_burn_transition_demo.jsx

if (typeof LBL === "undefined") { var LBL = {CONTROL:1,TEXT:2,ADJ:3,SHAPE:4,LIGHT:5,MATTE:7,VIDEO:8,STILL:9,PRECOMP:10,GUIDE:12,AUDIO:15}; }

/**
 * Option lookup: o[k] when it is defined, else the default.
 * @param {Object} [o]  Options object (may be null/undefined).
 * @param {string} k    Key.
 * @param {*} d         Default.
 * @returns {*}
 */
function _bto(o, k, d) { return (o && o[k] !== undefined) ? o[k] : d; }
/**
 * Sets an effect parameter by name; a missing parameter or a failed set is logged, not thrown.
 * @param {PropertyGroup} fx  The effect.
 * @param {string} name       Parameter display name.
 * @param {*} v               Value.
 * @returns {void}
 */
function _btSet(fx, name, v) { try { var p = fx.property(name); if (p) p.setValue(v); else $.writeln("burn: no param " + name); } catch (e) { $.writeln("burn " + name + ": " + String(e.message) + " L" + e.line); } }
/**
 * Gives layer a Luma or Alpha track matte: setTrackMatte (AE 23+), else moves the matte right above it and sets
 * the legacy trackMatteType. The matte layer is switched off so it can't show itself.
 * @param {AVLayer} layer   Layer to be matted.
 * @param {AVLayer} matte   Matte layer.
 * @param {boolean} luma    true = Luma, false = Alpha.
 * @returns {void}
 */
function _btMatte(layer, matte, luma) {
    var type = luma ? TrackMatteType.LUMA : TrackMatteType.ALPHA;
    try { layer.setTrackMatte(matte, type); matte.enabled = false; return; } catch (e) {}
    matte.moveBefore(layer); layer.trackMatteType = type; matte.enabled = false;                       // pre-2023
}
/**
 * Gives every key of a 1D property the same ease (speed 0): outInf on the outgoing side, inInf on the incoming
 * side.
 * @param {Property} p        Keyed 1D property.
 * @param {number} outInf     Outgoing influence in %.
 * @param {number} inInf      Incoming influence in %.
 * @returns {void}
 */
function _btEase(p, outInf, inInf) { for (var k = 1; k <= p.numKeys; k++) p.setTemporalEaseAtKey(k, [new KeyframeEase(0, inInf)], [new KeyframeEase(0, outInf)]); }
/**
 * Adds a glow as the last effect: stock Glow, else a restrained S_Glow, else nothing (logged). Stock Glow is
 * missing in some AE 26 installs.
 * @param {PropertyGroup} fxp  Effect parade of the layer.
 * @param {number} radius      Glow radius in px (stock Glow only).
 * @returns {void}
 */
function _btGlow(fxp, radius) {
    var stock = true;
    try { fxp.addProperty("ADBE Glo2"); } catch (e) {
        stock = false;
        try { fxp.addProperty("S_Glow"); } catch (e2) { $.writeln("burn: no glow effect, the edge stays a plain tint"); return; }
    }
    var g = fxp.property(fxp.numProperties);
    var want = stock ? { "Glow Threshold": 30, "Glow Radius": radius, "Glow Intensity": 1.6 }
                     : { "Brightness": 0.6, "Threshold": 0.6, "Glow Width": 40, "Expand Borders": 1 };
    for (var j = 1; j <= g.numProperties; j++) {
        var p = g.property(j);
        try { if (want[p.name] !== undefined) p.setValue(want[p.name]); } catch (e3) {}
    }
}
/**
 * Scales a layer so its source covers the whole comp.
 * @param {AVLayer} l
 * @param {AVItem} item    The layer's source.
 * @param {CompItem} comp  Comp the layer is in.
 * @returns {void}
 */
function _btCover(l, item, comp) {
    var k = 100 * Math.max(comp.width / item.width, comp.height / item.height);
    l.property("ADBE Transform Group").property("ADBE Scale").setValue([k, k]);
}
/**
 * Noise solid from t0 to the end of the comp whose bright blobs spread: Fractal Noise with Brightness keyed
 * -120 -> 120 between k0 and k1 (quick bite, long settle), then static Levels for a crisper edge. The sweep is on
 * Brightness because Levels parameters can't be keyed from a script. Two calls give the same noise pattern, so a
 * second solid with earlier keys runs ahead of the first one.
 * @param {CompItem} comp
 * @param {string} name  Layer name.
 * @param {number} t0    Layer start (s).
 * @param {number} k0    Time of the first Brightness key (s).
 * @param {number} k1    Time of the last Brightness key (s).
 * @returns {AVLayer}    Effects: 1 Fractal Noise, 2 Levels.
 */
function _btNoise(comp, name, t0, k0, k1) {
    var s = comp.layers.addSolid([0, 0, 0], name, comp.width, comp.height, comp.pixelAspect, comp.duration - t0);
    s.startTime = t0;
    var fxp = s.property("ADBE Effect Parade");
    fxp.addProperty("ADBE Fractal Noise"); fxp.addProperty("ADBE Easy Levels2");
    var fn = fxp.property(1), lv = fxp.property(2);
    _btSet(fn, "Contrast", 300); _btSet(fn, "Complexity", 5);
    _btSet(fn, "Scale", 260 * Math.min(comp.width, comp.height) / 1080);
    try { fn.property("Evolution").expression = "time*240"; } catch (e) { $.writeln("burn Evolution: " + String(e.message)); }
    var br = fn.property("Brightness");
    br.setValueAtTime(k0, -120); br.setValueAtTime(k1, 120);
    _btEase(br, 33, 85);
    _btSet(lv, "Input Black", 0.35); _btSet(lv, "Input White", 0.65);
    return s;
}

/**
 * Burn transition from A to B: B moves above A and is revealed through a Luma matte that spreads like fire, with
 * a glowing edge. Starts lead seconds before the cut and lasts dur, both snapped to whole frames.
 * Overlay mode (opts.overlay): the fire clip is the matte (MATTE_BURN, a precomp PC_BURN_MATTE with the clip and a
 * white solid that fades in over the last 40 %, so B is complete when the fire has died down) and a tinted Screen
 * copy above it is the edge (FX_BURN_EDGE, fades out over the last quarter). The clip is scaled to cover the comp.
 * Procedural mode (no overlay): _btNoise() is the matte, with a Tint that holds it black at the start and brings
 * every leftover pocket to white by the end. The edge is a second one about a tenth of the burn ahead, tinted,
 * with a glow (stock, else S_Glow, else none), in Add directly under B, opacity 0 -> 100 -> 0.
 * A's out point is pushed to the end of the burn and B's in point pulled back to its start; a shot without the
 * media for that is logged.
 * @param {CompItem} comp
 * @param {AVLayer} A                    Outgoing shot (needs a handle to tCut - lead + dur).
 * @param {AVLayer} B                    Incoming shot (needs a handle back to tCut - lead).
 * @param {number} tCut                  Cut time (s).
 * @param {Object} [opts]
 * @param {AVItem} [opts.overlay]        Fire / burn clip (or comp) on black; omitted = procedural.
 * @param {number} [opts.lead=0.25]      Seconds the burn starts before tCut.
 * @param {number} [opts.dur=1.1]        Burn length in seconds.
 * @param {number[]} [opts.tint=[0.75,0.2,1]]  Edge colour (Tint "Map White To"), 0-1.
 * @returns {{matte: AVLayer, glow: AVLayer}} The matte layer and the edge layer.
 */
function burnTransition(comp, A, B, tCut, opts) {
    var fd = comp.frameDuration;
    var n = Math.max(4, Math.round(_bto(opts, "dur", 1.1) / fd));
    var t0 = Math.max(0, Math.round((tCut - _bto(opts, "lead", 0.25)) / fd)) * fd, t1 = t0 + n * fd;
    var tint = _bto(opts, "tint", [0.75, 0.2, 1]);
    if (B.index > A.index) B.moveBefore(A);          // B above A, revealed through the matte
    // handles: A keeps playing under the burn, B starts with it
    if (A.outPoint < t1) A.outPoint = t1;
    if (A.outPoint < t1 - fd / 2) $.writeln("burn: shot A ends at " + A.outPoint + " s, it needs media to " + t1 + " s");
    if (B.inPoint > t0) {
        var bOut = B.outPoint;
        B.inPoint = t0;
        if (B.outPoint !== bOut) B.outPoint = bOut;  // AE 26.5: setting inPoint can drag outPoint along
        if (B.inPoint > t0 + fd / 2) $.writeln("burn: shot B starts at " + B.inPoint + " s, it needs media from " + t0 + " s");
    }
    var ov = _bto(opts, "overlay", null), matte, glow, op;

    if (ov) {
        // fire clip + a white solid that takes over: the clip goes dark or ends, the matte must not
        var pc = app.project.items.addComp("PC_BURN_MATTE", comp.width, comp.height, comp.pixelAspect, comp.duration - t0, comp.frameRate);
        _btCover(pc.layers.add(ov), ov, pc);
        var clear = pc.layers.addSolid([1, 1, 1], "SHP_BURN_CLEAR", comp.width, comp.height, comp.pixelAspect, pc.duration);
        clear.label = LBL.SHAPE;
        op = clear.property("ADBE Transform Group").property("ADBE Opacity");
        op.setValueAtTime(Math.round(n * 0.6) * fd, 0); op.setValueAtTime(n * fd, 100);
        matte = comp.layers.add(pc); matte.startTime = t0; matte.name = "MATTE_BURN"; matte.label = LBL.MATTE;
        matte.moveBefore(B);
        _btMatte(B, matte, true);
        glow = comp.layers.add(ov); glow.startTime = t0; glow.name = "FX_BURN_EDGE"; glow.label = LBL.LIGHT;
        glow.moveBefore(matte);                      // not between matte and B: before AE 23 they must be neighbours
        glow.blendingMode = BlendingMode.SCREEN;
        _btCover(glow, ov, comp);
        var tn = glow.property("ADBE Effect Parade").addProperty("ADBE Tint");
        _btSet(tn, "Map White To", tint); _btSet(tn, "Amount to Tint", 45);
        glow.outPoint = Math.min(glow.outPoint, t1);
        op = glow.property("ADBE Transform Group").property("ADBE Opacity");
        op.setValueAtTime(t0 + Math.round(n * 0.75) * fd, 100); op.setValueAtTime(t1, 0);
        return {matte: matte, glow: glow};
    }

    // procedural: spreading noise, forced to black at the start and to white at the end whatever the noise does
    matte = _btNoise(comp, "MATTE_BURN", t0, t0, t1);
    matte.label = LBL.MATTE; matte.moveBefore(B);
    var mp = matte.property("ADBE Effect Parade");
    mp.addProperty("ADBE Tint");
    var lo = mp.property(3).property("Map Black To"), hi = mp.property(3).property("Map White To");
    hi.setValueAtTime(t0, [0, 0, 0, 1]); hi.setValueAtTime(t0 + Math.max(1, Math.round(n * 0.15)) * fd, [1, 1, 1, 1]);
    lo.setValueAtTime(t0 + Math.round(n * 0.6) * fd, [0, 0, 0, 1]); lo.setValueAtTime(t1, [1, 1, 1, 1]);
    _btMatte(B, matte, true);

    // hot edge: the same noise a few frames ahead, directly under B, so B covers all of it but the rim
    var rim = Math.max(2, Math.round(n * 0.1)) * fd;
    glow = _btNoise(comp, "FX_BURN_EDGE", t0, t0 - rim, t1 - rim);
    glow.label = LBL.LIGHT; glow.moveAfter(B); glow.blendingMode = BlendingMode.ADD;
    glow.outPoint = t1;
    var gp = glow.property("ADBE Effect Parade");
    gp.addProperty("ADBE Tint");
    _btSet(gp.property(3), "Map Black To", [0, 0, 0]); _btSet(gp.property(3), "Map White To", tint);
    _btGlow(gp, 60 * Math.min(comp.width, comp.height) / 1080);
    op = glow.property("ADBE Transform Group").property("ADBE Opacity");
    op.setValueAtTime(t0, 0); op.setValueAtTime(t0 + Math.round(n * 0.25) * fd, 100); op.setValueAtTime(t1, 0);
    return {matte: matte, glow: glow};
}
