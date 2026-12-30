import type { Action } from "./actions";
import { parseFields, Problem, toSchema } from "./fields";
import type { Ctx } from "./space";

const CURRENT = "2026-07-28";
const EARLIER = ["2025-11-25", "2025-06-18", "2025-03-26"];
const VERSION_KEY = "io.modelcontextprotocol/protocolVersion";

type Message = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any> };

const isObject = (value: unknown): value is Record<string, any> => typeof value === "object" && value !== null && !Array.isArray(value);

const toTool = ({ name, title, description, fields, method, destructive }: Action) => ({
  name,
  title,
  description,
  inputSchema: toSchema(fields),
  annotations: { readOnlyHint: method === "get", destructiveHint: Boolean(destructive) },
});

async function callTool(c: Ctx, action: Action, input: unknown) {
  try {
    const { workspace, actor } = c.get("space");
    await c.get("services").admit(workspace, actor, action.name, action.method !== "get");
    const result = await action.run(c.get("space"), parseFields(action.fields, isObject(input) ? input : {}));
    return { content: [{ type: "text", text: JSON.stringify(result) }], isError: false };
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    const text = error.field ? `${error.field}: ${error.message}` : error.message;
    return { content: [{ type: "text", text }], isError: true };
  }
}

export async function serveMcp(c: Ctx, name: string, instructions: string, actions: Action[]): Promise<Response> {
  if (c.req.method !== "POST") return c.body(null, 405, { Allow: "POST" });

  const message = (await c.req.json().catch(() => null)) as Message | null;
  if (!isObject(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return c.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Send one JSON-RPC 2.0 request." } }, 400);
  }
  if (message.id === undefined) return c.body(null, 202);

  const params = isObject(message.params) ? message.params : {};
  const version = params._meta?.[VERSION_KEY] ?? c.req.header("mcp-protocol-version");
  const isCurrent = version === CURRENT;
  const fail = (status: 200 | 400, code: number, text: string, data?: unknown) =>
    c.json({ jsonrpc: "2.0", id: message.id, error: { code, message: text, ...(data !== undefined && { data }) } }, status);

  if (version && !isCurrent && !EARLIER.includes(version)) {
    return fail(400, -32022, "Unsupported protocol version", { supported: [CURRENT, ...EARLIER], requested: version });
  }
  if (isCurrent) {
    const expected = { "mcp-protocol-version": version, "mcp-method": message.method, ...(message.method === "tools/call" && { "mcp-name": params.name }) };
    for (const [header, value] of Object.entries(expected)) {
      if (c.req.header(header) !== value) return fail(400, -32020, `The ${header} header must match the request body.`);
    }
  }

  const serverInfo = { name, version: "1.0.0" };
  const reply = (result: Record<string, unknown>) =>
    c.json({
      jsonrpc: "2.0",
      id: message.id,
      result: isCurrent ? { resultType: "complete", _meta: { "io.modelcontextprotocol/serverInfo": serverInfo }, ...result } : result,
    });
  const cache = isCurrent ? { ttlMs: 60_000, cacheScope: "private" } : {};

  switch (message.method) {
    case "server/discover":
      return reply({ supportedVersions: [CURRENT, ...EARLIER], capabilities: { tools: {} }, instructions, ...cache });
    case "initialize":
      return reply({
        protocolVersion: EARLIER.includes(params.protocolVersion) ? params.protocolVersion : EARLIER[0],
        capabilities: { tools: {} },
        serverInfo,
        instructions,
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: actions.map(toTool), ...cache });
    case "tools/call": {
      const found = actions.find((candidate) => candidate.name === params.name);
      return found ? reply(await callTool(c, found, params.arguments)) : fail(200, -32602, `Unknown tool: ${String(params.name).slice(0, 100)}`);
    }
    default:
      return fail(200, -32601, `Method not found: ${message.method.slice(0, 100)}`);
  }
}
