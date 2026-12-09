// paper_tear.jsx : paper-tear transition, stock AE (masks, Roughen Edges, Drop Shadow, Transform, Exposure).
// Not yet run in AE.
//   paperTear   shot A rips in two along a jagged line and the halves are pulled apart, showing shot B underneath
//
// How it works
//   A is copied twice. Each copy gets a mask on its side of one torn line (a seeded jagged line: three slow sine
//   waves for the big shape plus per-point jitter), so together the two halves still look like the untouched A.
//   Each half gets a strip of paper along its torn edge (a solid with a band-shaped mask, Roughen Edges for the
//   fibres, a soft drop shadow), parented to the half so it travels with it, and a drop shadow of its own thrown
//   into the gap. The halves move apart, drift sideways in opposite directions and rotate away from each other.
//   An adjustment layer between the halves and B starts B a little zoomed and dark and settles it to normal, so B
//   reads as "under" the paper.
//
// Timing: the 1:2 rule (see one_two_rule.jsx). Frames are given at 60 fps and scaled to the comp rate.
//   tIn = tCut - n     the tear starts; the halves replace A, B starts underneath, paper edges fade in over n/2
//   tCut               the halves have covered `atCut` of their travel (default 1/3) and move fastest here
//   tOut = tCut + 2n   the halves are fully off frame (checked from the line, the rotation, the drift and the
//                      shadow), B has settled
//   The travel keys are base -> atCut on the cut (linear corner) -> off frame, eased slow out of the start and
//   with a long tail at the end, the same "travel" shape as transform_cut.jsx. Nothing overshoots.
//
// Layers and handles
//   The halves need to be in the comp's own pixel space. If A is scaled, moved, rotated, 3D, or not comp-sized it
//   is precomposed first (moveAllAttributes). Pass precompose: false to skip that.
//   A needs media from tIn to tOut (the halves are copies of A), B from tIn on. A is trimmed to end at tIn; B's in
//   point is pulled back to tIn. Missing handles throw a clear error instead of leaving black frames.
//   Comp motion blur has to be switched on to see the halves' motion blur (the layers have it on).
//
// Usage
//   #include "paper_tear.jsx"
//   paperTear(comp, layerA, layerB, tCut);                          // horizontal tear at mid height, 15 -> 30 f @60
//   paperTear(comp, layerA, layerB, tCut, {axis: "v"});             // vertical tear, halves go left and right
//   paperTear(comp, layerA, layerB, tCut, {at: 0.35, angle: 8});    // higher, steeper tear
//   paperTear(comp, layerA, layerB, tCut, {n: 9, seed: 4});         // faster, another tear shape
//   paperTear(comp, layerA, layerB, tCut, {edge: 0, settle: 100});  // bare cut edge, B does not zoom
//
// Options (all optional; pixel values are at 1080 wide and scale with the comp width)
//   n          frames before the cut at 60 fps (default 15; after the cut = 2n). Scaled unless scaleFps === false.
//   axis       "h" = the tear runs left-right, halves go up and down (default); "v" = tear runs top-bottom
//   at         where the tear crosses the frame, 0..1 across it (default 0.5)
//   angle      slope of the tear in degrees (default -5)
//   rough      [big, small] jaggedness in px: slow waves / per-point jitter (default [17, 3.5])
//   step       distance between line points in px (default 6)
//   seed       tear shape seed (default 11)
//   atCut      share of the travel done on the cut, 0.05..0.95 (default 1/3: same speed on both sides of the cut)
//   rot        degrees each half turns away (default 7)
//   drift      sideways drift of each half in px, opposite directions (default 80)
//   edge       paper edge width in px (default 9, varies up to 2x along the tear; 0 = no paper edge)
//   edgeColor  paper colour [r, g, b] 0..1 (default [0.97, 0.96, 0.93])
//   shadow     drop shadow opacity 0..1 under each half (default 0.45; 0 = none)
//   settle     B's start scale in % (default 106; 100 = no zoom). Keep it <= 110.
//   lift       B's start exposure in stops (default -0.7; 0 = none). No adjustment layer when settle 100 and lift 0.
//   precompose precompose A when it is not comp-aligned (default true)
//   name       base name of the new layers (default "FX_TEAR")
// Returns {halves: [first, second], edges: [first, second] (null when edge 0), settle, A, B, tIn, tCut, tOut,
//          nOut, nIn, travel: [first, second] in px, line: [[x, y], ...] in comp px}.
//   first = the top half (axis "h") or the left half (axis "v").

function _ptOpt(o, k, d) { return (o && o[k] !== undefined && o[k] !== null) ? o[k] : d; }

// AE 26.5: setting inPoint can drag outPoint along; set in, then restore out
function _ptSetIn(L, t) {
    var o = L.outPoint;
    L.inPoint = t;
    if (Math.abs(L.outPoint - o) > 0.0001 && o > t) L.outPoint = o;
}

// true when the layer already covers the comp 1:1 (no transform to bake)
function _ptAligned(comp, L) {
    if (!L.source || L.source.width !== comp.width || L.source.height !== comp.height) return false;
    if (L.threeDLayer) return false;
    var T = L.property("ADBE Transform Group"), eps = 0.01;
    var names = ["ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate Z"];
    for (var i = 0; i < names.length; i++) if (T.property(names[i]).numKeys) return false;
    var a = T.property("ADBE Anchor Point").value, p = T.property("ADBE Position").value;
    var s = T.property("ADBE Scale").value, r = T.property("ADBE Rotate Z").value;
    return Math.abs(a[0] - comp.width / 2) < eps && Math.abs(a[1] - comp.height / 2) < eps &&
        Math.abs(p[0] - comp.width / 2) < eps && Math.abs(p[1] - comp.height / 2) < eps &&
        Math.abs(s[0] - 100) < eps && Math.abs(s[1] - 100) < eps && Math.abs(r) < eps;
}

function _ptPrecompose(comp, L) {
    var idx = L.index, inP = L.inPoint, outP = L.outPoint;
    var pc = comp.layers.precompose([idx], "PC_" + L.name, true);
    var inner = pc.layer(1);
    // keep the inner layer's media past its old trims so the halves have frames to show
    try { _ptSetIn(inner, Math.max(0, inner.inPoint - 2)); } catch (e) {}
    try { inner.outPoint = Math.min(pc.duration, inner.outPoint + 2); } catch (e2) {}
    var NL = comp.layer(idx);
    _ptSetIn(NL, inP);
    NL.outPoint = outP;
    return NL;
}

// seeded 0..1 generator (Park-Miller; exact in doubles, so the same seed gives the same tear everywhere)
function _ptRand(seed) {
    var x = Math.abs(Math.floor(seed)) % 2147483646 + 1;
    return function () { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; };
}

// torn line as [u, w] points: u runs along the tear from -pad to len + pad, w across it
function _ptLine(len, w0, slopeDeg, seed, big, small, step, pad) {
    var R = _ptRand(seed), pts = [], tn = Math.tan(slopeDeg * Math.PI / 180);
    var p1 = R() * 6.2832, p2 = R() * 6.2832, p3 = R() * 6.2832;
    var n = Math.ceil((len + 2 * pad) / step);
    for (var i = 0; i <= n; i++) {
        var u = -pad + i * step, f = u / len * Math.PI;
        var wave = Math.sin(f * 2.1 + p1) * big * 0.55 + Math.sin(f * 5.3 + p2) * big * 0.3 + Math.sin(f * 13.7 + p3) * big * 0.15;
        pts.push([u, w0 + (u - len / 2) * tn + wave + (R() - 0.5) * 2 * small]);
    }
    return pts;
}

// the same line pushed `sign` across by base..base+vary (a slow wobble plus jitter, never below base)
function _ptOffset(pts, base, vary, seed, sign) {
    var R = _ptRand(seed), o = [], ph = R() * 6.2832;
    for (var i = 0; i < pts.length; i++) {
        var d = base + vary * (0.5 + 0.5 * Math.sin(i * 0.37 + ph)) * (0.7 + 0.3 * R());
        o.push([pts[i][0], pts[i][1] + sign * d]);
    }
    return o;
}

function _ptRev(a) { var r = []; for (var i = a.length - 1; i >= 0; i--) r.push(a[i]); return r; }

// [u, w] -> layer px: axis "h" maps to [u, w], axis "v" to [w, u]; plus an offset for oversized solids
function _ptMap(pts, axis, off) {
    var o = [];
    for (var i = 0; i < pts.length; i++) o.push(axis === "v" ? [pts[i][1] + off, pts[i][0] + off] : [pts[i][0] + off, pts[i][1] + off]);
    return o;
}

function _ptMask(L, verts, name) {
    var s = new Shape();
    s.vertices = verts;
    s.closed = true;
    var m = L.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    m.name = name;
    m.property("ADBE Mask Shape").setValue(s);
    return m;
}

function _ptAdd(L, mn, name) {
    var fx = L.property("ADBE Effect Parade").addProperty(mn);
    fx.name = name;
    return fx;
}

function _ptShadow(L, name, opacity, dir, dist, soft) {
    var ds = _ptAdd(L, "ADBE Drop Shadow", name);
    ds.property("ADBE Drop Shadow-0002").setValue(opacity * 255);
    ds.property("ADBE Drop Shadow-0003").setValue(dir);
    ds.property("ADBE Drop Shadow-0004").setValue(dist);
    ds.property("ADBE Drop Shadow-0005").setValue(soft);
    return ds;
}

// a -> b on the cut (linear corner) -> c; slow start, long tail
function _ptTravel(p, tIn, tCut, tOut, a, b, c) {
    p.setValueAtTime(tIn, a);
    p.setValueAtTime(tCut, b);
    p.setValueAtTime(tOut, c);
    var k0 = p.nearestKeyIndex(tIn), k1 = p.nearestKeyIndex(tCut), k2 = p.nearestKeyIndex(tOut);
    p.setInterpolationTypeAtKey(k1, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
    var dims = (p.propertyValueType === PropertyValueType.TwoD_SPATIAL || p.propertyValueType === PropertyValueType.ThreeD_SPATIAL ||
        !(a instanceof Array)) ? 1 : a.length;
    var e = function (inf) { var r = []; for (var d = 0; d < dims; d++) r.push(new KeyframeEase(0, inf)); return r; };
    p.setTemporalEaseAtKey(k0, e(33), e(80));
    p.setTemporalEaseAtKey(k2, e(92), e(33));
}

/**
 * Paper-tear transition: A rips in two and the halves are pulled apart over B (see the header for every option).
 * @param {CompItem} comp
 * @param {AVLayer} layerA  Outgoing shot; needs media from tCut - n to tCut + 2n. Trimmed to end where the tear starts.
 * @param {AVLayer} layerB  Incoming shot; needs media from tCut - n on. Its in point is moved to where the tear starts.
 * @param {number} tCut     Time in seconds of the fastest moment (snapped to the frame grid).
 * @param {Object} [opts]   n, axis, at, angle, rough, step, seed, atCut, rot, drift, edge, edgeColor, shadow, settle,
 *                          lift, precompose, scaleFps, name.
 * @returns {{halves: AVLayer[], edges: AVLayer[], settle: ?AVLayer, A: AVLayer, B: AVLayer, tIn: number,
 *            tCut: number, tOut: number, nOut: number, nIn: number, travel: number[], line: number[][]}}
 * @throws {Error} Missing or identical shots, a bad axis or atCut, a tear line off the frame, the transition not
 *   fitting in the comp, or a shot without media for the whole transition.
 */
function paperTear(comp, layerA, layerB, tCut, opts) {
    if (!comp || !layerA || !layerB) throw new Error("paperTear: needs a comp, shot A and shot B");
    if (layerA === layerB) throw new Error("paperTear: A and B are the same layer");
    var W = comp.width, H = comp.height, fd = comp.frameDuration, sk = W / 1080;
    var axis = _ptOpt(opts, "axis", "h");
    if (axis !== "h" && axis !== "v") throw new Error("paperTear: axis must be \"h\" or \"v\", got " + axis);
    var n60 = _ptOpt(opts, "n", 15);
    var nOut = Math.max(2, Math.round(_ptOpt(opts, "scaleFps", true) === false ? n60 : n60 / fd / 60)), nIn = 2 * nOut;
    var c = Math.round(tCut / fd) * fd, tIn = c - nOut * fd, tOut = c + nIn * fd;
    if (tIn < -fd / 2 || tOut > comp.duration + fd / 2)
        throw new Error("paperTear: " + nOut + " + " + nIn + " f around " + c + " s do not fit in the comp");
    var atCut = _ptOpt(opts, "atCut", 1 / 3);
    if (!(atCut >= 0.05 && atCut <= 0.95)) throw new Error("paperTear: atCut must be between 0.05 and 0.95, got " + atCut);

    var B = layerB;
    if (B.inPoint > tIn + fd / 2) _ptSetIn(B, tIn);
    if (B.inPoint > tIn + fd / 2) throw new Error("paperTear: shot B has no media before " + B.inPoint + " s (needs a handle back to " + tIn + " s)");
    if (B.outPoint < tOut - fd / 2) throw new Error("paperTear: shot B ends at " + B.outPoint + " s, before the tear is over (" + tOut + " s)");
    var A = layerA;
    if (A.inPoint > tIn + fd / 2) throw new Error("paperTear: shot A starts at " + A.inPoint + " s, after the tear starts (" + tIn + " s)");
    if (_ptOpt(opts, "precompose", true) && !_ptAligned(comp, A)) {
        A = _ptPrecompose(comp, A);
        var inner = A.source.layer(1);                             // the precomp layer itself can always extend
        if (inner.outPoint < tOut - fd / 2) throw new Error("paperTear: shot A has no media after " + inner.outPoint + " s (needs a handle to " + tOut + " s)");
    }

    var base = _ptOpt(opts, "name", "FX_TEAR");
    // the halves: copies of A that live tIn..tOut; the original A stops at tIn
    var mk = function (suffix) {
        var d = A.duplicate();
        d.name = base + "_" + suffix;
        if (d.outPoint < tOut) { try { d.outPoint = tOut; } catch (e) {} }
        if (d.outPoint < tOut - fd / 2) { d.remove(); throw new Error("paperTear: shot A has no media after " + d.outPoint + " s (needs a handle to " + tOut + " s)"); }
        _ptSetIn(d, tIn);
        d.outPoint = tOut;
        d.motionBlur = true;
        return d;
    };
    var H1 = mk(axis === "h" ? "top" : "left"), H2 = mk(axis === "h" ? "bottom" : "right");
    A.outPoint = tIn;
    if (B.inPoint < tIn - fd / 2) _ptSetIn(B, tIn);

    // the torn line in [u, w]: u along the tear, w across it
    var len = axis === "h" ? W : H, span = axis === "h" ? H : W;
    var rough = _ptOpt(opts, "rough", [17, 3.5]), seed = _ptOpt(opts, "seed", 11);
    var pad = 240 * sk, big = 2 * Math.max(W, H);
    var line = _ptLine(len, _ptOpt(opts, "at", 0.5) * span, _ptOpt(opts, "angle", -5), seed,
        rough[0] * sk, rough[1] * sk, Math.max(1, _ptOpt(opts, "step", 6) * sk), pad);
    var wMin = 1e9, wMax = -1e9;
    for (var i = 0; i < line.length; i++) {
        if (line[i][0] < 0 || line[i][0] > len) continue;          // only the part inside the frame matters
        wMin = Math.min(wMin, line[i][1]); wMax = Math.max(wMax, line[i][1]);
    }
    if (wMax <= 0 || wMin >= span) throw new Error("paperTear: the tear line misses the frame (at " + _ptOpt(opts, "at", 0.5) + ", angle " + _ptOpt(opts, "angle", -5) + ")");

    var u0 = -pad - big, u1 = len + pad + big;
    _ptMask(H1, _ptMap([[u0, -big], [u1, -big]].concat(_ptRev(line)), axis, 0), "TEAR");
    _ptMask(H2, _ptMap(line.concat([[u1, span + big], [u0, span + big]]), axis, 0), "TEAR");

    // paper edge strips inside each half along the tear, parented to their half
    var edgeW = _ptOpt(opts, "edge", 9) * sk, edges = [null, null], E1 = null, E2 = null;
    if (edgeW > 0) {
        var col = _ptOpt(opts, "edgeColor", [0.97, 0.96, 0.93]), ep = Math.round(pad);
        var strip = function (half, sign, sd, suffix) {
            var inl = _ptOffset(line, edgeW, edgeW, seed + sd, sign);
            var E = comp.layers.addSolid(col, base + "_edge_" + suffix, W + 2 * ep, H + 2 * ep, comp.pixelAspect, comp.duration);
            _ptSetIn(E, tIn);
            E.outPoint = tOut;
            E.motionBlur = true;
            _ptMask(E, _ptMap(line.concat(_ptRev(inl)), axis, ep), "EDGE");
            var rg = _ptAdd(E, "ADBE Roughen Edges", "TEAR Fibres");
            rg.property(3).setValue(3.5 * sk);                          // Border
            rg.property(4).setValue(0.6);                               // Edge Sharpness
            rg.property(6).setValue(18);                                // Scale
            rg.property(9).setValue(5);                                 // Complexity
            _ptShadow(E, "TEAR Edge Shadow", 0.35, sign < 0 ? (axis === "h" ? 180 : 90) : (axis === "h" ? 0 : 270), 3 * sk, 10 * sk);
            // fade the paper in over the first half of the gather, so frame tIn still looks like A
            var op = E.property("ADBE Transform Group").property("ADBE Opacity");
            op.setValueAtTime(tIn, 0);
            op.setValueAtTime(tIn + Math.max(1, Math.round(nOut / 2)) * fd, 100);
            E.moveBefore(half);
            E.parent = half;
            return E;
        };
        // first half lies on the smaller-w side, so its paper is pushed back toward -w
        E1 = strip(H1, -1, 3, axis === "h" ? "top" : "left");
        E2 = strip(H2, 1, 7, axis === "h" ? "bottom" : "right");
        edges = [E1, E2];
    }

    // shadows each half throws into the gap
    var shOp = _ptOpt(opts, "shadow", 0.45), shDist = 22 * sk / 2, shSoft = 70 * sk / 2;
    if (shOp > 0) {
        _ptShadow(H1, "TEAR Lift Shadow", shOp, axis === "h" ? 180 : 90, shDist, shSoft);
        _ptShadow(H2, "TEAR Lift Shadow", shOp, axis === "h" ? 0 : 270, shDist, shSoft);
    }

    // travel: far enough that every point of the half, its paper, rotation and shadow is off frame
    var rot = _ptOpt(opts, "rot", 7), drift = _ptOpt(opts, "drift", 80) * sk;
    var marg = (edgeW > 0 ? 2 * edgeW + 3.5 * sk : 0) + (shOp > 0 ? shDist + shSoft : 0) + 20 * sk;
    var swing = (len / 2) * Math.sin(Math.abs(rot) * Math.PI / 180) + (span / 2) * (1 - Math.cos(rot * Math.PI / 180));
    var d1 = wMax + marg + swing, d2 = (span - wMin) + marg + swing;
    var cx = W / 2, cy = H / 2;
    var vec = function (w, u) { return axis === "h" ? [u, w] : [w, u]; };
    var P1 = H1.property("ADBE Transform Group").property("ADBE Position"), P2 = H2.property("ADBE Transform Group").property("ADBE Position");
    var R1 = H1.property("ADBE Transform Group").property("ADBE Rotate Z"), R2 = H2.property("ADBE Transform Group").property("ADBE Rotate Z");
    var at = function (d, dr, f) { var v = vec(d * f, dr * f); return [cx + v[0], cy + v[1]]; };
    _ptTravel(P1, tIn, c, tOut, [cx, cy], at(-d1, -drift, atCut), at(-d1, -drift, 1));
    _ptTravel(P2, tIn, c, tOut, [cx, cy], at(d2, drift, atCut), at(d2, drift, 1));
    // turn away from each other: for "h" the top half lifts its left side, the bottom half drops it
    var r1 = axis === "h" ? -rot : rot;
    _ptTravel(R1, tIn, c, tOut, 0, r1 * atCut, r1);
    _ptTravel(R2, tIn, c, tOut, 0, -r1 * atCut, -r1);

    // B settles under the paper
    var settle = _ptOpt(opts, "settle", 106), lift = _ptOpt(opts, "lift", -0.7), S = null;
    if (settle !== 100 || lift !== 0) {
        S = comp.layers.addSolid([1, 1, 1], base + "_settle", W, H, comp.pixelAspect, comp.duration);
        S.adjustmentLayer = true;
        S.label = 3;
        _ptSetIn(S, tIn);
        S.outPoint = tOut;
        S.moveBefore(B);                                           // right over B
        if (settle !== 100) {
            var tr = _ptAdd(S, "ADBE Geometry2", "TEAR Settle");
            tr.property("ADBE Geometry2-0001").setValue([cx, cy]);
            tr.property("ADBE Geometry2-0002").setValue([cx, cy]);
            var sc = tr.property("ADBE Geometry2-0003");
            sc.setValueAtTime(tIn, settle);
            sc.setValueAtTime(tOut, 100);
            sc.setTemporalEaseAtKey(1, [new KeyframeEase(0, 33)], [new KeyframeEase(0, 33)]);
            sc.setTemporalEaseAtKey(2, [new KeyframeEase(0, 92)], [new KeyframeEase(0, 33)]);
        }
        if (lift !== 0) {
            var ex = _ptAdd(S, "ADBE Exposure2", "TEAR Lift").property("ADBE Exposure2-0003");
            ex.setValueAtTime(tIn, lift);
            ex.setValueAtTime(tOut, 0);
            ex.setTemporalEaseAtKey(1, [new KeyframeEase(0, 33)], [new KeyframeEase(0, 33)]);
            ex.setTemporalEaseAtKey(2, [new KeyframeEase(0, 92)], [new KeyframeEase(0, 33)]);
        }
    }

    // stacking, top to bottom: first half's paper, first half, second half's paper, second half, settle, B
    var top = (A.index < B.index) ? A : B;
    H1.moveBefore(top);
    if (E1) E1.moveBefore(H1);
    H2.moveAfter(H1);
    if (E2) E2.moveBefore(H2);
    if (S) S.moveBefore(B);

    return { halves: [H1, H2], edges: edges, settle: S, A: A, B: B, tIn: tIn, tCut: c, tOut: tOut, nOut: nOut, nIn: nIn,
        travel: [d1, d2], line: _ptMap(line, axis, 0) };
}
