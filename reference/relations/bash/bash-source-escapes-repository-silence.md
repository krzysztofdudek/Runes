---
id: bash-source-escapes-repository-silence
language: bash
category: trap
expectation: silence
cites: "the rule of a known start that climbs out of the repository, as cpp-include-escapes-repo-root-silence"
---

## Rule

A path with a known start that climbs out of the repository names no file of it.

## Files

```bash path=a.sh owner=top
. "$(dirname "$0")/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- silence
- a.sh:1 answers absent outside
