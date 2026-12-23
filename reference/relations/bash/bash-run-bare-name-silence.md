---
id: bash-run-bare-name-silence
language: bash
category: trap
expectation: silence
cites: "POSIX.1-2024 Shell Command Language 2.9.1.4, a name without a slash"
---

## Rule

A command by its name alone is looked for in `PATH`: it is no use.

## Files

```bash path=app/a.sh
y.sh
```

```bash path=app/y.sh owner=tools
```

## Expect

- silence
