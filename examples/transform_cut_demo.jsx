// transform_cut_demo.jsx : run with File > Scripts > Run Script File. Builds four demo comps, one per transformCut() type:
//   "transform cut slide demo"     a push upwards through a seamless tile, with directional blur
//   "transform cut spin demo"      a gentle 20 deg spin that keeps turning the same way through the cut
//   "transform cut zoomthru demo"  A dives in, B arrives from far away, with radial blur
//   "transform cut zoom demo"      the short zoom punch with a 2 f exposure kick
// The cut stays a plain hard cut; each move is one adjustment layer. Stock AE only. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/transform_cut.jsx"

(function () {
    app.beginUndoGroup("transform cut demo");
    try {
        var slide = demoShots("transform cut slide demo");
        transformCut(slide.comp, slide.tCut, "slide", {dir: "up"});             // "right", "left", "up" or "down"

        var spin = demoShots("transform cut spin demo");
        transformCut(spin.comp, spin.tCut, "spin", {rot: 20, scale: 110});      // leave the options out for 45 deg / 122 %

        var thru = demoShots("transform cut zoomthru demo");
        transformCut(thru.comp, thru.tCut, "zoomthru");                         // try {blur: 0} or {n: 20}

        var punch = demoShots("transform cut zoom demo");
        transformCut(punch.comp, punch.tCut, "zoom");                           // try {kick: 0} or {scale: 130, scaleIn: 80}

        slide.comp.openInViewer();
    } catch (e) {
        alert("transform cut demo: " + e.message);
    }
    app.endUndoGroup();
})();
