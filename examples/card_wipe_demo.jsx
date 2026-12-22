// card_wipe_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "card wipe demo"        cardWipe() with its defaults: 16 x 9 cards flipping on X from the top, bell speed curve
//   "card wipe 16:9 demo"   landscape, 6 x 8 bigger cards flipping on Y, front-loaded 1:2 curve, calmer jitter
// The wipe runs across the edit, so shot A is extended past the cut to the end of the wipe.
// Stock AE only; parameters are found by their English names. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/card_wipe.jsx"

(function () {
    // centre the wipe on the cut and give A the handle it needs
    function wipe(d, seconds, opts) {
        var fd = d.comp.frameDuration, half = Math.round(seconds / 2 / fd);
        d.A.outPoint = d.tCut + half * fd;
        cardWipe(d.comp, d.A, d.B, d.tCut - half * fd, 2 * half, opts);
    }
    app.beginUndoGroup("card wipe demo");
    try {
        var a = demoShots("card wipe demo");
        wipe(a, 0.8, {});

        var b = demoShots("card wipe 16:9 demo", {w: 1920, h: 1080});
        wipe(b, 1.2, {rows: 6, cols: 8, axis: 2, peakFrac: 1 / 3, jitter: [0.1, 0.15, 0.3, 5]});

        a.comp.openInViewer();
    } catch (e) {
        alert("card wipe demo: " + e.message);
    }
    app.endUndoGroup();
})();
