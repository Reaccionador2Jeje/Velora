#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir, readFile, writeFile, chmod } from "node:fs/promises";
import { spawn } from "node:child_process";

const DEFAULT_API = "https://velora-54z.pages.dev";
const CONFIG_DIR = join(homedir(), ".config", "velora");
const CONFIG_FILE = join(CONFIG_DIR, "config.json");
type Config = { api: string; cookie?: string; email?: string };
type Project = { id: string; name: string; description: string; status: string; updatedAt: string };
type Repository = { id: string; name: string; url: string; private: boolean; defaultBranch: string; canWrite: boolean };

async function loadConfig(): Promise<Config> {
  try { return JSON.parse(await readFile(CONFIG_FILE, "utf8")) as Config; }
  catch { return { api: process.env.VELORA_API_URL || DEFAULT_API }; }
}
async function saveConfig(config: Config) {
  await mkdir(CONFIG_DIR, { recursive: true, mode: 0o700 });
  await writeFile(CONFIG_FILE, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
  await chmod(CONFIG_FILE, 0o600);
}
function apiUrl(config: Config, path: string) { return config.api.replace(/\/$/, "") + path; }
async function request<T>(config: Config, path: string): Promise<T> {
  const headers = new Headers({ accept: "application/json" });
  if (config.cookie) headers.set("cookie", config.cookie);
  const response = await fetch(apiUrl(config, path), { headers, signal: AbortSignal.timeout(20_000) });
  const payload = await response.json().catch(() => ({})) as T & { message?: string; error?: string };
  if (!response.ok) throw new Error(payload.message || payload.error || \`Velora API returned HTTP \${response.status}\`);
  return payload;
}
async function login(config: Config) {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const email = (await rl.question("Velora email: ")).trim();
    const password = await rl.question("Password: ");
    const response = await fetch(apiUrl(config, "/api/v1/auth/login"), {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(20_000),
    });
    const payload = await response.json() as { user?: { email: string; displayName: string }; message?: string };
    if (!response.ok || !payload.user) throw new Error(payload.message || "Sign-in failed.");
    const cookies = response.headers.getSetCookie?.() ?? [];
    const session = cookies.map((value) => value.split(";")[0]).find((value) => value.startsWith("velora_session="));
    if (!session) throw new Error("The API did not issue a Velora session cookie.");
    config.cookie = session; config.email = payload.user.email;
    await saveConfig(config);
    console.log(\`Signed in as \${payload.user.displayName} (\${payload.user.email}).\`);
  } finally { rl.close(); }
}
async function ensureSession(config: Config) {
  if (!config.cookie) throw new Error("Not signed in. Run: velora login");
  await request(config, "/api/v1/auth/me");
}
function runGit(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(\`git exited with code \${code ?? 1}\`)));
  });
}
async function main() {
  const [command, ...args] = process.argv.slice(2);
  const config = await loadConfig();
  const apiIndex = args.indexOf("--api");
  if (apiIndex >= 0) { config.api = args[apiIndex + 1] || config.api; args.splice(apiIndex, 2); }
  if (command === "login") return login(config);
  if (command === "logout") {
    delete config.cookie; delete config.email; await saveConfig(config);
    console.log("Velora CLI session removed from this device."); return;
  }
  if (command === "whoami") {
    await ensureSession(config); console.log(\`Signed in as \${config.email}\nAPI: \${config.api}\`); return;
  }
  if (command === "projects" || command === "list") {
    await ensureSession(config);
    const result = await request<{ projects: Project[] }>(config, "/api/v1/projects");
    if (!result.projects.length) console.log("No cloud projects found in this Velora account.");
    for (const p of result.projects) console.log(\`\${p.name}  [\${p.status}]\n  \${p.id}\n  \${p.description}\n\`);
    return;
  }
  if (command === "repos" || command === "repositories" || command === "clone") {
    await ensureSession(config);
    const result = await request<{ repositories: Repository[] }>(config, "/api/v1/integrations/github/repositories");
    if (command !== "clone") {
      if (!result.repositories.length) console.log("No GitHub repositories available. Connect GitHub in Velora Settings first.");
      for (const r of result.repositories) console.log(\`\${r.name}\${r.private ? " [private]" : ""}  (default: \${r.defaultBranch})\`);
      return;
    }
    const target = args[0];
    if (!target) throw new Error("Usage: velora clone <owner/repository> [directory]");
    const repository = result.repositories.find((item) => item.name.toLowerCase() === target.toLowerCase());
    if (!repository) throw new Error("Repository not found in your connected GitHub account. Run: velora repos");
    const directory = args[1] || repository.name.split("/").at(-1)!;
    if (repository.private) console.log("Private repository: Git must have an authorized local Git credential helper.");
    const cloneUrl = repository.url.replace(/\.git$/, "") + ".git";
    await runGit(["clone", "--", cloneUrl, directory]);
    console.log(\`Cloned \${repository.name} into ./\${directory}\`); return;
  }
  if (command === "help" || command === "--help" || !command) {
    console.log(\`Velora CLI

Usage:
  velora login                         Sign in to your Velora account
  velora logout                        Remove the local session
  velora whoami                        Show the active account
  velora projects                      List cloud projects in your account
  velora repos                         List connected GitHub repositories
  velora clone <owner/repo> [folder]   Clone a repository from your account

Options:
  --api <url>                          Use a different Velora API origin
  VELORA_API_URL                       Set the API origin

Private repositories require a local Git credential helper (for example gh auth).
Velora does not expose or print stored provider access tokens.
\`); return;
  }
  throw new Error(\`Unknown command: \${command}. Run 'velora help'.\`);
}
main().catch((error: unknown) => {
  console.error("Velora:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
