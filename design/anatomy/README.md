# Atlas body study

The mobile candidate is atlas.glb. The visible mesh in atlas.blend is the same final surface. Unhide the two MPFB objects to inspect the original rig and shape keys. The final surface is baked, so changes to the hidden rig do not propagate. Regenerate from the script for a new variant.

## Back study (V4)

Open `v4/compare.png` for the V3 and V4 back comparison, or `v4/overview.png` for five angles. Use `v4/rear-quarter.png` to inspect where the upper back meets the shoulders. The GLB embeds its texture. The torso is still one continuous surface.

```powershell
.\.tools\anatomy\blender-4.5.9-windows-x64\blender.exe -b --factory-startup --python-exit-code 1 -P scripts/atlas-detail.py -- --v4
```

V4 reuses V3's anterior and leg shaping. The posterior contour functions in `scripts/atlas_back.py` use absolute lateral position and height in hundredths of the standing height. The trapezius, scapular spine, rear deltoid, posterior axillary fold, lumbar boundary and iliac crest guide both shading and relief. These are stylized visual landmarks. They are not validated anatomical masks. When adding selection regions, check the side and rear angles and account for the difference between the pre-displacement and final vertex positions. Rebuild masks on the chosen final mesh because decimation can change vertex indices.

## Refined study (V3)

Open `v3/overview.png` for all four angles. The reduced-size `v3/compare.png` pairs V2 and V3 from the front, then V2 and V3 from the back. The GLB contains the matte material and its texture. The source preserves the hidden MPFB body and rig from V1. This is a single continuous surface with no interactive regions.

From the repository root, regenerate V3 from the saved V1 source with

```powershell
.\.tools\anatomy\blender-4.5.9-windows-x64\blender.exe -b --factory-startup --python-exit-code 1 -P scripts/atlas-detail.py -- --v3
```

The V3-specific silhouette, relief, and fiber paths live in `scripts/atlas_flow.py`. Adjust STRENGTH there to tune the grain. Add `--draft` after `--v3` for test renders in `.tools/anatomy/v3`. The two comparison sheets are assembled separately.

## Detailed study (V2)

The `v2` folder contains a second study. Its GLB and Blender file each embed the fiber texture. Only the GLB is needed for a viewer. The comparison shows V1 followed by V2 for the front and then the back.

Run the following from the project root to rebuild V2 using the saved V1 Blender file.

```powershell
.\.tools\anatomy\blender-4.5.9-windows-x64\blender.exe -b --factory-startup --python-exit-code 1 -P scripts/atlas-detail.py
```

Adjust RELIEF for sculpt depth, CONTOUR for fold shading and FIBERS for strand contrast. Append `-- --draft` to write a test export under `.tools/anatomy/v2`. A normal run replaces the V2 model, source, texture and four individual views. The comparison and overview are separate contact sheets. The contour placement assumes V1's height and stance.

## Rebuild V1 from the project root

```powershell
.\.tools\anatomy\blender-4.5.9-windows-x64\blender.exe -b --factory-startup --python-exit-code 1 -P scripts/generate-atlas.py
```

Append `-- --draft` for small renders under `.tools/anatomy`. A normal run replaces the GLB, Blender source and four individual PNGs. Save manual edits under another name. The overview is a separate contact sheet.

In `scripts/generate-atlas.py`, adjust MACRO and TARGETS for physique, ARM_ANGLE and FOREARM_ANGLE for pose, DETAIL for surface relief, COLOR and ROUGHNESS for shading and TRIANGLES for the mesh budget. HEIGHT is in metres. The head loft and muscle contours assume adult proportions and a relaxed A-pose. Check all four views after larger changes.

The portable install is local and ignored by Git. To reconstruct it, unpack the [Blender 4.5.9 Windows x64 ZIP](https://download.blender.org/release/Blender4.5/) under `.tools/anatomy` and create a portable folder alongside blender.exe. Place [MPFB 2.0.18](https://github.com/makehumancommunity/mpfb2)'s src/mpfb directory in portable/extensions/user_default/mpfb. The generator enables the extension for that process.

## Implementation references

- [MPFB scripting examples](https://github.com/makehumancommunity/mpfb2/tree/master/script_samples) 01–03 cover character creation, targets and rigs.
- [HumanService](https://github.com/makehumancommunity/mpfb2/blob/master/docs/services/humanservice.md) and [TargetService](https://github.com/makehumancommunity/mpfb2/blob/master/docs/services/targetservice.md) document the service calls.
- [MPFB MCP bridge](https://github.com/makehumancommunity/mpfb-mcp/tree/master/bridge) was consulted for phenotype handling. No MCP server is needed.
