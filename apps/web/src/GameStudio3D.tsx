import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { Box, Camera, Cuboid, Download, Gamepad2, Layers3, Plus, Rotate3D, Trash2, Zap } from "lucide-react";
import { createObject3D, createScene3D, serializeScene3D, VeloraRenderer3D, type GameObject3D, type MeshPrimitive, type Scene3D } from "../../../packages/game-engine/src";
import "./GameStudio3D.css";

type Props = { onBack: () => void; onOpenCreate: (prompt: string) => void };
export default function GameStudio3D({ onBack, onOpenCreate }: Props) {
 const [scene,setScene]=useState<Scene3D>(()=>createScene3D());
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [notice,setNotice]=useState("WebGL renderer ready");
 const canvasRef=useRef<HTMLCanvasElement>(null);
 const rendererRef=useRef<VeloraRenderer3D|null>(null);
 const drag=useRef<{x:number;y:number;active:boolean}>({x:0,y:0,active:false});
 const selected=scene.objects.find(o=>o.id===selectedId)??null;
 useEffect(()=>{
  const canvas=canvasRef.current;if(!canvas)return;
  let renderer:VeloraRenderer3D;
  try{renderer=new VeloraRenderer3D(canvas);rendererRef.current=renderer;renderer.render(scene);}
  catch(error){setNotice(error instanceof Error?error.message:"Could not initialize WebGL.");return;}
  const resize=()=>{const rect=canvas.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=Math.max(1,Math.floor(rect.width*dpr));canvas.height=Math.max(1,Math.floor(rect.height*dpr));renderer.render(scene);};
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  return()=>{observer.disconnect();renderer.dispose();rendererRef.current=null;};
 },[]);
 useEffect(()=>{rendererRef.current?.render(scene);},[scene]);
 function add(primitive:MeshPrimitive){const item=createObject3D(primitive[0].toUpperCase()+primitive.slice(1),primitive,scene.objects.length%3-1,0,0);setScene(s=>({...s,objects:[...s.objects,item]}));setSelectedId(item.id);setNotice(primitive+" added to scene");}
 function update(fn:(object:GameObject3D)=>GameObject3D){if(!selectedId)return;setScene(s=>({...s,objects:s.objects.map(o=>o.id===selectedId?fn(o):o)}));}
 function remove(){if(!selectedId)return;setScene(s=>({...s,objects:s.objects.filter(o=>o.id!==selectedId)}));setSelectedId(null);}
 function exportScene(){const url=URL.createObjectURL(new Blob([serializeScene3D(scene)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="velora-scene-3d.json";a.click();URL.revokeObjectURL(url);setNotice("3D scene exported");}
 function pointerDown(e:ReactPointerEvent<HTMLCanvasElement>){drag.current={x:e.clientX,y:e.clientY,active:true};e.currentTarget.setPointerCapture(e.pointerId);}
 function pointerMove(e:React.PointerEvent<HTMLCanvasElement>){if(!drag.current.active||!(e.buttons&1))return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;drag.current={x:e.clientX,y:e.clientY,active:true};setScene(s=>({...s,camera:{...s.camera,yaw:s.camera.yaw-dx*.008,pitch:Math.max(-1.35,Math.min(1.35,s.camera.pitch+dy*.008))}}));}
 function pointerUp(){drag.current.active=false;}
 function wheelZoom(e:ReactWheelEvent<HTMLCanvasElement>){e.preventDefault();setScene(s=>({...s,camera:{...s.camera,distance:Math.max(2,Math.min(20,s.camera.distance+e.deltaY*.01))}}));}
 return <section className="game3d-studio">
  <header className="game3d-header"><div className="game3d-brand"><span><Gamepad2 size={19}/></span><div><strong>VELORA Game Engine</strong><small>3D Workspace · WebGL backend</small></div></div><div className="game3d-actions"><button onClick={onBack}>← 2D Editor</button><button onClick={exportScene}><Download size={14}/> Export 3D scene</button><button className="game3d-primary" onClick={()=>onOpenCreate("Continue this 3D game project in VELORA Create / OpenCode. Current 3D scene JSON:\n"+serializeScene3D(scene))}><Zap size={14}/> Open VELORA Create</button></div></header>
  <div className="game3d-toolbar"><span><Rotate3D size={15}/> PERSPECTIVE VIEW</span><span className="game3d-hint"><Camera size={14}/> Drag to orbit · Scroll to zoom</span><span className="game3d-status"><i/> WEBGL ACTIVE</span></div>
  <div className="game3d-layout"><aside className="game3d-hierarchy"><div className="game3d-section-title">SCENE OBJECTS</div>{scene.objects.map(o=><button key={o.id} className={selectedId===o.id?"selected":""} onClick={()=>setSelectedId(o.id)}><Cuboid size={14}/>{o.name}<small>{o.primitive}</small></button>)}<div className="game3d-add"><div className="game3d-section-title">CREATE PRIMITIVE</div><button onClick={()=>add("cube")}><Plus size={14}/> Cube</button><button onClick={()=>add("plane")}><Plus size={14}/> Plane</button><button onClick={()=>add("pyramid")}><Plus size={14}/> Pyramid</button></div></aside>
   <main className="game3d-viewport"><div className="game3d-viewport-label"><span><i/> SCENE VIEW</span><span>REAL-TIME 3D</span></div><canvas ref={canvasRef} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onWheel={wheelZoom} aria-label="Velora 3D scene viewport"/><div className="game3d-bottom"><span>{scene.objects.length} meshes</span><span>{notice}</span><span>Orbit camera</span></div></main>
   <aside className="game3d-inspector"><div className="game3d-section-title">INSPECTOR</div>{selected?<div className="game3d-fields"><div className="game3d-object-title"><Box size={17}/><strong>{selected.name}</strong></div><label>Object name<input value={selected.name} onChange={e=>update(o=>({...o,name:e.target.value}))}/></label><div className="game3d-section-title">TRANSFORM</div>{(["position","rotation","scale"] as const).map(group=><div className="game3d-vector" key={group}><span>{group.toUpperCase()}</span>{(["x","y","z"] as const).map(axis=><label key={axis}>{axis.toUpperCase()}<input type="number" step={group==="rotation"?5:.1} value={Number(selected.transform[group][axis].toFixed(2))} onChange={e=>update(o=>({...o,transform:{...o.transform,[group]:{...o.transform[group],[axis]:Number(e.target.value)}}}))}/></label>)}</div>)}<label>Material color<input type="color" value={"#"+[selected.color.r,selected.color.g,selected.color.b].map(v=>Math.round(v*255).toString(16).padStart(2,"0")).join("")} onChange={e=>{const n=e.target.value;update(o=>({...o,color:{r:parseInt(n.slice(1,3),16)/255,g:parseInt(n.slice(3,5),16)/255,b:parseInt(n.slice(5,7),16)/255}}));}}/></label><label className="game3d-visible"><input type="checkbox" checked={selected.visible} onChange={e=>update(o=>({...o,visible:e.target.checked}))}/> Visible</label><button className="game3d-delete" onClick={remove}><Trash2 size={14}/> Delete object</button></div>:<p className="game3d-empty">Select a mesh to edit its transform and material.</p>}
   <div className="game3d-camera"><div className="game3d-section-title">CAMERA</div><label>Distance<input type="range" min="2" max="20" step=".25" value={scene.camera.distance} onChange={e=>setScene(s=>({...s,camera:{...s.camera,distance:Number(e.target.value)}}))}/></label><label>Field of view<input type="range" min="30" max="100" value={scene.camera.fov} onChange={e=>setScene(s=>({...s,camera:{...s.camera,fov:Number(e.target.value)}}))}/></label></div>
   </aside>
  </div>
  <footer className="game3d-footer"><span><i/> Velora 3D renderer initialized</span><span>Custom WebGL pipeline · Perspective camera · Directional lighting</span></footer>
 </section>;
}
