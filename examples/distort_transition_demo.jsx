// distort_transition_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "distort demo"         the full lens warp: bulge, wobble, radial smear and a 116 % push, peak on the cut
//   "distort subtle demo"  strength 0.6 with no rotation, for cuts where the full warp is too much
// Each warp is one adjustment layer over a plain hard cut; the shots are never moved. Stock AE only.
// Turn on the comp's motion blur switch to see the Transform shutter. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/distort_transition.jsx"

(function () {
    app.beginUndoGroup("distort transition demo");
    try {
        var full = demoShots("distort demo");
        distortTransition(full.comp, full.tCut);                         // 8 f out, 16 f settle at 30 fps

        var soft = demoShots("distort subtle demo");
        distortTransition(soft.comp, soft.tCut, {strength: 0.6, rot: 0}); // try {blur: 0} or {n: 20}

        full.comp.openInViewer();
    } catch (e) {
        alert("distort transition demo: " + e.message);
    }
    app.endUndoGroup();
})();
