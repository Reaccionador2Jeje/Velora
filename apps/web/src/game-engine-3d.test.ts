import { describe, expect, it } from "vitest";
import { createObject3D, createScene3D, parseScene3D, serializeScene3D } from "../../../packages/game-engine/src/scene3d";
import { identity4, model4, perspective4 } from "../../../packages/game-engine/src/math3d";

describe("Velora 3D scene model", () => {
  it("creates a scene with a perspective camera and starter meshes", () => {
    const scene = createScene3D();
    expect(scene.camera.fov).toBeGreaterThan(0);
    expect(scene.objects.map((object) => object.primitive)).toEqual(["cube", "plane"]);
  });

  it("round-trips a 3D scene through JSON", () => {
    const scene = createScene3D("Test world");
    const restored = parseScene3D(serializeScene3D(scene));
    expect(restored.name).toBe("Test world");
    expect(restored.objects).toHaveLength(scene.objects.length);
  });

  it("creates independent objects with transform defaults", () => {
    const a = createObject3D();
    const b = createObject3D();
    expect(a.id).not.toBe(b.id);
    expect(a.transform.scale).toEqual({ x: 1, y: 1, z: 1 });
  });
});

describe("Velora 3D math", () => {
  it("builds finite perspective and model matrices", () => {
    const projection = perspective4(Math.PI / 3, 16 / 9, 0.1, 100);
    const model = model4({ x: 2, y: 3, z: -4 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 2, z: 1 });
    expect([...projection, ...model].every(Number.isFinite)).toBe(true);
    expect(identity4()[0]).toBe(1);
    expect(model[12]).toBe(2);
    expect(model[13]).toBe(3);
    expect(model[14]).toBe(-4);
  });
});
