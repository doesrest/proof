<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/wordmark-white.svg">
    <img src="docs/wordmark.svg" alt="Proof" height="44">
  </picture>
</p>

Answers that hold up.

Proof checks what AI writes against sources you trust. Every claim gets a verdict: proven, disputed or unsupported, with the exact words that decide it.

![A checked text with its verdicts](docs/screen.png)

## What you get

- **Claim by claim.** You see which sentence is wrong, not just a score.
- **Real quotes.** A quote counts only if it’s really in the source. Code checks that, not the model.
- **Your sources.** Add your pricing page, a contract or a handbook.
- **A gate for agents.** One call before an answer goes out tells the agent if it holds up.
- **Any model.** Anything in OpenAI’s format works, including Ollama on your computer.

## Run it with Docker

```sh
git clone https://github.com/doesrest/proof.git
cd proof
docker compose up -d
docker compose logs
```

The log shows your access key. Open http://localhost:3000 and sign in with it.

Everything lives in one volume. To put it on a domain, set `APP_URL` to the address people use and place a proxy with HTTPS in front.

## Run it without Docker

You need Node 22.19 or newer.

```sh
npm ci
npm run build
npm start
```

## Run it on Cloudflare

It also runs on Workers, with D1 for data and a queue for work.

```sh
npm ci
npx wrangler d1 create proof
npx wrangler queues create proof-work
```

Put the database id and your address into `wrangler.jsonc`, then set two secrets of at least 24 characters and deploy:

```sh
npx wrangler secret put APP_SECRET
npx wrangler secret put ACCESS_KEY
npm run worker:deploy
```

You sign in with `ACCESS_KEY`.

## Settings

| Name | What it does | Without it |
|---|---|---|
| `APP_URL` | The address people use | `http://localhost:3000` |
| `ACCESS_KEY` | Signs you in | Created on the first start |
| `APP_SECRET` | Protects sessions | Created on the first start |
| `DATA_DIR` | Where the database lives | `./data` |
| `NOTIFY_URL` | A web address that hears about disputed claims, such as a Slack or Discord webhook | No notifications |
| `AI_URL` | A model in OpenAI’s format, such as `https://api.openai.com/v1` | Checks don’t run |
| `AI_KEY` | The key for it | No key is sent |
| `AI_MODEL` | The model’s name | Checks don’t run |
| `PORT` | The port to listen on | `3000` |

Keep `APP_SECRET` safe. If it changes, everyone has to sign in again.

## Use it from code

Create a key under Settings, then:

```ts
import { Proof } from "@doesrest/proof";

const proof = new Proof({ key: process.env.PROOF_KEY!, url: "http://localhost:3000" });
const check = await proof.checks.run({ text: "The Pro plan costs $25. You can cancel within 30 days." });
if (!check.holds) console.log(check.claims.filter(({ verdict }) => verdict !== "proven"));
```

There is an SDK for [TypeScript](sdk/typescript) and for [Python](sdk/python), an API described at `/openapi.json`, and an MCP server at `/mcp`. [How it works](docs/how-it-works.md) explains the parts.

## Hosted version

[Proof](https://proof.does.rest) runs this for you and adds what teams need. It’s part of [DoesRest](https://does.rest).

## License

The server is licensed under the [GNU Affero General Public License 3.0](LICENSE). You can use it for anything, including your business. If you change it and let others use it over a network, share your changes under the same license. If that doesn’t work for you, write to developers@mossmont.com about a commercial license.

The SDKs are under the MIT license, so you can use them in any project.
