// grid_reveal.jsx : 3x3 grid transition between two layers, stock AE 3D layers + one camera. Not yet run in AE.
//   gridReveal   mode "in":    the next shot arrives as nine tiles that flip (or slide) in one after another over
//                              the outgoing shot, gaps close, and the grid lands as one full frame
//                mode "break": the outgoing shot cracks into nine tiles that open a gap, swing away in 3D and fade,
//                              uncovering the next shot, which settles from a slight zoom
//
// How it is built
//   The tiles live in their own precomp (MOD_GRID3_*) with its own camera, so your main comp never gets a camera.
//   Each tile is a copy of the shot's source layer with one rectangular mask; the mask Expansion makes the gaps.
//   The camera starts pushed back (mode "in") or pulls back (mode "break"), so the grid always has depth.
//   An adjustment layer under the grid dims, blurs and pushes the shot behind it ("in"), or settles the revealed
//   shot from 112 % with an exposure lift ("break").
//
// Timing (frames are given at 30 fps and scaled to the comp rate, minimum 1 f)
//   Tile k starts at open + k * stagger and lands tileDur later. "in" adds settle frames for the gaps to close.
//   Total length = open + 8 * stagger + tileDur (+ settle) + 1 f. Defaults: "in" 2 / 14 / 8 = 39 f,
//   "break" 4 + 2 / 14 = 35 f at 30 fps. Tiles land with an expo-out ease ("in") or leave with an expo-in ("break").
//
// Usage
//   #include "grid_reveal.jsx"
//   var r = gridReveal(comp, layerA, layerB, t);                    // "in", centre-out order, flip on Y
//   gridReveal(comp, layerA, layerB, t, {anim: "slide", order: "diag"});
//   gridReveal(comp, layerA, layerB, t, {gap: 6, gapColor: [1, 1, 1]}); // keep thin white gaps at the end
//   gridReveal(comp, layerA, layerB, t, {mode: "break", axis: "mix"});
//   // r.cut = the time the next shot plays on its own; put the hit sound there for "in", at t for "break".
//
// Layers: layerA = outgoing, layerB = incoming, both full-frame. A layer that is not a plain comp-size precomp
// (footage, effects, masks, keyed transforms, time remap, 3D) is precomposed first with all its attributes, so
// nothing is lost; use r.A / r.B afterwards. Give A and B at least the transition length of head / tail.
// The helper trims A's out point and B's in point.
// Sound: one soft card click per tile (9 quiet ticks), a low thud when the grid lands; no whoosh.

if (typeof LBL === "undefined") { var LBL = {CONTROL:1,TEXT:2,ADJ:3,SHAPE:4,LIGHT:5,MATTE:7,VIDEO:8,STILL:9,PRECOMP:10,GUIDE:12,AUDIO:15}; }

var GR_COUNT = 0;

/**
 * Option lookup: o[k] when it is set (not undefined or null), else the default.
 * @param {Object} [o]
 * @param {string} k
 * @param {*} d
 * @returns {*}
 */
function _grOpt(o, k, d) { return (o && o[k] !== undefined && o[k] !== null) ? o[k] : d; }

// frames given at 30 fps -> seconds in this comp, whole frames, at least 1 frame
/**
 * Frames given at 30 fps -> seconds in this comp, rounded to whole frames, at least 1 frame.
 * @param {CompItem} comp
 * @param {number} f30   Frames at 30 fps.
 * @returns {number}     Seconds.
 */
function _grT(comp, f30) {
    var fps = 1 / comp.frameDuration;
    return Math.max(1, Math.round(f30 * fps / 30)) * comp.frameDuration;
}

/**
 * Rounds a time to the nearest frame start.
 * @param {CompItem} comp
 * @param {number} t   Comp seconds.
 * @returns {number}
 */
function _grSnap(comp, t) { var fd = comp.frameDuration; return Math.round(t / fd) * fd; }

/**
 * Transform property by match name.
 * @param {Layer} L
 * @param {string} mn   e.g. "ADBE Position".
 * @returns {Property}
 */
function _grTP(L, mn) { return L.property("ADBE Transform Group").property(mn); }

// AE 26.5: setting inPoint can drag the out point with it; put it back
/**
 * Sets a layer's in point and puts the out point back if AE dragged it along (AE 26.5 behaviour).
 * @param {Layer} L
 * @param {number} t    New in point, seconds in the layer's comp.
 * @returns {Layer}     L.
 */
function _grIn(L, t) { var o = L.outPoint; L.inPoint = t; if (Math.abs(L.outPoint - o) > 0.0001 && o > t) L.outPoint = o; return L; }

/**
 * Tile visiting order on the 3x3 grid (indices 0..8, row by row from the top left).
 * @param {string} kind "center" (centre, edges, corners) | "diag" | "rows" | "random"
 * @param {number} [seed=5] seed for "random"
 * @returns {number[]} nine indices
 */
function grOrder(kind, seed) {
    if (kind === "diag") return [0, 1, 3, 2, 4, 6, 5, 7, 8];
    if (kind === "rows") return [0, 1, 2, 3, 4, 5, 6, 7, 8];
    if (kind === "random") {
        var x = (seed || 5) % 233280, o = [0, 1, 2, 3, 4, 5, 6, 7, 8], i, j, tmp;
        for (i = 8; i > 0; i--) { x = (x * 9301 + 49297) % 233280; j = Math.floor(x / 233280 * (i + 1)); tmp = o[i]; o[i] = o[j]; o[j] = tmp; }
        return o;
    }
    return [4, 1, 5, 7, 3, 2, 8, 6, 0];
}

/**
 * Number of KeyframeEase entries a property takes: 1 for spatial and 1D properties, else 2 or 3.
 * @param {Property} p
 * @returns {number}
 */
function _grDims(p) {
    var t = p.propertyValueType;
    if (t === PropertyValueType.TwoD_SPATIAL || t === PropertyValueType.ThreeD_SPATIAL) return 1;
    if (t === PropertyValueType.TwoD) return 2;
    if (t === PropertyValueType.ThreeD) return 3;
    return 1;
}

// keys [[t, v], ...]; mode "lin" | "out" (expo-out) | "in" (expo-in) | "smooth" (out 30 / in 90)
/**
 * Sets keys [[t, v], ...] and eases them. "lin" = linear keys; "out" = expo-out (0.1 % out, 100 % in);
 * "in" = expo-in (100 % out, 0.1 % in); "smooth" = 30 % out / 90 % in; anything else 33/33. First and last key
 * get 33 % on their outer side. 3D spatial keys get straight (zero) spatial tangents.
 * @param {Property} p
 * @param {Array<Array>} keys   [[time, value], ...], times in the property's comp seconds.
 * @param {string} mode         "lin" | "out" | "in" | "smooth".
 * @returns {Property}          p.
 */
function _grAnim(p, keys, mode) {
    var i, k, n = _grDims(p), e0, e1, q, inf;
    for (i = 0; i < keys.length; i++) p.setValueAtTime(keys[i][0], keys[i][1]);
    if (mode === "lin") {
        for (i = 0; i < keys.length; i++) {
            k = p.nearestKeyIndex(keys[i][0]);
            p.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
        }
        return p;
    }
    inf = {out: [0.1, 100], "in": [100, 0.1], smooth: [30, 90]}[mode] || [33, 33];
    for (i = 0; i < keys.length; i++) {
        k = p.nearestKeyIndex(keys[i][0]);
        e0 = []; e1 = [];
        for (q = 0; q < n; q++) {
            e0.push(new KeyframeEase(0, (i > 0) ? inf[1] : 33));
            e1.push(new KeyframeEase(0, (i < keys.length - 1) ? inf[0] : 33));
        }
        p.setTemporalEaseAtKey(k, e0, e1);
        if (n === 1 && p.propertyValueType === PropertyValueType.ThreeD_SPATIAL) {
            try { p.setSpatialTangentsAtKey(k, [0, 0, 0], [0, 0, 0]); } catch (e) {}   // straight paths, no arcs
        }
    }
    return p;
}

// a plain comp-size precomp with untouched transforms can be reused as is; anything else is precomposed
/**
 * True when L is a comp-size precomp with no effects, masks, time remap, stretch, 3D, transform keys, centred
 * anchor/position, 100 % scale, 0 rotation and full opacity, so its source can be reused as is.
 * @param {CompItem} comp
 * @param {AVLayer} L
 * @returns {boolean}
 */
function _grIsPlain(comp, L) {
    try {
        if (!(L.source instanceof CompItem)) return false;
        if (L.source.width !== comp.width || L.source.height !== comp.height) return false;
        if (L.property("ADBE Effect Parade").numProperties > 0 || L.property("ADBE Mask Parade").numProperties > 0) return false;
        if (L.timeRemapEnabled || L.stretch !== 100 || L.threeDLayer) return false;
        var a = _grTP(L, "ADBE Anchor Point"), p = _grTP(L, "ADBE Position"), s = _grTP(L, "ADBE Scale");
        var r = _grTP(L, "ADBE Rotate Z"), o = _grTP(L, "ADBE Opacity");
        if (a.numKeys || p.numKeys || s.numKeys || r.numKeys || o.numKeys) return false;
        if (Math.abs(a.value[0] - comp.width / 2) > 0.5 || Math.abs(a.value[1] - comp.height / 2) > 0.5) return false;
        if (Math.abs(p.value[0] - comp.width / 2) > 0.5 || Math.abs(p.value[1] - comp.height / 2) > 0.5) return false;
        if (Math.abs(s.value[0] - 100) > 0.01 || Math.abs(s.value[1] - 100) > 0.01 || Math.abs(r.value) > 0.01) return false;
        return o.value >= 99.9;
    } catch (e) { return false; }
}

/**
 * Returns L if it is plain (see _grIsPlain), else precomposes it with all attributes into "PC_<name>" (VID_/PC_/IMG_
 * prefix dropped), restores its in/out points, labels it PRECOMP and gives the inner layer 1 s / 2 s of extra
 * head/tail where the media allows.
 * @param {CompItem} comp
 * @param {AVLayer} L
 * @returns {AVLayer}   L or the new precomp layer at the same index.
 */
function _grAsComp(comp, L) {
    if (_grIsPlain(comp, L)) return L;
    var idx = L.index, inP = L.inPoint, outP = L.outPoint;
    var pc = comp.layers.precompose([idx], "PC_" + L.name.replace(/^(VID_|PC_|IMG_)/, ""), true);
    var NL = comp.layer(idx);
    NL.inPoint = inP; NL.outPoint = outP; NL.label = LBL.PRECOMP;
    try { var inner = pc.layer(1); inner.inPoint = Math.max(0, inner.inPoint - 1); inner.outPoint = Math.min(pc.duration, inner.outPoint + 2); } catch (e) {}
    return NL;
}

/**
 * 3x3 grid transition: the next shot flips in as nine tiles ("in"), or the outgoing shot breaks into nine tiles
 * that swing away in 3D ("break"). Stock AE only; the tiles and their camera live in their own precomp.
 * Frame options are frames at 30 fps (scaled to the comp rate); pixel options are pixels at 1080 wide.
 * @param {CompItem} comp main comp
 * @param {AVLayer} A outgoing full-frame layer (precomposed if it is not a plain comp-size precomp)
 * @param {AVLayer} B incoming full-frame layer (same)
 * @param {number} t start time in seconds (snapped to a frame)
 * @param {Object} [opts]
 * @param {string} [opts.mode="in"] "in" | "break"
 * @param {string} [opts.order] tile order, see grOrder(); default "center" for "in", "diag" for "break"
 * @param {number} [opts.seed=5] seed for order "random"
 * @param {number} [opts.stagger=2] frames between tile starts
 * @param {number} [opts.tileDur=14] frames each tile moves
 * @param {number} [opts.settle=8] "in" only: frames for the gaps to close after the last tile lands
 * @param {number} [opts.open=4] "break" only: frames for the cracks to open before tiles leave
 * @param {string} [opts.anim="flip"] "in" only: "flip" (rotate 100 deg + fly from depth) | "slide" (fly in from outside)
 * @param {string} [opts.axis="y"] flip axis: "y" | "x" | "mix" (alternates)
 * @param {number} [opts.push] camera travel in px; default 350 ("in") / 260 ("break")
 * @param {number} [opts.camRot=0] "in" only: camera roll in degrees at the start, settles to 0
 * @param {number} [opts.gapStart=18] gap between tiles while they move, px
 * @param {number} [opts.gap=0] gap that stays after landing ("in"), px; 0 = seamless full frame
 * @param {number[]} [opts.gapColor=null] "in" only: RGB 0-1 solid that fills the gaps at the end, or null
 * @param {number} [opts.gridRotY=-28] "break" only: whole-grid Y turn while tiles leave, degrees
 * @param {number} [opts.gridRotX=10] "break" only: whole-grid X turn, degrees
 * @param {FolderItem} [opts.folder] folder for the tile precomp (default: project root)
 * @returns {{module: CompItem, layer: AVLayer, adj: AVLayer, tiles: AVLayer[], A: AVLayer, B: AVLayer, dur: number, cut: number}}
 *   cut = the time from which only B plays (t + dur for "in", t for "break")
 */
function gridReveal(comp, A, B, t, opts) {
    GR_COUNT++;
    var mode = _grOpt(opts, "mode", "in"), isIn = (mode !== "break");
    var W = comp.width, H = comp.height, fd = comp.frameDuration, px = W / 1080, k;
    t = _grSnap(comp, t);
    A = _grAsComp(comp, A); B = _grAsComp(comp, B);

    var stg = _grT(comp, _grOpt(opts, "stagger", 2)), td = _grT(comp, _grOpt(opts, "tileDur", 14));
    var settle = isIn ? _grT(comp, _grOpt(opts, "settle", 8)) : 0;
    var open = isIn ? 0 : _grT(comp, _grOpt(opts, "open", 4));
    var gap0 = _grOpt(opts, "gapStart", 18) * px, gapF = _grOpt(opts, "gap", 0) * px;
    var order = grOrder(_grOpt(opts, "order", isIn ? "center" : "diag"), _grOpt(opts, "seed", 5));
    var span = open + stg * 8 + td, dur = span + settle + fd;
    var Z = 1500 * px, push = _grOpt(opts, "push", isIn ? 350 : 260) * px;
    var axisOpt = _grOpt(opts, "axis", "y"), anim = _grOpt(opts, "anim", "flip");

    var M = app.project.items.addComp("MOD_GRID3_" + mode.toUpperCase() + "_" + GR_COUNT, W, H, comp.pixelAspect, dur, 1 / fd);
    if (opts && opts.folder) M.parentFolder = opts.folder;
    M.bgColor = [0, 0, 0]; M.motionBlur = true; M.shutterAngle = 180; M.shutterPhase = -90;

    var cam = M.layers.addCamera("CTRL_CAM", [W / 2, H / 2]);
    cam.autoOrient = AutoOrientType.NO_AUTO_ORIENT;
    cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(Z);
    _grTP(cam, "ADBE Position").setValue([W / 2, H / 2, -Z]);
    cam.label = LBL.CONTROL;

    var NUL = M.layers.addNull(dur);
    NUL.name = "CTRL_GRID"; NUL.threeDLayer = true; NUL.label = LBL.CONTROL; NUL.enabled = false;
    _grTP(NUL, "ADBE Anchor Point").setValue([50, 50, 0]);
    _grTP(NUL, "ADBE Position").setValue([W / 2, H / 2, 0]);

    if (isIn && opts && opts.gapColor) {
        var BK = M.layers.addSolid(opts.gapColor, "SHP_GRID_GAPS", W, H, 1, dur);
        BK.threeDLayer = true; BK.label = LBL.SHAPE;
        _grTP(BK, "ADBE Position").setValue([W / 2, H / 2, 4]);
        _grAnim(_grTP(BK, "ADBE Opacity"), [[span - _grT(comp, 1), 0], [span + _grT(comp, 2), 100]], "lin");
    }

    var SRC = isIn ? B : A, tw = W / 3, th = H / 3, tiles = [];
    for (k = 0; k < 9; k++) {
        var idx = order[k], r = Math.floor(idx / 3), c = idx % 3, cx = (c + 0.5) * tw, cy = (r + 0.5) * th;
        var L = M.layers.add(SRC.source);
        L.name = "PC_TILE_" + r + c; L.label = LBL.PRECOMP;
        L.startTime = SRC.startTime - t; L.inPoint = 0; L.outPoint = dur;
        try { L.audioEnabled = false; } catch (e) {}
        L.threeDLayer = true; L.motionBlur = true;

        var m = L.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
        m.name = "TILE";
        var sh = new Shape();
        sh.vertices = [[c * tw, r * th], [(c + 1) * tw, r * th], [(c + 1) * tw, (r + 1) * th], [c * tw, (r + 1) * th]];
        sh.closed = true;
        m.property("ADBE Mask Shape").setValue(sh);
        var ex = m.property("ADBE Mask Offset");

        _grTP(L, "ADBE Anchor Point").setValue([cx, cy, 0]);
        _grTP(L, "ADBE Position").setValue([cx, cy, 0]);
        L.parent = NUL;                                   // AE keeps the world position; Position is now in null space
        tiles.push(L);

        var pos = _grTP(L, "ADBE Position"), rest = pos.value, sgn = (k % 2) ? 1 : -1;
        var rx = rest[0], ry = rest[1], rz = rest[2] || 0;
        var axis = (axisOpt === "mix") ? ((k % 2) ? "y" : "x") : axisOpt;
        var rot = _grTP(L, (axis === "x") ? "ADBE Rotate X" : "ADBE Rotate Y");

        if (isIn) {
            var s0 = k * stg, s1 = s0 + td;
            _grIn(L, s0);
            _grAnim(_grTP(L, "ADBE Opacity"), [[s0, 0], [s0 + _grT(comp, 2), 100]], "lin");
            if (anim === "slide") {
                var dx = c - 1, dy = r - 1; if (dx === 0 && dy === 0) dy = 1;
                _grAnim(pos, [[s0, [rx + dx * tw * 1.25, ry + dy * th * 1.25, rz + 450 * px]], [s1, [rx, ry, rz]]], "out");
            } else {
                _grAnim(rot, [[s0, 100 * sgn], [s1, 0]], "out");
                _grAnim(pos, [[s0, [rx, ry, rz + 850 * px]], [s1, [rx, ry, rz]]], "out");
            }
            // gap while moving, then close it (+1.5 px overlap hides seams) or keep the final gap
            _grAnim(ex, [[0, -gap0 / 2], [span, -gap0 / 2], [span + settle, (gapF > 0) ? -gapF / 2 : 1.5]], "smooth");
        } else {
            var b0 = open + k * stg, b1 = b0 + td;
            _grAnim(ex, [[0, 0], [open, -gap0 / 2]], "out");
            _grAnim(rot, [[b0, 0], [b1, 95 * sgn]], "in");
            _grAnim(pos, [[b0, [rx, ry, rz]], [b1, [rx + (c - 1) * tw * 0.35, ry + (r - 1) * th * 0.25, rz + 1050 * px]]], "in");
            _grAnim(_grTP(L, "ADBE Opacity"), [[b1 - _grT(comp, 4), 100], [b1, 0]], "lin");
            L.outPoint = b1 + fd;
        }
    }

    var cp = _grTP(cam, "ADBE Position");
    if (isIn) {
        _grAnim(cp, [[0, [W / 2, H / 2, -(Z + push)]], [span + settle, [W / 2, H / 2, -Z]]], "smooth");
        var camRot = _grOpt(opts, "camRot", 0);
        if (camRot) _grAnim(_grTP(cam, "ADBE Rotate Z"), [[0, camRot], [span + settle, 0]], "smooth");
    } else {
        _grAnim(cp, [[0, [W / 2, H / 2, -Z]], [span, [W / 2, H / 2, -(Z + push)]]], "smooth");
        _grAnim(_grTP(NUL, "ADBE Rotate Y"), [[open, 0], [span, _grOpt(opts, "gridRotY", -28)]], "in");
        _grAnim(_grTP(NUL, "ADBE Rotate X"), [[open, 0], [span, _grOpt(opts, "gridRotX", 10)]], "in");
    }

    // the grid precomp goes above both shots
    var ML = comp.layers.add(M);
    ML.name = "PC_GRID3_" + GR_COUNT; ML.label = LBL.PRECOMP;
    ML.startTime = t; ML.inPoint = t; ML.outPoint = t + dur;
    ML.moveBefore((A.index < B.index) ? A : B);

    var ADJ = comp.layers.addSolid([1, 1, 1], "ADJ_GRID_" + GR_COUNT, W, H, 1, comp.duration);
    ADJ.adjustmentLayer = true; ADJ.label = LBL.ADJ;
    ADJ.inPoint = t; ADJ.outPoint = t + dur;
    ADJ.moveAfter(ML);
    var fx = ADJ.property("ADBE Effect Parade");
    if (isIn) {
        // A is still on screen under the arriving tiles: push it, blur it, dim it
        A.outPoint = t + dur; _grIn(B, t + dur);
        var tf = fx.addProperty("ADBE Geometry2"); tf.name = "GR Push";
        var bl = fx.addProperty("ADBE Camera Lens Blur"); bl.name = "GR Blur";
        var xp = fx.addProperty("ADBE Exposure2"); xp.name = "GR Dim";
        var ramp = _grT(comp, 12);
        _grAnim(fx.property("GR Push").property("ADBE Geometry2-0003"), [[t, 100], [t + dur, 107]], "smooth");
        _grAnim(fx.property("GR Blur").property("ADBE Camera Lens Blur-0001"), [[t, 0], [t + ramp, 11 * px]], "smooth");
        _grAnim(fx.property("GR Dim").property("ADBE Exposure2-0003"), [[t, 0], [t + ramp, -1.1]], "smooth");
    } else {
        // B is uncovered behind the leaving tiles: settle it from 112 % and lift it out of the dark
        A.outPoint = t; if (B.inPoint > t) _grIn(B, t);
        var st = fx.addProperty("ADBE Geometry2"); st.name = "GR Settle";
        var lf = fx.addProperty("ADBE Exposure2"); lf.name = "GR Lift";
        fx.property("GR Settle").property("ADBE Geometry2-0009").setValue(0);      // own shutter angle
        fx.property("GR Settle").property("ADBE Geometry2-0010").setValue(180);
        _grAnim(fx.property("GR Settle").property("ADBE Geometry2-0003"), [[t, 112], [t + dur, 100]], "smooth");
        _grAnim(fx.property("GR Lift").property("ADBE Exposure2-0003"), [[t, -0.9], [t + dur, 0]], "smooth");
    }

    return {module: M, layer: ML, adj: ADJ, tiles: tiles, A: A, B: B, dur: dur, cut: isIn ? t + dur : t};
}
