---
id: bash-run-behind-other-commands-edge
language: bash
category: usage-site
expectation: edge
cites: "sudo(8), env(1) and timeout(1)"
---

## Rule

Words that run another command, and their options, do not hide it, nor does the folder of a system program.

## Files

```bash path=app/a.sh
D=$(dirname "$0")
sudo -u root "$D/../tools/y.sh"
env A=1 timeout 5 bash "$D/../tools/y.sh"
/usr/bin/env bash "$D/../tools/y.sh"
```

```bash path=tools/y.sh
```

## Expect

- app/a.sh:2 -> node:tools
- app/a.sh:2 answers resolved tools/y.sh
- app/a.sh:3 -> node:tools
- app/a.sh:3 answers resolved tools/y.sh
- app/a.sh:4 -> node:tools
- app/a.sh:4 answers resolved tools/y.sh
