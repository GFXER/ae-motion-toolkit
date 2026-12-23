// a_blur_flash_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "blur flash demo"              blurFlash() with its defaults: vertical streaks, centred on the cut
//   "blur flash horizontal demo"   16:9, 10 f, horizontal streaks, the cut a third of the way in
// Warning: bright flash on the cut. Stock AE only. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/a_blur_flash.jsx"

(function () {
    app.beginUndoGroup("blur flash demo");
    try {
        var a = demoShots("blur flash demo");
        blurFlash(a.comp, a.tCut);

        var b = demoShots("blur flash horizontal demo", {w: 1920, h: 1080});
        blurFlash(b.comp, b.tCut, {frames: 10, dir: 90, peakFrac: 0.34});

        a.comp.openInViewer();
    } catch (e) {
        alert("blur flash demo: " + e.message);
    }
    app.endUndoGroup();
})();
