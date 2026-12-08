import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const PROJECT_TYPES = ["website","game","node","api","library","fullstack"] as const;
export type ProjectType = typeof PROJECT_TYPES[number];

function manifest(name:string,type:ProjectType):string {
  const scripts = type==="website"||type==="game"
    ? {dev:"node scripts/serve.mjs",build:"node scripts/build.mjs",start:"node scripts/serve.mjs",test:"node --test"}
    : type==="api" ? {dev:"node --watch server.js",start:"node server.js",test:"node --test"}
    : type==="fullstack" ? {dev:"npm run dev --workspaces --if-present",build:"npm run build --workspaces --if-present",test:"npm run test --workspaces --if-present"}
    : {dev:"node --watch index.js",build:"node --check index.js",start:"node index.js",test:"node --test"};
  return JSON.stringify({name,version:"0.1.0",private:type!=="library",type:"module",description:name+" — Velora "+type+" project",...(type==="fullstack"?{workspaces:["apps/*"]}:{}),scripts,...(type==="library"?{exports:"./index.js"}:{})},null,2)+"\n";
}

const websiteAssets=(name:string,game:boolean)=>[
 {path:"index.html",content:'<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+name+'</title><link rel="stylesheet" href="/src/style.css"></head><body><main><p>BUILT WITH VELORA</p><h1>'+name+'</h1><p>Your next idea starts here.</p>'+(game?'<canvas id="game" width="800" height="450"></canvas>':'')+'</main><script type="module" src="/src/main.js"></script></body></html>\n'},
 {path:"src/main.js",content:game?'const canvas=document.querySelector("#game");const ctx=canvas.getContext("2d");ctx.fillStyle="#101827";ctx.fillRect(0,0,800,450);ctx.fillStyle="#aab8ff";ctx.font="28px system-ui";ctx.fillText("Your game starts here",32,60);\n':'console.log("Welcome to '+name+' — powered by Velora.");\n'},
 {path:"src/style.css",content:':root{color-scheme:dark;font-family:system-ui;background:#10131c;color:#f4f6ff}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:2rem}main{width:min(100%,900px)}h1{font-size:clamp(2.5rem,8vw,5rem)}p{color:#b7bfd6}canvas{display:block;width:100%;height:auto;border:1px solid #343d55;border-radius:12px}\n'},
 {path:"scripts/serve.mjs",content:'import{createServer}from"node:http";import{readFile}from"node:fs/promises";import path from"node:path";import{fileURLToPath}from"node:url";const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8"};createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url??"/","http://localhost").pathname);const file=path.resolve(root,"."+ (pathname==="/"?"/index.html":pathname));if(file!==root&&!file.startsWith(root+path.sep))throw Error("invalid path");res.writeHead(200,{"content-type":mime[path.extname(file)]??"application/octet-stream"});res.end(await readFile(file));}catch{res.writeHead(404);res.end("Not found");}}).listen(Number(process.env.PORT??4173),"127.0.0.1",()=>console.log("Velora: http://localhost:"+(process.env.PORT??4173)));\n'},
 {path:"scripts/build.mjs",content:'import{cp,mkdir,rm}from"node:fs/promises";await rm("dist",{recursive:true,force:true});await mkdir("dist",{recursive:true});await cp("index.html","dist/index.html");await cp("src","dist/src",{recursive:true});console.log("Build complete: dist/");\n'}
];

export async function createProject(typeInput:string,name:string,cwd=process.cwd()):Promise<string>{
 const type=typeInput.toLowerCase() as ProjectType;
 if(!PROJECT_TYPES.includes(type))throw Error('Unknown project type "'+typeInput+'". Available: '+PROJECT_TYPES.join(", "));
 if(!/^[a-z0-9][a-z0-9._-]*$/.test(name))throw Error("Project name must use lowercase letters, numbers, dots, underscores or hyphens.");
 const root=path.resolve(cwd,name);if(!root.startsWith(path.resolve(cwd)+path.sep))throw Error("Project must be created inside the current directory.");
 await mkdir(root);
 const files=[{path:"package.json",content:manifest(name,type)},{path:".velora/project.json",content:JSON.stringify({schemaVersion:1,name,type,integrations:[]},null,2)+"\n"},{path:"README.md",content:"# "+name+"\n\nCreated with Velora CLI.\n\nRun `npm install` and `npm run dev`.\n"}];
 if(type==="website"||type==="game")files.push(...websiteAssets(name,type==="game"));
 else if(type==="api")files.push({path:"server.js",content:'import{createServer}from"node:http";createServer((req,res)=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(req.url==="/health"?{status:"ok",service:"'+name+'"}:{message:"Welcome to '+name+'"}));}).listen(Number(process.env.PORT??3000),()=>console.log("API listening on "+(process.env.PORT??3000)));\n'});
 else if(type==="fullstack"){files.push({path:"apps/web/package.json",content:JSON.stringify({name:"@project/web",private:true,type:"module",scripts:{dev:"node --watch server.js",start:"node server.js"}},null,2)+"\n"},{path:"apps/web/server.js",content:'import{createServer}from"node:http";createServer((q,s)=>{s.writeHead(200,{"content-type":"text/html"});s.end("<h1>'+name+'</h1>");}).listen(5173);\n'},{path:"apps/api/package.json",content:JSON.stringify({name:"@project/api",private:true,type:"module",scripts:{dev:"node --watch server.js",start:"node server.js"}},null,2)+"\n"},{path:"apps/api/server.js",content:'import{createServer}from"node:http";createServer((q,s)=>{s.writeHead(200,{"content-type":"application/json"});s.end(JSON.stringify({status:"ok"}));}).listen(3000);\n'});}
 else files.push({path:"index.js",content:type==="library"?'export function hello(name="developer"){return `Hello, ${name}!`;}\n':'console.log("Hello from '+name+'.");\n'},{path:".gitignore",content:"node_modules/\n.env\ndist/\n"});
 for(const file of files){const target=path.join(root,file.path);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,file.content,{flag:"wx"});}
 return root;
}

export async function initializeProject(typeInput="node",cwd=process.cwd()):Promise<void>{
 const type=typeInput.toLowerCase() as ProjectType;if(!PROJECT_TYPES.includes(type))throw Error("Unknown project type. Available: "+PROJECT_TYPES.join(", "));
 const config=path.join(cwd,".velora","project.json");try{await readFile(config,"utf8");throw Error("This directory is already a Velora project.");}catch(e){if(e instanceof Error&&e.message.includes("already a Velora"))throw e;if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
 let name=path.basename(cwd);try{name=JSON.parse(await readFile(path.join(cwd,"package.json"),"utf8")).name??name;}catch{}
 await mkdir(path.dirname(config),{recursive:true});await writeFile(config,JSON.stringify({schemaVersion:1,name,type,integrations:[]},null,2)+"\n",{flag:"wx"});console.log("Initialized Velora "+type+" project in "+cwd);
}
