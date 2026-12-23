---
id: bash-source-bash-source-dirname-edge
language: bash
category: import
expectation: edge
cites: "Bash Reference Manual 5.2, BASH_SOURCE"
---

## Rule

The folder of `${BASH_SOURCE[0]}` is the folder of the file itself, so the path is counted from there, whatever folder the shell stands in.

## Files

```bash path=app/a.sh
source "$(dirname "${BASH_SOURCE[0]}")/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
