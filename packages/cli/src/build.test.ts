import assert from"node:assert/strict";import test from"node:test";
test("build command exports a callable handler",async()=>{const mod=await import("./build.js");assert.equal(typeof mod.buildCommand,"function");});
test("deploy command exports a callable handler",async()=>{const mod=await import("./deploy.js");assert.equal(typeof mod.deployCommand,"function");});
test("cloud command exports a callable handler",async()=>{const mod=await import("./cloud.js");assert.equal(typeof mod.cloudCommand,"function");});
