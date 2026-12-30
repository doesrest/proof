import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { lookup } from "node:dns";
import * as http from "node:http";
import * as https from "node:https";
import type { LookupFunction } from "node:net";
import { dirname, join } from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { isPrivateAddress } from "./address";
import { randomText } from "./crypto";
import { Problem } from "./fields";
import { notifier } from "./notify";
import { readPublic, type RawResponse } from "./read";
import { accessKeySignIn, type Access } from "./session";
import type { App, Services } from "./space";
import { Store, type Database, type Statement, type Value } from "./store";

class SqliteStatement implements Statement {
  constructor(
    private readonly statement: StatementSync,
    private readonly values: Value[] = [],
  ) {}

  bind(...values: Value[]) {
    return new SqliteStatement(this.statement, values);
  }

  async first<T>() {
    return (this.statement.get(...this.values) as T | undefined) ?? null;
  }

  async all<T>() {
    return { results: this.statement.all(...this.values) as T[] };
  }

  async run() {
    return this.execute();
  }

  execute() {
    return { meta: { changes: Number(this.statement.run(...this.values).changes) } };
  }
}

class SqliteDatabase implements Database {
  readonly connection: DatabaseSync;

  constructor(file: string) {
    this.connection = new DatabaseSync(file);
    this.connection.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  }

  prepare(sql: string) {
    return new SqliteStatement(this.connection.prepare(sql));
  }

  async batch(statements: Statement[]) {
    this.connection.exec("BEGIN IMMEDIATE");
    try {
      for (const statement of statements) (statement as SqliteStatement).execute();
      this.connection.exec("COMMIT");
    } catch (error) {
      this.connection.exec("ROLLBACK");
      throw error;
    }
  }

  migrate(folder: string) {
    this.connection.exec("CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)");
    const applied = new Set(this.connection.prepare("SELECT name FROM migrations").all().map((row) => row.name));
    for (const name of readdirSync(folder).filter((file) => file.endsWith(".sql")).sort()) {
      if (applied.has(name)) continue;
      this.connection.exec("BEGIN");
      this.connection.exec(readFileSync(join(folder, name), "utf8"));
      this.connection.prepare("INSERT INTO migrations VALUES (?, ?)").run(name, Date.now());
      this.connection.exec("COMMIT");
    }
  }
}

const publicLookup: LookupFunction = (hostname, options, callback) =>
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    const blocked = addresses?.find(({ address }) => isPrivateAddress(address));
    if (error || blocked || !addresses[0]) return callback(error ?? new Error("This address points to a private network."), "", 4);
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });

const getPublic = (url: URL, limit: number) =>
  new Promise<RawResponse>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const headers = { "User-Agent": "Proof", Accept: "text/html, text/plain, application/json" };
    const request = client.get(url, { lookup: publicLookup, timeout: 20_000, headers }, (response) => {
      const chunks: Buffer[] = [];
      let size = 0;
      const finish = () =>
        resolve({
          status: response.statusCode ?? 502,
          location: response.headers.location ?? null,
          type: response.headers["content-type"] ?? "",
          body: Buffer.concat(chunks).toString("utf8").slice(0, limit),
        });
      response.on("data", (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        if (size < limit) return;
        finish();
        response.destroy();
      });
      response.on("end", finish);
      response.on("error", finish);
    });
    request.on("timeout", () => request.destroy(new Error("The page took too long.")));
    request.on("error", (error) => reject(new Problem(502, `The page didn’t open. ${error.message}`)));
  });

function readOrCreate(file: string, create: () => string): string {
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  const value = create();
  writeFileSync(file, `${value}\n`);
  chmodSync(file, 0o600);
  return value;
}

export interface NodeApp {
  createApp(access: Access): Hono<App>;
  work(services: Services): Promise<void>;
  extras?: Partial<Services>;
}

const POLL_INTERVAL = 5_000;

export function startServer({ createApp, work, extras }: NodeApp, root: string) {
  const { PORT = "3000", DATA_DIR = join(root, "data"), APP_URL = `http://localhost:${PORT}` } = process.env;
  mkdirSync(DATA_DIR, { recursive: true });

  const database = new SqliteDatabase(join(DATA_DIR, "data.db"));
  database.migrate(join(root, "migrations"));

  const isNew = !process.env.ACCESS_KEY && !existsSync(join(DATA_DIR, "access-key"));
  const accessKey = process.env.ACCESS_KEY || readOrCreate(join(DATA_DIR, "access-key"), () => randomText(24));
  const secret = process.env.APP_SECRET || readOrCreate(join(DATA_DIR, "secret"), () => randomText(48));

  let running = false;
  let again = false;
  const wake = async () => {
    again = true;
    if (running) return;
    running = true;
    while (again) {
      again = false;
      await work(services).catch((error) => console.error(error));
    }
    running = false;
  };

  const url = APP_URL.replace(/\/$/, "");
  const services: Services = {
    store: new Store(database),
    secret,
    url,
    privateNetwork: true,
    wake: async () => void setImmediate(wake),
    readPublic: (url, limit) => readPublic(getPublic, url, limit),
    spend: async () => {},
    admit: async () => {},
    tell: notifier(process.env.NOTIFY_URL, url),
    ...extras,
  };

  const app = createApp(accessKeySignIn(accessKey));
  const publicFolder = join(root, "public");
  const files = new Hono().use(serveStatic({ root: publicFolder }));
  const server = serve({
    port: Number(PORT),
    fetch: async (request) => {
      const isFile = request.method === "GET" && /\.\w+$/.test(new URL(request.url).pathname);
      const file = isFile && (await files.fetch(request));
      return file && file.status !== 404 ? file : app.fetch(request, { services });
    },
  });

  const timer = setInterval(wake, POLL_INTERVAL);
  void wake();

  console.log(`Ready at ${services.url}`);
  if (isNew) console.log(`Your access key: ${accessKey}`);

  const stop = () => {
    clearInterval(timer);
    server.close(() => {
      database.connection.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

export const projectRoot = (file: string) => dirname(dirname(file));
