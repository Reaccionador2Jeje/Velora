export type Vec2 = { x: number; y: number };
export type Transform2D = { position: Vec2; rotation: number; scale: Vec2 };
export type Body2D = { enabled: boolean; velocity: Vec2; gravityScale: number; static: boolean };
export type GameObject2D = { id: string; name: string; transform: Transform2D; size: Vec2; color: string; visible: boolean; body: Body2D };
export type Scene2D = { id: string; name: string; background: string; gravity: Vec2; objects: GameObject2D[] };
export type EngineInput = { keys: ReadonlySet<string>; pointer: Vec2 };
export type EngineFrame = { deltaSeconds: number; elapsedSeconds: number; input: EngineInput };
