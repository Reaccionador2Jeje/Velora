import { lookAt4, model4, multiply4, perspective4, vec3 } from "./math3d";
import type { GameObject3D, Scene3D } from "./types3d";
type MeshData={vertices:number[];normals:number[]};
const cube:MeshData={vertices:[-1,-1,1,1,-1,1,1,1,1,-1,-1,1,1,1,1,-1,1,1, 1,-1,-1,-1,-1,-1,-1,1,-1,1,-1,-1,-1,1,-1,1,1,-1, -1,1,1,1,1,1,1,1,-1,-1,1,1,1,1,-1,-1,1,-1, -1,-1,-1,1,-1,-1,1,-1,1,-1,-1,-1,1,-1,1,-1,-1,1, 1,-1,1,1,-1,-1,1,1,-1,1,-1,1,1,1,-1,1,1,1, -1,-1,-1,-1,-1,1,-1,1,1,-1,-1,-1,-1,1,1,-1,1,-1],normals:[...Array(6)].flatMap((_,i)=>{const n=[[0,0,1],[0,0,-1],[0,1,0],[0,-1,0],[1,0,0],[-1,0,0]][i];return [...n,...n,...n,...n,...n,...n];})};
const plane:MeshData={vertices:[-1,0,-1,-1,0,1,1,0,1,-1,0,-1,1,0,1,1,0,-1],normals:Array(6).fill([0,1,0]).flat()};
const pyramid:MeshData={vertices:[
 0,1,0,-1,-1,1,1,-1,1,
 0,1,0,1,-1,1,1,-1,-1,
 0,1,0,1,-1,-1,-1,-1,-1,
 0,1,0,-1,-1,-1,-1,-1,1,
 -1,-1,-1,1,-1,-1,1,-1,1,
 -1,-1,-1,1,-1,1,-1,-1,1
],normals:[
 0,.447,.894,0,.447,.894,0,.447,.894,
 .894,.447,0,.894,.447,0,.894,.447,0,
 0,.447,-.894,0,.447,-.894,0,.447,-.894,
 -.894,.447,0,-.894,.447,0,-.894,.447,0,
 0,-1,0,0,-1,0,0,-1,0,
 0,-1,0,0,-1,0,0,-1,0
]};
const vertexShader=`attribute vec3 aPosition;attribute vec3 aNormal;uniform mat4 uMvp;uniform mat4 uModel;varying vec3 vNormal;void main(){gl_Position=uMvp*vec4(aPosition,1.0);vNormal=mat3(uModel)*aNormal;}`;
const fragmentShader=`precision mediump float;uniform vec3 uColor;uniform float uAmbient;varying vec3 vNormal;void main(){vec3 n=normalize(vNormal);vec3 light=normalize(vec3(-0.45,0.85,0.55));float diffuse=max(dot(n,light),0.0);float intensity=clamp(uAmbient+diffuse*0.72,0.0,1.0);gl_FragColor=vec4(uColor*intensity,1.0);}`;
function shader(gl:WebGLRenderingContext,type:number,source:string):WebGLShader{const item=gl.createShader(type);if(!item)throw new Error("WebGL shader allocation failed.");gl.shaderSource(item,source);gl.compileShader(item);if(!gl.getShaderParameter(item,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(item)||"Shader compilation failed.";gl.deleteShader(item);throw new Error(message);}return item;}
function program(gl:WebGLRenderingContext):WebGLProgram{const p=gl.createProgram();if(!p)throw new Error("WebGL program allocation failed.");gl.attachShader(p,shader(gl,gl.VERTEX_SHADER,vertexShader));gl.attachShader(p,shader(gl,gl.FRAGMENT_SHADER,fragmentShader));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p)||"WebGL program link failed.");return p;}
export class VeloraRenderer3D{
 private gl:WebGLRenderingContext;private program:WebGLProgram;private buffers=new Map<string,{position:WebGLBuffer;normal:WebGLBuffer;count:number}>();private locations:{position:number;normal:number;mvp:WebGLUniformLocation|null;model:WebGLUniformLocation|null;color:WebGLUniformLocation|null;ambient:WebGLUniformLocation|null};
 constructor(private canvas:HTMLCanvasElement){const gl=canvas.getContext("webgl",{alpha:false,antialias:true});if(!gl)throw new Error("WebGL is unavailable on this device/browser.");this.gl=gl;this.program=program(gl);this.locations={position:gl.getAttribLocation(this.program,"aPosition"),normal:gl.getAttribLocation(this.program,"aNormal"),mvp:gl.getUniformLocation(this.program,"uMvp"),model:gl.getUniformLocation(this.program,"uModel"),color:gl.getUniformLocation(this.program,"uColor"),ambient:gl.getUniformLocation(this.program,"uAmbient")};gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);}
 private mesh(object:GameObject3D){const gl=this.gl;let item=this.buffers.get(object.primitive);if(item)return item;const data=object.primitive==="plane"?plane:object.primitive==="pyramid"?pyramid:cube;const position=gl.createBuffer(),normal=gl.createBuffer();if(!position||!normal)throw new Error("Could not allocate mesh buffers.");gl.bindBuffer(gl.ARRAY_BUFFER,position);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.vertices),gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,normal);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data.normals),gl.STATIC_DRAW);item={position,normal,count:data.vertices.length/3};this.buffers.set(object.primitive,item);return item;}
 render(scene:Scene3D){const gl=this.gl,w=this.canvas.width,h=this.canvas.height;if(!w||!h)return;gl.viewport(0,0,w,h);gl.clearColor(scene.background.r,scene.background.g,scene.background.b,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);const c=scene.camera;const eye=vec3(c.target.x+Math.cos(c.pitch)*Math.sin(c.yaw)*c.distance,c.target.y+Math.sin(c.pitch)*c.distance,c.target.z+Math.cos(c.pitch)*Math.cos(c.yaw)*c.distance);const view=lookAt4(eye,c.target,vec3(0,1,0));const projection=perspective4(c.fov*Math.PI/180,w/h,c.near,c.far);for(const object of scene.objects){if(!object.visible)continue;const mesh=this.mesh(object);const model=model4(object.transform.position,{x:object.transform.rotation.x*Math.PI/180,y:object.transform.rotation.y*Math.PI/180,z:object.transform.rotation.z*Math.PI/180},object.transform.scale);const mvp=multiply4(projection,multiply4(view,model));gl.bindBuffer(gl.ARRAY_BUFFER,mesh.position);gl.enableVertexAttribArray(this.locations.position);gl.vertexAttribPointer(this.locations.position,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.normal);gl.enableVertexAttribArray(this.locations.normal);gl.vertexAttribPointer(this.locations.normal,3,gl.FLOAT,false,0,0);gl.uniformMatrix4fv(this.locations.mvp,false,mvp);gl.uniformMatrix4fv(this.locations.model,false,model);gl.uniform3f(this.locations.color,object.color.r,object.color.g,object.color.b);gl.uniform1f(this.locations.ambient,scene.ambientLight);gl.drawArrays(gl.TRIANGLES,0,mesh.count);}}
 dispose(){const gl=this.gl;for(const item of this.buffers.values()){gl.deleteBuffer(item.position);gl.deleteBuffer(item.normal);}this.buffers.clear();gl.deleteProgram(this.program);}
}
