import type { Hono } from "hono";
import { parseFields, Problem, toSchema, type Fields, type Input } from "./fields";
import type { App, Ctx, Space } from "./space";

type Method = "get" | "post" | "patch" | "delete";

export interface Action<F extends Fields = Fields> {
  name: string;
  title: string;
  description: string;
  method: Method;
  path: string;
  fields: F;
  destructive?: boolean;
  run(space: Space, input: Input<F>): Promise<unknown>;
}

export const action = <F extends Fields>(definition: Action<F>) => definition as unknown as Action;

async function readBody(c: Ctx): Promise<Record<string, unknown>> {
  if (c.req.method === "GET") return {};
  const raw = await c.req.text();
  if (!raw) return {};
  try {
    const body: unknown = JSON.parse(raw);
    if (typeof body === "object" && body !== null && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {}
  throw new Problem(400, "Send a JSON object.");
}

export function mountApi(app: Hono<App>, actions: Action[], openToAgents: Set<string>) {
  for (const { name, method, path, fields, run } of actions) {
    app.on(method.toUpperCase(), `/v1${path}`, async (c) => {
      if (c.get("scope") === "agent" && !openToAgents.has(name)) throw new Problem(403, "An agent’s key can’t do this. Use a full key.");
      await c.get("services").admit(c.get("space").workspace, c.get("space").actor, name, method !== "get");
      const values = { ...c.req.query(), ...(await readBody(c)), ...c.req.param() };
      const result = await run(c.get("space"), parseFields(fields, values));
      return c.json(result as object, method === "post" ? 201 : 200);
    });
  }
}

const parameterNames = (path: string) => [...path.matchAll(/:(\w+)/g)].map((match) => match[1]!);

function describe({ name, title, description, method, path, fields }: Action) {
  const inPath = parameterNames(path);
  const { properties, required } = toSchema(fields);
  const rest = Object.keys(properties).filter((key) => !inPath.includes(key));
  const parameter = (key: string, place: "path" | "query") => ({
    name: key,
    in: place,
    required: place === "path" || required.includes(key),
    schema: properties[key],
  });
  return {
    operationId: name,
    summary: title,
    description,
    parameters: [...inPath.map((key) => parameter(key, "path")), ...(method === "get" ? rest.map((key) => parameter(key, "query")) : [])],
    ...(method !== "get" &&
      rest.length > 0 && {
        requestBody: {
          content: {
            "application/json": {
              schema: { type: "object", properties: Object.fromEntries(rest.map((key) => [key, properties[key]])), required: required.filter((key) => rest.includes(key)) },
            },
          },
        },
      }),
    responses: { [method === "post" ? 201 : 200]: { description: "Done" }, 400: { description: "Something in the request is wrong" }, 401: { description: "The key is missing or wrong" } },
  };
}

export function openApi(name: string, url: string, actions: Action[]) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const definition of actions) {
    const path = `/v1${definition.path.replace(/:(\w+)/g, "{$1}")}`;
    (paths[path] ??= {})[definition.method] = describe(definition);
  }
  return {
    openapi: "3.1.0",
    info: { title: `${name} API`, version: "1.0.0" },
    servers: [{ url }],
    security: [{ key: [] }],
    components: { securitySchemes: { key: { type: "http", scheme: "bearer" } } },
    paths,
  };
}
