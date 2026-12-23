---
id: bash-run-typescript-edge
language: bash
category: usage-site
expectation: edge
cites: "Node runs a TypeScript file by itself"
---

## Rule

`node` with a file that ends in `.ts`, `.mts` or `.cts` is a use of that file.

## Files

```bash path=app/a.sh
node "${0%/*}/../tools/y.mts"
```

```typescript path=tools/y.mts
```

## Expect

- app/a.sh:1 -> node:tools
- app/a.sh:1 answers resolved tools/y.mts
