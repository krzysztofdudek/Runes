---
id: bash-source-in-case-branches-edge
language: bash
category: nested
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.9.4.3, case"
---

## Rule

Every branch can run, so every branch is a use.

## Files

```bash path=app/a.sh
case $1 in
a) . "${0%/*}/../lib/x.sh";;
*) . "${0%/*}/../tools/y.sh";;
esac
```

```bash path=lib/x.sh
```

```bash path=tools/y.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
- app/a.sh:3 -> node:tools
- app/a.sh:3 answers resolved tools/y.sh
