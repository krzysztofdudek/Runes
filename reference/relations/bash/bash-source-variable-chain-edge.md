---
id: bash-source-variable-chain-edge
language: bash
category: import
expectation: edge
cites: "kubernetes hack scripts, KUBE_ROOT"
---

## Rule

A variable made of another variable is worked out as far as its parts are known.

## Files

```bash path=app/bin/a.sh
HERE=${BASH_SOURCE%/*}
ROOT=$HERE/../..
source "${ROOT}/lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/bin/a.sh:3 -> node:lib
- app/bin/a.sh:3 answers resolved lib/x.sh
