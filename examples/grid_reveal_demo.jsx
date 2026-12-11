// grid_reveal_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "grid reveal in demo"     B flips in as nine tiles over a dimmed A and lands as one frame (39 f at 30 fps)
//   "grid reveal break demo"  A cracks into nine tiles on the cut and swings away in 3D off B (35 f at 30 fps)
// gridReveal() takes the START of the move, not the cut: "in" starts 20 f before the middle of the comp here, and
// moves the hard cut to the frame where the grid has landed (the returned .cut).
// The tile precomps go into the demo folder. Stock AE only. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/grid_reveal.jsx"

(function () {
    app.beginUndoGroup("grid reveal demo");
    try {
        var a = demoShots("grid reveal in demo");
        gridReveal(a.comp, a.A, a.B, a.tCut - 20 * a.comp.frameDuration, {folder: a.comp.parentFolder});
        // try {anim: "slide", order: "diag"} or {gap: 6, gapColor: [1, 1, 1]}

        var b = demoShots("grid reveal break demo");
        gridReveal(b.comp, b.A, b.B, b.tCut, {mode: "break", axis: "mix", folder: b.comp.parentFolder});

        a.comp.openInViewer();
    } catch (e) {
        alert("grid reveal demo: " + e.message);
    }
    app.endUndoGroup();
})();
