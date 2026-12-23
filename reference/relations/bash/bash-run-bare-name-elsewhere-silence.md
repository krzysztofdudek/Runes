---
id: bash-run-bare-name-elsewhere-silence
language: bash
category: trap
expectation: silence
cites: "cockroach, ./configure"
---

## Rule

A name alone that a script runs is looked for in the two places and nowhere else.

## Files

```bash path=app/a.sh
./configure.sh
```

```bash path=tools/configure.sh
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
