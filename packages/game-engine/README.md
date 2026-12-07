# Velora Game Engine

An independent TypeScript game engine implemented by Velora.

## Version 0.1
- Editable scene and game-object model.
- Canvas 2D renderer with a camera-centered world and editor grid.
- Browser runtime loop with keyboard state and frame timing.
- Gravity and static-surface AABB collision response.
- JSON scene serialization and validation.

Rendering, scene data, runtime timing and the initial physics layer are native Velora code. No third-party game engine is embedded. The 0.1 renderer is 2D; a future 3D renderer will be a separate backend and is not claimed by this release.
