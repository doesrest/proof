import { build } from "esbuild";
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export const ON_WORKERS = process.env.TARGET === "workers";
export const ACCESS_KEY = "test-access-key-that-is-long-enough";

export async function listen(handler) {
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    const { status = 200, body = {}, headers = {} } = await handler({ request, body: raw ? JSON.parse(raw) : null });
    response.writeHead(status, { "Content-Type": "application/json", ...headers });
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => server.close(resolve)) };
}

export async function startModel() {
  const requests = [];
  const model = { requests, reply: () => ({ text: "Ready" }) };
  const server = await listen(async ({ request, body }) => {
    requests.push({ headers: request.headers, body });
    const { status, text = "", calls = [], tokens = 10 } = await model.reply(body);
    if (status) return { status, body: { error: { message: text } } };
    const toolCalls = calls.map(({ id, name, input }, index) => ({ id: id ?? `call-${requests.length}-${index}`, type: "function", function: { name, arguments: JSON.stringify(input) } }));
    return { body: { choices: [{ message: { content: text, ...(toolCalls.length && { tool_calls: toolCalls }) } }], usage: { total_tokens: tokens } } };
  });
  return Object.assign(model, server);
}

function startServer(folder, port, url, env) {
  return spawn(process.execPath, ["dist/server.js"], {
    env: { PATH: process.env.PATH, PORT: String(port), DATA_DIR: folder, APP_URL: url, ACCESS_KEY, NODE_NO_WARNINGS: "1", ...env },
    stdio: ["ignore", "ignore", "inherit"],
    detached: true,
  });
}

function startWorker(folder, port, url, env) {
  const wrangler = join("node_modules", ".bin", "wrangler");
  execFileSync(wrangler, ["d1", "migrations", "apply", "DB", "--local", "--persist-to", folder], { stdio: "ignore" });
  const values = { APP_URL: url, APP_SECRET: "test-secret-that-is-long-enough", ACCESS_KEY, ALLOW_PRIVATE_ADDRESSES: "yes", ...env };
  const variables = Object.entries(values).flatMap(([name, value]) => ["--var", `${name}:${value}`]);
  return spawn(wrangler, ["dev", "--port", String(port), "--ip", "127.0.0.1", "--persist-to", folder, "--inspector-port", "0", ...variables], { stdio: "ignore", detached: true });
}

export async function startApp({ data, env = {} } = {}) {
  const folder = data ?? (await mkdtemp(join(tmpdir(), "app-")));
  const port = 20_000 + Math.floor(Math.random() * 30_000);
  const url = `http://127.0.0.1:${port}`;
  const child = ON_WORKERS ? startWorker(folder, port, url, env) : startServer(folder, port, url, env);
  await until(async () => (await fetch(`${url}/health`).catch(() => null))?.ok, { timeout: 60_000, label: "the app to start" });

  const login = await fetch(`${url}/login`, { method: "POST", redirect: "manual", headers: { Origin: url }, body: new URLSearchParams({ key: ACCESS_KEY }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const stop = (signal = "SIGTERM") => new Promise((resolve) => child.once("exit", resolve) && process.kill(-child.pid, signal));

  const app = {
    url,
    cookie,
    folder,
    kill: () => stop("SIGKILL"),
    close: async () => {
      await stop();
      await rm(folder, { recursive: true, force: true });
    },
    get: (path, headers = {}) => fetch(url + path, { redirect: "manual", headers: { Cookie: cookie, ...headers } }),
    post: (path, values = {}, headers = {}) =>
      fetch(url + path, { method: "POST", redirect: "manual", headers: { Cookie: cookie, Origin: url, Accept: "application/json", ...headers }, body: new URLSearchParams(values) }),
    async createKey(scope = "full") {
      const page = await (await app.post("/settings/keys", { name: "Tests", scope })).text();
      return page.match(/(?:sk|ag)_[0-9a-z]{40}/)[0];
    },
    async api(method, path, body, key = app.key) {
      const response = await fetch(`${url}/v1${path}`, {
        method,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        ...(body && { body: JSON.stringify(body) }),
      });
      return { status: response.status, body: await response.json() };
    },
    async mcp(method, params = {}, key = app.key) {
      const response = await fetch(`${url}/mcp`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      return response.json();
    },
  };
  app.key = await app.createKey();
  return app;
}

export async function until(check, { timeout = 15_000, label = "condition" } = {}) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await sleep(50);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

export async function importSource(path) {
  const { outputFiles } = await build({ entryPoints: [path], bundle: true, format: "esm", platform: "node", write: false });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`);
}
