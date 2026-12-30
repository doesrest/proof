import { fileURLToPath } from "node:url";
import { createApp, work } from "./app";
import { connectAi } from "./platform/ai";
import { projectRoot, startServer } from "./platform/node";

startServer({ createApp, work, extras: connectAi(process.env) }, projectRoot(fileURLToPath(import.meta.url)));
