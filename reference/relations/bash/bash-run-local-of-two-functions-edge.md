---
id: bash-run-local-of-two-functions-edge
language: bash
category: usage-site
expectation: edge
cites: "kubernetes cluster/common.sh, one local name in several functions"
---

## Rule

A `local` name belongs to its function, so two functions can give it two values.

## Files

```bash path=app/a.sh
R=$(dirname "$0")/..
f() { local t="$R/lib/x.sh"; "$t" a; }
g() { local t="$R/tools/y.sh"; "$t" b; }
```

```bash path=lib/x.sh
```

```bash path=tools/y.sh
```

```bash path=two/lib/x.sh owner=two
```

## Expect

- app/a.sh:2 -> node:lib
- app/a.sh:2 answers resolved lib/x.sh
- app/a.sh:3 -> node:tools
- app/a.sh:3 answers resolved tools/y.sh
