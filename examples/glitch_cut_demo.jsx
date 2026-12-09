// glitch_cut_demo.jsx : run with File > Scripts > Run Script File. Builds a demo comp and puts a glitch hit on the cut.
// Needs nothing but stock AE. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/glitch_cut.jsx"

(function () {
    app.beginUndoGroup("glitch cut demo");
    try {
        var d = demoShots("glitch cut demo");
        glitchCut(d.comp, d.A, d.B, d.tCut);           // try {n: 6, step: 2} or {split: 0}
        d.comp.openInViewer();
    } catch (e) {
        alert("glitch cut demo: " + e.message);
    }
    app.endUndoGroup();
})();
