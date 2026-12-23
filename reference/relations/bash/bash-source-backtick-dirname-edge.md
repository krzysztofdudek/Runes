---
id: bash-source-backtick-dirname-edge
language: bash
category: import
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.6.3, command substitution"
---

## Rule

Backquotes are the older way to write `$( )`.

## Files

```bash path=app/a.sh
. `dirname $0`/../lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
