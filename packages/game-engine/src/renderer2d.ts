import type { Scene2D } from './types';
export type RenderOptions = { grid?: boolean; selectedId?: string | null; showBounds?: boolean };
export function renderScene2D(ctx: CanvasRenderingContext2D, scene: Scene2D, width: number, height: number, options: RenderOptions = {}): void {
 ctx.clearRect(0,0,width,height); ctx.fillStyle=scene.background; ctx.fillRect(0,0,width,height);
 const scale=Math.min(width/800,height/500); ctx.save(); ctx.translate(width/2,height/2); ctx.scale(scale,scale);
 if(options.grid!==false){ctx.beginPath();ctx.strokeStyle='rgba(148,163,184,.13)';ctx.lineWidth=1/scale;for(let x=-400;x<=400;x+=32){ctx.moveTo(x,-250);ctx.lineTo(x,250);}for(let y=-250;y<=250;y+=32){ctx.moveTo(-400,y);ctx.lineTo(400,y);}ctx.stroke();ctx.strokeStyle='rgba(148,163,184,.28)';ctx.beginPath();ctx.moveTo(-400,0);ctx.lineTo(400,0);ctx.moveTo(0,-250);ctx.lineTo(0,250);ctx.stroke();}
 for(const object of scene.objects){if(!object.visible)continue;const p=object.transform.position,s=object.transform.scale,w=object.size.x*s.x,h=object.size.y*s.y;ctx.save();ctx.translate(p.x,-p.y);ctx.rotate(-object.transform.rotation*Math.PI/180);ctx.fillStyle=object.color;ctx.shadowColor=object.color;ctx.shadowBlur=object.id===options.selectedId?18:7;ctx.fillRect(-w/2,-h/2,w,h);ctx.shadowBlur=0;if(options.showBounds||object.id===options.selectedId){ctx.strokeStyle=object.id===options.selectedId?'#c4b5fd':'rgba(226,232,240,.55)';ctx.lineWidth=2/scale;ctx.setLineDash(object.id===options.selectedId?[]:[5/scale,4/scale]);ctx.strokeRect(-w/2,-h/2,w,h);}ctx.restore();}
 ctx.restore();
}
