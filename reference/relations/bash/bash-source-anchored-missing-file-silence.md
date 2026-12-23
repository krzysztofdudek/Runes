---
id: bash-source-anchored-missing-file-silence
language: bash
category: import
expectation: silence
cites: "kubernetes cluster/env.sh, a file outside git"
---

## Rule

With a known start exactly one file is meant. When it is not there, no other file takes its place.

## Files

```bash path=app/a.sh
. "$(dirname "$0")/config.sh"
```

## Expect

- silence
- app/a.sh:1 answers absent unfollowed
