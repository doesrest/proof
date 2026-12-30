export type Verdict = "proven" | "disputed" | "unsupported";
export type CheckStatus = "waiting" | "working" | "done" | "failed";

export interface Claim {
  text: string;
  verdict: Verdict;
  reason: string | null;
  quote: string | null;
  source: { id: string; name: string } | null;
}

export interface Check {
  id: string;
  title: string;
  status: CheckStatus;
  holds: boolean | null;
  proven: number;
  disputed: number;
  unsupported: number;
  problem: string | null;
  createdAt: number;
  claims: Claim[];
}

export interface Source {
  id: string;
  name: string;
  url: string | null;
  size: number;
  problem: string | null;
  readAt: number;
}

export class ProofError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "ProofError";
  }
}

export interface Options {
  key: string;
  url?: string;
  fetch?: typeof fetch;
}

function toQuery(filter: Record<string, string | number | boolean | undefined>): string {
  const chosen = Object.entries(filter).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]]));
  return chosen.length ? `?${new URLSearchParams(chosen)}` : "";
}

export class Proof {
  private readonly key: string;
  private readonly url: string;
  private readonly fetch: typeof fetch;

  constructor({ key, url = "https://proof.does.rest", fetch: customFetch = fetch }: Options) {
    this.key = key;
    this.url = url.replace(/\/+$/, "");
    this.fetch = customFetch;
  }

  private async request<T>(method: string, path: string, body?: object): Promise<T> {
    const response = await this.fetch.call(globalThis, `${this.url}/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json" },
      ...(body && { body: JSON.stringify(body) }),
    });
    const answer = (await response.json().catch(() => null)) as any;
    if (!response.ok) throw new ProofError(response.status, answer?.error?.message ?? `The server answered with status ${response.status}.`, answer?.error?.field);
    return answer as T;
  }

  readonly checks = {
    start: (input: { text: string; agent?: string; sources?: string[]; wait?: number }) => this.request<Check>("POST", "/checks", input),
    get: (check: string, filter: { wait?: number } = {}) => this.request<Check>("GET", `/checks/${encodeURIComponent(check)}${toQuery(filter)}`),
    list: async (filter: { before?: number; limit?: number } = {}) => (await this.request<{ checks: Check[] }>("GET", `/checks${toQuery(filter)}`)).checks,
    repeat: (check: string) => this.request<Check>("POST", `/checks/${encodeURIComponent(check)}/repeat`),
    delete: async (check: string) => (await this.request<{ deleted: boolean }>("DELETE", `/checks/${encodeURIComponent(check)}`)).deleted,
    run: async (input: { text: string; agent?: string; sources?: string[] }, { timeout = 10 * 60_000 }: { timeout?: number } = {}): Promise<Check> => {
      const deadline = Date.now() + timeout;
      let check = await this.checks.start({ wait: 25, ...input });
      while ((check.status === "waiting" || check.status === "working") && Date.now() < deadline) check = await this.checks.get(check.id, { wait: 25 });
      return check;
    },
  };

  readonly sources = {
    add: (input: { name?: string; url?: string; text?: string } = {}) => this.request<Source>("POST", "/sources", input),
    list: async () => (await this.request<{ sources: Source[] }>("GET", "/sources")).sources,
    refresh: (source: string) => this.request<Source & { changed: boolean }>("POST", `/sources/${encodeURIComponent(source)}/refresh`),
    remove: async (source: string) => (await this.request<{ removed: boolean }>("DELETE", `/sources/${encodeURIComponent(source)}`)).removed,
  };
}
