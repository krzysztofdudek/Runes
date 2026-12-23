---
id: bash-source-bare-name-namesake-elsewhere-edge
language: bash
category: import
expectation: edge
cites: "a name alone takes one of two places, the owner, 2026-12-23"
---

## Rule

A file of the name in neither of the two places changes nothing.

## Files

```bash path=app/a.sh
. common.sh
```

```bash path=app/common.sh owner=lib
```

```bash path=two/common.sh owner=two
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved app/common.sh
