---
id: bash-run-system-program-silence
language: bash
category: trap
expectation: silence
cites: "a program of the machine by its full path"
---

## Rule

A program in `/usr/bin` or `~/bin` is a program of the machine: it is no use.

## Files

```bash path=app/a.sh
/usr/bin/x.sh a
~/bin/x.sh b
```

```bash path=usr/bin/x.sh
```

```bash path=bin/x.sh
```

## Expect

- silence
