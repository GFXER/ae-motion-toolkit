// page_peel.jsx : page-peel transition, stock AE (CC Page Turn + Drop Shadow + Exposure). Not yet run in AE.
//   pagePeel   shot A curls away from one corner like a sheet of paper and shows shot B underneath
//
// How it works
//   A is duplicated into a peel layer that lives only for the transition; the original A ends where the peel starts.
//   CC Page Turn on the peel layer drags the chosen corner diagonally across the frame and off the opposite corner,
//   so the page lifts, curls and clears the frame. The back of the page is a paper colour, or any footage/still you
//   pass as `back` (added once as a hidden layer and used as CC Page Turn's Back Page).
//   A Drop Shadow on the peel layer throws the curl's shadow onto B, and an Exposure adjustment layer right under the
//   peel starts B a little darker and lifts it to normal by the end, so B reads as "under" the page.
//
// Timing (frames are given at 60 fps and scaled to the comp rate, minimum 2 f)
//   The fold point gets three keys: flat (just outside the corner) -> 30 % of the path at 42 % of the time -> fully
//   off-frame. The start eases out slowly (the paper "unsticks"), the middle key keeps a constant speed through it,
//   and the end eases out, so the curl accelerates over the first half and settles smoothly. No value overshoots.
//
// Layers
//   The peel layer needs to be in the comp's own pixel space. If A is scaled, moved, rotated, or not comp-sized,
//   it is precomposed first (moveAllAttributes, so the transforms go inside the precomp). Pass precompose: false to
//   skip that and take responsibility yourself.
//   A needs media until the end of the peel (a handle of `dur` frames after the start). If B is given and starts
//   after the peel start, its in point is pulled back to the start; B then needs a handle there too. Both are
//   checked and throw a clear error instead of leaving a black hole.
//
// Usage
//   #include "page_peel.jsx"
//   pagePeel(comp, layerA, tStart);                               // bottom-right corner, 52 f @60, paper back
//   pagePeel(comp, layerA, tStart, {layerB: layerB});             // also pull B's in point back to the start
//   pagePeel(comp, layerA, tStart, {corner: "tl", dur: 40});      // from the top-left, faster
//   pagePeel(comp, layerA, tStart, {back: paperTextureItem});     // textured back from a footage item
//   pagePeel(comp, layerA, tStart, {shadow: false, lift: 0});     // bare curl, no shadow, no exposure lift
//
// Options (all optional)
//   layerB      incoming layer; its in point is moved to tStart if it starts later (default none: whatever is below)
//   corner      "br" | "bl" | "tr" | "tl" (default "br")
//   dur         peel length in frames at 60 fps (default 52, about 0.87 s). Scaled unless scaleFps === false.
//   radius      fold radius in px at 1080 wide, scaled to comp width (default 110)
//   light       CC Page Turn light direction in degrees (default -60)
//   paperColor  back-of-page colour [r, g, b] 0..1 (default [0.95, 0.93, 0.88], off-white)
//   back        AVItem for the back of the page (default none: paper colour)
//   shadow      drop shadow on B (default true)
//   shadowOpacity / shadowDistance / shadowSoftness   0..1 / px at 1080 / px at 1080 (default 0.58 / 19 / 55)
//   lift        exposure on B at the start of the peel, back to 0 at the end (default -0.55 stops; 0 = no layer)
//   precompose  precompose A when it is not comp-aligned (default true)
//   name        peel layer name (default "FX_PEEL")
//   label       peel layer label colour index (default 11 = Orange)
// Returns {peel, back, lift, A, B, tStart, tEnd, frames}.

/**
 * Option lookup: o[k] when it is set (not undefined or null), else the default.
 * @param {Object} [o]  Options object (may be null/undefined).
 * @param {string} k    Key.
 * @param {*} d         Default.
 * @returns {*}
 */
function _ppOpt(o, k, d) { return (o && o[k] !== undefined && o[k] !== null) ? o[k] : d; }

// AE 26.5: setting inPoint can drag outPoint along; set in, then restore out
/**
 * Sets a layer's in point and puts the out point back if AE dragged it along (AE 26.5 behaviour).
 * @param {AVLayer} L
 * @param {number} t  New in point, comp seconds.
 * @returns {void}
 */
function _ppSetIn(L, t) {
    var o = L.outPoint;
    L.inPoint = t;
    if (Math.abs(L.outPoint - o) > 0.0001 && o > t) L.outPoint = o;
}

// true when the layer already covers the comp 1:1 (no transform to bake)
/**
 * True when the layer already covers the comp 1:1: source the size of the comp, 2D, no keys on anchor, position,
 * scale or rotation, anchor and position at the comp centre, scale 100 %, rotation 0 (tolerance 0.01).
 * @param {CompItem} comp
 * @param {AVLayer} L
 * @returns {boolean}  false for layers without a source (text, shape, camera, light).
 */
function _ppAligned(comp, L) {
    if (!L.source || L.source.width !== comp.width || L.source.height !== comp.height) return false;
    var T = L.property("ADBE Transform Group"), eps = 0.01;
    var a = T.property("ADBE Anchor Point").value, p = T.property("ADBE Position").value, s = T.property("ADBE Scale").value;
    var r = T.property("ADBE Rotate Z").value;
    if (T.property("ADBE Anchor Point").numKeys || T.property("ADBE Position").numKeys ||
        T.property("ADBE Scale").numKeys || T.property("ADBE Rotate Z").numKeys) return false;
    if (L.threeDLayer) return false;
    return Math.abs(a[0] - comp.width / 2) < eps && Math.abs(a[1] - comp.height / 2) < eps &&
        Math.abs(p[0] - comp.width / 2) < eps && Math.abs(p[1] - comp.height / 2) < eps &&
        Math.abs(s[0] - 100) < eps && Math.abs(s[1] - 100) < eps && Math.abs(r) < eps;
}

/**
 * Precomposes one layer with moveAllAttributes, so its transforms go inside the precomp. The inner layer is
 * extended 2 s past its old trims on both sides (as far as its media and the precomp allow) so the peel has
 * frames to show; the new precomp layer keeps the old in and out points.
 * @param {CompItem} comp
 * @param {AVLayer} L
 * @returns {AVLayer}  The precomp layer, at L's old index.
 */
function _ppPrecompose(comp, L) {
    var idx = L.index, inP = L.inPoint, outP = L.outPoint;
    var pc = comp.layers.precompose([idx], "PC_" + L.name, true);
    var inner = pc.layer(1);
    // keep the inner layer's media past its old trims so the peel has frames to show
    try { _ppSetIn(inner, Math.max(0, inner.inPoint - 2)); } catch (e) {}
    try { inner.outPoint = Math.min(pc.duration, inner.outPoint + 2); } catch (e2) {}
    var NL = comp.layer(idx);
    _ppSetIn(NL, inP);
    NL.outPoint = outP;
    return NL;
}

// spatial ease on the key nearest t: speed in px/s, influence %
/**
 * Temporal ease on the key nearest t, one ease per side (for spatial or 1D properties).
 * @param {Property} p
 * @param {number} t        Key time, comp seconds.
 * @param {number} inSpd    Incoming speed (px/s for a spatial property).
 * @param {number} inInf    Incoming influence, %.
 * @param {number} outSpd   Outgoing speed.
 * @param {number} outInf   Outgoing influence, %.
 * @returns {void}
 */
function _ppEase(p, t, inSpd, inInf, outSpd, outInf) {
    var k = p.nearestKeyIndex(t);
    p.setTemporalEaseAtKey(k, [new KeyframeEase(inSpd, inInf)], [new KeyframeEase(outSpd, outInf)]);
}

/**
 * Page-peel transition: shot A curls away from one corner and shows shot B underneath (see the header for every
 * option). A is cut at tStart and a copy of it ("FX_PEEL") carries CC Page Turn until the page is off frame.
 * @param {CompItem} comp
 * @param {AVLayer} layerA   Outgoing shot; needs media to tStart + dur. Precomposed first when not comp-aligned
 *                           (unless opts.precompose === false), then trimmed to end at tStart.
 * @param {number} tStart    Peel start in seconds (snapped to the frame grid).
 * @param {Object} [opts]    layerB, corner, dur, scaleFps, radius, light, paperColor, back, shadow, shadowOpacity,
 *                           shadowDistance, shadowSoftness, lift, precompose, name, label.
 * @returns {{peel: AVLayer, back: ?AVLayer, lift: ?AVLayer, A: AVLayer, B: ?AVLayer, tStart: number, tEnd: number,
 *            frames: number}}  A is the precomp layer when A was precomposed; back and lift are null when unused.
 * @throws {Error} No comp or shot A, the peel not fitting in the comp, an unknown corner, or a shot without media
 *   for the whole peel.
 */
function pagePeel(comp, layerA, tStart, opts) {
    if (!comp || !layerA) throw new Error("pagePeel: needs a comp and shot A");
    var W = comp.width, H = comp.height, fd = comp.frameDuration, sk = W / 1080;
    var f60 = _ppOpt(opts, "dur", 52);
    var frames = Math.max(2, Math.round(_ppOpt(opts, "scaleFps", true) === false ? f60 : f60 / fd / 60));
    var t = Math.round(tStart / fd) * fd, dur = frames * fd, tEnd = t + dur;
    if (t < 0 || tEnd > comp.duration + fd / 2) throw new Error("pagePeel: " + frames + " f from " + t + " s do not fit in the comp");

    var cn = _ppOpt(opts, "corner", "br");
    var corners = { br: [W, H], bl: [0, H], tr: [W, 0], tl: [0, 0] };
    var ctlIdx = { tl: 3, tr: 4, bl: 5, br: 6 };                   // CC Page Turn "Controls" popup (separator counts)
    if (!corners[cn]) throw new Error("pagePeel: corner must be br, bl, tr or tl, got " + cn);

    var B = _ppOpt(opts, "layerB", null);
    if (B && B.inPoint > t + fd / 2) {
        _ppSetIn(B, t);
        if (B.inPoint > t + fd / 2) throw new Error("pagePeel: shot B has no media before " + B.inPoint + " s (needs a handle back to " + t + " s)");
    }

    var A = layerA;
    if (_ppOpt(opts, "precompose", true) && !_ppAligned(comp, A)) {
        A = _ppPrecompose(comp, A);
        var inner = A.source.layer(1);                             // the precomp layer itself can always extend
        if (inner.outPoint < tEnd - fd / 2) throw new Error("pagePeel: shot A has no media after " + inner.outPoint + " s (needs a handle to " + tEnd + " s)");
    }

    // peel layer: a copy of A that lives from t to tEnd; the original A stops at t
    var P = A.duplicate();
    P.name = _ppOpt(opts, "name", "FX_PEEL");
    P.label = _ppOpt(opts, "label", 11);
    if (P.outPoint < tEnd) { try { P.outPoint = tEnd; } catch (e) {} }
    if (P.outPoint < tEnd - fd / 2) { P.remove(); throw new Error("pagePeel: shot A has no media after " + P.outPoint + " s (needs a handle to " + tEnd + " s)"); }
    _ppSetIn(P, t);
    P.outPoint = tEnd;
    A.outPoint = t;
    if (B && B.index < P.index) P.moveBefore(B);                   // the page must sit over B

    // optional back-of-page footage, hidden, used only as CC Page Turn's Back Page
    var BK = null, backItem = _ppOpt(opts, "back", null);
    if (backItem) {
        BK = comp.layers.add(backItem);
        BK.name = "IMG_PEEL_BACK";
        var bs = Math.max(W / backItem.width, H / backItem.height) * 100;
        BK.property("ADBE Transform Group").property("ADBE Scale").setValue([bs, bs]);
        BK.enabled = false;
        BK.moveToEnd();
    }

    var FX = P.property("ADBE Effect Parade");
    var pt = FX.addProperty("CC Page Turn");
    pt.name = "PEEL Page Turn";
    var r = _ppOpt(opts, "radius", 110) * sk;
    pt.property("CC Page Turn-0008").setValue(ctlIdx[cn]);
    pt.property("CC Page Turn-0003").setValue(r);
    pt.property("CC Page Turn-0004").setValue(_ppOpt(opts, "light", -60));
    pt.property("CC Page Turn-0007").setValue(1);                  // Render: front and back page
    pt.property("CC Page Turn-0009").setValue(100);                // Back Opacity
    pt.property("CC Page Turn-0006").setValue(_ppOpt(opts, "paperColor", [0.95, 0.93, 0.88]));
    if (BK) pt.property("CC Page Turn-0005").setValue(BK.index);

    // fold path: from just outside the corner, along the diagonal, past the opposite corner by 3 radii
    var C = corners[cn], dv = [W - 2 * C[0], H - 2 * C[1]], m = Math.sqrt(dv[0] * dv[0] + dv[1] * dv[1]);
    var u = [dv[0] / m, dv[1] / m];
    var p0 = [C[0] - u[0] * 2, C[1] - u[1] * 2];
    var p2 = [C[0] + dv[0] * 2 + u[0] * r * 3, C[1] + dv[1] * 2 + u[1] * r * 3];
    var p1 = [C[0] + (p2[0] - C[0]) * 0.3, C[1] + (p2[1] - C[1]) * 0.3];
    var tMid = Math.round((t + dur * 0.42) / fd) * fd;
    if (tMid <= t) tMid = t + fd;
    if (tMid >= tEnd) tMid = tEnd - fd;
    var fp = pt.property("CC Page Turn-0001");
    fp.setValueAtTime(t, p0);
    fp.setValueAtTime(tMid, p1);
    fp.setValueAtTime(tEnd, p2);
    var span = Math.sqrt(Math.pow(p2[0] - p0[0], 2) + Math.pow(p2[1] - p0[1], 2));
    var vMid = span * 1.25 / dur;                                  // a bit above the average speed through the middle
    _ppEase(fp, t, 0, 33, 0, 55);
    _ppEase(fp, tMid, vMid, 40, vMid, 40);
    _ppEase(fp, tEnd, 0, 30, 0, 33);

    if (_ppOpt(opts, "shadow", true)) {
        var ds = FX.addProperty("ADBE Drop Shadow");
        ds.name = "PEEL Curl Shadow";
        ds.property("ADBE Drop Shadow-0002").setValue(_ppOpt(opts, "shadowOpacity", 0.58) * 255);
        ds.property("ADBE Drop Shadow-0003").setValue({ br: 135, bl: 225, tr: 45, tl: 315 }[cn]);
        ds.property("ADBE Drop Shadow-0004").setValue(_ppOpt(opts, "shadowDistance", 19) * sk);
        ds.property("ADBE Drop Shadow-0005").setValue(_ppOpt(opts, "shadowSoftness", 55) * sk);
    }

    var LF = null, lift = _ppOpt(opts, "lift", -0.55);
    if (lift !== 0) {
        LF = comp.layers.addSolid([1, 1, 1], "ADJ_peel_lift", W, H, comp.pixelAspect, comp.duration);
        LF.adjustmentLayer = true;
        LF.label = 3;
        _ppSetIn(LF, t);
        LF.outPoint = tEnd;
        LF.moveAfter(P);                                           // under the page, over B
        var ex = LF.property("ADBE Effect Parade").addProperty("ADBE Exposure2");
        var ev = ex.property("ADBE Exposure2-0003");
        ev.setValueAtTime(t, lift);
        ev.setValueAtTime(tEnd, 0);
        ev.setTemporalEaseAtKey(1, [new KeyframeEase(0, 30)], [new KeyframeEase(0, 30)]);
        ev.setTemporalEaseAtKey(2, [new KeyframeEase(0, 90)], [new KeyframeEase(0, 90)]);
    }

    return { peel: P, back: BK, lift: LF, A: A, B: B, tStart: t, tEnd: tEnd, frames: frames };
}
