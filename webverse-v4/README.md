# BoneStar in the v4 WebVerse

This folder is the BoneStar viewer converted to run in the v4 WebVerse, the browser
version at https://webverse.fivesqd.com. It sits next to the original. `webverse/`, the
pipeline in `tools/` and `data/` are unchanged, and the original world still works in the
desktop app as before.

## Running it

Everything is served from your own machine. Nothing is uploaded. Only the WebVerse page
itself comes from the web (see "What leaves your machine" below).

1. Make the fleet data as usual: `python tools\run_fleet.py`. To try the viewer without
   GMAT, skip this step and the server uses the sample data (see below).
2. The WebVerse page opens only https worlds, so the local server needs a certificate for
   `localhost`. [mkcert](https://github.com/FiloSottile/mkcert) makes one that your browser
   trusts. Run this once, from the project folder:
   ```
   mkcert -install
   mkcert localhost
   ```
   That writes `localhost.pem` and `localhost-key.pem`. Keep them out of git.
3. Start the server, and leave it running while you use the viewer:
   ```
   python webverse-v4\serve.py --cert localhost.pem --key localhost-key.pem
   ```
   It serves the project folder on `https://localhost:8000/`. Each time the world loads, it
   builds the world's copy of `data/fleet.json`, so a new fleet run is picked up by
   reloading the world.
4. Open this in Chrome:
   ```
   https://next.webverse.fivesqd.com/#world-url=https://localhost:8000/webverse-v4/index.veml
   ```
   The first time, Chrome asks whether the page may reach devices on your local network.
   Allow it.
5. To turn off the WebVerse page's visit count (see below), add `?count=off` before the `#`
   once, for example `https://next.webverse.fivesqd.com/?count=off#world-url=...`. The browser remembers it.

Use `next.webverse.fivesqd.com` for now. Opening a world from `localhost` needs a WebVerse
fix that, on 12 December 2026, is on that preview and not yet on `webverse.fivesqd.com`. On
the main site the page loads `index.veml`, but the frame the world runs in is not allowed
to reach your machine, so nothing else loads. Once the fix is released, the main address
works the same way, with the same one-time prompt.

## What leaves your machine

This is what was observed on 12 December 2026, opening the sample world from
`https://localhost:8765` in `next.webverse.fivesqd.com`:

- Every file the world uses was fetched from the local server: `index.veml`, the four
  scripts, the fleet data, the panel page and every model. None of them came from anywhere else.
- The page itself (its code, fonts and icon) comes from `next.webverse.fivesqd.com`, and
  the frame the world runs in comes from `next.straightfour.fivesqd.com`. That is the
  WebVerse app being downloaded. Nothing of yours is sent with those requests.
- The world names no synchronization service, so no multi-user connection is made.
  Nothing asks you to sign in, and nothing publishes or shares the world.
- The preview sends no visit count. The main site, `webverse.fivesqd.com`, does: when a
  world opens (and again after 30 s), it POSTs a small count to
  `https://worlds.worldhub.me/count` with no cookies. Its body, read from the WebVerse source
  (not seen in this test), is the event, the world's address without its query (for this
  world `https://localhost:8000/webverse-v4/index.veml`), and the device class, e.g.
  `{"e":"opened","w":"https://localhost:8000/webverse-v4/index.veml","d":"desktop"}`. It
  carries no fleet data. A WebVerse change so that local addresses are not sent is under
  way. Until it reaches the main site, `?count=off` (step 5) stops the count entirely.

## Sample data

`data/fleet.json` is made by GMAT and is not in the repository. So that the viewer can be
opened without GMAT, `sample/fleet.json` holds a small sample made by
`sample/make_sample.py`: two Earth orbiters and one lunar orbiter on two-body Kepler orbits,
a circular Moon, one place and two ground stations. Every name in it starts with `SAMPLE`.
It is not GMAT output and has no passes, charts, radios or terrain results. The server uses
it only when `data/fleet.json` is missing, or when it is started with `--sample`. The real
pipeline stays the main path.

## What changed, and why

- `index.veml` is `webverse/index.veml` run through the VEML 3 to 4 converter, then
  finished by hand. The world asks for no walking and no gravity, gives the mouse and
  clicks to the script, and lists the scripts.
- `Scripts/orbit.js` is a copy of the original with a few small changes, each marked `v4:`.
- `Scripts/v4-compat.js` loads first. It supplies the old calls that v4 is missing, using
  the closest behaviour v4 has.
- `panels/panel.html` and `Scripts/panels.js` replace the canvas panels (see below).
- `serve.py` serves the project with the cross-origin header and hands the fleet data to
  the world as a script. v4 world scripts have no network access.

## Old calls and what v4 offers instead

| Old | v4 |
|---|---|
| `HTTPNetworking.Fetch` (fleet.json, the server's `/api/...`, `/__diag`) | No network access from world scripts. The fleet data arrives as a script (`fleet.js`), and diagnostics become console lines. Update TLEs, the longer plot spans, saving plots and baking the 2x / 4x Moon need the server, so they are left out. |
| `Input.GetLeft` / `GetRight` (mouse buttons) | No button polling. The world binds `look` and `interact` to its own actions: click the view to capture the pointer, then moving the mouse orbits. Esc lets go. Right-drag zoom is gone; use W / S or = / -. |
| `Camera.GetPosition` | Needs the visitor's consent in v4. The script remembers where it put the camera instead. |
| `Input.GetPointerRaycast` (the clicked point) | Its hit point needs consent too. A click is taken at the centre of the view, which is the crosshair while the pointer is captured. |
| `Camera.SetEulerRotation` | `Camera.SetRotation`. It keeps heading and pitch only (no roll). |
| `entity.tag = "..."` | Tags are read-only on v4 handles. The script keeps its own tag table. |
| `Date.now` fields | The standard JavaScript `Date`. |
| `Time.SetInterval("Tick();", 0)` | `Time.SetInterval(Tick, 0)` (a function, not a code string). |
| The VEML `light` entity | VEML 4 has no light element. The script creates the sun light. |
| `SetBaseColor`, `SetColors`, `SetColor`, `SetTextAlignment` | Not in v4 for script-made UI, and its text is one stretched line. The calls do nothing, and the panels are an HTML page instead (see The panels). |
| `canvas.SetSize(w, h)` | A v4 canvas is a unit square. The size is multiplied into its scale instead. |

## The three limits, in v4

From the v4 WebVerse source on 12 December 2026, and the test noted at the end. Making
the near plane and the shadows adjustable, and allowing more than one camera, are being
worked on in WebVerse now; nothing below assumes when that will land.

- **Shadow distance.** A light a script makes never casts shadows, and VEML 4 has no light
  element, so nothing in this world casts shadows at all. The coarse self-shadowing that
  made the Earth and the Moon go unlit cannot happen, but there are no cast shadows either.
  For a light that does cast them (one carried in a glTF model), a world without a planet
  draws them out to a fixed 150 units (15,000 km here) at a map size of 2048 px at most. A
  script cannot change either.
- **Near clipping.** The camera's near plane is 0.05 units, which is 5 km at this scale (it was
  30 km). The far plane is 10,000 units (1,000,000 km), as before. A script cannot change
  either.
- **One camera.** Still one camera. The script API has no field-of-view, viewport or
  render-to-image command, so Show data still marks the instrument's field with a frame,
  and picture-in-picture is still not possible.

## The panels

In v4, text made by a script is drawn on one line, stretched over its box and without
colour, so the canvas panels came out as grey boxes. The Assets panel, the info panel, the
attitude panel and the pie menu's actions are now one HTML page, `panels/panel.html`. The
world shows it as an `html` entity, and `Scripts/panels.js` keeps it at the right of the
view, as the Assets panel was. The page reads the same fleet data the world does. When you
choose something, it posts a message, which the world receives as its `bonestar.panel`
action and turns into the same calls the old panels made:

- Earth and the Moon (centre the view; the [ ] box shows the 10 deg grid), the Spacecraft,
  Places and Ground stations tabs, orbit-line boxes, Show places and Show ground stations,
  and the atmosphere switch;
- for a spacecraft: Show info (its elements, attitude mode, next passes and its plot),
  Show data, Align camera, and the attitude modes (Align vehicle);
- for a place or station: Show info (location, beam, radios, next passes and its charts)
  and Ground view.

Messages only go one way, from the page to the world. v4 has no command for a world to
tell a page anything, so the page shows what was chosen in it, not what was clicked in the
3D view, and it cannot show live figures that only the world works out (the link budgets
and the attitude slew). The labels over spacecraft and sites are still canvas text: they
are readable but grey.

## What does not carry over yet

- **The server actions.** Update TLEs, the longer plot spans, saving plots and baking the 2x and
  4x Moon need requests from the world to `tools/serve.py`, which v4 scripts cannot make,
  so the panel does not offer them. Rerun `tools/run_fleet.py` and reload the world instead.
- **Mouse.** Orbiting works by moving the mouse while the view holds the pointer (click the
  view, Esc to let go), not by dragging, and there is no right-drag zoom (use W / S or
  = / -). A click picks what is at the centre of the view.
- **Camera roll.** v4 keeps only the camera's heading and pitch, with the camera's up held
  to the world's up. Views that need roll, such as the Ground view away from the equator and
  Align camera, show the horizon tilted.
- **The panel's place on screen.** The page is drawn over the view where its box is, and it
  appears to follow one frame behind the camera. At a normal frame rate that is a few pixels. In the
  test, which ran at about 2 frames a second, it lagged visibly while the view rode a
  spacecraft.
- **Tested on 12 December 2026** (the sample data, `next.webverse.fivesqd.com`, local server
  only). Seen working: the world loading, the Earth with its night side, link lines, the
  panel (readable and coloured), choosing a spacecraft (the view rides along with it),
  choosing a ground station and its Ground view, and a click in the view reaching the
  script. Not checked: the keyboard shortcuts and orbiting with the mouse, because key
  presses did not land in the slow test tab. The Ground view's horizon came out tilted,
  as described under camera roll.
