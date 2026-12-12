"""SAMPLE fleet for trying the v4 viewer without GMAT.

    python webverse-v4/sample/make_sample.py

Writes webverse-v4/sample/fleet.json in the same shape tools/run_fleet.py writes
data/fleet.json, so the v4 world can be opened before GMAT is installed. It is NOT the
pipeline: every orbit here is a two-body Kepler orbit worked out in this file, the Moon is
on a circular orbit, and there are no passes, charts, radios or terrain results. The real
data still comes from tools/run_fleet.py; webverse-v4/serve.py uses data/fleet.json
whenever it exists and falls back to this sample only when it does not.

Every spacecraft and site name starts with "SAMPLE" so nobody mistakes it for real data.
"""

import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from instruments import cameras, longest_side, read_glb  # noqa: E402  (standard library only)

MU_EARTH = 398600.4415           # km^3/s^2
MU_MOON = 4902.8001
EARTH_RATE_DEG_PER_S = 360.98564736629 / 86400.0
MOON_RADIUS_KM = 1737.4
MOON_DISTANCE_KM = 384400.0
MOON_INCLINATION_DEG = 28.0      # to the Earth's equator: a round, plausible value
STEP_S = 60.0
WINDOW_S = 13 * 3600.0           # 1 h before the "run" to 12 h after, as run_fleet.py
GENERATED_T = 3600.0
MODEL_LENGTH = 1.64              # tools/instruments.py
WGS84_A, WGS84_F = 6378.137, 1 / 298.257223563
TRACK_COLOURS = [(1.00, 0.62, 0.20), (0.35, 0.95, 0.55), (0.95, 0.40, 0.80)]

# name, body, SMA km, ECC, INC, RAAN, AOP, TA (deg), model, size
CRAFT = [
    ("SAMPLE-LEO", "Earth", 6378.137 + 420.0, 0.0005, 51.6, 40.0, 0.0, 0.0, "probe.glb", 1.0),
    ("SAMPLE-SSO", "Earth", 6378.137 + 700.0, 0.0010, 98.2, 160.0, 90.0, 120.0, "probe_3.glb", 0.6),
    ("SAMPLE-LUNAR", "Moon", 1837.4, 0.0010, 90.0, 0.0, 0.0, 0.0, "probe_2.glb", 0.5),
]
PLACES = [("SAMPLE place: Kennedy LC-39A", 28.608389, -80.604333, 0.0)]
STATIONS = [("SAMPLE station", 28.608389, -80.604333, 10.0, 2250.0, 170.0, "2-way"),
            ("SAMPLE station: Canberra", -35.4014, 148.9817, 10.0, 8400.0, 170.0, "1-way")]


def rot_z(v, a):
    c, s = math.cos(a), math.sin(a)
    return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]]


def rot_x(v, a):
    c, s = math.cos(a), math.sin(a)
    return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]]


def kepler_state(mu, a, e, inc, raan, aop, ta0, t):
    """Position and velocity (km, km/s) t seconds after true anomaly ta0, two-body."""
    n = math.sqrt(mu / a ** 3)
    E0 = 2 * math.atan(math.sqrt((1 - e) / (1 + e)) * math.tan(ta0 / 2))
    M = E0 - e * math.sin(E0) + n * t
    E = M
    for _ in range(20):
        E -= (E - e * math.sin(E) - M) / (1 - e * math.cos(E))
    nu = 2 * math.atan2(math.sqrt(1 + e) * math.sin(E / 2), math.sqrt(1 - e) * math.cos(E / 2))
    p = a * (1 - e * e)
    r = p / (1 + e * math.cos(nu))
    pos = [r * math.cos(nu), r * math.sin(nu), 0.0]
    vel = [-math.sqrt(mu / p) * math.sin(nu), math.sqrt(mu / p) * (e + math.cos(nu)), 0.0]
    for f, ang in ((rot_z, aop), (rot_x, inc), (rot_z, raan)):
        pos, vel = f(pos, ang), f(vel, ang)
    return pos, vel


def elements(mu, p, v):
    """Osculating SMA, ECC, INC, RAAN, AOP, TA, period, apoapsis and periapsis radius."""
    r = math.sqrt(sum(c * c for c in p))
    v2 = sum(c * c for c in v)
    h = [p[1] * v[2] - p[2] * v[1], p[2] * v[0] - p[0] * v[2], p[0] * v[1] - p[1] * v[0]]
    hn = math.sqrt(sum(c * c for c in h))
    a = 1 / (2 / r - v2 / mu)
    rv = sum(p[k] * v[k] for k in range(3))
    ev = [((v2 - mu / r) * p[k] - rv * v[k]) / mu for k in range(3)]
    e = math.sqrt(sum(c * c for c in ev))
    inc = math.degrees(math.acos(max(-1, min(1, h[2] / hn))))
    node = [-h[1], h[0], 0.0]
    nn = math.hypot(node[0], node[1])
    raan = math.degrees(math.atan2(node[1], node[0])) % 360 if nn > 1e-9 else 0.0
    if nn > 1e-9 and e > 1e-9:
        aop = math.degrees(math.acos(max(-1, min(1, sum(node[k] * ev[k] for k in range(3)) / (nn * e)))))
        aop = 360 - aop if ev[2] < 0 else aop
    else:
        aop = 0.0
    if e > 1e-9:
        ta = math.degrees(math.acos(max(-1, min(1, sum(ev[k] * p[k] for k in range(3)) / (e * r)))))
        ta = 360 - ta if rv < 0 else ta
    else:
        ta = 0.0
    period = 2 * math.pi * math.sqrt(a ** 3 / mu)
    return [round(x, 6) for x in (a, e, inc, raan, aop, ta, period, a * (1 + e), a * (1 - e))]


def basis_quat(r, u, f):
    """As tools/run_fleet.py basis_quat: [x, y, z, w] of the matrix with columns r, u, f."""
    m00, m10, m20, m01, m11, m21, m02, m12, m22 = r[0], r[1], r[2], u[0], u[1], u[2], f[0], f[1], f[2]
    tr = m00 + m11 + m22
    if tr > 0:
        S = math.sqrt(tr + 1) * 2
        return [(m21 - m12) / S, (m02 - m20) / S, (m10 - m01) / S, 0.25 * S]
    if m00 > m11 and m00 > m22:
        S = math.sqrt(1 + m00 - m11 - m22) * 2
        return [0.25 * S, (m01 + m10) / S, (m02 + m20) / S, (m21 - m12) / S]
    if m11 > m22:
        S = math.sqrt(1 + m11 - m00 - m22) * 2
        return [(m01 + m10) / S, 0.25 * S, (m12 + m21) / S, (m02 - m20) / S]
    S = math.sqrt(1 + m22 - m00 - m11) * 2
    return [(m02 + m20) / S, (m12 + m21) / S, 0.25 * S, (m10 - m01) / S]


def unity_quat(R):
    """As tools/run_fleet.py unity_quat (R: rows, Moon-fixed -> EarthMJ2000Eq)."""
    M = [[R[0][0], R[0][2], R[0][1]], [R[2][0], R[2][2], R[2][1]], [R[1][0], R[1][2], R[1][1]]]
    cols = [[M[i][j] for i in range(3)] for j in range(3)]
    return [round(c, 9) for c in basis_quat(*cols)]


def moon_state(t):
    """A circular, tidally locked Moon: position, velocity and Moon-fixed axes (EME2000)."""
    w = 2 * math.pi / (27.321661 * 86400)
    inc = math.radians(MOON_INCLINATION_DEG)
    ang = 1.2 + w * t
    p = rot_x([MOON_DISTANCE_KM * math.cos(ang), MOON_DISTANCE_KM * math.sin(ang), 0.0], inc)
    v = rot_x([-MOON_DISTANCE_KM * w * math.sin(ang), MOON_DISTANCE_KM * w * math.cos(ang), 0.0], inc)
    x = [-c / MOON_DISTANCE_KM for c in p]                 # Moon-fixed +X faces the Earth
    z = rot_x([0.0, 0.0, 1.0], inc)                         # pole along the orbit normal
    y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
    R = [[x[i], y[i], z[i]] for i in range(3)]
    return p, v, R


def ecef(lat, lon, h_km):
    la, lo = math.radians(lat), math.radians(lon)
    e2 = WGS84_F * (2 - WGS84_F)
    n = WGS84_A / math.sqrt(1 - e2 * math.sin(la) ** 2)
    return [round((n + h_km) * math.cos(la) * math.cos(lo), 6), round((n + h_km) * math.cos(la) * math.sin(lo), 6),
            round((n * (1 - e2) + h_km) * math.sin(la), 6)]


def main():
    times = [i * STEP_S for i in range(int(WINDOW_S / STEP_S) + 1)]
    moon = [moon_state(t) for t in times]
    objects, names, craft, elems, models = {}, {}, {}, {}, {}
    for name, body, a, e, inc, raan, aop, ta, model, size in CRAFT:
        mu = MU_MOON if body == "Moon" else MU_EARTH
        rows, erows = [], []
        for t, (mp, mv, _) in zip(times, moon):
            p, v = kepler_state(mu, a, e, math.radians(inc), math.radians(raan), math.radians(aop),
                                math.radians(ta), t)
            erows.append([t] + elements(mu, p, v))
            if body == "Moon":
                p = [p[k] + mp[k] for k in range(3)]
                v = [v[k] + mv[k] for k in range(3)]
            rows.append({"t": t, "pos": [round(c, 6) for c in p], "vel": [round(c, 9) for c in v]})
        objects[name], names[name] = rows, name
        if model not in models:
            gltf = read_glb(ROOT / "models" / model)[0]
            models[model] = {"scale": MODEL_LENGTH / longest_side(gltf), "cameras": cameras(gltf)}
        craft[name] = {"body": body, "source": "sample", "model": model, "url": f"models/{model}",
                       "size": size, "scale": round(models[model]["scale"] * size, 8)}
        elems[name] = {"fields": ["t", "sma", "ecc", "inc", "raan", "aop", "ta", "period", "rapo", "rper"],
                       "rows": erows, "body": body, "source": "two-body sample, not GMAT"}

    def site(name, lat, lon, agl):
        return {"name": name, "body": "Earth", "lat": lat, "lon": lon, "agl_m": agl, "ground_m": 0.0,
                "ecef_km": ecef(lat, lon, agl / 1000)}

    payload = {
        "sample": "SAMPLE DATA from webverse-v4/sample/make_sample.py: two-body orbits, not GMAT. "
                  "Run tools/run_fleet.py for real data.",
        "epoch": "01 Jan 2026 00:00:00.000",       # replaced with the current time by webverse-v4/serve.py
        "generated": "01 Jan 2026 01:00:00.000",
        "generated_t": GENERATED_T,
        "earth": {"rotation_deg": 100.0, "rate_deg_per_s": EARTH_RATE_DEG_PER_S},
        "sun_dir": [0.8, 0.55, 0.24],
        "moon": {"radius_km": MOON_RADIUS_KM, "levels": {"1": "models/moon.glb"}, "lit": None,
                 "samples": [[t] + [round(c, 6) for c in p + v] + unity_quat(R) for t, (p, v, R) in zip(times, moon)]},
        "names": names,
        "craft": craft,
        "instruments": {m: d["cameras"] for m, d in models.items() if d["cameras"]},
        "tracks": {},
        "places": [site(n, la, lo, agl) for n, la, lo, agl in PLACES],
        "ground_stations": [dict(site(n, la, lo, agl), freq_mhz=f, fov_deg=fov, link=link, radios=[])
                            for n, la, lo, agl, f, fov, link in STATIONS],
        "radios": {},
        "charts": {}, "terrain": {}, "terrain_charts": {}, "timelines": {},
        "objects": objects,
        "elements": elems,
        "passes": [],
    }
    norm = math.sqrt(sum(c * c for c in payload["sun_dir"]))
    payload["sun_dir"] = [round(c / norm, 6) for c in payload["sun_dir"]]
    out = HERE / "fleet.json"
    out.write_text(json.dumps(payload, separators=(",", ":")))
    print(f"wrote {out.relative_to(ROOT)} ({out.stat().st_size / 1e6:.2f} MB, {len(objects)} spacecraft)")



if __name__ == "__main__":
    main()
