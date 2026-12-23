---
id: bash-source-loop-variable-silence
language: bash
category: dynamic
expectation: silence
cites: "POSIX.1-2024 Shell Command Language 2.9.4.2, the for loop"
---

## Rule

The variable of a loop has no value in the text.

## Files

```bash path=app/a.sh
for f in ../lib/*.sh; do . "$f"; done
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
