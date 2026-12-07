import type { GameObject2D, Scene2D } from './types';
const makeId = (): string => globalThis.crypto?.randomUUID?.() ?? ('obj-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8));
export function createGameObject(name = 'Sprite', x = 0, y = 0): GameObject2D {
 return { id: makeId(), name, transform: { position: { x, y }, rotation: 0, scale: { x: 1, y: 1 } }, size: { x: 96, y: 64 }, color: '#8b7cff', visible: true, body: { enabled: true, velocity: { x: 0, y: 0 }, gravityScale: 0, static: true } };
}
export function createScene(name = 'Main Scene'): Scene2D {
 return { id: makeId(), name, background: '#111827', gravity: { x: 0, y: 980 }, objects: [
  { ...createGameObject('Ground', 0, 205), size: { x: 640, y: 36 }, color: '#334155' },
  { ...createGameObject('Player', -115, 95), color: '#8b7cff', body: { enabled: true, velocity: { x: 0, y: 0 }, gravityScale: 1, static: false } },
  { ...createGameObject('Platform', 125, 115), size: { x: 150, y: 22 }, color: '#0ea5a4' }
 ] };
}
export function serializeScene(scene: Scene2D): string { return JSON.stringify(scene, null, 2); }
export function parseScene(source: string): Scene2D {
 const value: unknown = JSON.parse(source);
 if (!value || typeof value !== 'object' || !('objects' in value) || !Array.isArray((value as Scene2D).objects)) throw new Error('Invalid Velora scene: expected an objects array.');
 return value as Scene2D;
}
