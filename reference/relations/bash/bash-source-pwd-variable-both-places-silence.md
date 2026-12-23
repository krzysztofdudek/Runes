---
id: bash-source-pwd-variable-both-places-silence
language: bash
category: trap
expectation: silence
cites: "POSIX.1-2024 Shell Command Language 2.5.3, PWD"
---

## Rule

`$PWD` is the folder of the process, as a relative path is, and two files of the project fit.

## Files

```bash path=app/a.sh
. "$PWD/lib/x.sh"
```

```bash path=app/lib/x.sh owner=tools
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:1 answers ambiguous app/lib/x.sh, lib/x.sh
