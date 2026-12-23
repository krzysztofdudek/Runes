---
id: bash-source-bash-source-default-zero-edge
language: bash
category: import
expectation: edge
cites: "Nix tests/functional/common.sh"
---

## Rule

`${BASH_SOURCE[0]:-$0}` gives a default for shells without `BASH_SOURCE`; both name the script.

## Files

```bash path=app/a.sh
D="$(dirname "${BASH_SOURCE[0]:-$0}")"
. "$D/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
