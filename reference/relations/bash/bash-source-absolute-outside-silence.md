---
id: bash-source-absolute-outside-silence
language: bash
category: builtin
expectation: silence
cites: "pihole scripts, absolute paths of the machine"
---

## Rule

A path that starts with `/` is a path of the machine.

## Files

```bash path=app/a.sh
. /lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/a.sh:1 answers absent outside
