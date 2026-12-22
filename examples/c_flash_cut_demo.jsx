// c_flash_cut_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "flash cut demo"        cFlashCut(): A's letter flashes twice as a white glowing silhouette, then a 3 f dissolve
//   "flash cut hard demo"   three flashes, the last one on the frame before the cut, no dissolve
// The transition needs a cut-out subject. Here that is a copy of shot A's precomp with everything but the letter
// switched off, which behaves like a roto'd precomp. Uses Sapphire when it is installed, else stock Glow, else a
// plain white fill. Warning: single-frame flashes. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/c_flash_cut.jsx"

(function () {
    // stand-in for a roto of shot A: same precomp, letter only, on top of A and ending on the cut
    function subject(d) {
        var c = d.A.source.duplicate();
        c.name = d.comp.name + " subject";
        c.parentFolder = d.comp.parentFolder;
        for (var i = 1; i <= c.numLayers; i++) c.layer(i).enabled = (c.layer(i).name === "LETTER");
        var s = d.comp.layers.add(c);
        s.name = "A subject";
        s.outPoint = d.tCut;
        return s;
    }
    app.beginUndoGroup("flash cut demo");
    try {
        var a = demoShots("flash cut demo");
        cFlashCut(a.comp, subject(a), a.B, a.tCut);

        var b = demoShots("flash cut hard demo");
        cFlashCut(b.comp, subject(b), b.B, b.tCut, {pattern: [-7, -4, -1], dissolveFrames: 0});

        a.comp.openInViewer();
    } catch (e) {
        alert("flash cut demo: " + e.message);
    }
    app.endUndoGroup();
})();
