import { Hono } from "hono";
import { checks } from "./pages/checks";
import { sources } from "./pages/sources";
import { createServer } from "./platform/app";
import type { Access } from "./platform/session";
import type { App } from "./platform/space";
import { agentTools, apiActions } from "./truth/actions";

export { work } from "./truth/judge";

const start = new Hono<App>().get("/", (c) => c.redirect("/checks"));

export const createApp = (access: Access, more: Hono<App>[] = []) => createServer({ access, api: apiActions, tools: agentTools, pages: [start, checks, sources, ...more] });
