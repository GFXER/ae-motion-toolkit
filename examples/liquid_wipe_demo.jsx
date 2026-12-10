// liquid_wipe_demo.jsx : run with File > Scripts > Run Script File. Builds three demo comps:
//   "liquid wipe demo"        liquidWipe() on the cut: B rises over A from the bottom with a wobbling edge
//   "blob wipe demo"          dir "blob": B swells out of a point in the lower right until it covers the frame
//   "blob wipe closing demo"  the same map turned round: B closes in from the edges onto the centre
// The map comps land in the demo folder too. Stock AE only; needs English effect property names. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/liquid_wipe.jsx"

(function () {
    app.beginUndoGroup("liquid wipe demo");
    try {
        var a = demoShots("liquid wipe demo"), folder = a.comp.parentFolder;
        liquidWipe(a.comp, a.A, a.B, a.tCut, {folder: folder});      // try {dir: "right"} or {noise: 100, soft: 38}

        var b = demoShots("blob wipe demo");
        liquidWipe(b.comp, b.A, b.B, b.tCut, {dir: "blob", origin: [b.comp.width * 0.75, b.comp.height * 0.8], cover: 0.35, folder: folder});

        var c = demoShots("blob wipe closing demo");
        liquidWipe(c.comp, c.A, c.B, c.tCut, {dir: "blob", closing: true, seed: 90, folder: folder});

        a.comp.openInViewer();
    } catch (e) {
        alert("liquid wipe demo: " + e.message);
    }
    app.endUndoGroup();
})();
