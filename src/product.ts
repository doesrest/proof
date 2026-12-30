import type { NavItem } from "./platform/ui";

export const product = {
  name: "Proof",
  slug: "proof",
  tagline: "Answers that hold up.",
  scripts: [] as string[],
  waitingAt: "",
  navigation: [
    { label: "Checks", href: "/checks", icon: "scan-search" },
    { label: "Sources", href: "/sources", icon: "library" },
    { label: "Settings", href: "/settings", icon: "settings" },
  ] satisfies NavItem[] as NavItem[],
  example: { path: "/checks", body: { text: "The Pro plan costs $25 a month. You can cancel within 30 days.", wait: 25 } },
  agentLimit: "An agent’s key can check, but it can’t change the sources.",
  agentGuide:
    "Proof checks what you’re about to say against sources people trust. Before you give an answer that contains facts, call check_text with the full answer. Use only claims marked proven. Correct disputed ones to match the quote, and remove unsupported ones or say that you couldn’t confirm them. If the status is waiting or working, call get_check again.",
};
