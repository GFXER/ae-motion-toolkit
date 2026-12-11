// slat_wipe_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "slat wipe demo"        dark vertical slats close over the cut and open onto B while the set drifts left
//   "slat wipe paper demo"  wider paper-coloured horizontal slats, slower, drifting right
// The shots are never moved; the wipe is one solid on top, fully closed on the cut. Stock AE only. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/slat_wipe.jsx"

(function () {
    app.beginUndoGroup("slat wipe demo");
    try {
        var a = demoShots("slat wipe demo");
        slatWipe(a.comp, a.tCut);                            // 6 f to close, 12 f to open at 30 fps

        var b = demoShots("slat wipe paper demo");
        slatWipe(b.comp, b.tCut, {n: 10, width: 140, angle: 90, col: [0.95, 0.94, 0.92], dir: -1});

        a.comp.openInViewer();
    } catch (e) {
        alert("slat wipe demo: " + e.message);
    }
    app.endUndoGroup();
})();
