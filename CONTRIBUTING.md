# Contributing

Thank you for helping. Small, focused changes are the easiest to review.

## Before you start

- For a bug, open an issue with what you did, what you expected and what happened.
- For a new feature, open an issue first so we can agree on it before you spend time.
- For a security problem, don’t open an issue. Follow [SECURITY.md](SECURITY.md).

## Set up

You need Node 22.13 or newer.

```sh
npm ci
npm run dev
```

The app starts at http://localhost:3000 and prints your access key.

## Check your change

```sh
npm run check
npm test
npm run test:workers
```

The same tests run against Node and against Workers, because both have to work. Add a test for what you change.

## How the code is organized

| Folder | What’s inside |
|---|---|
| `src/truth` | Sources, checks and verdicts |
| `src/pages` | The dashboard |
| `src/platform` | What every part uses: storage, sessions, the API, MCP, interface parts |
| `migrations` | The database, one file per change |
| `sdk` | The TypeScript and Python SDKs |

- Name things so the code explains itself. We don’t use code comments.
- Every action in `src/truth/actions.ts` becomes an API route, an MCP tool and part of `/openapi.json`. Add new ones there.
- Text in the interface is short, in plain words and in sentence case.
- Never edit a migration that was already released. Add a new one.

## Commits

Write what the commit does, in one short line that starts with a verb: `Keep the local time when clocks change`.

## License of your work

The server is under the AGPL, and we also offer it under a commercial license. By opening a pull request you confirm that you wrote the change or may share it, and you let Mossmont sp. z o.o. publish it under both licenses. You keep the copyright to your work.
