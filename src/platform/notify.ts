import type { News } from "./space";

export const notifier = (address: string | undefined, url: string) => async (_workspace: string, news: News) => {
  if (!address || !news.needsPerson) return;
  const text = `${news.title}\n${url}${news.path}`;
  await fetch(address, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, content: text }),
    signal: AbortSignal.timeout(5_000),
  }).catch((error) => console.error("The notification wasn’t delivered.", error));
};
