# Original GLB import and diagnostics

This feature previews a user-supplied glTF 2.0 binary (.glb) in the existing Three.js viewport. It does not regenerate, replace, retopologize, rebind, or rewrite the imported mesh, materials, skin weights, joint hierarchy, or morph targets.

## Import flow

1. Select the original .glb from the Import Original GLB control.
2. Parse the file in the browser with Three.js GLTFLoader.
3. Analyze the parsed scene for node, mesh, skinned-mesh, joint, morph-target and animation counts; transform validity; skin attribute presence; normalized vertex weights; and model bounds.
4. Display the original scene in the viewport. The generated procedural body and generated skeleton overlay are suppressed while the imported asset is active so they cannot be mistaken for the original character.

## Preservation contract

The imported scene is attached directly to the viewport group. The diagnostics helper reads object transforms, geometry attributes, skeleton bones, and bounds only. It does not write to the source geometry or skeleton. The original GLB is not uploaded to the repository or sent to a server by this import flow.

## Current limitation

This is an import and inspection stage, not yet a retargeting or deformation editor. A successful import does not prove that the original character can be driven by OSTEORIG's generated skeleton. The next stage must map the imported rig's joints to animation controls and validate representative poses against the original skin weights.
