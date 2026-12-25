// a_flicker_inserts_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "flicker inserts demo"   flickerInserts(): all five kinds before the cut, 10 f apart, in the order
//                            invert, blue ghost, black gap (2 f), white overexposure (2 f), red frame
//   "crt off demo"           crtOff(): shot A switches off like an old TV over the 6 frames before the cut
// The inserts are spread out so each kind can be seen; in an edit they sit right on or next to a cut.
// Warning: single-frame flashes. The switch-off uses stock Glow, else Sapphire, else no glow. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/a_flicker_inserts.jsx"

(function () {
    app.beginUndoGroup("flicker inserts demo");
    try {
        var a = demoShots("flicker inserts demo"), fd = a.comp.frameDuration;
        flickerInserts(a.comp, [
            [a.tCut - 42 * fd, "I", 1],
            [a.tCut - 32 * fd, "U", 1],
            [a.tCut - 22 * fd, "K", 2],
            [a.tCut - 12 * fd, "W", 2],
            [a.tCut - 2 * fd, "R", 1]
        ]);

        var b = demoShots("crt off demo");
        b.comp.bgColor = [0, 0, 0];                        // shows around the squashed picture
        crtOff(b.comp, b.tCut - 6 * b.comp.frameDuration);

        a.comp.openInViewer();
    } catch (e) {
        alert("flicker inserts demo: " + e.message);
    }
    app.endUndoGroup();
})();
