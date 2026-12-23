---
id: bash-source-unknown-variable-edge
language: bash
category: dynamic
expectation: edge
cites: "bash-it, dokku, rvm: a root variable set elsewhere"
---

## Rule

The value of the variable is not in the file. What is left after it, `lib/x.sh`, ends one file of the project.

## Files

```bash path=app/a.sh
source "$BASH_IT/lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
