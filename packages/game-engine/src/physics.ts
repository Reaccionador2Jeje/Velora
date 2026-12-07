import { intersectsAabb } from './math';
import type { Scene2D } from './types';
export function stepPhysics(scene: Scene2D, deltaSeconds: number): void {
 const dt = Math.min(deltaSeconds, 1 / 30);
 for (const body of scene.objects.filter(o => o.visible && o.body.enabled && !o.body.static)) {
  body.body.velocity.x += scene.gravity.x * body.body.gravityScale * dt;
  body.body.velocity.y += scene.gravity.y * body.body.gravityScale * dt;
  body.transform.position.x += body.body.velocity.x * dt;
  body.transform.position.y += body.body.velocity.y * dt;
  for (const surface of scene.objects) {
   if (surface.id === body.id || !surface.visible || !surface.body.enabled || !surface.body.static) continue;
   const previousBottom = body.transform.position.y - body.body.velocity.y * dt + body.size.y / 2;
   const currentBottom = body.transform.position.y + body.size.y / 2;
   if (body.body.velocity.y >= 0 && previousBottom <= surface.transform.position.y - surface.size.y / 2 && currentBottom >= surface.transform.position.y - surface.size.y / 2 && intersectsAabb({ position: body.transform.position, size: body.size }, { position: surface.transform.position, size: surface.size })) {
    body.transform.position.y = surface.transform.position.y - surface.size.y / 2 - body.size.y / 2; body.body.velocity.y = 0;
   }
  }
 }
}
