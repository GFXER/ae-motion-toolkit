// glow_dissolve.jsx : glow dissolve and dip-to-colour transitions. Not yet run in AE.
//   glowDissolve   B fades in over A while a glow bloom spikes on the cut and dies away (1:2 timing)
//   dipToColor     A dips into a solid colour (white by default), the cut hides at full cover, B comes out of it
//
// How it works
//   glow mode: B is moved above A and fades in from n frames before the cut to 2n frames after it; A keeps playing
//   underneath until the fade is over. One adjustment layer above both carries the bloom and a small exposure kick,
//   both 0 -> peak on the cut -> 0. The fade starts slowly, the bloom tops out exactly on the cut, and both settle
//   over the longer second half (85-95 % tail influence), so nothing pops at either end.
//   dip mode: a plain hard cut at tCut with a colour solid on top that goes 0 -> 100 % on the cut (optionally held)
//   -> 0. The bloom is off by default here; pass glow: true for a white dip with a bloom on top.
//
// Glow engine (opts.glow)
//   "auto"     Sapphire S_UltraGlow, then stock Glow, then the stock-only bloom below (default)
//   "sapphire" S_UltraGlow only (throws if it is not installed)
//   "stock"    stock Glow, then the stock-only bloom
//   "soft"     stock-only bloom: Fast Box Blur + Exposure on the adjustment layer. Softer and flatter than a real
//              glow (it blurs the whole frame for a few frames), but needs no plugin.
//   "none" / false   no bloom; glow mode becomes a plain 1:2 crossfade
//
// Timing (frames are given at 60 fps and scaled to the comp rate, minimum 1 f out / 2 f in)
//   n frames out before the cut, 2n frames in after it. The default n = 15 is the house minimum (15 -> 30 at 60 fps).
//
// Handles
//   glow mode needs A to have media until tCut + 2n and B from tCut - n. B's in point and A's out point are moved
//   there; if the media runs out the function throws a clear error instead of leaving a black hole.
//   dip mode needs A until tCut and B from tCut (A is trimmed at tCut when B is given).
//
// Usage
//   #include "glow_dissolve.jsx"
//   glowDissolve(comp, layerA, layerB, tCut);                             // 15 -> 30 f @60, auto glow
//   glowDissolve(comp, layerA, layerB, tCut, {n: 20, bloom: 1.4});        // longer, hotter (big moments)
//   glowDissolve(comp, layerA, layerB, tCut, {glow: "none"});             // clean 1:2 crossfade
//   dipToColor(comp, layerA, layerB, tCut);                               // white dip, 15 -> 30 f @60
//   dipToColor(comp, layerA, layerB, tCut, {color: [0, 0, 0], hold: 4});  // dip to black, 4 f held at full
//   dipToColor(comp, layerA, layerB, tCut, {glow: "auto"});               // white dip with a bloom on top
//
// Options (all optional)
//   n           frames out before the cut, at 60 fps (default 15; settle = 2n). Scaled unless scaleFps === false.
//   bloom       glow peak, 0..2 (default 1; 1 = S_UltraGlow brightness 1.1 / stock Glow intensity 1.5)
//   threshold   glow threshold, 0..1 (default 0.45; lower = more of the frame glows)
//   width       glow size in px at 1080 wide, scaled to comp width (default 150)
//   exposure    exposure kick in stops at the peak (default 0.35 glow mode, 0 dip mode; 0 = no Exposure effect)
//   color       dip colour [r, g, b] 0..1 (default [1, 1, 1])
//   hold        dip only: frames held at full cover after the cut, at 60 fps (default 0)
//   moveB       glow mode: put B directly above A when it is below (default true)
//   name        name of the transition layer (default "ADJ_TR_glowDissolve" / "FX_DIP")
//   label       label colour index of the transition layer (default 9 = Green)
// Returns {A, B, fx, dip, glow, engine, tIn, tCut, tOut, nOut, nIn}.

/**
 * Option lookup: o[k] when it is set (not undefined or null), else the default.
 * @param {Object} [o]  Options object (may be null/undefined).
 * @param {string} k    Key.
 * @param {*} d         Default.
 * @returns {*}
 */
function _gdOpt(o, k, d) { return (o && o[k] !== undefined && o[k] !== null) ? o[k] : d; }

// AE 26.5: setting inPoint can drag outPoint along; set in, then restore out
/**
 * Sets a layer's in point and puts the out point back if AE dragged it along (AE 26.5 behaviour).
 * @param {AVLayer} L
 * @param {number} t  New in point, comp seconds.
 * @returns {void}
 */
function _gdSetIn(L, t) {
    var o = L.outPoint;
    L.inPoint = t;
    if (Math.abs(L.outPoint - o) > 0.0001 && o > t) L.outPoint = o;
}

// 1D temporal ease on the key nearest t (speed 0 on every key: all keys are turning points or ends)
/**
 * Speed-0 temporal ease on the key nearest t (one ease per side, so 1D properties only).
 * @param {Property} p
 * @param {number} t        Key time, comp seconds.
 * @param {number} inInf    Incoming influence, %.
 * @param {number} outInf   Outgoing influence, %.
 * @returns {void}
 */
function _gdEase(p, t, inInf, outInf) {
    var k = p.nearestKeyIndex(t);
    p.setTemporalEaseAtKey(k, [new KeyframeEase(0, inInf)], [new KeyframeEase(0, outInf)]);
}

// spike 0 -> v on tCut (or tCut..tHold) -> 0 at tOut; slow gather, short rounded top, long settle
/**
 * Keys a 1D spike: 0 at tIn -> v at tCut (held to tHold when tHold > tCut) -> 0 at tOut. Slow gather
 * (70 % out of the first key), short rounded top (20 %), long settle (90 % into the last key).
 * @param {Property} p      1D property.
 * @param {number} tIn      Start, comp seconds.
 * @param {number} tCut     Peak (the cut), comp seconds.
 * @param {number} tHold    End of the held peak; equal to tCut for no hold.
 * @param {number} tOut     End, comp seconds.
 * @param {number} v        Peak value.
 * @returns {void}
 */
function _gdSpike(p, tIn, tCut, tHold, tOut, v) {
    p.setValueAtTime(tIn, 0);
    p.setValueAtTime(tCut, v);
    if (tHold > tCut) p.setValueAtTime(tHold, v);
    p.setValueAtTime(tOut, 0);
    _gdEase(p, tIn, 33, 70);
    _gdEase(p, tCut, 20, tHold > tCut ? 33 : 20);
    if (tHold > tCut) _gdEase(p, tHold, 33, 20);
    _gdEase(p, tOut, 90, 33);
}

// first property of an effect whose display name matches re (skips groups), else the given match name
/**
 * First value property of an effect whose display name matches re (groups are skipped); falls back to the
 * given match name when nothing matches.
 * @param {PropertyGroup} fx
 * @param {RegExp} re           Tested against each property's display name.
 * @param {string|null} mn      Fallback match name, or null for none.
 * @returns {Property|null}     null when neither is found.
 */
function _gdProp(fx, re, mn) {
    for (var j = 1; j <= fx.numProperties; j++) {
        var p = fx.property(j);
        try { if (re.test(p.name) && p.propertyValueType != PropertyValueType.NO_VALUE) return p; } catch (e) {}
    }
    if (mn) { try { var q = fx.property(mn); if (q) return q; } catch (e2) {} }
    return null;
}

/**
 * Adds an effect by match name; returns null instead of throwing when it is not installed.
 * @param {PropertyGroup} P   The layer's Effects group ("ADBE Effect Parade").
 * @param {string} mn         Effect match name.
 * @returns {PropertyGroup|null}  The new effect (fetched again by index), or null.
 */
function _gdTry(P, mn) {
    try { P.addProperty(mn); } catch (e) { return null; }
    return P.property(P.numProperties);
}

// adds the bloom effects to L and keys them; returns the engine name actually used
/**
 * Adds the bloom effect to L and keys it as a spike on the transition clock. Tries Sapphire S_UltraGlow
 * ("TR UltraGlow", brightness peak 1.1 x bloom), then stock Glow ("TR Glow", intensity peak 1.5 x bloom), then
 * the plugin-free bloom (Fast Box Blur "TR Soft Bloom", radius peak width x 0.12 x bloom), depending on engine.
 * Threshold and width come from opts (defaults 0.45 and 150 px at 1080 wide).
 * @param {AVLayer} L          Adjustment layer.
 * @param {string} engine      "auto" | "sapphire" | "stock" | "soft".
 * @param {Object} [o]         The caller's opts (bloom, threshold, width).
 * @param {number} tIn         Comp seconds.
 * @param {number} tCut        Comp seconds.
 * @param {number} tHold       Comp seconds (= tCut for no hold).
 * @param {number} tOut        Comp seconds.
 * @param {number} sk          Size factor, comp width / 1080.
 * @returns {string}           The engine used: "sapphire", "stock" or "soft".
 * @throws {Error} engine "sapphire" without S_UltraGlow, or when Fast Box Blur cannot be added.
 */
function _gdBloom(L, engine, o, tIn, tCut, tHold, tOut, sk) {
    var P = L.property("ADBE Effect Parade"), bloom = _gdOpt(o, "bloom", 1);
    var thr = _gdOpt(o, "threshold", 0.45), wid = _gdOpt(o, "width", 150) * sk, fx = null, p;
    if (engine === "auto" || engine === "sapphire") {
        fx = _gdTry(P, "S_UltraGlow");
        if (fx) {
            fx.name = "TR UltraGlow";
            p = _gdProp(fx, /^Threshold$/, "S_UltraGlow-0052"); if (p) p.setValue(thr);
            p = _gdProp(fx, /^(Glow )?Width$/, "S_UltraGlow-0054"); if (p) p.setValue(wid);
            p = _gdProp(fx, /^Brightness$/, "S_UltraGlow-0050");
            if (p) _gdSpike(p, tIn, tCut, tHold, tOut, 1.1 * bloom);
            return "sapphire";
        }
        if (engine === "sapphire") throw new Error("glowDissolve: S_UltraGlow (Sapphire) is not installed");
    }
    if (engine === "auto" || engine === "stock") {
        fx = _gdTry(P, "ADBE Glo2");
        if (fx) {
            fx.name = "TR Glow";
            fx.property("Glow Threshold").setValue(thr * 100);
            fx.property("Glow Radius").setValue(wid);
            _gdSpike(fx.property("Glow Intensity"), tIn, tCut, tHold, tOut, 1.5 * bloom);
            return "stock";
        }
    }
    // stock-only bloom: a frame-wide blur that peaks on the cut; the exposure kick (added by the caller) lifts it
    fx = _gdTry(P, "ADBE Box Blur2");
    if (!fx) throw new Error("glowDissolve: could not add Fast Box Blur");
    fx.name = "TR Soft Bloom";
    p = _gdProp(fx, /^Repeat Edge Pixels$/, null); if (p) p.setValue(1);
    _gdSpike(_gdProp(fx, /^Blur Radius$/, "ADBE Box Blur2-0001"), tIn, tCut, tHold, tOut, wid * 0.12 * bloom);
    return "soft";
}

/**
 * Transition clock around the cut. n and hold are frames at 60 fps, scaled to the comp rate unless
 * opts.scaleFps === false; nOut >= 1, nIn = 2 nOut (>= 2), tCut snapped to a frame.
 * @param {CompItem} comp
 * @param {number} tCut        Cut time, comp seconds.
 * @param {Object} [opts]      n (default 15), hold, scaleFps.
 * @param {number} defHold     Default hold in frames at 60 fps.
 * @returns {{fd: number, nOut: number, nIn: number, nHold: number, tCut: number, tIn: number, tHold: number, tOut: number}}
 *   tIn = tCut - nOut, tHold = tCut + nHold, tOut = tHold + nIn (comp seconds).
 * @throws {Error} When the transition does not fit inside the comp.
 */
function _gdTimes(comp, tCut, opts, defHold) {
    var fd = comp.frameDuration, scale = _gdOpt(opts, "scaleFps", true) !== false;
    var n60 = _gdOpt(opts, "n", 15), h60 = _gdOpt(opts, "hold", defHold);
    var nOut = Math.max(1, Math.round(scale ? n60 / fd / 60 : n60));
    var nIn = Math.max(2, 2 * nOut);
    var nHold = Math.max(0, Math.round(scale ? h60 / fd / 60 : h60));
    var c = Math.round(tCut / fd) * fd;
    var r = { fd: fd, nOut: nOut, nIn: nIn, nHold: nHold, tCut: c, tIn: c - nOut * fd, tHold: c + nHold * fd };
    r.tOut = r.tHold + nIn * fd;
    if (r.tIn < -fd / 2 || r.tOut > comp.duration + fd / 2)
        throw new Error("glow_dissolve: " + nOut + " + " + (nHold + nIn) + " f around " + c + " s do not fit in the comp");
    return r;
}

/**
 * Comp-size white adjustment layer trimmed to tIn..tOut.
 * @param {CompItem} comp
 * @param {string} name
 * @param {number} label       Label colour index.
 * @param {number} tIn         In point, comp seconds.
 * @param {number} tOut        Out point, comp seconds.
 * @param {Layer} [above]      Layer to place it directly above (default: top of the comp).
 * @returns {AVLayer}
 */
function _gdAdj(comp, name, label, tIn, tOut, above) {
    var L = comp.layers.addSolid([1, 1, 1], name, comp.width, comp.height, comp.pixelAspect, comp.duration);
    L.adjustmentLayer = true;
    L.label = label;
    _gdSetIn(L, tIn);
    L.outPoint = tOut;
    if (above) L.moveBefore(above);
    return L;
}

/**
 * Glow dissolve: B fades in over A on the 1:2 clock (n frames before the cut, 2n after) while a bloom and an
 * exposure kick on one adjustment layer spike exactly on the cut. Moves B above A, extends A's out point and
 * pulls B's in point back for the handles.
 * @param {CompItem} comp
 * @param {AVLayer} layerA                  Outgoing shot (needs media until tCut + 2n).
 * @param {AVLayer} layerB                  Incoming shot (needs media from tCut - n; no opacity keys).
 * @param {number} tCut                     Cut time, comp seconds (snapped to a frame).
 * @param {Object} [opts]
 * @param {number} [opts.n=15]              Frames out before the cut at 60 fps (settle = 2n), scaled unless scaleFps === false.
 * @param {boolean} [opts.scaleFps=true]
 * @param {string|boolean} [opts.glow="auto"]  "auto" | "sapphire" | "stock" | "soft" | "none" (false = "none").
 * @param {number} [opts.bloom=1]           Glow peak, 0..2.
 * @param {number} [opts.threshold=0.45]    Glow threshold, 0..1.
 * @param {number} [opts.width=150]         Glow size in px at 1080 wide.
 * @param {number} [opts.exposure=0.35]     Exposure kick in stops at the peak; 0 = no Exposure effect
 *                                          (the "soft" engine always gets one, 0.35 when this is 0).
 * @param {boolean} [opts.moveB=true]       Put B directly above A when it is below.
 * @param {string} [opts.name="ADJ_TR_glowDissolve"]  Adjustment layer name.
 * @param {number} [opts.label=9]           Label colour index (9 = Green).
 * @returns {{A: AVLayer, B: AVLayer, fx: ?AVLayer, dip: null, glow: ?AVLayer, engine: string, tIn: number, tCut: number, tOut: number, nOut: number, nIn: number}}
 *   fx/glow = the adjustment layer (null with glow "none" and exposure 0); engine = "sapphire" | "stock" | "soft" | "none".
 * @throws {Error} Missing layers, A === B, B already has opacity keys, missing handles, B below A with moveB false,
 *   or the transition does not fit in the comp.
 */
function glowDissolve(comp, layerA, layerB, tCut, opts) {
    if (!comp || !layerA || !layerB) throw new Error("glowDissolve: needs a comp, shot A and shot B");
    if (layerA === layerB) throw new Error("glowDissolve: A and B are the same layer");
    var T = _gdTimes(comp, tCut, opts, 0), fd = T.fd, sk = comp.width / 1080;
    var A = layerA, B = layerB;

    var op = B.property("ADBE Transform Group").property("ADBE Opacity");
    if (op.numKeys > 0) throw new Error("glowDissolve: shot B already has opacity keys; precompose it first");

    // handles: A plays on under the fade, B starts n frames early
    if (A.outPoint < T.tOut - fd / 2) { try { A.outPoint = T.tOut; } catch (e) {} }
    if (A.outPoint < T.tOut - fd / 2) throw new Error("glowDissolve: shot A has no media after " + A.outPoint + " s (needs a handle to " + T.tOut + " s)");
    if (A.inPoint > T.tIn + fd / 2) throw new Error("glowDissolve: shot A starts at " + A.inPoint + " s, after the fade starts (" + T.tIn + " s)");
    if (B.inPoint > T.tIn + fd / 2) _gdSetIn(B, T.tIn);
    if (B.inPoint > T.tIn + fd / 2) throw new Error("glowDissolve: shot B has no media before " + B.inPoint + " s (needs a handle back to " + T.tIn + " s)");
    if (B.outPoint < T.tOut - fd / 2) throw new Error("glowDissolve: shot B ends at " + B.outPoint + " s, before the fade is over (" + T.tOut + " s)");
    if (_gdOpt(opts, "moveB", true) && B.index > A.index) B.moveBefore(A);
    if (B.index > A.index) throw new Error("glowDissolve: shot B is below A, so the fade would not show (moveB: false)");

    // 1:2 crossfade: slow start, most of the change around the cut, long settle
    op.setValueAtTime(T.tIn, 0);
    op.setValueAtTime(T.tOut, 100);
    _gdEase(op, T.tIn, 33, 70);
    _gdEase(op, T.tOut, 85, 33);

    var engine = _gdOpt(opts, "glow", "auto"), G = null, used = "none";
    if (engine === false) engine = "none";
    var exv = _gdOpt(opts, "exposure", 0.35);
    if (engine !== "none" || exv !== 0) {
        var topL = (A.index < B.index) ? A : B;
        G = _gdAdj(comp, _gdOpt(opts, "name", "ADJ_TR_glowDissolve"), _gdOpt(opts, "label", 9), T.tIn, T.tOut, topL);
        if (engine !== "none") used = _gdBloom(G, engine, opts, T.tIn, T.tCut, T.tCut, T.tOut, sk);
        if (exv !== 0 || used === "soft") {
            var ex = _gdTry(G.property("ADBE Effect Parade"), "ADBE Exposure2");
            ex.name = "TR Exposure Kick";
            _gdSpike(ex.property("ADBE Exposure2-0003"), T.tIn, T.tCut, T.tCut, T.tOut, exv !== 0 ? exv : 0.35);
        }
    }

    return { A: A, B: B, fx: G, dip: null, glow: G, engine: used, tIn: T.tIn, tCut: T.tCut, tOut: T.tOut, nOut: T.nOut, nIn: T.nIn };
}

/**
 * Dip to a colour: a colour solid goes 0 -> 100 % on the cut (optionally held) -> 0 on the 1:2 clock over a hard
 * cut. When B is given, A is trimmed at the cut and B starts on it. Optional bloom on an adjustment layer above
 * the solid.
 * @param {CompItem} comp
 * @param {AVLayer} layerA                  Outgoing shot (needs media until the cut).
 * @param {AVLayer} [layerB]                Incoming shot, or null for a dip over A only.
 * @param {number} tCut                     Cut time, comp seconds (snapped to a frame).
 * @param {Object} [opts]
 * @param {number} [opts.n=15]              Frames into the dip at 60 fps (out of it = 2n), scaled unless scaleFps === false.
 * @param {number} [opts.hold=0]            Frames held at full cover after the cut, at 60 fps.
 * @param {boolean} [opts.scaleFps=true]
 * @param {number[]} [opts.color=[1,1,1]]   Dip colour, 0-1 RGB.
 * @param {string|boolean} [opts.glow="none"]  Bloom engine as in glowDissolve; "none"/false = no bloom.
 * @param {number} [opts.bloom=1]
 * @param {number} [opts.threshold=0.45]
 * @param {number} [opts.width=150]
 * @param {number} [opts.exposure=0]        Exposure kick in stops (0 = none, except with the "soft" engine).
 * @param {string} [opts.name="FX_DIP"]     Solid name (the bloom layer is "ADJ_TR_dipGlow").
 * @param {number} [opts.label=9]           Label colour index.
 * @returns {{A: AVLayer, B: ?AVLayer, fx: AVLayer, dip: AVLayer, glow: ?AVLayer, engine: string, tIn: number, tCut: number, tOut: number, nOut: number, nIn: number}}
 *   tOut includes the hold.
 * @throws {Error} Missing comp/A, A ends before the cut, B has no media at the cut, or the dip does not fit in the comp.
 */
function dipToColor(comp, layerA, layerB, tCut, opts) {
    if (!comp || !layerA) throw new Error("dipToColor: needs a comp and shot A");
    var T = _gdTimes(comp, tCut, opts, 0), fd = T.fd, sk = comp.width / 1080;
    var A = layerA, B = layerB || null;

    if (A.outPoint < T.tCut - fd / 2) throw new Error("dipToColor: shot A ends at " + A.outPoint + " s, before the cut (" + T.tCut + " s)");
    if (B) {
        if (B.inPoint > T.tCut + fd / 2) _gdSetIn(B, T.tCut);
        if (B.inPoint > T.tCut + fd / 2) throw new Error("dipToColor: shot B has no media before " + B.inPoint + " s (needs a handle back to " + T.tCut + " s)");
        if (B.inPoint < T.tCut - fd / 2) _gdSetIn(B, T.tCut);   // hard cut: B starts on the cut
        A.outPoint = T.tCut;
    }

    var col = _gdOpt(opts, "color", [1, 1, 1]);
    var D = comp.layers.addSolid(col, _gdOpt(opts, "name", "FX_DIP"), comp.width, comp.height, comp.pixelAspect, comp.duration);
    D.label = _gdOpt(opts, "label", 9);
    _gdSetIn(D, T.tIn);
    D.outPoint = T.tOut;
    var topL = (B && B.index < A.index) ? B : A;
    D.moveBefore(topL);
    _gdSpike(D.property("ADBE Transform Group").property("ADBE Opacity"), T.tIn, T.tCut, T.tHold, T.tOut, 100);

    var engine = _gdOpt(opts, "glow", "none"), G = null, used = "none";
    if (engine === false) engine = "none";
    var exv = _gdOpt(opts, "exposure", 0);
    if (engine !== "none" || exv !== 0) {
        G = _gdAdj(comp, "ADJ_TR_dipGlow", D.label, T.tIn, T.tOut, D);   // above the solid, so the bloom reads
        if (engine !== "none") used = _gdBloom(G, engine, opts, T.tIn, T.tCut, T.tHold, T.tOut, sk);
        if (exv !== 0 || used === "soft") {
            var ex = _gdTry(G.property("ADBE Effect Parade"), "ADBE Exposure2");
            ex.name = "TR Exposure Kick";
            _gdSpike(ex.property("ADBE Exposure2-0003"), T.tIn, T.tCut, T.tHold, T.tOut, exv !== 0 ? exv : 0.35);
        }
    }

    return { A: A, B: B, fx: D, dip: D, glow: G, engine: used, tIn: T.tIn, tCut: T.tCut, tOut: T.tOut, nOut: T.nOut, nIn: T.nIn };
}
