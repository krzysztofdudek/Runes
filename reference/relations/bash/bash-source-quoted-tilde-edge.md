---
id: bash-source-quoted-tilde-edge
language: bash
category: trap
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.6.1, a quoted tilde"
---

## Rule

In quotes `~` is the name of a folder. One file of the project ends in `~/x.sh`.

## Files

```bash path=app/a.sh
. "~/x.sh"
```

```bash path=app/~/x.sh owner=lib
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved app/~/x.sh
