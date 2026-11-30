// graph_lib.jsx - MEASURED ease curves as real AE keyframes (ES3).  2026-11-09
// Source: private study notes (not included) (curves measured off zine refs 72530/12275/38816
// with curve_fit.py (video-fx-tools repo), plus our house eases for comparison).
//
// Every family is a cubic bezier on NORMALISED value/time (x1,y1,x2,y2) - the same thing the AE value graph shows.
// Mapping to AE KeyframeEase (2 keys, v0 -> v1 over dur seconds, avg speed = (v1-v0)/dur):
//     key1 OUT : influence = x1*100,      speed = (y1/x1)       * avg
//     key2 IN  : influence = (1-x2)*100,  speed = ((1-y2)/(1-x2)) * avg      (negative = overshoot, AE-native)
// so a family with y1=0 and y2=1 is just "out x1*100 / in (1-x2)*100, speeds 0".
//
// API
//   glKey(prop, t0, t1, v0, v1, fam)         two keys + measured ease; v0/v1 numbers or arrays. returns prop
//   glKey3(prop, t0, tc, t1, v0, vc, v1, famA, famB)  through-cut move: key AT the cut with continuous speed
//   glExpr(fam, t0, t1, v0, v1)              expression fallback (bezier solver) - use for spatial overshoot, layers w/o keys
//   glHold(prop, times, values)              stepped hold keys (stickers / ransom letters / 2 f boil)
//   glStep(prop, fps)                        adds posterizeTime(fps) in front of the existing expression (stepped look)
//   glEaseInfo(fam, dv, dur)                 [outInfl, outSpeed, inInfl, inSpeed] for logging / Python parity
//   bezierEase(prop, k1, k2, curve)          ease an EXISTING key pair with a family name or [x1,y1,x2,y2]
//                                            (Flow / CSS cubic-bezier numbers). returns prop
//   bezierToAE(curve)                        [outInfl %, outSpeedRatio, inInfl %, inSpeedRatio]; ratio x avg speed = AE speed
//   aeToBezier(outInfl, outRatio, inInfl, inRatio)   the inverse: AE ease numbers -> [x1,y1,x2,y2]
//   aeKeysToBezier(prop, k1, k2, dim)        read the ease AE already has on two keys back as [x1,y1,x2,y2]
// Families: see GL_FAM below. Keep names in sync with tools/curve_fit.py FAMILIES.
// Pictures of every family and the conversion explained: docs/bezier_ease.md

var GL_FAM = {
    // --- measured on the zine refs (mean curve of each cluster, rms of the mean fit in brackets) ---
    zine_whip_entry:  [0.114, 0.625, 0.218, 0.962],  // after a cut: starts at peak speed, 72/90/97/100 % travel at 25/50/75/90 % time (0.3 %)
    zine_whip_exit:   [0.951, 0.009, 0.863, 0.374],  // into a cut: 1/6/20/49 % travel, peak speed ON the last frame (0.2 %)
    zine_snap_step:   [0.292, 0.809, 0.212, 1.039],  // 2-3 f snap zoom inside a held collage, ~2-6 % overshoot, 72/96/100/102 (0.9 %)
    through_cut_whip: [0.749, -0.092, 0.0, 1.196],   // one 2-key move spanning the cut, peak speed at ~40 % (1.8 %)
    ui_tilt_s:        [0.782, 0.16, 0.146, 1.039],   // lyric-app camera tilt/rotate, S-curve, peak 43 % (1.3 %)
    ios_scroll:       [0.384, 0.269, 0.006, 1.041],  // lyric line scroll, fast start, 1 % overshoot (1.2 %)
    droste_linear:    [0.382, 0.48, 0.653, 0.305],   // tunnel/Droste zoom keyed in %, gently accelerating (0.4 %)
    // --- reference / house curves (for A/B and old builders) ---
    expo_out:         [0.05, 0.75, 0.10, 1.0],       // house "80 % in 2-3 f"
    flow_051:         [0.51, 0.0, 0.0, 1.0],         // house Flow out 51 / in 100
    house_30_90:      [0.30, 0.0, 0.10, 1.0],        // house camera ease out 30 / in 90
    easy_ease:        [0.333, 0.0, 0.667, 1.0],      // AE F9 default
    linear:           [0.0, 0.0, 1.0, 1.0]
};

/**
 * A curve: either a GL_FAM family name ("expo_out") or a raw cubic bezier [x1, y1, x2, y2]
 * on normalised time (x) and value (y), the same four numbers Flow and CSS cubic-bezier() use.
 * @typedef {(string|number[])} GLCurve
 */

/**
 * Resolve a curve to its four bezier numbers.
 * @param {GLCurve} f  Family name or [x1, y1, x2, y2].
 * @returns {number[]} [x1, y1, x2, y2] (the GL_FAM array itself for names; do not mutate it).
 * @throws {Error} Unknown family name, or not a 4-element array.
 */
function glFam(f) {
    if (typeof f == "string") { if (!GL_FAM[f]) throw new Error("graph_lib: unknown family " + f); return GL_FAM[f]; }
    if (!f || typeof f != "object" || f.length != 4) throw new Error("graph_lib: a curve is a family name or [x1,y1,x2,y2]");
    return f;
}

// cubic-bezier(x1,y1,x2,y2) -> AE ease, independent of the move: speeds come back as RATIOS of the average speed
// (dv/dur), so the same four numbers work for any distance and duration. Influence is clamped to AE's 0.1..100 %.
// A handle with zero length (x1 = 0 or x2 = 1) has no defined speed; it gets speed 0 at 0.1 % influence, which AE
// draws as a straight start/end (the same as glEaseInfo always did).
/**
 * Convert a cubic bezier to AE temporal ease, independent of distance and duration.
 * @param {GLCurve} curve  Family name or [x1, y1, x2, y2]; x1 and x2 must be in 0..1.
 * @returns {number[]} [outInfluence %, outSpeedRatio, inInfluence %, inSpeedRatio].
 *   Influences are clamped to 0.1..100. Multiply a ratio by the average speed (dv / dur) to get the AE speed.
 * @throws {Error} x1 or x2 outside 0..1.
 */
function bezierToAE(curve) {
    var b = glFam(curve), x1 = b[0], y1 = b[1], x2 = b[2], y2 = b[3];
    if (!(x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1)) throw new Error("graph_lib: bezier x1/x2 must be in 0..1 (time cannot run backwards)");
    var i0 = Math.max(0.001, x1), i1 = Math.max(0.001, 1 - x2);
    var r0 = (x1 > 1e-4) ? y1 / i0 : 0, r1 = ((1 - x2) > 1e-4) ? (1 - y2) / i1 : 0;
    return [Math.min(100, Math.max(0.1, i0 * 100)), r0, Math.min(100, Math.max(0.1, i1 * 100)), r1];
}

// AE ease numbers (influence %, speed / average speed) -> [x1,y1,x2,y2]. Paste the result into Flow or CSS.
/**
 * Inverse of bezierToAE: AE ease numbers back to a cubic bezier.
 * @param {number} outInfl   Out influence of the first key, in % (0.1..100).
 * @param {number} outRatio  Out speed of the first key divided by the average speed.
 * @param {number} inInfl    In influence of the second key, in %.
 * @param {number} inRatio   In speed of the second key divided by the average speed.
 * @returns {number[]} [x1, y1, x2, y2].
 */
function aeToBezier(outInfl, outRatio, inInfl, inRatio) {
    var x1 = outInfl / 100, x2 = 1 - inInfl / 100;
    return [x1, outRatio * x1, x2, 1 - inRatio * (inInfl / 100)];
}

/**
 * AE ease numbers for one concrete move, for logging or comparing with the Python side.
 * @param {GLCurve} fam  Family name or [x1, y1, x2, y2].
 * @param {number} dv    Value change (v1 - v0) in property units; may be negative.
 * @param {number} dur   Duration in seconds (> 0).
 * @returns {number[]} [outInfluence %, outSpeed, inInfluence %, inSpeed], speeds in units per second.
 */
function glEaseInfo(fam, dv, dur) {
    var r = bezierToAE(fam), avg = dv / dur;
    return [r[0], r[1] * avg, r[2], r[3] * avg];
}

function glDims(prop) {
    var v = prop.value;
    if (prop.isSpatial) return 1;                                    // spatial: one ease along the path
    return (v instanceof Array) ? v.length : 1;
}

function glNum(v, k) { return (v instanceof Array) ? v[k] : v; }

function glPathLen(v0, v1) {
    if (!(v0 instanceof Array)) return v1 - v0;
    var s = 0; for (var k = 0; k < v0.length; k++) s += (v1[k] - v0[k]) * (v1[k] - v0[k]); return Math.sqrt(s);
}

// set the ease of key index ki: which = "out" | "in"; infl %, speeds per dim (array) -> keeps the other side untouched
function glSetSide(prop, ki, which, infl, speeds) {
    var n = glDims(prop), inE = prop.keyInTemporalEase(ki), outE = prop.keyOutTemporalEase(ki), a = [], b = [];
    for (var d = 0; d < n; d++) {
        var e = new KeyframeEase(speeds[d], infl);
        if (which == "out") { a.push(inE[d]); b.push(e); } else { a.push(e); b.push(outE[d]); }
    }
    prop.setInterpolationTypeAtKey(ki, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
    prop.setTemporalEaseAtKey(ki, a, b);
}

function glEaseSegment(prop, k1, k2, fam, v0, v1, dur) {
    v0 = prop.keyValue(k1); v1 = prop.keyValue(k2);            // real stored values (2D layers store [x,y,z] for scale)
    var n = glDims(prop), so = [], si = [], inf = null;
    for (var d = 0; d < n; d++) {
        var dv = prop.isSpatial ? Math.abs(glPathLen(v0, v1)) : (glNum(v1, d) - glNum(v0, d));
        if (Math.abs(dv) < 1e-9) dv = 1e-9;
        var e = glEaseInfo(fam, dv, dur); inf = e;
        var s0 = e[1], s1 = e[3];
        if (prop.isSpatial) { s0 = Math.abs(s0); s1 = Math.max(0, s1); }   // spatial speed is a magnitude (no overshoot -> use glExpr)
        so.push(s0); si.push(s1);
    }
    glSetSide(prop, k1, "out", inf[0], so);
    glSetSide(prop, k2, "in", inf[2], si);
}

/**
 * Add two keys and give the segment between them a measured ease.
 * Spatial properties get zeroed spatial tangents (straight path) and cannot overshoot here; use glExpr for that.
 * @param {Property} prop  Any keyable property (Position, Scale, Rotation, an effect slider...).
 * @param {number} t0      Time of the first key, seconds.
 * @param {number} t1      Time of the second key, seconds (> t0).
 * @param {(number|number[])} v0  Value at t0 (an array for multi-dimensional properties).
 * @param {(number|number[])} v1  Value at t1.
 * @param {GLCurve} fam    Family name or [x1, y1, x2, y2].
 * @returns {Property} prop, for chaining.
 */
function glKey(prop, t0, t1, v0, v1, fam) {
    var k1 = prop.addKey(t0); prop.setValueAtKey(k1, v0);
    var k2 = prop.addKey(t1); prop.setValueAtKey(k2, v1);
    k1 = prop.nearestKeyIndex(t0); k2 = prop.nearestKeyIndex(t1);
    if (prop.isSpatial) { try { prop.setSpatialTangentsAtKey(k1, [0, 0, 0], [0, 0, 0]); prop.setSpatialTangentsAtKey(k2, [0, 0, 0], [0, 0, 0]); } catch (e) {} }
    glEaseSegment(prop, k1, k2, fam, v0, v1, t1 - t0);
    return prop;
}

// key A (t0,v0) -> key C at the cut (tc,vc) -> key B (t1,v1). famA shapes A->C (use zine_whip_exit), famB shapes C->B
// (use zine_whip_entry). The cut key gets the SAME speed on both sides (continuous, no value pop) = mean of the two
// family speeds, so the graph peaks exactly on the cut frame like the reference.
/**
 * Three keys for a move that runs through a cut, with the speed continuous on the cut key.
 * @param {Property} prop  Keyable property.
 * @param {number} t0      Start time, seconds.
 * @param {number} tc      Cut time, seconds (t0 < tc < t1).
 * @param {number} t1      End time, seconds.
 * @param {(number|number[])} v0  Value at t0.
 * @param {(number|number[])} vc  Value on the cut.
 * @param {(number|number[])} v1  Value at t1.
 * @param {GLCurve} [famA="zine_whip_exit"]   Curve for t0 -> tc.
 * @param {GLCurve} [famB="zine_whip_entry"]  Curve for tc -> t1.
 * @returns {Property} prop, for chaining.
 */
function glKey3(prop, t0, tc, t1, v0, vc, v1, famA, famB) {
    var ka = prop.addKey(t0); prop.setValueAtKey(ka, v0);
    var kc = prop.addKey(tc); prop.setValueAtKey(kc, vc);
    var kb = prop.addKey(t1); prop.setValueAtKey(kb, v1);
    ka = prop.nearestKeyIndex(t0); kc = prop.nearestKeyIndex(tc); kb = prop.nearestKeyIndex(t1);
    glEaseSegment(prop, ka, kc, famA || "zine_whip_exit", v0, vc, tc - t0);
    glEaseSegment(prop, kc, kb, famB || "zine_whip_entry", vc, v1, t1 - tc);
    var n = glDims(prop), inE = prop.keyInTemporalEase(kc), outE = prop.keyOutTemporalEase(kc), a = [], b = [];
    for (var d = 0; d < n; d++) {
        var s = (inE[d].speed + outE[d].speed) / 2;
        a.push(new KeyframeEase(s, inE[d].influence)); b.push(new KeyframeEase(s, outE[d].influence));
    }
    prop.setTemporalEaseAtKey(kc, a, b);
    try { prop.setTemporalContinuousAtKey(kc, true); } catch (e) {}
    return prop;
}

// Ease keys that already exist (hand-keyed, or made by another script) with a family name or [x1,y1,x2,y2].
// k2 defaults to k1 + 1. Only the out side of k1 and the in side of k2 change, so a chain of keys can be eased
// segment by segment. Spatial properties cannot overshoot through temporal ease (y outside 0..1): use glExpr.
/**
 * Ease an existing key pair.
 * @param {Property} prop   Property that already has the keys.
 * @param {number} k1       Index of the first key (1-based, AE style).
 * @param {number} [k2=k1+1]  Index of the second key (> k1, <= prop.numKeys).
 * @param {GLCurve} curve   Family name or [x1, y1, x2, y2].
 * @returns {Property} prop, for chaining.
 * @throws {Error} The key indices do not name two existing keys in order.
 */
function bezierEase(prop, k1, k2, curve) {
    if (k2 === undefined || k2 === null) k2 = k1 + 1;
    if (k1 < 1 || k2 > prop.numKeys || k2 <= k1) throw new Error("graph_lib: bezierEase needs two keys, got " + k1 + ".." + k2 + " of " + prop.numKeys);
    glEaseSegment(prop, k1, k2, curve, null, null, prop.keyTime(k2) - prop.keyTime(k1));
    return prop;
}

// Read the ease AE has between keys k1 and k2 back as [x1,y1,x2,y2] (dimension dim, default 0; spatial props use
// the path length). Handy to copy a hand-made AE curve into Flow, CSS or GL_FAM. Returns null for a still segment.
/**
 * Read the ease between two existing keys back as a cubic bezier.
 * @param {Property} prop     Keyed property.
 * @param {number} k1         First key index (1-based).
 * @param {number} [k2=k1+1]  Second key index.
 * @param {number} [dim=0]    Dimension to read (0 = x). Ignored for spatial properties, which use the path length.
 * @returns {?number[]} [x1, y1, x2, y2], or null when the value does not change or the keys share a time.
 */
function aeKeysToBezier(prop, k1, k2, dim) {
    if (k2 === undefined || k2 === null) k2 = k1 + 1;
    var d = prop.isSpatial ? 0 : (dim || 0), v0 = prop.keyValue(k1), v1 = prop.keyValue(k2);
    var dv = prop.isSpatial ? Math.abs(glPathLen(v0, v1)) : (glNum(v1, d) - glNum(v0, d));
    var dur = prop.keyTime(k2) - prop.keyTime(k1);
    if (Math.abs(dv) < 1e-9 || dur <= 0) return null;
    var avg = dv / dur, o = prop.keyOutTemporalEase(k1)[d], i = prop.keyInTemporalEase(k2)[d];
    return aeToBezier(o.influence, o.speed / avg, i.influence, i.speed / avg);
}

/**
 * Build an expression that plays the curve without keys (solves the bezier by bisection each frame).
 * Use it where temporal ease cannot do the job: spatial overshoot, or layers that must stay key-free.
 * @param {GLCurve} fam  Family name or [x1, y1, x2, y2].
 * @param {number} t0    Start time, seconds (comp time of the layer).
 * @param {number} t1    End time, seconds (> t0).
 * @param {(number|number[])} v0  Start value.
 * @param {(number|number[])} v1  End value (same shape as v0).
 * @returns {string} Expression source; assign it to prop.expression.
 */
function glExpr(fam, t0, t1, v0, v1) {
    var b = glFam(fam);
    function lit(v) { if (!(v instanceof Array)) return String(v); var s = []; for (var k = 0; k < v.length; k++) s.push(String(v[k])); return "[" + s.join(",") + "]"; }
    return "var x1=" + b[0] + ",y1=" + b[1] + ",x2=" + b[2] + ",y2=" + b[3] + ";" +
        "function bz(t){var lo=0,hi=1,u=t;for(var k=0;k<28;k++){u=(lo+hi)/2;var x=3*(1-u)*(1-u)*u*x1+3*(1-u)*u*u*x2+u*u*u;if(x<t)lo=u;else hi=u;}" +
        "return 3*(1-u)*(1-u)*u*y1+3*(1-u)*u*u*y2+u*u*u;}" +
        "var t=clamp((time-" + t0 + ")/(" + (t1 - t0) + "),0,1);var a=" + lit(v0) + ",b=" + lit(v1) + ";a+(b-a)*bz(t);";
}

/**
 * Add stepped (hold) keys.
 * Note: every key on the property is set to HOLD afterwards, including keys that were there before.
 * @param {Property} prop  Keyable property.
 * @param {number[]} times  Key times in seconds.
 * @param {Array} values    One value per time (numbers or arrays).
 * @returns {Property} prop, for chaining.
 */
function glHold(prop, times, values) {
    for (var k = 0; k < times.length; k++) {
        var ki = prop.addKey(times[k]); prop.setValueAtKey(ki, values[k]);
    }
    for (var j = 1; j <= prop.numKeys; j++) prop.setInterpolationTypeAtKey(j, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
    return prop;
}

/**
 * Give a property a stepped look by putting posterizeTime(fps) in front of its expression
 * (or in front of "value" when it has none). Calling it twice adds a second posterizeTime line.
 * @param {Property} prop  Property to step.
 * @param {number} fps     Step rate, e.g. 12 for a 2-frame boil at 24 fps.
 * @returns {Property} prop, for chaining.
 */
function glStep(prop, fps) {
    var ex = prop.expression || "value";
    prop.expression = "posterizeTime(" + fps + ");\n" + ex;
    return prop;
}
