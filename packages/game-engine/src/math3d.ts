import type { Vec3 } from "./types3d";
export const vec3 = (x=0,y=0,z=0):Vec3=>({x,y,z});
export const add3=(a:Vec3,b:Vec3):Vec3=>({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
export const sub3=(a:Vec3,b:Vec3):Vec3=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
export const scale3=(v:Vec3,s:number):Vec3=>({x:v.x*s,y:v.y*s,z:v.z*s});
export const dot3=(a:Vec3,b:Vec3):number=>a.x*b.x+a.y*b.y+a.z*b.z;
export const cross3=(a:Vec3,b:Vec3):Vec3=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
export function normalize3(v:Vec3):Vec3{const n=Math.hypot(v.x,v.y,v.z)||1;return scale3(v,1/n);}
export type Mat4=Float32Array;
export function identity4():Mat4{return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);}
export function multiply4(a:Mat4,b:Mat4):Mat4{const out=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)out[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return out;}
export function perspective4(fov:number,aspect:number,near:number,far:number):Mat4{const f=1/Math.tan(fov/2),nf=1/(near-far);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);}
export function lookAt4(eye:Vec3,target:Vec3,up:Vec3):Mat4{const z=normalize3(sub3(eye,target)),x=normalize3(cross3(up,z)),y=cross3(z,x);return new Float32Array([x.x,y.x,z.x,0,x.y,y.y,z.y,0,x.z,y.z,z.z,0,-dot3(x,eye),-dot3(y,eye),-dot3(z,eye),1]);}
export function model4(position:Vec3,rotation:Vec3,scale:Vec3):Mat4{
 const [sx,cx]=[Math.sin(rotation.x),Math.cos(rotation.x)],[sy,cy]=[Math.sin(rotation.y),Math.cos(rotation.y)],[sz,cz]=[Math.sin(rotation.z),Math.cos(rotation.z)];
 const rx=new Float32Array([1,0,0,0,0,cx,sx,0,0,-sx,cx,0,0,0,0,1]);
 const ry=new Float32Array([cy,0,-sy,0,0,1,0,0,sy,0,cy,0,0,0,0,1]);
 const rz=new Float32Array([cz,sz,0,0,-sz,cz,0,0,0,0,1,0,0,0,0,1]);
 const t=identity4();t[12]=position.x;t[13]=position.y;t[14]=position.z;
 const s=identity4();s[0]=scale.x;s[5]=scale.y;s[10]=scale.z;
 return multiply4(t,multiply4(multiply4(rz,multiply4(ry,rx)),s));
}
