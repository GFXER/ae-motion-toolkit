// b_burn_transition_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "burn demo"           burnTransition() without a clip: B burns through A as spreading noise with a purple rim
//   "burn overlay demo"   16:9, the same with a fire clip as the matte and an orange edge
// The "fire clip" is a 1 s precomp: orange noise that flares up and dies down again on black, in place of a real
// burn clip. It ends long before shot B does, so B staying complete afterwards is part of what this shows.
// Uses stock Glow, else Sapphire, else no glow on the rim. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/b_burn_transition.jsx"

(function () {
    function fire(d, dur) {
        var w = d.comp.width, h = d.comp.height;
        var c = app.project.items.addComp(d.comp.name + " fire", w, h, 1, dur, d.comp.frameRate);
        c.parentFolder = d.comp.parentFolder;
        var fx = c.layers.addSolid([0, 0, 0], "FIRE", w, h, 1, dur).property("ADBE Effect Parade");
        fx.addProperty("ADBE Fractal Noise");
        fx.addProperty("ADBE Tint");
        var fn = fx.property(1), br = fn.property("Brightness");
        fn.property("Contrast").setValue(250);
        fn.property("Scale").setValue(300);
        fn.property("Evolution").expression = "time*300";
        br.setValueAtTime(0, -200);
        br.setValueAtTime(dur * 0.5, 80);
        br.setValueAtTime(dur, -200);
        fx.property(2).property("Map White To").setValue([1, 0.7, 0.35]);
        return c;
    }
    app.beginUndoGroup("burn demo");
    try {
        var a = demoShots("burn demo");
        burnTransition(a.comp, a.A, a.B, a.tCut);

        var b = demoShots("burn overlay demo", {w: 1920, h: 1080});
        var r = burnTransition(b.comp, b.A, b.B, b.tCut, {overlay: fire(b, 1), dur: 1, tint: [1, 0.45, 0.1]});
        r.matte.source.parentFolder = b.comp.parentFolder;     // the matte precomp goes into the demo folder too

        a.comp.openInViewer();
    } catch (e) {
        alert("burn demo: " + e.message);
    }
    app.endUndoGroup();
})();
