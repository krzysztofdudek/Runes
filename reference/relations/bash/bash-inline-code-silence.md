---
id: bash-inline-code-silence
language: bash
category: dynamic
expectation: silence
cites: "Bash -c and Python -m"
---

## Rule

Code in a string and the name of a module are no paths.

## Files

```bash path=app/a.sh
bash -c './tools/y.sh'
python -m tools.y
```

```bash path=tools/y.sh
```

## Expect

- silence
