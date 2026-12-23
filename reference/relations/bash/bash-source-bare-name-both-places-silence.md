---
id: bash-source-bare-name-both-places-silence
language: bash
category: trap
expectation: silence
cites: "a name alone takes one of two places, the owner, 2026-12-23"
---

## Rule

A file of the name lies beside the script and another at the root: the folder the script is started from decides.

## Files

```bash path=app/a.sh
. common.sh
```

```bash path=app/common.sh owner=lib
```

```bash path=common.sh owner=top
```

## Expect

- silence
- app/a.sh:1 answers ambiguous app/common.sh, common.sh
