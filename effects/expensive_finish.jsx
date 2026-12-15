// expensive_finish.jsx : NaughtyyJuan "expensive" finish micro-stack (S_Glow -> S-curve -> Sharpen 13 [+ grain]).
// Guide: private study notes (not included)
// Curves is not scriptable, so Brightness & Contrast stands in for the S-curve. Place UNDER the GRADE layer.
//
// Usage:
//   #include "expensive_finish.jsx"
//   var L = expensiveFinish(comp, {contrast: 10, sharpen: 13, grain: 1.6, glowMix: 15});
//   opts.grain 0 = no grain (use when the grade already has grain). Returns the ADJ layer. Not yet run in AE.

if (typeof LBL === "undefined") { var LBL = {CONTROL:1,TEXT:2,ADJ:3,SHAPE:4,LIGHT:5,MATTE:7,VIDEO:8,STILL:9,PRECOMP:10,GUIDE:12,AUDIO:15}; }

/**
 * Option lookup: o[k] when it is defined, else the default.
 * @param {Object} [o]  Options object (may be null/undefined).
 * @param {string} k    Key.
 * @param {*} d         Default.
 * @returns {*}
 */
function _efo(o, k, d) { return (o && o[k] !== undefined) ? o[k] : d; }

/**
 * "Expensive" finish micro-stack on one full-comp adjustment layer: glow -> Brightness & Contrast (stands in for
 * the S-curve, Curves is not scriptable) -> Sharpen [-> mono Noise]. Place it under the grade layer.
 * Glow is S_Glow (only its mix is set, tune the rest in the UI); without Sapphire it falls back to stock Glow
 * (threshold 86 %, radius 90, intensity 0.12) and logs why.
 * @param {CompItem} comp
 * @param {Object} [opts]
 * @param {number} [opts.contrast=10]  Brightness & Contrast "Contrast".
 * @param {number} [opts.sharpen=13]   Sharpen amount.
 * @param {number} [opts.grain=0]      Noise amount in % (mono, clipping on); 0 = no Noise effect (use 0 when the
 *                                     grade already has grain).
 * @param {number} [opts.glowMix=15]   S_Glow strength in %; written as "Mix with Orig" = 1 - glowMix/100.
 *                                     Ignored on the stock Glow fallback.
 * @returns {AVLayer} The adjustment layer (ADJ_FINISH).
 */
function expensiveFinish(comp, opts) {
    var adj = comp.layers.addSolid([1, 1, 1], "ADJ_FINISH", comp.width, comp.height, comp.pixelAspect, comp.duration);
    adj.adjustmentLayer = true; adj.label = LBL.ADJ;
    var fx = adj.property("ADBE Effect Parade");
    var saph = true;
    try { fx.addProperty("S_Glow"); } catch (e) { saph = false; $.writeln("expensiveFinish: S_Glow missing, stock Glow: " + String(e.message) + " L" + e.line); fx.addProperty("ADBE Glo2"); }
    fx.addProperty("ADBE Brightness & Contrast 2");
    fx.addProperty("ADBE Sharpen");
    var g = _efo(opts, "grain", 0);
    if (g > 0) fx.addProperty("ADBE Noise");
    // fetch AFTER all adds
    var glow = fx.property(1), bc = fx.property(2), sh = fx.property(3);
    if (saph) {
        // S_Glow param names vary by version: only the effect mix is set; tune brightness/width in the UI
        try { glow.property("Mix with Orig").setValue(1 - _efo(opts, "glowMix", 15) / 100); } catch (e2) { $.writeln("S_Glow mix: " + String(e2.message) + " L" + e2.line); }
    } else {
        glow.property(2).setValue(86);     // threshold %
        glow.property(3).setValue(90);     // radius
        glow.property(4).setValue(0.12);   // intensity
    }
    bc.property(2).setValue(_efo(opts, "contrast", 10));   // contrast
    sh.property(1).setValue(_efo(opts, "sharpen", 13));
    if (g > 0) { var nz = fx.property(4); nz.property(1).setValue(g); nz.property(2).setValue(0); nz.property(3).setValue(1); } // amount, mono, clipping ON
    return adj;
}
