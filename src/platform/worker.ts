import type { Hono } from "hono";
import { notifier } from "./notify";
import { getWithFetch, readPublic } from "./read";
import { accessKeySignIn, type Access } from "./session";
import type { App, Services } from "./space";
import { Store, type Database } from "./store";

export interface WorkerEnv {
  DB: D1Database;
  WORK: Queue;
  APP_URL: string;
  APP_SECRET: string;
  ACCESS_KEY: string;
  ALLOW_PRIVATE_ADDRESSES?: string;
  NOTIFY_URL?: string;
}

export interface WorkerApp {
  createApp(access: Access): Hono<App>;
  work(services: Services): Promise<void>;
  extras?(env: WorkerEnv): Partial<Services>;
}

const MIN_SECRET_LENGTH = 24;

const toServices = (env: WorkerEnv): Services => ({
  store: new Store(env.DB as unknown as Database),
  secret: env.APP_SECRET,
  url: env.APP_URL.replace(/\/$/, ""),
  privateNetwork: env.ALLOW_PRIVATE_ADDRESSES === "yes",
  wake: async () => void (await env.WORK.send("work")),
  readPublic: (url, limit) => readPublic(getWithFetch, url, limit),
  spend: async () => {},
  admit: async () => {},
  tell: notifier(env.NOTIFY_URL, env.APP_URL.replace(/\/$/, "")),
});

export function toWorker({ createApp, work, extras }: WorkerApp): ExportedHandler<WorkerEnv> {
  let app: Hono<App> | undefined;
  const services = (env: WorkerEnv) => ({ ...toServices(env), ...extras?.(env) });
  return {
    fetch(request, env, context) {
      if (!(env.APP_SECRET?.length >= MIN_SECRET_LENGTH && env.ACCESS_KEY?.length >= MIN_SECRET_LENGTH)) {
        return new Response("Set APP_SECRET and ACCESS_KEY first. The README shows how.", { status: 503 });
      }
      app ??= createApp(accessKeySignIn(env.ACCESS_KEY));
      return app.fetch(request, { services: services(env) }, context);
    },
    queue: (_batch, env) => work(services(env)),
    scheduled: (_event, env) => work(services(env)),
  };
}
