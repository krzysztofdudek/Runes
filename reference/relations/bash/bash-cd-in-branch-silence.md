---
id: bash-cd-in-branch-silence
language: bash
category: trap
expectation: silence
cites: "the design of shell scripts 2026-12-22, cd after a test"
---

## Rule

Nobody knows whether the `cd` ran, so the folder is unknown below it.

## Files

```bash path=app/a.sh
[ -d t ] && cd ..
. ./y.sh
```

```bash path=app/y.sh owner=lib
```

```bash path=y.sh owner=top
```

## Expect

- silence
- app/a.sh:2 answers absent unfollowed
