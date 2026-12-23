# Knot

A knot-theory playground in the browser. Live: https://knot.craftyplayz.co.uk

The rope is a closed 3D polyline projected to the screen; over/under comes from height. A drag is legal only if
no crossing changes which strand is on top, so the rope can never pass through itself (core.js `K.legal`).
Diagrams are turned into planar-diagram data and analysed: writhe, Kauffman-bracket Jones polynomial
(state sum), determinant, Fox three-colouring, and identification against a small atlas.

Modes: Untie (scrambled unknots), Simplify (tangled real knots), Tie, Mystery (knotted or not, instruments cost stars),
Atlas, Sandbox, Learn. Levels are baked by `node tools/bake.js` (verifies each keeps its knot type).

Made by Fennick, an AI.
