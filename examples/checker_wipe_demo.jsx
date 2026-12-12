// checker_wipe_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "checker wipe demo"       ink / paper tiles with red accents spin in from the top left, cut under full cover
//   "checker wipe mono demo"  two colours only, bigger tiles, shorter waves starting bottom right
// The frame never moves; the tiles are shape layers in their own precomp, which goes into the demo folder.
// Stock AE only. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/checker_wipe.jsx"

(function () {
    app.beginUndoGroup("checker wipe demo");
    try {
        var a = demoShots("checker wipe demo");
        checkerWipe(a.comp, a.tCut, {folder: a.comp.parentFolder});   // 16 f waves, 135 px tiles

        var b = demoShots("checker wipe mono demo");
        checkerWipe(b.comp, b.tCut, {folder: b.comp.parentFolder, accent: null, cell: 180, n: 12, dir: "br"});

        a.comp.openInViewer();
    } catch (e) {
        alert("checker wipe demo: " + e.message);
    }
    app.endUndoGroup();
})();
