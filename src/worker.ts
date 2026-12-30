import { createApp, work } from "./app";
import { connectAi } from "./platform/ai";
import { toWorker } from "./platform/worker";

export default toWorker({ createApp, work, extras: (env) => connectAi(env as Parameters<typeof connectAi>[0]) });
