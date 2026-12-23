---
id: bash-run-own-path-one-file-silence
language: bash
category: trap
expectation: silence
cites: "oss-fuzz projects/proxygen/build.sh"
---

## Rule

The one file that fits is the script itself, and the script runs the build script of the other project.

## Files

```bash path=projects/proxygen/build.sh
cd "$SRC/proxygen"
./build.sh
```

```bash path=lib/x.sh
```

## Expect

- silence
- projects/proxygen/build.sh:2 answers absent unfollowed
