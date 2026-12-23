---
id: bash-pushd-popd-edge
language: bash
category: trap
expectation: edge
cites: "Bash Reference Manual, the directory stack"
---

## Rule

`popd` goes back to the folder `pushd` left.

## Files

```bash path=app/a.sh
pushd "$X" >/dev/null
make
popd
. ./y.sh
```

```bash path=app/y.sh owner=lib
```

## Expect

- app/a.sh:4 -> node:lib
- app/a.sh:4 answers resolved app/y.sh
