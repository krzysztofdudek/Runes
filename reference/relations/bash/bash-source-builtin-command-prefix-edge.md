---
id: bash-source-builtin-command-prefix-edge
language: bash
category: usage-site
expectation: edge
cites: "Bash Reference Manual 4.1 and 4.2, builtin and command"
---

## Rule

`builtin` and `command` run the builtin behind them.

## Files

```bash path=app/a.sh
builtin source "${0%/*}/../lib/x.sh"
command . "${0%/*}/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
