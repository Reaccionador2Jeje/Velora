export type Vec3 = { x: number; y: number; z: number };
export type Color3 = { r: number; g: number; b: number };
export type Transform3D = { position: Vec3; rotation: Vec3; scale: Vec3 };
export type MeshPrimitive = "cube" | "plane" | "pyramid";
export type GameObject3D = {
  id: string;
  name: string;
  primitive: MeshPrimitive;
  transform: Transform3D;
  color: Color3;
  visible: boolean;
};
export type Camera3D = { target: Vec3; yaw: number; pitch: number; distance: number; fov: number; near: number; far: number };
export type Scene3D = { id: string; name: string; background: Color3; ambientLight: number; camera: Camera3D; objects: GameObject3D[] };
