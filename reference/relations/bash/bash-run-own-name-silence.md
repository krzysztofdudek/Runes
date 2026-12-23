---
id: bash-run-own-name-silence
language: bash
category: trap
expectation: silence
cites: "oss-fuzz build scripts that run the build script of another project"
---

## Rule

A script that runs a file of its own name runs another project's.

## Files

```bash path=app/build.sh
cd source
./build.sh
```

```bash path=lib/x.sh
```

## Expect

- silence
- app/build.sh:2 answers absent unfollowed
