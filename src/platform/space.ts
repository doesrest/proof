import type { Context } from "hono";
import type { Child } from "hono/jsx";
import type { Scope } from "./keys";
import type { Store } from "./store";
import type { NavItem } from "./ui";

export interface News {
  type: string;
  title: string;
  detail?: string;
  path: string;
  needsPerson?: boolean;
  subject?: string;
  options?: string[];
}

export interface Frame {
  links: NavItem[];
  footer: Child;
  welcome?: Child;
}

export interface Services {
  store: Store;
  secret: string;
  url: string;
  privateNetwork: boolean;
  frame?: Frame;
  wake(): Promise<void>;
  readPublic(url: string, limit: number): Promise<{ type: string; body: string }>;
  spend(workspace: string, metric: string, amount: number): Promise<void>;
  tell(workspace: string, news: News): Promise<void>;
  admit(workspace: string, actor: string, action: string, changes: boolean): Promise<void>;
  think?(question: { system: string; text: string }): Promise<string>;
  embed?(texts: string[]): Promise<number[][]>;
}

export interface Space extends Services {
  workspace: string;
  actor: string;
}

export type App = { Variables: { services: Services; space: Space; scope: Scope; waiting: (space: Space) => Promise<number> } };
export type Ctx = Context<App>;
