# Proof for TypeScript

Check a text against your sources before it goes out. It has no dependencies and runs in Node, browsers and Workers.

```ts
import { Proof } from "@doesrest/proof";

const proof = new Proof({ key: process.env.PROOF_KEY!, url: "http://localhost:3000" });
const check = await proof.checks.run({ text: "The Pro plan costs $25. You can cancel within 30 days." });
if (!check.holds) console.log(check.claims.filter(({ verdict }) => verdict !== "proven"));
```

Leave out `url` to use the hosted version at proof.does.rest.

`holds` is `true` only if every claim is proven. A text without claims holds too, so look at `claims` if that matters to you.

Mistakes throw a `ProofError` with `status`, `message` and, for input errors, `field`.
