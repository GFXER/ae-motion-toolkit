// paper_tear_demo.jsx : run with File > Scripts > Run Script File. Builds a demo comp and puts a paper tear on the cut.
// Needs nothing but stock AE. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/paper_tear.jsx"

(function () {
    app.beginUndoGroup("paper tear demo");
    try {
        var d = demoShots("paper tear demo");
        d.comp.motionBlur = true;                      // the halves carry motion blur
        paperTear(d.comp, d.A, d.B, d.tCut);           // try {axis: "v"}, {angle: 12, seed: 4} or {n: 9}
        d.comp.openInViewer();
    } catch (e) {
        alert("paper tear demo: " + e.message);
    }
    app.endUndoGroup();
})();
