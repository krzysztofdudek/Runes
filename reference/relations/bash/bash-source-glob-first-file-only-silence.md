---
id: bash-source-glob-first-file-only-silence
language: bash
category: trap
expectation: silence
cites: "POSIX.1-2024 dot; Bash brace expansion"
---

## Rule

Braces and patterns expand to several words, and only the first is the file; Runes does not work them out.

## Files

```bash path=app/a.sh
source ../lib/{x,y}.sh
```

```bash path=lib/x.sh
```

```bash path=lib/y.sh
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
