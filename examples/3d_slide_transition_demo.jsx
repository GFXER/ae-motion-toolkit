// 3d_slide_transition_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "3d slide demo"      slide3dTransition(): B drops in from above and grows to full size, fastest on the cut
//   "3d slide up demo"   the stack slides up instead, B starts deeper in Z, a longer move
// Both shots have to cover the whole move, so A is extended past the cut and B starts before it.
// Stock AE only (Motion Tile, CC Force Motion Blur). Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/3d_slide_transition.jsx"

(function () {
    // n frames before the cut, 2n after: give A and B the handles, then build the slide on the cut
    function slide(d, seconds, opts) {
        var fd = d.comp.frameDuration, n = Math.round(seconds / fd), bOut = d.B.outPoint;
        d.A.outPoint = d.tCut + 2 * n * fd;
        d.B.inPoint = d.tCut - n * fd;
        if (d.B.outPoint !== bOut) d.B.outPoint = bOut;    // AE 26.5: setting inPoint can drag outPoint along
        opts.N = n;
        var r = slide3dTransition(d.comp, d.A, d.B, d.tCut, opts);
        if (!r.master) throw new Error("the slide was not built, see the ExtendScript console");
    }
    app.beginUndoGroup("3d slide demo");
    try {
        var a = demoShots("3d slide demo");
        slide(a, 0.25, {});

        var b = demoShots("3d slide up demo");
        slide(b, 0.4, {dir: -1, depthK: 0.8});

        a.comp.openInViewer();
    } catch (e) {
        alert("3d slide demo: " + e.message);
    }
    app.endUndoGroup();
})();
