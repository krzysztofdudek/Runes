---
id: bash-source-relative-third-place-edge
language: bash
category: import
expectation: edge
cites: "linux tools/memory-model/scripts"
---

## Rule

A path with a folder is found wherever the one file that ends in it lies, also in neither of the two places.

## Files

```bash path=mix/scripts/a.sh
. scripts/x.sh
```

```bash path=mix/scripts/x.sh owner=lib
```

## Expect

- mix/scripts/a.sh:1 -> node:lib
- mix/scripts/a.sh:1 answers resolved mix/scripts/x.sh
