---
id: bash-source-guarded-edge
language: bash
category: usage-site
expectation: edge
cites: "POSIX.1-2024 test; the guarded load"
---

## Rule

A `source` behind a test of the file is one use.

## Files

```bash path=app/a.sh
[ -f "${0%/*}/../lib/x.sh" ] && . "${0%/*}/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
