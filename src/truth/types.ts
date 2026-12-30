export type Verdict = "proven" | "disputed" | "unsupported";
export type CheckStatus = "waiting" | "working" | "done" | "failed";

export interface Source {
  id: string;
  workspace: string;
  name: string;
  url: string | null;
  digest: string;
  size: number;
  problem: string | null;
  created_at: number;
  read_at: number;
}

export interface Passage {
  id: number;
  source_id: string;
  source_name: string;
  text: string;
}

export interface Check {
  id: string;
  workspace: string;
  title: string;
  text: string;
  agent: string | null;
  only_sources: string | null;
  status: CheckStatus;
  problem: string | null;
  proven: number;
  disputed: number;
  unsupported: number;
  attempts: number;
  created_at: number;
  finished_at: number | null;
}

export interface Claim {
  id: string;
  check_id: string;
  position: number;
  text: string;
  verdict: Verdict;
  reason: string | null;
  quote: string | null;
  source_id: string | null;
  source_name: string | null;
}
