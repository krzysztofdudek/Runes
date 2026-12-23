---
id: bash-dot-relative-after-cd-edge
language: bash
category: trap
expectation: edge
cites: "Nix tests/functional/ca/recursive.sh; a name alone takes one of two places, the owner, 2026-12-23"
---

## Rule

After `cd ..` the path `./x.sh` is `../x.sh`, a name alone. Of its two places one holds a file, the folder above the script: the script reads that one, never itself.

## Files

```bash path=lib/ca/x.sh
cd ..
source ./x.sh
```

```bash path=lib/x.sh owner=tools
```

## Expect

- lib/ca/x.sh:2 -> node:tools
- lib/ca/x.sh:2 answers resolved lib/x.sh
