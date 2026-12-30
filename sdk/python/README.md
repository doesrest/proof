# Proof for Python

Check a text against your sources before it goes out. It needs Python 3.10 and nothing else.

```python
import os
from doesrest_proof import Proof

proof = Proof(os.environ["PROOF_KEY"], url="http://localhost:3000")
check = proof.checks.run("The Pro plan costs $25. You can cancel within 30 days.")
if not check["holds"]:
    print([claim for claim in check["claims"] if claim["verdict"] != "proven"])
```

Leave out `url` to use the hosted version at proof.does.rest.

`holds` is `True` only if every claim is proven. A text without claims holds too, so look at `claims` if that matters to you.

Mistakes raise a `ProofError` with `status` and, for input errors, `field`.
