---
id: bash-program-file-argument-silence
language: bash
category: trap
expectation: silence
cites: "awk, docker, make and cat: a file given to a program"
---

## Rule

A file given to a program is data for it.

## Files

```bash path=app/a.sh
awk -f ../lib/x.awk
docker build -f ../lib/Dockerfile .
make -C ../lib
cat ../lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- silence
