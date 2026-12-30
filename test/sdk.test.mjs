import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { importSource, listen, startApp } from "./helpers.mjs";

const { Proof, ProofError } = await importSource("sdk/typescript/src/index.ts");

let app;
let ai;

before(async () => {
  ai = await listen(({ body }) => {
    const answer = body.messages[0].content.startsWith("You split")
      ? { claims: ["Pro costs $25"] }
      : { verdicts: [{ claim: 1, verdict: "proven", passage: 1, quote: "Pro costs $25 a month", reason: "Same price" }] };
    return { body: { choices: [{ message: { content: JSON.stringify(answer) } }] } };
  });
  app = await startApp({ env: { AI_URL: ai.url, AI_MODEL: "small" } });
});

after(async () => {
  await app.close();
  await ai.close();
});

const python = async (script) => (await promisify(execFile)("python3", ["-c", script], { env: { ...process.env, PYTHONPATH: "sdk/python", PYTHONDONTWRITEBYTECODE: "1" } })).stdout;

test("the TypeScript SDK adds a source and checks a text", async () => {
  const proof = new Proof({ key: app.key, url: app.url });
  const { id } = await proof.sources.add({ name: "Prices", text: "Pro costs $25 a month." });
  const check = await proof.checks.run({ text: "Pro costs $25", sources: [id] });
  assert.deepEqual([check.holds, check.claims[0].source.name], [true, "Prices"]);
  assert.equal((await proof.checks.list({ limit: 1 }))[0].id, check.id);
  await assert.rejects(proof.sources.add({ url: "http://localhost" }), (error) => error instanceof ProofError && error.status === 400);
});

test("the Python SDK does the same", async () => {
  const stdout = await python(`
from doesrest_proof import Proof, ProofError
proof = Proof("${app.key}", url="${app.url}")
source = proof.sources.add(name="Prices", text="Pro costs $25 a month.")
check = proof.checks.run("Pro costs $25", sources=[source["id"]])
print(check["holds"], check["claims"][0]["quote"])
print(proof.sources.remove(source["id"]))
try:
    proof.checks.get("missing")
except ProofError as error:
    print(error.status)
`);
  assert.equal(stdout, "True Pro costs $25 a month\nTrue\n404\n");
});
