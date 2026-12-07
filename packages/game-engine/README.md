# Velora Game Engine

An independent TypeScript game engine implemented by Velora.

## 0.2 — native 3D foundation

- WebGL 1 renderer with depth testing, back-face culling and shader compilation checks.
- Perspective camera with orbit controls in the 3D editor.
- Native cube, plane and pyramid mesh data.
- Directional diffuse lighting and configurable ambient light.
- 3D scene/object model, transform inspector and JSON export.
- Existing 2D renderer, scene editor, runtime loop and initial AABB physics remain available.
- VELORA Create receives the current 2D or 3D scene as structured JSON context.

The 3D backend is implemented in this repository; it does not embed another game engine. The renderer currently targets WebGL 1 for broad browser compatibility. This is an early 3D foundation, not a complete AAA engine: advanced materials, skeletal animation, physics, asset import and native platform export remain future work.
