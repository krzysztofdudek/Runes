---
id: bash-escaped-dot-after-command-edge
language: bash
category: trap
expectation: edge
cites: "nvm, \. after another command"
---

## Rule

`\.` is `.` with no alias in the way.

## Files

```bash path=app/a.sh
echo a
\. "${0%/*}/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
