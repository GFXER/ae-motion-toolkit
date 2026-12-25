// a_silhouette_flicker_demo.jsx : run with File > Scripts > Run Script File. Builds two demo comps:
//   "silhouette flicker demo"   silhouetteFlicker(): A's letter goes white, normal, black, white, normal (1 f each),
//                               then the hard cut
//   "difference burn demo"      differenceBurn(): 5 f of a light leak in Difference on the cut, then an 8 f Screen tail
// The flicker needs a matte of the subject. Here that is a copy of shot A's precomp with only the white letter left
// on; the letter in the shot itself is coloured dark red so the white frames can be told apart. The light leak is a
// small precomp with a moving gradient, in place of a film-burn clip.
// Warning: single-frame flashes. Stock AE only. Not yet run in AE.
#include "demo_shots.jsx"
#include "../transitions/a_silhouette_flicker.jsx"

(function () {
    // white letter on nothing = luma matte of the "subject"; the shot's own letter turns dark red
    function matteOf(d) {
        var c = d.A.source.duplicate();
        c.name = d.comp.name + " matte";
        c.parentFolder = d.comp.parentFolder;
        for (var i = 1; i <= c.numLayers; i++) c.layer(i).enabled = (c.layer(i).name === "LETTER");
        d.A.source.layer("LETTER").property("ADBE Effect Parade").addProperty("ADBE Fill").property("Color").setValue([0.35, 0.03, 0.05]);
        var m = d.comp.layers.add(c);
        m.name = "A matte";
        m.outPoint = d.tCut;
        m.enabled = false;
        return m;
    }
    // stand-in for a light-leak clip: an orange glow drifting over black
    function leak(d, dur) {
        var w = d.comp.width, h = d.comp.height;
        var c = app.project.items.addComp(d.comp.name + " leak", w, h, 1, dur, d.comp.frameRate);
        c.parentFolder = d.comp.parentFolder;
        var ramp = c.layers.addSolid([0, 0, 0], "LEAK", w, h, 1, dur).property("ADBE Effect Parade").addProperty("ADBE Ramp");
        var p = ramp.property("ADBE Ramp-0001");
        p.setValueAtTime(0, [w * 0.1, h * 0.3]);
        p.setValueAtTime(dur, [w * 0.9, h * 0.6]);
        ramp.property("ADBE Ramp-0002").setValue([1, 0.55, 0.15]);
        ramp.property("ADBE Ramp-0003").setValue([w * 0.5, h]);
        ramp.property("ADBE Ramp-0004").setValue([0, 0, 0]);
        ramp.property("ADBE Ramp-0005").setValue(2);           // Radial Ramp
        return c;
    }
    app.beginUndoGroup("silhouette flicker demo");
    try {
        var a = demoShots("silhouette flicker demo");
        silhouetteFlicker(a.comp, a.A, matteOf(a), a.tCut - 5 * a.comp.frameDuration);

        var b = demoShots("difference burn demo");
        differenceBurn(b.comp, leak(b, 1), b.tCut);

        a.comp.openInViewer();
    } catch (e) {
        alert("silhouette flicker demo: " + e.message);
    }
    app.endUndoGroup();
})();
