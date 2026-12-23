---
id: bash-source-cd-pwd-variable-edge
language: bash
category: import
expectation: edge
cites: "research on shell semantics 2026-12-22, how a script asks for its own folder"
---

## Rule

A `cd` into the folder of the script followed by `pwd` inside `$( )` gives that folder, and a variable carries it to the lines below.

## Files

```bash path=app/a.sh
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
source "$DIR/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
