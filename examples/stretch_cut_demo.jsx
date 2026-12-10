// stretch_cut_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "stretch cut demo"       stretchCut() on the cut: A smears to the right, B is pulled back out of the same smear
//   "stretch cut flip demo"  a vertical stretch that turns round on the cut (flipB), from a line above the middle
// The cut stays a plain hard cut; the whole move is one adjustment layer. Stock AE only. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/stretch_cut.jsx"

(function () {
    app.beginUndoGroup("stretch cut demo");
    try {
        var a = demoShots("stretch cut demo");
        stretchCut(a.comp, a.tCut);                          // try {n: 18}, {dir: 270} or {peak: 70, blur: 0}

        var b = demoShots("stretch cut flip demo");
        stretchCut(b.comp, b.tCut, {dir: 0, flipB: true, center: [0.5, 0.35]});

        a.comp.openInViewer();
    } catch (e) {
        alert("stretch cut demo: " + e.message);
    }
    app.endUndoGroup();
})();
