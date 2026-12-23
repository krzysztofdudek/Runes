---
id: bash-source-variable-many-files-silence
language: bash
category: trap
expectation: silence
cites: "openshift hack/lib/init.sh, held twice in one repository"
---

## Rule

Two files of the project end in the path after the variable.

## Files

```bash path=app/a.sh
. "$ROOT/lib/x.sh"
```

```bash path=one/lib/x.sh owner=one
```

```bash path=two/lib/x.sh owner=two
```

## Expect

- silence
- app/a.sh:1 answers ambiguous one/lib/x.sh, two/lib/x.sh
