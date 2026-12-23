---
id: bash-source-symlink-loop-edge
language: bash
category: import
expectation: edge
cites: "research on shell semantics 2026-12-22, how a script asks for its own folder"
---

## Rule

A loop that follows the links to the script ends at the script, so the name it follows is worth after the loop what it was before.

## Files

```bash path=app/a.sh
S=$0
while [ -h "$S" ]; do S=$(readlink "$S"); done
. "$(dirname "$S")/../lib/x.sh"
```

```bash path=lib/x.sh
```

```bash path=two/lib/x.sh owner=two
```

## Expect

- app/a.sh:3 -> node:lib
- app/a.sh:3 answers resolved lib/x.sh
