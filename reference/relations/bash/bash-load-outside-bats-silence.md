---
id: bash-load-outside-bats-silence
language: bash
category: trap
expectation: silence
cites: "bats-core, load is a command of bats"
---

## Rule

Outside a `.bats` or `.bash` file `load` is some command of the script or of the machine.

## Files

```bash path=app/a.sh
load ../lib/x
```

```bash path=lib/x.bash
```

## Expect

- silence
