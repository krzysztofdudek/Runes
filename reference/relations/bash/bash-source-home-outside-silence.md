---
id: bash-source-home-outside-silence
language: bash
category: builtin
expectation: silence
cites: "POSIX.1-2024 Shell Command Language 2.6.1, tilde expansion"
---

## Rule

`~` and `$HOME` name the home folder, which is not the project.

## Files

```bash path=app/a.sh
. ~/lib/x.sh
. "$HOME/lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:1 answers absent outside
- app/a.sh:2 answers absent outside
