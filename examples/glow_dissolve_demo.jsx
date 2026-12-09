// glow_dissolve_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "glow dissolve demo"  glowDissolve() on the cut: B fades in over A with a bloom peaking on the cut
//   "dip to white demo"   dipToColor() on the cut: a white dip that hides the hard cut, 2 f held at full
// Uses Sapphire S_UltraGlow when it is installed, else stock Glow, else a stock blur bloom. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/glow_dissolve.jsx"

(function () {
    app.beginUndoGroup("glow dissolve demo");
    try {
        var g = demoShots("glow dissolve demo");
        var r = glowDissolve(g.comp, g.A, g.B, g.tCut);      // try {n: 20, bloom: 1.4} or {glow: "none"}

        var d = demoShots("dip to white demo");
        dipToColor(d.comp, d.A, d.B, d.tCut, {hold: 4});      // 4 f at 60 fps = 2 f here; try {color: [0, 0, 0]}

        g.comp.openInViewer();
        if (r.engine === "soft") alert("glow dissolve demo: no Sapphire or stock Glow found, used the stock blur bloom");
    } catch (e) {
        alert("glow dissolve demo: " + e.message);
    }
    app.endUndoGroup();
})();
