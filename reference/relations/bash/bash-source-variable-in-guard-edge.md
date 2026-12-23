---
id: bash-source-variable-in-guard-edge
language: bash
category: nested
expectation: edge
cites: "Nix tests/functional/common.sh"
---

## Rule

A value given inside a branch holds inside that branch.

## Files

```bash path=app/a.sh
if [ -z "$LOADED" ]; then
LOADED=1
D=$(dirname "$0")
. "$D/../lib/x.sh"
fi
```

```bash path=lib/x.sh
```

```bash path=two/lib/x.sh owner=two
```

## Expect

- app/a.sh:4 -> node:lib
- app/a.sh:4 answers resolved lib/x.sh
