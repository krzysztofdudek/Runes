---
id: bash-source-variable-set-in-branch-silence
language: bash
category: trap
expectation: silence
cites: "the design of shell scripts 2026-12-22, variables"
---

## Rule

After a branch nobody knows whether it ran, so the value it gave is unknown.

## Files

```bash path=app/a.sh
if [ -z "$D" ]; then
D=$(dirname "$0")
fi
. "$D/y.sh"
```

```bash path=app/y.sh owner=lib
```

## Expect

- silence
- app/a.sh:4 answers absent unfollowed
