import type { Vec2 } from './types';
export const vec2 = (x = 0, y = 0): Vec2 => ({ x, y });
export const add2 = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const scale2 = (v: Vec2, amount: number): Vec2 => ({ x: v.x * amount, y: v.y * amount });
export const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
export function intersectsAabb(a: { position: Vec2; size: Vec2 }, b: { position: Vec2; size: Vec2 }): boolean {
  return Math.abs(a.position.x - b.position.x) * 2 < a.size.x + b.size.x && Math.abs(a.position.y - b.position.y) * 2 < a.size.y + b.size.y;
}
