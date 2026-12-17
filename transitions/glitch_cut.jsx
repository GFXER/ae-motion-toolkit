// glitch_cut.jsx : glitch hit on a hard cut (RGB split + horizontal slice tear), stock AE only. Not yet run in AE.
//
// How it works
//   A hard cut at tCut. Around it, one master value "TR Amount" goes 0 -> 100 on the cut -> 0 on the 1:2 rule
//   (n frames gathering before the cut, 2n settling after it). Everything else reads that value, so the glitch
//   builds into the cut, hits hardest on it and dies away, with no pops at either end.
//   RGB split   each shot gets three trimmed copies for its side of the cut: a green-only copy (Normal) with a
//               red-only and a blue-only copy on top (Add), pushed left and right by Offset. Added together they
//               give back the original picture where the channels line up, and colour fringes where they don't.
//               Your original layers are not changed (only trimmed to the cut).
//   Slices      an adjustment layer above both shots carries a square-wave Wave Warp that shoves horizontal bands
//               left and right. Band size, shove and phase jump to new random values every `step` frames, and the
//               shove follows Amount squared, so the tearing only shows near the peak.
//   Kick        an optional small exposure spike on the same curve.
//
// Timing (frames at 60 fps, scaled to the comp rate; minimum 1 f out / 2 f in, step minimum 1 f)
//   n = 15 by default (15 -> 30 at 60 fps, the house minimum for a transition). For a short hit on a fast beat pass
//   n: 6; the curve keeps its 1:2 shape.
//
// Handles
//   A must have media from tCut - n to tCut and B from tCut to tCut + 2n. A is trimmed to end on the cut and B to
//   start on it; if either cannot reach, the function throws instead of leaving black frames.
//
// Usage
//   #include "glitch_cut.jsx"
//   glitchCut(comp, layerA, layerB, tCut);                          // 15 -> 30 f @60, split 24 px, slices 60 px
//   glitchCut(comp, layerA, layerB, tCut, {n: 6, step: 2});         // short, twitchy hit
//   glitchCut(comp, layerA, layerB, tCut, {split: 0});              // slices only, no copies made
//   glitchCut(comp, layerA, layerB, tCut, {slices: 0, split: 40});  // clean RGB split, no tearing
//
// Options (all optional; pixel values are at 1080 wide and scale with the comp width)
//   n          frames out before the cut, at 60 fps (default 15; settle = 2n). Scaled unless scaleFps === false.
//   split      RGB split in px at the peak, each side (default 24; 0 = no RGB copies)
//   slices     slice shove in px at the peak (default 60; 0 = no Wave Warp)
//   band       [min, max] band height range in px (default [40, 220])
//   step       frames between random jumps, at 60 fps (default 4)
//   exposure   exposure kick in stops at the peak (default 0.4; 0 = off)
//   seed       added to every random seed, so two cuts in one comp don't glitch the same way (default 0)
//   name       name of the adjustment layer (default "ADJ_TR_glitch_<cut frame>"); the RGB copies point at it
//   label      label colour index of the adjustment layer (default 3 = Aqua)
// Returns {A, B, fx, copies, tIn, tCut, tOut, nOut, nIn, stepF}. copies = the RGB layers, top to bottom per shot.

/**
 * Option lookup: o[k] when it is set (not undefined or null), else the default.
 * @param {Object} [o]  Options object (may be null/undefined).
 * @param {string} k    Key.
 * @param {*} d         Default.
 * @returns {*}
 */
function _gcOpt(o, k, d) { return (o && o[k] !== undefined && o[k] !== null) ? o[k] : d; }

// AE 26.5: setting inPoint can drag outPoint along; set in, then restore out
/**
 * Sets inPoint, then restores outPoint if AE dragged it along (AE 26.5).
 * @param {AVLayer} L
 * @param {number} t  Comp seconds.
 * @returns {void}
 */
function _gcSetIn(L, t) {
    var o = L.outPoint;
    L.inPoint = t;
    if (Math.abs(L.outPoint - o) > 0.0001 && o > t) L.outPoint = o;
}

/**
 * Speed-0 ease on the key nearest to t (one ease per side: 1D properties only).
 * @param {Property} p
 * @param {number} t       Comp seconds.
 * @param {number} inInf   In influence %.
 * @param {number} outInf  Out influence %.
 * @returns {void}
 */
function _gcEase(p, t, inInf, outInf) {
    var k = p.nearestKeyIndex(t);
    p.setTemporalEaseAtKey(k, [new KeyframeEase(0, inInf)], [new KeyframeEase(0, outInf)]);
}

// 0 -> v on the cut -> 0: slow gather, short rounded top, long settle (90 % tail)
/**
 * 0 at tIn -> v on the cut -> 0 at tOut: 70 % out of the start (slow gather), 20 % both sides of the top
 * (short rounded peak), 90 % into the end (long settle).
 * @param {Property} p    1D property.
 * @param {number} tIn    Comp seconds.
 * @param {number} tCut   Comp seconds.
 * @param {number} tOut   Comp seconds.
 * @param {number} v      Peak value.
 * @returns {void}
 */
function _gcSpike(p, tIn, tCut, tOut, v) {
    p.setValueAtTime(tIn, 0);
    p.setValueAtTime(tCut, v);
    p.setValueAtTime(tOut, 0);
    _gcEase(p, tIn, 33, 70);
    _gcEase(p, tCut, 20, 20);
    _gcEase(p, tOut, 90, 33);
}

/**
 * Adds an effect by match name, renames it and returns it (fetched after the add); throws a readable error if
 * AE refuses the effect.
 * @param {AVLayer} L
 * @param {string} mn    Effect match name.
 * @param {string} name  New effect name (expressions refer to it).
 * @returns {PropertyGroup}
 */
function _gcAdd(L, mn, name) {
    var P = L.property("ADBE Effect Parade");
    try { P.addProperty(mn); } catch (e) { throw new Error("glitchCut: could not add " + mn + " to " + L.name); }
    var fx = P.property(P.numProperties);
    fx.name = name;
    return fx;
}

/**
 * Number rounded to 4 decimals as a string, for writing into expressions.
 * @param {number} x
 * @returns {string}
 */
function _gcR(x) { return String(Math.round(x * 10000) / 10000); }
/**
 * Double-quoted, escaped JS string literal for an expression.
 * @param {string} s
 * @returns {string}
 */
function _gcQ(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'; }

// seeded random line for an expression: a new value every `stepF` frames (counted in whole frames, so the jumps
// stay on the frame grid at any rate; a rounded step in seconds drifts by a frame every few steps)
/**
 * Expression line that seeds random() with a new value every stepF frames (counted in whole frames, so the jumps
 * stay on the frame grid at any rate), offset by k.
 * @param {number} stepF  Frames between jumps.
 * @param {number} k      Seed offset (separates the random streams).
 * @returns {string}
 */
function _gcSeed(stepF, k) { return "seedRandom(Math.floor(time/thisComp.frameDuration/" + stepF + "+0.001)+" + k + ",true);"; }

// Shift Channels menu: 1 Alpha, 2 Red, 3 Green, 4 Blue, ... 11 Off
var _GC_KEEP = { R: [2, 11, 11], G: [11, 3, 11], B: [11, 11, 4] };

// three channel copies of L for [t0, t1], stacked R, B, G directly above L; returns [R, B, G]. step is in frames.
/**
 * RGB split copies of a shot for [t0, t1]: three duplicates with Shift Channels keeping only R, G or B; the
 * G copy is Normal, R and B are Add with an Offset expression that pushes them right / left by
 * px * TR Amount * random(0.6, 1) (corrected for the layer's scale). Stacked R, B, G directly above L;
 * L itself is not changed.
 * @param {AVLayer} L          Shot (already trimmed to its side of the cut).
 * @param {number} t0          Copy start, comp seconds.
 * @param {number} t1          Copy end, comp seconds.
 * @param {string} ctrlName    Name of the adjustment layer that holds "TR Amount".
 * @param {number} px          Split at the peak, comp px.
 * @param {number} step        Frames between random jumps.
 * @param {number} seed        Seed offset.
 * @returns {AVLayer[]} [R, B, G] copies, top to bottom.
 */
function _gcSplit(L, t0, t1, ctrlName, px, step, seed) {
    var make = function (ch) {
        var d = L.duplicate();
        d.name = L.name + " TR_" + ch;
        _gcSetIn(d, t0);
        d.outPoint = t1;
        var sc = _gcAdd(d, "ADBE Shift Channels", "TR Keep " + ch);
        for (var i = 0; i < 3; i++) sc.property(i + 2).setValue(_GC_KEEP[ch][i]);
        if (ch !== "G") {
            var of = _gcAdd(d, "ADBE Offset", "TR Split " + ch);
            of.property(1).expression =
                "var a=thisComp.layer(" + _gcQ(ctrlName) + ").effect(\"TR Amount\")(1)/100;" +
                "var s=Math.max(Math.abs(transform.scale[0])/100,0.001);" +
                _gcSeed(step, seed + (ch === "R" ? 51 : 67)) +
                "value+[" + (ch === "R" ? "" : "-") + _gcR(px) + "*a*random(0.6,1)/s,0]";
            d.blendingMode = BlendingMode.ADD;
        }
        return d;
    };
    var g = make("G");
    var r = make("R"); r.moveBefore(g);
    var b = make("B"); b.moveBefore(g);
    return [r, b, g];
}

/**
 * Glitch hit on a hard cut. A "TR Amount" slider on a new adjustment layer goes 0 -> 100 on the cut -> 0 on the
 * 1:2 rule (nOut frames before, 2 * nOut after); a square Wave Warp (slice tear, shove follows Amount squared,
 * random jumps every step frames), an optional exposure kick and per-shot RGB split copies all read it. A is
 * trimmed to end on the cut and B to start on it; throws if either has no media for its side, if the window does
 * not fit in the comp, or if A and B are the same layer. tCut is snapped to a frame.
 * @param {CompItem} comp
 * @param {AVLayer} layerA                 Outgoing shot (needs media from tCut - n to tCut).
 * @param {AVLayer} layerB                 Incoming shot (needs media from tCut to tCut + 2n).
 * @param {number} tCut                    Cut time in comp seconds.
 * @param {Object} [opts]                  Pixel values are at 1080 wide and scale with the comp width.
 * @param {number} [opts.n=15]             Frames before the cut at 60 fps (settle = 2n), min 1 out / 2 in.
 * @param {number} [opts.split=24]         RGB split px each side at the peak (0 = no copies).
 * @param {number} [opts.slices=60]        Slice shove px at the peak (0 = no Wave Warp).
 * @param {number[]} [opts.band]           [min, max] band height px; default [40, 220].
 * @param {number} [opts.step=4]           Frames between random jumps at 60 fps, min 1.
 * @param {number} [opts.exposure=0.4]     Exposure kick in stops at the peak (0 = off).
 * @param {number} [opts.seed=0]           Added to every random seed.
 * @param {string} [opts.name]             Adjustment layer name; default "ADJ_TR_glitch_<cut frame>".
 * @param {number} [opts.label=3]          Label colour index of the adjustment layer.
 * @param {boolean} [opts.scaleFps=true]   false = n and step are in comp frames.
 * @returns {{A: AVLayer, B: AVLayer, fx: AVLayer, copies: AVLayer[], tIn: number, tCut: number, tOut: number,
 *          nOut: number, nIn: number, stepF: number}} copies = the RGB layers, top to bottom per shot.
 */
function glitchCut(comp, layerA, layerB, tCut, opts) {
    if (!comp || !layerA || !layerB) throw new Error("glitchCut: needs a comp, shot A and shot B");
    if (layerA === layerB) throw new Error("glitchCut: A and B are the same layer");
    var fd = comp.frameDuration, scale = _gcOpt(opts, "scaleFps", true) !== false, sk = comp.width / 1080;
    var n60 = _gcOpt(opts, "n", 15), s60 = _gcOpt(opts, "step", 4);
    var nOut = Math.max(1, Math.round(scale ? n60 / fd / 60 : n60)), nIn = Math.max(2, 2 * nOut);
    var stepF = Math.max(1, Math.round(scale ? s60 / fd / 60 : s60)), step = stepF;   // in frames
    var c = Math.round(tCut / fd) * fd, tIn = c - nOut * fd, tOut = c + nIn * fd;
    if (tIn < -fd / 2 || tOut > comp.duration + fd / 2)
        throw new Error("glitchCut: " + nOut + " + " + nIn + " f around " + c + " s do not fit in the comp");
    var A = layerA, B = layerB;

    // handles, then the hard cut
    if (A.inPoint > tIn + fd / 2) throw new Error("glitchCut: shot A starts at " + A.inPoint + " s, after the glitch starts (" + tIn + " s)");
    if (A.outPoint < c - fd / 2) throw new Error("glitchCut: shot A ends at " + A.outPoint + " s, before the cut (" + c + " s)");
    if (B.inPoint > c + fd / 2) _gcSetIn(B, c);
    if (B.inPoint > c + fd / 2) throw new Error("glitchCut: shot B has no media before " + B.inPoint + " s (needs to start on the cut, " + c + " s)");
    if (B.outPoint < tOut - fd / 2) throw new Error("glitchCut: shot B ends at " + B.outPoint + " s, before the glitch is over (" + tOut + " s)");
    A.outPoint = c;
    if (B.inPoint < c - fd / 2) _gcSetIn(B, c);

    var seed = _gcOpt(opts, "seed", 0);
    var name = _gcOpt(opts, "name", "ADJ_TR_glitch_" + Math.round(c / fd));
    var top = (A.index < B.index) ? A : B;
    var G = comp.layers.addSolid([1, 1, 1], name, comp.width, comp.height, comp.pixelAspect, comp.duration);
    G.adjustmentLayer = true;
    G.label = _gcOpt(opts, "label", 3);
    _gcSetIn(G, tIn);
    G.outPoint = tOut;
    G.moveBefore(top);

    var amt = _gcAdd(G, "ADBE Slider Control", "TR Amount");
    _gcSpike(amt.property(1), tIn, c, tOut, 100);

    var slices = _gcOpt(opts, "slices", 60) * sk;
    if (slices > 0) {
        var band = _gcOpt(opts, "band", [40, 220]);
        var ww = _gcAdd(G, "ADBE Wave Warp", "TR Slices");
        ww.property(1).setValue(2);       // Wave Type: Square
        ww.property(4).setValue(0);       // Direction 0 = waves travel up, so the bands shove sideways
        ww.property(5).setValue(0);       // Wave Speed: still; the jumps come from the expressions
        ww.property(6).setValue(1);       // Pinning: None
        ww.property(2).expression = "var a=effect(\"TR Amount\")(1)/100;" + _gcSeed(step, seed + 11) +
            "a*a*" + _gcR(slices) + "*random(0.4,1)";
        ww.property(3).expression = _gcSeed(step, seed + 23) +
            "random(" + _gcR(band[0] * sk) + "," + _gcR(band[1] * sk) + ")";
        ww.property(7).expression = _gcSeed(step, seed + 37) + "random(0,360)";
    }

    var exv = _gcOpt(opts, "exposure", 0.4);
    if (exv !== 0) {
        var ex = _gcAdd(G, "ADBE Exposure2", "TR Exposure Kick");
        _gcSpike(ex.property("ADBE Exposure2-0003"), tIn, c, tOut, exv);
    }

    var copies = [], split = _gcOpt(opts, "split", 24) * sk;
    if (split > 0) {
        copies = copies.concat(_gcSplit(A, tIn, c, name, split, step, seed));
        copies = copies.concat(_gcSplit(B, c, tOut, name, split, step, seed));
    }

    return { A: A, B: B, fx: G, copies: copies, tIn: tIn, tCut: c, tOut: tOut, nOut: nOut, nIn: nIn, stepF: stepF };
}
