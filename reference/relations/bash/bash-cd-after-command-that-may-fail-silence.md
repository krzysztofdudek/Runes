---
id: bash-cd-after-command-that-may-fail-silence
language: bash
category: trap
expectation: silence
cites: "review of the design of shell scripts 2026-12-22, cd after a command that may fail"
---

## Rule

Nobody knows whether `grep` finds anything, so nobody knows whether the `cd` ran.

## Files

```bash path=app/a.sh
grep -q x f && cd ..
. ./y.sh
```

```bash path=y.sh owner=top
```

## Expect

- silence
- app/a.sh:2 answers absent unfollowed
