---
id: bash-source-second-argument-is-no-file-edge
language: bash
category: trap
expectation: edge
cites: "Bash Reference Manual 4.1, source"
---

## Rule

The words after the file are its arguments.

## Files

```bash path=app/a.sh
. "${0%/*}/../lib/x.sh" "${0%/*}/../tools/y.sh"
```

```bash path=lib/x.sh
```

```bash path=tools/y.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
