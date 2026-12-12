// Project BoneStar -- WebVerse v4 compatibility layer.
// Loaded before orbit.js (see index.veml). The v4 WebVerse runs the old JavaScript world API
// in a sandbox, but a few calls orbit.js relies on are missing or behave differently there.
// This file fills them in with the closest working behaviour. Each block says what the old
// runtime did and what v4 offers instead.

var V4 = {
    lookX: 0,             // mouse movement this frame, from the world's "bonestar.look" action
    lookY: 0,
    clickPending: false,  // a primary click arrived ("bonestar.interact")
    cameraPos: null,      // where the script last put the camera
    tagById: {},          // tags set by the script after creation (v4 handles have a read-only tag)
    idByTag: {},
    canvasSize: {},       // canvas id -> { w, h } from SetSize, applied on SetScale
    canvasScale: {}       // canvas id -> the last scale the script asked for
};

// ---- Network ----
// Old: HTTPNetworking.Fetch(url, callbackName) fetched any URL and called back with the body.
// v4: world scripts have no network access at all. The fleet data comes in as a script
// (fleet.js, written by webverse-v4/serve.py) and is handed to the callback as an object.
// The diagnostics requests become console lines. Everything else (Update TLEs, long plot
// spans, saving plots, baking the 2x / 4x Moon) answers as a failed request.
var HTTPNetworking = {
    Fetch: function (url, callback) {
        var u = String(url);
        var cb = typeof callback === "function" ? callback : globalThis[callback];
        if (u.indexOf("__diag?") !== -1) {
            console.log("[BoneStar] " + decodeURIComponent(u.slice(u.indexOf("__diag?") + 7)));
            return;
        }
        if (u.indexOf("data/fleet.json") !== -1) {
            var data = typeof BONESTAR_FLEET !== "undefined" ? BONESTAR_FLEET : "";
            if (data !== "" && data.sample) {
                // The SAMPLE (sample/make_sample.py) has no real date: start it now.
                var startMs = Date.now() - data.generated_t * 1000;
                var start = new Date(startMs);
                data.clock = { epoch_year: start.getUTCFullYear(),
                    epoch_doy_s: (startMs - Date.UTC(start.getUTCFullYear(), 0, 1)) / 1000, utc_offset_s: 0 };
            }
            if (data === "") {
                console.error("[BoneStar] no fleet data: fleet.js did not load (is webverse-v4/serve.py running?)");
            }
            Time.CallAsynchronously(function () { if (cb) { cb(data); } });
            return;
        }
        console.warn("[BoneStar] v4 scripts cannot make requests; not sent: " + u);
        Time.CallAsynchronously(function () { if (cb) { cb(""); } });
    }
};

// ---- Mouse ----
// Old: Input.GetLeft() / GetRight() polled the mouse buttons, and GetLookValue() gave the mouse
// movement. v4: no button polling. The world binds the core inputs to its own actions instead
// (index.veml): "look" -> bonestar.look (mouse movement while the pointer is captured: click
// the view to capture it, Esc to let go), "interact" -> bonestar.interact (a click). So
// moving the mouse with the pointer captured orbits the camera, as a left-drag did.
world.actions.on("bonestar.look", function (d) {
    if (d && typeof d.x === "number") {
        V4.lookX += d.x;
        V4.lookY += d.y;
    }
});
world.actions.on("bonestar.interact", function () {
    V4.clickPending = true;
});
world.actions.on("bonestar.move", function () {});   // bound so the arrow keys and WASD do not walk
world.actions.on("bonestar.use", function () {});

V4.FrameStart = function () {
    V4.frameLookX = V4.lookX;
    V4.frameLookY = V4.lookY;
    V4.lookX = 0;
    V4.lookY = 0;
};
V4.TakeClick = function () {
    var c = V4.clickPending;
    V4.clickPending = false;
    return c;
};
Input.GetLookValue = function () {
    // Screen up is +y in the old runtime; the look action gives y down the screen.
    return new Vector2(V4.frameLookX || 0, -(V4.frameLookY || 0));
};
Input.GetLeft = function () { return true; };   // any captured mouse movement orbits
Input.GetRight = function () { return false; };

// ---- Camera ----
// Old: Camera.GetPosition() was free to read. v4: reading it needs the visitor's consent
// (position-reporting). The camera here only ever goes where this script puts it (the world
// asks for no walking), so the script remembers where that was instead of asking.
var nativeCameraSetPosition = Camera.SetPosition;
Camera.SetPosition = function (position, local) {
    V4.cameraPos = new Vector3(position.x, position.y, position.z);
    return nativeCameraSetPosition(position, local);
};
Camera.GetPosition = function () {
    return V4.cameraPos !== null ? new Vector3(V4.cameraPos.x, V4.cameraPos.y, V4.cameraPos.z) : new Vector3(0, 0, 0);
};
// Old: Camera.SetEulerRotation(degrees). v4: Camera.SetRotation only, and it keeps the
// heading and pitch of what it is given (no roll).
Camera.SetEulerRotation = function (euler, local) {
    return Camera.SetRotation(Quaternion.FromEulerAngles(euler.x, euler.y, euler.z), local);
};

// ---- Clicks on places and stations ----
// Old: Input.GetPointerRaycast() gave the point under the mouse. v4: the hit point needs
// position-reporting consent too. A click is taken at the centre of the view (the crosshair
// while the pointer is captured): orbit.js turns that into the same view-space test as before.
Input.GetPointerRaycast = function () {
    var q = Camera.GetRotation(false);
    var c = Camera.GetPosition(false);
    var f = new Vector3(0, 0, 1);
    var x = q.x, y = q.y, z = q.z, w = q.w;
    var tx = 2 * (y * f.z - z * f.y), ty = 2 * (z * f.x - x * f.z), tz = 2 * (x * f.y - y * f.x);
    var fx = f.x + w * tx + (y * tz - z * ty), fy = f.y + w * ty + (z * tx - x * tz), fz = f.z + w * tz + (x * ty - y * tx);
    return { entity: null, hitPoint: new Vector3(c.x + fx, c.y + fy, c.z + fz), hitPointNormal: new Vector3(0, 1, 0),
        origin: c };
};

// ---- Tags ----
// Old: entity.tag = "Moon" retagged an entity. v4: a handle's tag is read-only, so the script
// records the tags it sets, and Entity.GetByTag looks there first.
V4.SetTag = function (entity, tag) {
    if (entity === null) {
        return;
    }
    var id = entity.id.ToString();
    var old = V4.tagById[id];
    if (old !== undefined && V4.idByTag[old] === id) {
        delete V4.idByTag[old];
    }
    if (tag === "" || tag === null) {
        V4.tagById[id] = "";
        return;
    }
    V4.tagById[id] = tag;
    V4.idByTag[tag] = id;
};
var nativeGetByTag = Entity.GetByTag;
Entity.GetByTag = function (tag) {
    var id = V4.idByTag[tag];
    if (id !== undefined) {
        var e = Entity.Get(id);
        if (e !== null) {
            return e;
        }
        delete V4.idByTag[tag];
    }
    var found = nativeGetByTag(tag);
    if (found !== null && V4.tagById[found.id.ToString()] === "") {
        return null;               // its tag was cleared by the script
    }
    return found;
};

// ---- Canvases and their text ----
// Old: canvas.SetSize(Vector2(w, h)) set a canvas's size in canvas units and SetScale turned
// those units into world units. v4: a canvas is a unit square that SetScale stretches. So the
// size is kept here and multiplied into every later scale.
var nativeCanvasCreate = CanvasEntity.Create;
CanvasEntity.Create = function (parent, position, rotation, scale, isSize, id, tag, onLoaded) {
    var e = nativeCanvasCreate(parent, position, rotation, scale, isSize, id, tag, onLoaded);
    if (e !== null) {
        V4.canvasSize[e.id.ToString()] = { w: 1, h: 1 };
    }
    return e;
};
var nativeSetScale = BaseEntity.prototype.SetScale;
var nativeSetSize = BaseEntity.prototype.SetSize;
BaseEntity.prototype.SetScale = function (scale, local) {
    var size = V4.canvasSize[this.id.ToString()];
    if (size === undefined) {
        return nativeSetScale.call(this, scale);
    }
    V4.canvasScale[this.id.ToString()] = new Vector3(scale.x, scale.y, scale.z);
    return nativeSetScale.call(this, new Vector3(scale.x * size.w, scale.y * size.h, scale.z));
};
BaseEntity.prototype.SetSize = function (size, sync) {
    var key = this.id.ToString();
    if (V4.canvasSize[key] !== undefined && size && size.z === undefined) {
        V4.canvasSize[key] = { w: size.x, h: size.y };
        var s = V4.canvasScale[key] || new Vector3(1, 1, 1);
        return nativeSetScale.call(this, new Vector3(s.x * size.x, s.y * size.y, s.z));
    }
    return nativeSetSize.call(this, size);
};
// Old: a text's position on its canvas was its top-left corner, and the text was laid out in the
// box it was given. v4: the position is the box's centre, and the text is drawn on one line into
// a fixed 512 x 256 picture stretched over the box. So the box is moved to where the old
// top-left put it, narrowed to the picture's 2:1 shape (so letters keep their shape), and the
// font is sized so the longest line fits. Line breaks become spaces.
var TEXT_PICTURE_W = 512, TEXT_PICTURE_H = 256;
var nativeTextCreate = TextEntity.Create;
TextEntity.Create = function (parent, text, fontSize, positionPercent, sizePercent, id, tag, onLoaded) {
    var words = text === null || text === undefined ? "" : String(text).replace(/\n/g, "   ");
    var size = parent ? V4.canvasSize[parent.id.ToString()] : undefined;
    if (size !== undefined && positionPercent && sizePercent) {
        var sx = sizePercent.x, sy = sizePercent.y;
        var boxW = size.w * sx, boxH = size.h * sy;
        if (boxW > 2 * boxH) {
            sx = sx * (2 * boxH) / boxW;          // a 2:1 box, centred where the old one was
        }
        var cx = positionPercent.x + sizePercent.x / 2, cy = positionPercent.y + sizePercent.y / 2;
        var fitWidth = TEXT_PICTURE_W / (0.58 * Math.max(4, words.length));
        var fitHeight = TEXT_PICTURE_H * 0.8;
        fontSize = Math.max(10, Math.floor(Math.min(fitWidth, fitHeight)));
        positionPercent = new Vector2(cx, cy);
        sizePercent = new Vector2(sx, sizePercent.y);
    }
    return nativeTextCreate(parent, words, fontSize, positionPercent, sizePercent, id, tag, onLoaded);
};
var nativeSetText = BaseEntity.prototype.SetText;
BaseEntity.prototype.SetText = function (text) {
    return nativeSetText.call(this, text === null || text === undefined ? "" : String(text).replace(/\n/g, "   "));
};

// Old: buttons and text took colours (SetBaseColor, SetColors, SetColor) and alignment
// (SetTextAlignment). v4 has none of these on script-made UI: buttons and text are drawn
// grey. The calls are accepted and do nothing. (The panels are HTML for this reason.)
var TextAlignment = { Left: "left", Center: "center", Right: "right", UpperLeft: "left", MiddleLeft: "left",
    UpperCenter: "center", MiddleCenter: "center" };
BaseEntity.prototype.SetBaseColor = function () { return false; };
BaseEntity.prototype.SetColors = function () { return false; };
BaseEntity.prototype.SetColor = function () { return false; };
BaseEntity.prototype.SetTextAlignment = function () { return false; };

// ---- The Sun ----
// Old: index.veml declared a light entity tagged "sun", which orbit.js turned into the
// directional sunlight. v4: VEML has no light element (lights come with glTF models), so the
// script makes the light itself; orbit.js then points it as before.
LightEntity.Create(null, new Vector3(0, 75, 0), new Quaternion(0, 0, 0, 1), null, "sun");

// ---- Clock ----
// Old: Date.now was a property with the local time as fields (year, dayOfYear, hour, ...).
// v4: the standard JavaScript Date. orbit.js's ClockSeconds and WallSeconds use these.
V4.UtcSeconds = function () { return Date.now() / 1000; };
