import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { importSource, listen, startApp } from "./helpers.mjs";

const { toPassages } = await importSource("src/truth/sources.ts");

let app;
let ai;
let think;

const TERMS = "The Pro plan costs $25 a month. You can cancel within 14 days and get your money back. Support answers within one working day.";

const numberOf = (text, part) => Number(text.split("\n").find((line) => line.includes(part)).match(/^\d+/)[0]);

before(async () => {
  ai = await listen(({ body }) => {
    const [{ content: system }, { content: text }] = body.messages;
    const answer = think(system.startsWith("You split") ? "split" : "judge", text);
    return typeof answer === "number" ? { status: answer, body: { error: { message: "busy" } } } : { body: { choices: [{ message: { content: JSON.stringify(answer) } }] } };
  });
  app = await startApp({ env: { AI_URL: ai.url, AI_MODEL: "small" } });
  await app.api("POST", "/sources", { name: "Terms", text: TERMS });
});

after(async () => {
  await app.close();
  await ai.close();
});

const check = async (text, extra = {}) => (await app.api("POST", "/checks", { text, wait: 20, ...extra })).body;

test("each claim gets a verdict with the words that decide it", async () => {
  const text = "Pro costs $25 a month. You can cancel within 30 days. Over 9,000 teams use it. Shall we start?";
  think = (step, prompt) => {
    if (step === "split") return { claims: ["Pro costs $25 a month.", "You can cancel within 30 days.", "Over 9,000 teams use it.", "This isn’t in the text"] };
    return {
      verdicts: [
        { claim: numberOf(prompt, "Pro costs"), verdict: "proven", passage: 1, quote: "The Pro plan costs $25 a month.", reason: "The terms name the same price." },
        { claim: numberOf(prompt, "30 days"), verdict: "disputed", passage: 1, quote: "cancel within 14 days", reason: "The terms say 14 days." },
        { claim: numberOf(prompt, "9,000"), verdict: "unsupported", reason: "No passage mentions it." },
      ],
    };
  };
  const result = await check(text, { agent: "Writer" });
  assert.deepEqual([result.status, result.holds, result.proven, result.disputed, result.unsupported], ["done", false, 1, 1, 1]);
  assert.deepEqual(result.claims.map(({ verdict, quote }) => [verdict, quote]), [["proven", "The Pro plan costs $25 a month."], ["disputed", "cancel within 14 days"], ["unsupported", null]]);
  assert.equal(result.claims[0].source.name, "Terms");
  const page = await (await app.get(`/checks/${result.id}`)).text();
  assert.match(page, /<a class="waiting" href="#claim_\w+" title="Disputed">You can cancel within 30 days\.<\/a>/);
});

test("a quote that isn’t in the source never counts as proof", async () => {
  think = (step) => (step === "split" ? { claims: ["Support answers in an hour"] } : { verdicts: [{ claim: 1, verdict: "proven", passage: 1, quote: "Support answers within one hour", reason: "Same" }] });
  const result = await check("Support answers in an hour");
  assert.deepEqual([result.holds, result.claims[0].verdict], [false, "unsupported"]);
});

test("a text that holds up says so", async () => {
  think = (step) => (step === "split" ? { claims: ["Pro is $25"] } : { verdicts: [{ claim: 1, verdict: "proven", passage: 1, quote: "costs  $25 a MONTH", reason: "Same price" }] });
  assert.equal((await check("Pro is $25")).holds, true);
});

test("without a fitting passage the model isn’t asked to judge", async () => {
  think = (step) => {
    assert.equal(step, "split");
    return { claims: ["Zebras migrate"] };
  };
  assert.equal((await check("Zebras migrate")).claims[0].reason, "No source mentions this.");
});

test("a check can be limited to chosen sources", async () => {
  const { body: other } = await app.api("POST", "/sources", { name: "Old terms", text: "The Pro plan costs $19 a month." });
  think = (step, prompt) => {
    if (step === "split") return { claims: ["The Pro plan costs $19 a month"] };
    assert.ok(!prompt.includes("$25"));
    return { verdicts: [{ claim: 1, verdict: "proven", passage: 1, quote: "costs $19 a month", reason: "Same" }] };
  };
  assert.equal((await check("The Pro plan costs $19 a month", { sources: [other.id] })).holds, true);
  await app.api("DELETE", `/sources/${other.id}`);
  assert.equal((await app.api("POST", "/checks", { text: "x", sources: [other.id] })).status, 404);
});

test("a busy model is asked again, and a broken one is reported", async () => {
  let tries = 0;
  think = (step) => (tries++ === 0 ? 503 : step === "split" ? { claims: [] } : {});
  const recovered = await check("Hello there");
  assert.deepEqual([recovered.status, recovered.claims.length], ["done", 0]);
  think = () => 500;
  const broken = await check("Hello again");
  assert.equal(broken.status, "failed");
  assert.match(broken.problem, /busy/);
});

test("private pages can’t become sources", async () => {
  for (const url of [`${ai.url}/`, "http://169.254.169.254/latest", "http://localhost/"]) assert.equal((await app.api("POST", "/sources", { url })).status, 400, url);
});

test("an agent can’t change what counts as true", async () => {
  const key = await app.createKey("agent");
  const [{ id }] = (await app.api("GET", "/sources", null, key)).body.sources;
  assert.equal((await app.api("POST", "/sources", { text: "The moon is cheese" }, key)).status, 403);
  assert.equal((await app.api("DELETE", `/sources/${id}`, null, key)).status, 403);
});

test("long texts are split without losing anything", () => {
  const long = Array.from({ length: 80 }, (_, index) => `Sentence number ${index} says something useful.`).join(" ");
  const passages = toPassages(`${long}\n\n${"x".repeat(2000)}`);
  assert.ok(passages.every((passage) => passage.length <= 910));
  assert.equal(passages.join(" ").replace(/\s/g, ""), `${long}${"x".repeat(2000)}`.replace(/\s/g, ""));
});

test("every page opens and needs a session", async () => {
  const [{ id }] = (await app.api("GET", "/checks")).body.checks;
  const [source] = (await app.api("GET", "/sources")).body.sources;
  for (const path of ["/checks", `/checks/${id}`, "/sources", "/sources/new", `/sources/${source.id}`, "/settings"]) {
    assert.equal((await app.get(path)).status, 200, path);
    assert.equal((await fetch(app.url + path, { redirect: "manual" })).headers.get("location"), "/login", path);
  }
});
