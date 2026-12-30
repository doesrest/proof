import { Problem } from "./fields";
import type { Services } from "./space";

interface Settings {
  AI_URL?: string;
  AI_KEY?: string;
  AI_MODEL?: string;
  AI_EMBEDDING_MODEL?: string;
}

export const VECTOR_SIZE = 256;
const TIMEOUT = 120_000;

async function post(url: string, key: string | undefined, body: unknown): Promise<any> {
  const response = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT),
    headers: { "Content-Type": "application/json", ...(key && { Authorization: `Bearer ${key}` }) },
    body: JSON.stringify(body),
  }).catch(() => null);
  const answer = (await response?.json().catch(() => null)) as any;
  if (response?.ok && answer) return answer;
  throw new Problem(502, `The model didn’t answer. ${String(answer?.error?.message ?? "Check AI_URL and AI_KEY.").slice(0, 200)}`);
}

export function connectAi({ AI_URL, AI_KEY, AI_MODEL, AI_EMBEDDING_MODEL }: Settings): Pick<Services, "think" | "embed"> {
  if (!AI_URL) return {};
  const base = AI_URL.replace(/\/+$/, "");
  return {
    ...(AI_MODEL && {
      async think({ system, text }) {
        const messages = [{ role: "system", content: system }, { role: "user", content: text }];
        const answer = await post(`${base}/chat/completions`, AI_KEY, { model: AI_MODEL, messages });
        return answer.choices?.[0]?.message?.content ?? "";
      },
    }),
    ...(AI_EMBEDDING_MODEL && {
      async embed(texts) {
        const answer = await post(`${base}/embeddings`, AI_KEY, { model: AI_EMBEDDING_MODEL, input: texts, dimensions: VECTOR_SIZE });
        return answer.data.map(({ embedding }: { embedding: number[] }) => embedding);
      },
    }),
  };
}

export async function thinkInJson<T>(services: Services, question: { system: string; text: string }): Promise<T> {
  if (!services.think) throw new Problem(409, "This needs a model. Set AI_URL, AI_KEY and AI_MODEL, then start again.");
  const answer = await services.think({ system: `${question.system}\n\nAnswer with JSON only.`, text: question.text });
  try {
    return JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1)) as T;
  } catch {
    throw new Problem(502, "The model’s answer couldn’t be read. Try again.");
  }
}
