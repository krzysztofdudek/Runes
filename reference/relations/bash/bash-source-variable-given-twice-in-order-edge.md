---
id: bash-source-variable-given-twice-in-order-edge
language: bash
category: import
expectation: edge
cites: "RetroPie-Setup retropie_setup.sh"
---

## Rule

The value a line reads is the last one given above it.

## Files

```bash path=app/a.sh
D=$(dirname "$0")
D=$(cd "$D/.." && pwd)
. "$D/lib/x.sh"
```

```bash path=lib/x.sh
```

```bash path=two/lib/x.sh owner=two
```

## Expect

- app/a.sh:3 -> node:lib
- app/a.sh:3 answers resolved lib/x.sh
