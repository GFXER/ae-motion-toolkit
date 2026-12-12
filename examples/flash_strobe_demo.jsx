// flash_strobe_demo.jsx : run with File > Scripts > Run Script File. Builds four demo comps, one per flash type:
//   "camera flash demo"   a FLASH MASTER control, then a full flash on the cut with a 1.2-stop exposure kick
//   "flash pair demo"     two quick flashes on the cut, the second one softer
//   "neg strobe demo"     an 8 f negative B/W strobe starting on the cut, a clean frame between every hit
//   "invert prelap demo"  3 f of invert before the cut, B's first frame clean, its second inverted
// Every flash is its own solid or adjustment layer over a plain hard cut. Stock AE only. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/flash_strobe.jsx"

(function () {
    app.beginUndoGroup("flash strobe demo");
    try {
        var flash = demoShots("camera flash demo");
        flashMaster(flash.comp);                                    // CTRL_FLASH: one slider scales every flash
        cameraFlash(flash.comp, flash.tCut, {amt: 100, kick: 1.2}); // try {amt: 55, decay: 5} for a bar downbeat

        var pair = demoShots("flash pair demo");
        flashPair(pair.comp, pair.tCut, {gap: 4});

        var neg = demoShots("neg strobe demo");
        negStrobe(neg.comp, neg.tCut, 8);                           // try {kind: "white"}

        var pre = demoShots("invert prelap demo");
        invertPrelap(pre.comp, pre.tCut);                           // try {mode: "oncut"}

        flash.comp.openInViewer();
    } catch (e) {
        alert("flash strobe demo: " + e.message);
    }
    app.endUndoGroup();
})();
