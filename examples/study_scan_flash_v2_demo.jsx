// study_scan_flash_v2_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "scan flash v2 demo"        studyScanFlashV2(): B's letter scans in over A from the bottom, 10 f, full B on the
//                               cut with one inverted blue frame on top of it
//   "scan flash v2 warm demo"   16:9, 20 f, six bars from the top, warm tritone, no flash frame
// The transition needs a cut-out subject. Here that is a copy of shot B's precomp with everything but the letter
// switched off, which behaves like a roto'd precomp. It is trimmed to the scan, which ends on the cut.
// Warning: fast flashing bars and a full-frame flash. Uses stock Glow, else Sapphire, else no glow.
// Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/study_scan_flash_v2.jsx"

(function () {
    // letter-only copy of shot B over the last `frames` frames before the cut, scanned in
    function scan(d, frames, opts) {
        var folder = d.comp.parentFolder, t0 = d.tCut - frames * d.comp.frameDuration;
        var c = d.B.source.duplicate();
        c.name = d.comp.name + " subject";
        c.parentFolder = folder;
        for (var i = 1; i <= c.numLayers; i++) c.layer(i).enabled = (c.layer(i).name === "LETTER");
        var s = d.comp.layers.add(c);
        s.name = "B subject";
        s.inPoint = t0;
        s.outPoint = d.tCut;
        opts.frames = frames;
        studyScanFlashV2(d.comp, s, t0, opts);
        // the three bar comps go into the demo folder too
        var bars = ["MATTE_scanbars", "MATTE_scan_invert", "FX_scan_band"];
        for (var k = 0; k < bars.length; k++) d.comp.layer(bars[k]).source.parentFolder = folder;
    }
    app.beginUndoGroup("scan flash v2 demo");
    try {
        var a = demoShots("scan flash v2 demo");
        scan(a, 10, {});

        var b = demoShots("scan flash v2 warm demo", {w: 1920, h: 1080});
        scan(b, 20, {bars: 6, bottomUp: false, flashFrames: 0, tri: [[1, 0.95, 0.85], [0.95, 0.45, 0.15], [0.15, 0.03, 0.02]]});

        a.comp.openInViewer();
    } catch (e) {
        alert("scan flash v2 demo: " + e.message);
    }
    app.endUndoGroup();
})();
