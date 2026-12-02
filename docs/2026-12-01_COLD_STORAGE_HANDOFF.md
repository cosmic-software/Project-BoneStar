# WebVerse cold-storage handoff — 2026-12-01

Status: DORMANT, not cancelled. Resume only on owner direction. Preserve existing history and assets; keep repository writable and visibility unchanged.

## Baseline
GMAT R2026a with SPICESGP4 performs propagation; Python 3.11+ with numpy, matplotlib and pillow generates OEM/JSON and charts. WebVerse interpolates state. See README.md and docs/FUTURE_IDEAS.md. Run python tools/run_fleet.py and python tools/serve.py; open http://localhost:8000/webverse/index.veml in WebVerse desktop. Existing world uses 1 unit = 100 km. Known runtime issues include transparency sorting and model caching.

## Exporter
Goal: Blender add-on exporting VEML/VML and GLB for Five Squared Interactive. Existing webverse/index.veml uses VEML 3.0 namespace, xsi:type="mesh", UUID IDs, xsi:type="scaletransform" and relative mesh-name/mesh-resource paths. Earlier unnamespaced meshentity proposal is not validated and must not be treated as compatible. Prototype planned at tools/blender_veml_prototype.py; verify file exists before use.

## Restart roadmap
1. Obtain official VEML schema and record Blender/WebVerse versions; verify supported extensions.
2. Test asymmetric textured mesh, basis/handedness, units, quaternion convention and origin; avoid double transforms.
3. Implement local-space GLB with world TRS, hierarchy, stable IDs, shared assets, safe filenames, textures and selection restoration; handle negative/nonuniform scale and shear.
4. Validate schema, missing assets, known transforms and WebVerse load; add lights/cameras only per documented support.
5. Verify original GMAT playback unchanged; document installation and troubleshooting.
6. Preserve external datasets, untracked local files, dependency versions and verified offline clone including LFS if applicable.

No runtime tests or independent backup performed. Keep BOSUN UPBGE and business repositories separate.
