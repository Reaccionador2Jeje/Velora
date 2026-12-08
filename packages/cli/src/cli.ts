import{access,readFile}from"node:fs/promises";import os from"node:os";import path from"path";import{createProject,initializeProject,PROJECT_TYPES}from"./project.js";import{findRoot,packageInfo,runScript}from"./scripts.js";import{loadPlugins}from"./plugins.js";import{packageCommand}from"./package-manager.js";import{sdkCommand}from"./sdk.js";
export const VERSION="0.2.0";
function help(){console.log(\`VELORA CLI \${VERSION} — Universal development toolkit

Usage: velora <command> [options]

Project:
  create <type> <name>  Create a project
  init [type]           Initialize the current directory
  info                  Show project details
  doctor                Diagnose the environment

Development:
  dev [args...]         Run the dev script
  run [args...]         Run the start script
  build [args...]       Run the build script
  test [args...]        Run the test script
  lint [args...]        Run the lint script

Packages and SDKs:
  pkg <action>          Manage npm dependencies
  sdk <action>          Discover and install supported SDKs

Extensions:
  plugin list           List local plugins

Types: \${PROJECT_TYPES.join(", ")}
Examples: velora create website my-site | velora create game my-game | velora create api my-api
Run "velora pkg" or "velora sdk" for their subcommands.
\`);}
async function info(){const root=await findRoot(),pkg=await packageInfo(root);let cfg:{name?:string;type?:string;integrations?:string[]}={};try{cfg=JSON.parse(await readFile(path.join(root,".velora/project.json"),"utf8"));}catch{}console.log("Project: "+(cfg.name??pkg.name??path.basename(root))+"\nDirectory: "+root+"\nType: "+(cfg.type??"unregistered")+"\nIntegrations: "+(cfg.integrations?.join(", ")||"none")+"\nScripts: "+Object.keys(pkg.scripts??{}).join(", "));}
async function doctor(){console.log("VELORA CLI diagnostics\nNode.js: "+process.version+(Number(process.versions.node.split(".")[0])>=22?" ✓":" (requires 22+)")+"\nPlatform: "+process.platform+" / "+process.arch+"\nOS: "+os.type()+" "+os.release());try{await access(path.join(process.cwd(),"package.json"));console.log("Project: package.json found ✓");}catch{console.log("Project: no package.json in current directory");}}
export async function runCli(argv=process.argv.slice(2)):Promise<number>{const[command="help",...args]=argv;if(["help","--help","-h"].includes(command)){help();return 0;}if(["version","--version","-v"].includes(command)){console.log("Velora CLI v"+VERSION);return 0;}
try{switch(command){case"create":{if(!args[0]||!args[1]){console.error("Usage: velora create <type> <name>");return 2;}const root=await createProject(args[0],args[1]);console.log("Created "+args[0]+" project at "+root+"\nNext: cd "+path.basename(root)+" && npm run dev");return 0;}case"init":await initializeProject(args[0]);return 0;case"info":await info();return 0;case"doctor":await doctor();return 0;case"dev":return await runScript("dev",args);case"run":return await runScript("start",args);case"build":return await runScript("build",args);case"test":return await runScript("test",args);case"lint":return await runScript("lint",args);case"pkg":return await packageCommand(args);case"sdk":return await sdkCommand(args);case"plugin":{if(args[0]!=="list"){console.error("Usage: velora plugin list");return 2;}let root=process.cwd();try{root=await findRoot();}catch{}const plugins=await loadPlugins(root);if(!plugins.size)console.log("No local plugins found in .velora/plugins/");for(const[name,p]of plugins)console.log(name.padEnd(18)+p.description);return 0;}default:{let root=process.cwd();try{root=await findRoot();}catch{}const plugin=(await loadPlugins(root)).get(command);if(!plugin){console.error('Unknown command: '+command+'. Run "velora help".');return 2;}await plugin.handler(args);return 0;}}}catch(e){console.error(e instanceof Error?e.message:String(e));return 1;}}
