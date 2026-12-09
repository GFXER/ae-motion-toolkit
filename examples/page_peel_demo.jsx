// page_peel_demo.jsx : run with File > Scripts > Run Script File. Builds a demo comp and peels shot A off from the
// bottom-right corner on the cut, showing shot B underneath.
// Needs CC Page Turn (ships with AE). Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/page_peel.jsx"

(function () {
    app.beginUndoGroup("page peel demo");
    try {
        var d = demoShots("page peel demo");
        // the demo shots are comp-sized and untransformed, so A is not precomposed; the peel starts on the cut
        pagePeel(d.comp, d.A, d.tCut, {layerB: d.B});          // try {corner: "tl", dur: 40} or {shadow: false, lift: 0}
        d.comp.openInViewer();
    } catch (e) {
        alert("page peel demo: " + e.message);
    }
    app.endUndoGroup();
})();
