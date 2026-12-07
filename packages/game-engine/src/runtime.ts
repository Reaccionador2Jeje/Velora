import { stepPhysics } from './physics';
import type { EngineFrame, Scene2D } from './types';
export class VeloraRuntime {
 private frameHandle=0; private running=false; private previousTime=0; private elapsed=0; private keys=new Set<string>();
 private onKeyDown=(event:KeyboardEvent)=>this.keys.add(event.code);
 private onKeyUp=(event:KeyboardEvent)=>this.keys.delete(event.code);
 constructor(public scene:Scene2D,private onFrame:(frame:EngineFrame)=>void){}
 start():void{if(this.running||typeof window==='undefined')return;this.running=true;this.previousTime=performance.now();window.addEventListener('keydown',this.onKeyDown);window.addEventListener('keyup',this.onKeyUp);const tick=(time:number)=>{if(!this.running)return;const deltaSeconds=Math.min((time-this.previousTime)/1000,.05);this.previousTime=time;this.elapsed+=deltaSeconds;const frame:EngineFrame={deltaSeconds,elapsedSeconds:this.elapsed,input:{keys:this.keys,pointer:{x:0,y:0}}};stepPhysics(this.scene,deltaSeconds);this.onFrame(frame);this.frameHandle=requestAnimationFrame(tick);};this.frameHandle=requestAnimationFrame(tick);}
 stop():void{this.running=false;cancelAnimationFrame(this.frameHandle);window.removeEventListener('keydown',this.onKeyDown);window.removeEventListener('keyup',this.onKeyUp);this.keys.clear();}
 get isRunning():boolean{return this.running;}
}
