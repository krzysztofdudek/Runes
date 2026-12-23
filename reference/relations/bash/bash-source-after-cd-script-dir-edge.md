---
id: bash-source-after-cd-script-dir-edge
language: bash
category: import
expectation: edge
cites: "kubernetes hack/verify-e2e-images.sh"
---

## Rule

A `cd` to a path counted from the script makes the folder known again.

## Files

```bash path=app/a.sh
cd "$(dirname "$0")/.."
. lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
