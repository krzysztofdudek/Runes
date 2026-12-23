---
id: bash-source-readlink-edge
language: bash
category: import
expectation: edge
cites: "research on shell semantics 2026-12-22, how a script asks for its own folder"
---

## Rule

`readlink -f` of the script gives its path with the links followed; Runes follows no link and takes the folder of the script.

## Files

```bash path=app/a.sh
source "$(dirname "$(readlink -f "$0")")/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
