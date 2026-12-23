---
id: bash-dot-relative-both-places-silence
language: bash
category: trap
expectation: silence
cites: "POSIX.1-2024 dot; the folder of the process decides"
---

## Rule

Two files of the project end in `lib/x.sh`, and the folder the script is started from decides which one is read.

## Files

```bash path=app/a.sh
. ./lib/x.sh
```

```bash path=app/lib/x.sh owner=tools
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:1 answers ambiguous app/lib/x.sh, lib/x.sh
