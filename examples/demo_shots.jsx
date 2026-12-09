// demo_shots.jsx : builds a demo comp with two test "shots" so a transition can be tried without footage.
// Stock AE only (solids, Gradient Ramp, Grid, a text layer and a shape layer). Not yet run in AE.
//
// Each shot is its own precomp as long as the demo comp, so it has media (handles) everywhere:
//   shot A  warm gradient, grid, a big "A" and a white dot moving left to right
//   shot B  cool gradient, grid, a big "B" and a dark dot moving right to left
// The grid and the moving dot make position, scale, rotation and blur easy to read. A is on top of B, A ends at
// the cut and B starts there (a plain hard cut), which is how most transitions in transitions/ expect them.
// The comps go into a project folder "ae-motion-toolkit demos"; nothing is saved and nothing else is changed.
//
// Usage (see paper_tear_demo.jsx and glitch_cut_demo.jsx)
//   #include "demo_shots.jsx"
//   var d = demoShots("paper tear demo");                       // 1080 x 1920, 30 fps, 4 s, cut at 2 s
//   var d = demoShots("16:9 test", {w: 1920, h: 1080, fps: 25});

/**
 * Build a demo comp with two test shots and a hard cut between them.
 * @param {string} name         Comp name.
 * @param {Object} [opts]
 * @param {number} [opts.w=1080]    Comp width in px.
 * @param {number} [opts.h=1920]    Comp height in px.
 * @param {number} [opts.fps=30]    Frame rate.
 * @param {number} [opts.dur=4]     Duration in seconds.
 * @param {number} [opts.cut]       Cut time in seconds (default the middle, snapped to a frame).
 * @returns {{comp: CompItem, A: AVLayer, B: AVLayer, tCut: number}}
 * @throws {Error} The cut does not leave at least one frame on each side.
 */
function demoShots(name, opts) {
    var o = opts || {};
    var w = o.w || 1080, h = o.h || 1920, fps = o.fps || 30, dur = o.dur || 4;
    var fd = 1 / fps, tCut = Math.round((o.cut !== undefined ? o.cut : dur / 2) * fps) * fd;
    if (tCut < fd || tCut > dur - fd) throw new Error("demoShots: the cut at " + tCut + " s leaves no frames on one side of a " + dur + " s comp");

    var folder = null, items = app.project.items;
    for (var i = 1; i <= items.length; i++) {
        if (items[i] instanceof FolderItem && items[i].name === "ae-motion-toolkit demos") { folder = items[i]; break; }
    }
    if (!folder) folder = items.addFolder("ae-motion-toolkit demos");

    var comp = items.addComp(name, w, h, 1, dur, fps);
    comp.parentFolder = folder;
    var shotB = _demoShot(comp.name + " shot B", w, h, fps, dur, "B", [0.08, 0.2, 0.42], [0.35, 0.72, 0.85], [0.05, 0.05, 0.08], -1, folder);
    var shotA = _demoShot(comp.name + " shot A", w, h, fps, dur, "A", [0.55, 0.16, 0.1], [0.96, 0.66, 0.3], [1, 1, 1], 1, folder);

    var B = comp.layers.add(shotB);
    var A = comp.layers.add(shotA);                     // added last = on top
    A.name = "A";
    B.name = "B";
    A.outPoint = tCut;
    var bOut = B.outPoint;
    B.inPoint = tCut;
    if (B.outPoint !== bOut) B.outPoint = bOut;          // AE 26.5: setting inPoint can drag outPoint along
    return { comp: comp, A: A, B: B, tCut: tCut };
}

// one test shot: gradient + grid + letter + a dot crossing the frame (dir 1 = left to right)
function _demoShot(name, w, h, fps, dur, letter, c0, c1, dotColor, dir, folder) {
    var s = app.project.items.addComp(name, w, h, 1, dur, fps);
    s.parentFolder = folder;
    var k = w / 1080;

    var bg = s.layers.addSolid(c0, "BG", w, h, 1, dur);
    var ramp = bg.property("ADBE Effect Parade").addProperty("ADBE Ramp");
    ramp.property("ADBE Ramp-0001").setValue([0, 0]);                 // start of ramp
    ramp.property("ADBE Ramp-0002").setValue(c0);                     // start colour
    ramp.property("ADBE Ramp-0003").setValue([w, h]);                 // end of ramp
    ramp.property("ADBE Ramp-0004").setValue(c1);                     // end colour
    var grid = bg.property("ADBE Effect Parade").addProperty("ADBE Grid");
    grid.property(2).setValue(1);                                     // Size From: Corner Point
    grid.property(3).setValue([w / 2 + 120 * k, h / 2 + 120 * k]);    // Corner: 120 px cells
    grid.property(6).setValue(2 * k);                                 // Border
    grid.property(10).setValue([1, 1, 1]);                            // Color
    grid.property(11).setValue(35);                                   // Opacity %

    var t = s.layers.addText(letter);
    t.name = "LETTER";
    var tp = t.property("ADBE Text Properties").property("ADBE Text Document"), td = tp.value;
    td.fontSize = Math.round(Math.min(w, h) * 0.6);
    td.fillColor = [1, 1, 1];
    td.applyFill = true;
    td.applyStroke = false;
    td.justification = ParagraphJustification.CENTER_JUSTIFY;
    tp.setValue(td);
    t.property("ADBE Transform Group").property("ADBE Position").setValue([w / 2, h / 2 + Math.min(w, h) * 0.2]);

    var dot = s.layers.addShape();
    dot.name = "DOT";
    var g = dot.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    var v = g.property("ADBE Vectors Group");
    v.addProperty("ADBE Vector Shape - Ellipse").property("ADBE Vector Ellipse Size").setValue([90 * k, 90 * k]);
    v.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue(dotColor);
    var p = dot.property("ADBE Transform Group").property("ADBE Position");
    var y = h * 0.22, x0 = w * 0.15, x1 = w * 0.85;
    p.setValueAtTime(0, [dir > 0 ? x0 : x1, y]);
    p.setValueAtTime(dur, [dir > 0 ? x1 : x0, y]);
    dot.motionBlur = true;
    return s;
}
