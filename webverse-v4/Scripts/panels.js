// Project BoneStar -- the panels, for the v4 WebVerse.
// In v4, script-made canvas text is drawn on one line, stretched and without colour, so the
// Assets, info and attitude panels and the pie menu are one HTML page instead
// (panels/panel.html), shown by the `html` entity tagged "bonestar-panel" in index.veml. This
// script keeps that page at the right of the view, the way orbit.js placed the Assets panel, and
// turns the page's messages (the world's "bonestar.panel" action) into the same calls the
// canvas panels made. Messages only go from the page to the world: v4 has no command for the
// other direction.

const PANEL_TAG = "bonestar-panel";
const PANEL_DISTANCE = 0.3;        // world units in front of the camera (the near plane is 0.05)
// The page's rectangle in the view, at 1 unit from the camera, as (left, top, right, bottom).
// The camera's vertical field of view is 0.8 rad (top edge at +0.42); the right edge suits
// 16:9 and wider windows.
const PANEL_RECT = { left: 0.40, top: 0.41, right: 0.73, bottom: -0.30 };

function V4PlacePanel() {
    var panel = Entity.GetByTag(PANEL_TAG);
    if (panel === null) {
        return;
    }
    var q = Camera.GetRotation(false);
    var c = Camera.GetPosition(false);
    var d = PANEL_DISTANCE, r = PANEL_RECT;
    var cx = (r.left + r.right) / 2 * d, cy = (r.top + r.bottom) / 2 * d;
    var f = Rotate(q, 0, 0, 1), rt = Rotate(q, 1, 0, 0), up = Rotate(q, 0, 1, 0);
    panel.SetPosition(new Vector3(c.x + f[0] * d + rt[0] * cx + up[0] * cy,
        c.y + f[1] * d + rt[1] * cx + up[1] * cy, c.z + f[2] * d + rt[2] * cx + up[2] * cy), false);
    panel.SetRotation(q, false);
    panel.SetScale(new Vector3((r.right - r.left) * d, (r.top - r.bottom) * d, 1));
}

// A site by its layer and name (the page knows sites by name; the world numbers them itself).
function V4FindSite(layer, name) {
    var sites = layers[layer] ? layers[layer].sites : [];
    for (var i = 0; i < sites.length; i++) {
        if (sites[i].name === name) {
            return sites[i];
        }
    }
    return null;
}

function V4OnPanel(msg) {
    if (msg === null || typeof msg !== "object" || typeof msg.cmd !== "string") {
        return;
    }
    var str = function (v) { return typeof v === "string" && v.length < 200; };
    switch (msg.cmd) {
        case "hello":
            Report("panel: ready");
            break;
        case "focus":            // Earth, the Moon or a spacecraft (as an Assets panel row)
            if (str(msg.tag) && (msg.tag === "Earth" || msg.tag === "Moon" || fleetTags.indexOf(msg.tag) !== -1)) {
                attPanelTag = msg.tag === "Earth" || msg.tag === "Moon" ? attPanelTag : msg.tag;
                SelectAsset(msg.tag);
            }
            break;
        case "site":             // a place or a ground station
            if (str(msg.layer) && str(msg.name) && (msg.layer === "places" || msg.layer === "stations")) {
                var site = V4FindSite(msg.layer, msg.name);
                if (site !== null) {
                    CentreSite(site);
                }
            }
            break;
        case "ground":
            ToggleGroundView();
            break;
        case "orbit":
            if (str(msg.tag) && fleetTags.indexOf(msg.tag) !== -1) {
                ToggleOrbit(msg.tag);
            }
            break;
        case "orbits":
            ToggleOrbits();
            break;
        case "layer":
            if (msg.key === "places" || msg.key === "stations") {
                ToggleLayer(msg.key);
            }
            break;
        case "grid":
            if (msg.body === "Earth" || msg.body === "Moon") {
                ToggleGrid(msg.body);
            }
            break;
        case "atmosphere":
            var air = Entity.GetByTag("Atmosphere");
            if (air !== null) {
                atmosphereOn = !atmosphereOn;
                air.SetVisibility(atmosphereOn);
            }
            break;
        case "data":             // the pie menu's Show data
            ToggleInstrumentView();
            break;
        case "align":            // the pie menu's Align camera
            ToggleAlignCamera();
            break;
        case "attitude":         // the attitude panel's mode buttons
            if (str(msg.tag) && fleetTags.indexOf(msg.tag) !== -1 && str(msg.mode)) {
                var known = false;
                for (var i = 0; i < ATT_MODES.length; i++) {
                    known = known || ATT_MODES[i][0] === msg.mode;
                }
                if (known) {
                    attPanelTag = msg.tag;
                    SetAttitudeMode(msg.mode);
                }
            }
            break;
    }
}

world.actions.on("bonestar.panel", V4OnPanel);
