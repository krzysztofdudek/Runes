---
id: bash-dot-bare-name-after-computed-cd-silence
language: bash
category: trap
expectation: silence
cites: "the design of shell scripts 2026-12-22, a name alone after an unknown cd"
---

## Rule

After a `cd` to a variable a name alone can be a file of any folder.

## Files

```bash path=app/a.sh
cd "$WORK"
. ./x.sh
```

```bash path=app/x.sh owner=lib
```

## Expect

- silence
- app/a.sh:2 answers absent unfollowed
