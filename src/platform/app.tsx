import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { csrf } from "hono/csrf";
import { secureHeaders } from "hono/secure-headers";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { product } from "../product";
import { mountApi, openApi, type Action } from "./actions";
import { Problem } from "./fields";
import { findKey } from "./keys";
import { serveMcp } from "./mcp-server";
import type { Access } from "./session";
import { settings } from "./settings";
import type { App, Ctx, Space } from "./space";
import { Empty, Page } from "./ui";

interface Parts {
  access: Access;
  api: Action[];
  tools: Action[];
  open?: Hono<App>;
  machine?: Hono<App>;
  pages: Hono<App>[];
  waiting?(space: Space): Promise<number>;
}

const MAX_BODY = 1_000_000;
const MACHINE_PATHS = /^\/(v1|mcp|hooks|openapi\.json|health)(\/|$)/;

const isMachine = (c: Ctx) => MACHINE_PATHS.test(c.req.path);

function answerProblem(c: Ctx, status: ContentfulStatusCode, message: string, field?: string) {
  if (isMachine(c) || c.req.header("accept")?.includes("application/json")) return c.json({ error: { message, ...(field && { field }) } }, status);
  return c.html(
    <Page title="Something’s off" shell="plain">
      <Empty title={message}>
        <a class="button quiet" href={product.navigation[0]!.href}>Go to the start</a>
      </Empty>
    </Page>,
    status,
  );
}

export function createServer({ access, api, tools, open, machine, pages, waiting = async () => 0 }: Parts): Hono<App> {
  const app = new Hono<App>();
  const openToAgents = new Set(tools.map(({ name }) => name));

  app.use(async (c, next) => {
    c.set("services", (c.env as { services: App["Variables"]["services"] }).services);
    await next();
  });
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
      xFrameOptions: "DENY",
      referrerPolicy: "same-origin",
    }),
  );
  app.use(bodyLimit({ maxSize: MAX_BODY, onError: () => { throw new Problem(413, "This is too large."); } }));

  const checkOrigin = csrf({ origin: (origin, c) => origin === new URL((c as Ctx).get("services").url).origin });
  app.use((c, next) => (isMachine(c) ? next() : checkOrigin(c, next)));

  app.get("/health", async (c) => {
    await c.get("services").store.first("SELECT 1");
    return c.json({ ok: true });
  });
  app.get("/openapi.json", (c) => c.json(openApi(product.name, c.get("services").url, api)));

  const withKey = async (c: Ctx, next: () => Promise<void>) => {
    const value = c.req.header("authorization")?.match(/^Bearer (.+)$/)?.[1];
    const key = value ? await findKey(c.get("services"), value) : null;
    if (!key) {
      c.header("WWW-Authenticate", "Bearer");
      throw new Problem(401, "Send a valid key in the Authorization header.");
    }
    c.set("space", { ...c.get("services"), workspace: key.workspace, actor: key.name });
    c.set("scope", key.scope);
    await next();
  };
  app.use("/v1/*", withKey);
  app.use("/mcp", withKey);
  app.all("/mcp", (c) => serveMcp(c, product.name, product.agentGuide, tools));
  mountApi(app, api, openToAgents);
  if (machine) app.route("/v1", machine);

  if (open) app.route("/", open);
  app.route("/", access.routes);

  app.use(async (c, next) => {
    const member = await access.identify(c);
    if (!member) return c.redirect("/login");
    c.set("space", { ...c.get("services"), workspace: member.workspace, actor: member.name });
    c.set("waiting", waiting);
    await next();
  });
  for (const part of [...pages, settings]) app.route("/", part);

  app.notFound((c) => answerProblem(c, 404, "This page doesn’t exist."));
  app.onError((error, c) => {
    if (error instanceof Problem) return answerProblem(c, error.status, error.message, error.field);
    if ("getResponse" in error) return answerProblem(c, 403, "This request came from another site.");
    console.error(error);
    return answerProblem(c, 500, "Something went wrong. Try again in a moment.");
  });
  return app;
}
