// unique_fx8_demo.jsx : run with File > Scripts > Run Script File. Builds four demo comps:
//   "depth layers demo"      depthLayerReveal(): shot A turns into stacked grey bands over 1.5 s, up to the cut
//   "star poster demo"       starPosterBW(): shot A as a white cutout over a red star
//   "key slide echo demo"    keySlideEcho(): shot B slides up over A out of a colour key, with an echo trail (14 f)
//   "ball action demo"       ballActionGlow(): shot B as a green dot matrix, opening from a vignette on the cut
// Two of them need special footage, made here from shot A: a grey copy of the shot stands in for a depth map (white =
// near, so the letter is closest), and for the poster the shot gets a white background and a dark letter.
// CC Ball Action is slow to render. Stock AE, S_Glow when Sapphire is installed. Not yet run in AE.
#include "demo_shots.jsx"
#include "../effects/unique_fx8.jsx"

(function () {
    // recolour a shot's background: gradient c0 -> c1, no grid
    function paint(shot, c0, c1) {
        var fx = shot.layer("BG").property("ADBE Effect Parade");
        fx.property(1).property("ADBE Ramp-0002").setValue(c0);
        fx.property(1).property("ADBE Ramp-0004").setValue(c1);
        fx.property(2).enabled = false;
    }
    // stand-in for a depth map of shot A: dark far corner, lighter near corner, white letter, no dot
    function depthMap(d) {
        var c = d.A.source.duplicate();
        c.name = d.comp.name + " depth map";
        c.parentFolder = d.comp.parentFolder;
        paint(c, [0.05, 0.05, 0.05], [0.7, 0.7, 0.7]);
        c.layer("DOT").enabled = false;
        var L = d.comp.layers.add(c);
        L.name = "A depth map";
        return L;
    }
    app.beginUndoGroup("unique fx8 demo");
    try {
        var a = demoShots("depth layers demo");
        depthLayerReveal(a.comp, a.A, depthMap(a), a.tCut - 1.5, a.tCut);

        var b = demoShots("star poster demo");
        paint(b.A.source, [1, 1, 1], [1, 1, 1]);
        b.A.source.layer("LETTER").property("ADBE Effect Parade").addProperty("ADBE Fill").property("Color").setValue([0.08, 0.08, 0.1]);
        starPosterBW(b.comp, b.A);

        var c = demoShots("key slide echo demo"), n = 14 * c.comp.frameDuration;
        c.B.moveBefore(c.A);
        c.A.outPoint = c.tCut + n;                            // A stays underneath until B is complete
        var p = c.B.property("ADBE Transform Group").property("ADBE Position"), w = c.comp.width, h = c.comp.height;
        p.setValueAtTime(c.tCut, [w / 2, h * 0.75]);
        p.setValueAtTime(c.tCut + n, [w / 2, h / 2]);
        p.setTemporalEaseAtKey(1, [new KeyframeEase(0, 10)], [new KeyframeEase(0, 10)]);
        p.setTemporalEaseAtKey(2, [new KeyframeEase(0, 85)], [new KeyframeEase(0, 85)]);
        keySlideEcho(c.comp, c.B, c.tCut, n, {keyColor: [0.2, 0.45, 0.62]});     // a blue from shot B

        var e = demoShots("ball action demo");
        ballActionGlow(e.comp, e.B, e.tCut);

        a.comp.openInViewer();
    } catch (err) {
        alert("unique fx8 demo: " + err.message);
    }
    app.endUndoGroup();
})();
