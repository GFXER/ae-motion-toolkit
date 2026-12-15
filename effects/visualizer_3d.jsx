// visualizer_3d.jsx : Kam "3D visualizer" scene (GLB model + custom LCD screen comp + env light + DOF), ES3.
// Guide: private study notes (not included)
// Needs AE 24+ (GLB import, environment light). Import the .glb yourself (importFile) and pass its layer.
//
// Usage:
//   #include "visualizer_3d.jsx"
//   var r = visualizer3d(comp, glbLayer, screenComp, {tReveal: 0, revealSec: 2.5, focus: 860, blur: 135,
//                        ampLayer: "CTRL_AUDIO"});   // ampLayer optional: null with a Slider named "AMP"
// Returns {cam, light, screen}. Not yet run in AE.

if (typeof LBL === "undefined") { var LBL = {CONTROL:1,TEXT:2,ADJ:3,SHAPE:4,LIGHT:5,MATTE:7,VIDEO:8,STILL:9,PRECOMP:10,GUIDE:12,AUDIO:15}; }

/**
 * Option lookup: o[k] when it is defined, else the default.
 * @param {Object} [o]  Options object (may be null/undefined).
 * @param {string} k    Key.
 * @param {*} d         Default.
 * @returns {*}
 */
function _v3o(o, k, d) { return (o && o[k] !== undefined) ? o[k] : d; }

/**
 * LCD texture inside the screen comp: a black solid with Grid (size from width slider, width 6, border 1.5,
 * grey lines) at 50 % in Add mode. It has to live inside the screen comp because Grid replaces the pixels of
 * the layer it is on. Failures are logged.
 * @param {CompItem} screenComp
 * @returns {void}
 */
function _v3lcd(screenComp) {           // grid overlay INSIDE the screen comp (Grid replaces pixels otherwise)
    var g = screenComp.layers.addSolid([0, 0, 0], "SHP_LCD_GRID", screenComp.width, screenComp.height, 1, screenComp.duration);
    g.label = LBL.SHAPE; g.blendingMode = BlendingMode.ADD;
    g.property("ADBE Transform Group").property("ADBE Opacity").setValue(50);
    var fx = g.property("ADBE Effect Parade");
    fx.addProperty("ADBE Grid");
    var gr = fx.property(1);
    try { gr.property(2).setValue(2); }                                   // Size From: Width Slider
    catch (e) { $.writeln("v3 grid size-from: " + String(e.message) + " L" + e.line); }
    try { gr.property(4).setValue(6); gr.property(6).setValue(1.5); }    // width, border
    catch (e2) { $.writeln("v3 grid params: " + String(e2.message) + " L" + e2.line); }
    // grey lines: by name, index 8 is Feather > Width (the colour never got set before)
    try { gr.property("Color").setValue([0.5, 0.5, 0.5]); }
    catch (e3) { $.writeln("v3 grid color: " + String(e3.message) + " L" + e3.line); }
}

/**
 * 3D visualizer scene: two-node camera (28 mm on 36 mm film) with depth of field, an environment light whose
 * Y rotation reveals the model (darkY -> heroY, eased), and the screen comp as a 3D layer placed on the model
 * (LCD grid inside it, Exposure -0.35, glow, S_ScanLines when Sapphire is there). Optional audio drive: a
 * Slider named "AMP" on a control layer pushes the screen exposure and scale. Turns on comp motion blur.
 * Needs AE 24+ for the environment light; import the .glb yourself and pass its layer.
 * @param {CompItem} comp
 * @param {AVLayer|null} modelLayer  GLB model layer (made 3D, renamed IMG_...); null = screen stays at the centre.
 * @param {CompItem} screenComp      Screen content comp.
 * @param {Object} [opts]
 * @param {number} [opts.focus=860]        Camera focus distance.
 * @param {number} [opts.aperture=40]      Camera aperture.
 * @param {number} [opts.blur=135]         Camera blur level, %.
 * @param {number} [opts.tReveal=0]        Light reveal start, seconds.
 * @param {number} [opts.revealSec=2.5]    Light reveal length, seconds.
 * @param {number} [opts.darkY=140]        Light Y rotation at the start, degrees.
 * @param {number} [opts.heroY=0]          Light Y rotation at the end, degrees.
 * @param {number} [opts.zPop=6]           Screen nudge toward the camera, px.
 * @param {boolean} [opts.orientFix=true]  Swap the model orientation's last two values for the screen
 *                                         (GLB axis order).
 * @param {number} [opts.screenScale=20]   Screen layer scale, %.
 * @param {string|null} [opts.ampLayer=null]  Name of the layer with the "AMP" slider (0-30); null = no audio drive.
 * @returns {{cam: CameraLayer, light: LightLayer, screen: AVLayer}}
 */
function visualizer3d(comp, modelLayer, screenComp, opts) {
    var W = comp.width, H = comp.height, fd = comp.frameDuration;
    var c = [W / 2, H / 2];
    if (modelLayer) { modelLayer.threeDLayer = true; modelLayer.label = LBL.STILL; if (modelLayer.name.indexOf("IMG_") !== 0) modelLayer.name = "IMG_" + modelLayer.name; }

    // camera: 2-node, 28 mm (36 mm film) + DOF
    var cam = comp.layers.addCamera("CTRL_CAM_V3D", c);
    cam.label = LBL.CONTROL;
    var co = cam.property("ADBE Camera Options Group");
    co.property("ADBE Camera Zoom").setValue(W * 28 / 36);
    co.property("ADBE Camera Depth of Field").setValue(1);
    co.property("ADBE Camera Focus Distance").setValue(_v3o(opts, "focus", 860));
    co.property("ADBE Camera Aperture").setValue(_v3o(opts, "aperture", 40));
    co.property("ADBE Camera Blur Level").setValue(_v3o(opts, "blur", 135));

    // environment light with a Y-rotation reveal (dark angle -> hero angle)
    var light = comp.layers.addLight("CTRL_LIGHT_ENV", c);
    light.label = LBL.CONTROL;
    try { light.lightType = LightType.ENVIRONMENT; }
    catch (e) { $.writeln("v3 env light needs AE 24+: " + String(e.message) + " L" + e.line); }
    var t0 = _v3o(opts, "tReveal", 0), t1 = t0 + _v3o(opts, "revealSec", 2.5);
    try {
        var ry = light.property("ADBE Transform Group").property("ADBE Rotate Y");
        ry.setValueAtTime(t0, _v3o(opts, "darkY", 140)); ry.setValueAtTime(t1, _v3o(opts, "heroY", 0));
        ry.setTemporalEaseAtKey(1, [new KeyframeEase(0, 33)], [new KeyframeEase(0, 60)]);
        ry.setTemporalEaseAtKey(2, [new KeyframeEase(0, 90)], [new KeyframeEase(0, 33)]);
    } catch (e3) { $.writeln("v3 light rot: " + String(e3.message) + " L" + e3.line); }

    // screen comp as a 3D layer aligned to the model (orientation axis swap: last value -> middle)
    _v3lcd(screenComp);
    var scr = comp.layers.add(screenComp);
    scr.threeDLayer = true; scr.label = LBL.PRECOMP; scr.name = "PC_SCREEN";
    var tg = scr.property("ADBE Transform Group");
    if (modelLayer) {
        var mt = modelLayer.property("ADBE Transform Group");
        var mp = mt.property("ADBE Position").value, mo = mt.property("ADBE Orientation").value;
        tg.property("ADBE Position").setValue([mp[0], mp[1], mp[2] - _v3o(opts, "zPop", 6)]);   // nudge in front of the glass
        tg.property("ADBE Orientation").setValue(_v3o(opts, "orientFix", true) ? [mo[0], mo[2], mo[1]] : mo);
    }
    var ss = _v3o(opts, "screenScale", 20);
    tg.property("ADBE Scale").setValue([ss, ss, ss]);

    var fx = scr.property("ADBE Effect Parade");
    fx.addProperty("ADBE Exposure2");
    var sg = true;
    try { fx.addProperty("S_Glow"); } catch (e4) { sg = false; fx.addProperty("ADBE Glo2"); }
    var hasScan = true;
    try { fx.addProperty("S_ScanLines"); } catch (e5) { hasScan = false; $.writeln("v3: no S_ScanLines, Grid only: " + String(e5.message) + " L" + e5.line); }
    var ex = fx.property(1).property(3);                       // fetch after adds
    ex.setValue(-0.35);
    if (!sg) { fx.property(2).property(2).setValue(80); fx.property(2).property(3).setValue(60); fx.property(2).property(4).setValue(0.4); }
    if (hasScan) { try { fx.property(3).property("Mocha Opacity").setValue(0.3); } catch (e6) { $.writeln("v3 scan: " + String(e6.message) + " L" + e6.line); } }

    // optional audio drive (our add-on): CTRL null with Slider "AMP" (0..30 from Convert Audio to Keyframes or a script)
    var al = _v3o(opts, "ampLayer", null);
    if (al) {
        var amp = 'thisComp.layer("' + al + '").effect("AMP")("Slider")';
        ex.expression = "linear(" + amp + ", 0, 30, -0.35, 0.25)";
        tg.property("ADBE Scale").expression = "s = value[0]*linear(" + amp + ", 0, 30, 1, 1.03); [s, s, s]";
    }
    comp.motionBlur = true;
    return {cam: cam, light: light, screen: scr};
}
