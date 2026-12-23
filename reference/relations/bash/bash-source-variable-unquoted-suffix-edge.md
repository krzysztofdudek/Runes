---
id: bash-source-variable-unquoted-suffix-edge
language: bash
category: import
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.3, token recognition"
---

## Rule

Pieces written together, quoted or not, are one word.

## Files

```bash path=app/a.sh
D=$(dirname "$0")
. "$D"/../lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
