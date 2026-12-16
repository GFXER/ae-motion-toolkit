// timeremap_warp.jsx : kouzfxs "twix/time remap + warp puddle" as ES3 helpers (no Twixtor).
// Guide: private study notes (not included)
//
// flowRemap: Time Remap with the Flow curve cubic-bezier(0, .85, .27, .94) = burst then long glide,
//            Pixel Motion frame blending, optional reverse tail (N source frames back so it never goes stiff).
// warpPuddle: ADJ_WARP_n with Sapphire S_WarpPuddle (Amplitude 0 -> 0.06 in ~4 f, long decay; Frequency 1.7,
//            Rel Height 0.75, Inner Softness 96, Outer Radius/Softness max) + Transform scale bump.
//            Falls back to stock Ripple if Sapphire is missing.
//
// Usage:
//   #include "timeremap_warp.jsx"
//   flowRemap(comp, clip, 4.0, 1.20, 2.10, 80, {revSrcFrames: 3, revFrames: 8});
//   warpPuddle(comp, 4.0, {amp: 0.06, attackF: 5, decayF: 100, scale: 104});
// Not yet run in AE.

if (typeof LBL === "undefined") { var LBL = {CONTROL:1,TEXT:2,ADJ:3,SHAPE:4,LIGHT:5,MATTE:7,VIDEO:8,STILL:9,PRECOMP:10,GUIDE:12,AUDIO:15}; }

/**
 * Option lookup: o[k] when it is defined, else the default.
 * @param {Object} [o]  Options object (may be null/undefined).
 * @param {string} k    Key.
 * @param {*} d         Default.
 * @returns {*}
 */
function _trwo(o, k, d) { return (o && o[k] !== undefined) ? o[k] : d; }

/**
 * Flow-style time remap: clears the Time Remap keys and maps srcA -> srcB over durFrames with the curve
 * cubic-bezier(0, .85, .27, .94) (burst out at 8.5x the average speed, long glide in at 0.082x), Pixel Motion
 * frame blending on. Optional reverse tail: revSrcFrames source frames back over revFrames comp frames so the
 * end never freezes. Extends the layer's out point to the end of the move when needed.
 * @param {CompItem} comp
 * @param {AVLayer} layer                 Clip to remap.
 * @param {number} tStart                 Comp time of the first key (s).
 * @param {number} srcA                   Source time at tStart (s).
 * @param {number} srcB                   Source time at the end of the move (s).
 * @param {number} [durFrames=60]         Move length in comp frames.
 * @param {Object} [opts]
 * @param {number} [opts.revSrcFrames=3]  Source frames to play back after the move; 0 = no reverse tail.
 * @param {number} [opts.revFrames=8]     Comp frames the reverse tail takes.
 * @returns {Property} The Time Remap property.
 */
function flowRemap(comp, layer, tStart, srcA, srcB, durFrames, opts) {
    var fd = comp.frameDuration;
    var dur = (durFrames || 60) * fd, t1 = tStart + dur;
    var srcFd = (layer.source && layer.source.frameDuration) ? layer.source.frameDuration : fd;
    layer.timeRemapEnabled = true;
    var tr = layer.property("ADBE Time Remapping");
    for (var k = tr.numKeys; k >= 1; k--) tr.removeKey(k);
    tr.setValueAtTime(tStart, srcA);
    tr.setValueAtTime(t1, srcB);
    var rate = (srcB - srcA) / dur;                    // source s per comp s (average)
    // bezier (0,.85) -> out influence ~10 %, speed 8.5x avg ; (.27,.94) -> in influence 73 %, speed 0.082x avg
    tr.setTemporalEaseAtKey(1, [new KeyframeEase(0, 33)], [new KeyframeEase(rate * 8.5, 10)]);
    tr.setTemporalEaseAtKey(2, [new KeyframeEase(rate * 0.082, 73)], [new KeyframeEase(0, 50)]);
    var tEnd = t1;
    var rs = _trwo(opts, "revSrcFrames", 3);
    if (rs > 0) {
        tEnd = t1 + _trwo(opts, "revFrames", 8) * fd;
        tr.setValueAtTime(tEnd, srcB - rs * srcFd);
        tr.setTemporalEaseAtKey(2, [new KeyframeEase(rate * 0.082, 73)], [new KeyframeEase(0, 50)]);
        tr.setTemporalEaseAtKey(3, [new KeyframeEase(0, 60)], [new KeyframeEase(0, 33)]);
    }
    if (layer.outPoint < tEnd) layer.outPoint = tEnd;
    try { layer.frameBlendingType = FrameBlendingType.PIXEL_MOTION; comp.frameBlending = true; }
    catch (e) { $.writeln("flowRemap blend: " + String(e.message) + " L" + e.line); }
    return tr;
}

/**
 * Finds a parameter by name and sets it unless v is null; missing parameters and failed sets are logged.
 * @param {PropertyGroup} fx  The effect.
 * @param {string} name       Parameter display name.
 * @param {*} v               Value, or null to only fetch the parameter.
 * @returns {Property|null} The parameter, or null when missing.
 */
function _trwSet(fx, name, v) {
    var p = null;
    try { p = fx.property(name); } catch (e) { p = null; }
    if (!p) { $.writeln("warpPuddle: no param " + name); return null; }
    try { if (v !== null) p.setValue(v); } catch (e2) { $.writeln("warpPuddle set " + name + ": " + String(e2.message) + " L" + e2.line); }
    return p;
}

/**
 * Three-key envelope v0 -> vp -> v0 at t0, tp, t2: fast attack (33 % / 60 %), sharp-ish peak (20 % in), long
 * settle (85 % in), with one ease per dimension.
 * @param {Property} p    Property to key (1D or multi-dimensional, not spatial).
 * @param {number} t0     Start (s).
 * @param {number} tp     Peak (s).
 * @param {number} t2     End (s).
 * @param {*} v0          Rest value.
 * @param {*} vp          Peak value.
 * @returns {void}
 */
function _trwEnv(p, t0, tp, t2, v0, vp) {
    p.setValueAtTime(t0, v0); p.setValueAtTime(tp, vp); p.setValueAtTime(t2, v0);
    var n = (p.value instanceof Array) ? p.value.length : 1;
    var eA = [], eB = [], eC = [], eD = [];
    for (var q = 0; q < n; q++) { eA.push(new KeyframeEase(0, 33)); eB.push(new KeyframeEase(0, 60)); eC.push(new KeyframeEase(0, 20)); eD.push(new KeyframeEase(0, 85)); }
    p.setTemporalEaseAtKey(1, eA, eB);    // fast attack
    p.setTemporalEaseAtKey(2, eC, eB);    // sharp-ish peak
    p.setTemporalEaseAtKey(3, eD, eA);    // long settle
}

/**
 * Warp puddle hit: adjustment layer ADJ_WARP_n from attackF frames before tHit to decayF frames after it, with
 * S_WarpPuddle (Amplitude envelope 0 -> amp -> 0, frequency, soft wide radii) or, without Sapphire, stock Ripple
 * (radius 100 %, wave width 140, wave height envelope 0 -> rippleH -> 0), plus a Transform scale bump
 * 100 -> scale -> 100 on the same envelope.
 * @param {CompItem} comp
 * @param {number} tHit                  Peak time (s).
 * @param {Object} [opts]
 * @param {number} [opts.attackF=5]      Frames from start to peak.
 * @param {number} [opts.decayF=100]     Frames from peak to rest.
 * @param {number} [opts.amp=0.06]       S_WarpPuddle peak Amplitude.
 * @param {number} [opts.freq=1.7]       S_WarpPuddle Frequency.
 * @param {number} [opts.phase=0]        S_WarpPuddle Phase Start.
 * @param {number} [opts.rippleH=60]     Ripple peak Wave Height (fallback only).
 * @param {number} [opts.scale=104]      Peak Transform scale in %.
 * @returns {AVLayer} The adjustment layer.
 */
function warpPuddle(comp, tHit, opts) {
    var fd = comp.frameDuration;
    var n = 1;
    for (var q = 1; q <= comp.numLayers; q++) { if (comp.layer(q).name.indexOf("ADJ_WARP_") === 0) n++; }
    var aF = _trwo(opts, "attackF", 5), dF = _trwo(opts, "decayF", 100);
    var t0 = tHit - aF * fd, t2 = tHit + dF * fd;
    var adj = comp.layers.addSolid([1, 1, 1], "ADJ_WARP_" + n, comp.width, comp.height, comp.pixelAspect, comp.duration);
    adj.adjustmentLayer = true; adj.label = LBL.ADJ; adj.inPoint = t0; adj.outPoint = t2 + fd;

    var fxs = adj.property("ADBE Effect Parade");
    var saph = true;
    try { fxs.addProperty("S_WarpPuddle"); }
    catch (e) { saph = false; $.writeln("warpPuddle: no Sapphire, Ripple fallback: " + String(e.message) + " L" + e.line); fxs.addProperty("ADBE Ripple"); }
    fxs.addProperty("ADBE Geometry2");                 // all effects added; now fetch
    var w = fxs.property(1), tf = fxs.property(2);

    if (saph) {
        _trwSet(w, "Frequency", _trwo(opts, "freq", 1.7));
        _trwSet(w, "Rel Height", 0.75);
        _trwSet(w, "Inner Radius", 0);
        _trwSet(w, "Inner Softness", 96);
        _trwSet(w, "Outer Radius", 32767);
        _trwSet(w, "Outer Softness", 32767);
        _trwSet(w, "Phase Start", _trwo(opts, "phase", 0));
        var amp = _trwSet(w, "Amplitude", null);
        if (amp) _trwEnv(amp, t0, tHit, t2, 0, _trwo(opts, "amp", 0.06));
    } else {
        w.property(1).setValue(100);                   // Radius %
        w.property(5).setValue(140);                   // Wave Width
        _trwEnv(w.property(6), t0, tHit, t2, 0, _trwo(opts, "rippleH", 60)); // Wave Height
    }
    var sc = tf.property("ADBE Geometry2-0003");
    _trwEnv(sc, t0, tHit, t2, 100, _trwo(opts, "scale", 104));
    return adj;
}
