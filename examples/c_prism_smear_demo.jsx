// c_prism_smear_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "prism smear demo"          cPrismSmear() with its defaults: sideways smear, 1 f blue negative, snap onto B
//   "prism smear smooth demo"   vertical smear on 1:2 timing (10 f in, 20 f out), no negative, no exposure flash
// S_PrismLens is added when Sapphire is installed; without it the smear is Echo + Directional Blur.
// Warning: the first comp has a flash and a single-frame negative. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/c_prism_smear.jsx"

(function () {
    app.beginUndoGroup("prism smear demo");
    try {
        var a = demoShots("prism smear demo");
        cPrismSmear(a.comp, a.tCut);

        var b = demoShots("prism smear smooth demo");
        cPrismSmear(b.comp, b.tCut, {inFrames: 10, outFrames: 20, angle: 0, flash: false, invertFrame: false});

        a.comp.openInViewer();
    } catch (e) {
        alert("prism smear demo: " + e.message);
    }
    app.endUndoGroup();
})();
