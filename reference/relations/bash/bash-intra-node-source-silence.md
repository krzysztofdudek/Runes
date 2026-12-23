---
id: bash-intra-node-source-silence
language: bash
category: import
expectation: silence
cites: "a dependency inside one component is no edge, as in every language"
---

## Rule

A file of the same component is a use and no edge.

## Files

```bash path=app/a.sh
. "${0%/*}/b.sh"
```

```bash path=app/b.sh
```

## Expect

- silence
- app/a.sh:1 answers resolved app/b.sh
