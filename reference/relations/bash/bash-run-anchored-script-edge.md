---
id: bash-run-anchored-script-edge
language: bash
category: usage-site
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.9.1.4, command search"
---

## Rule

A script that is run, by itself, by `bash` or by `exec`, is a use of it.

## Files

```bash path=app/a.sh
D=$(dirname "$0")
"$D/../tools/y.sh" --x
bash "$D/../tools/y.sh"
exec "$D/../tools/y.sh"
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
