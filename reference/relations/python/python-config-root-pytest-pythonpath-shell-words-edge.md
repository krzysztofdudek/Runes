---
id: python-config-root-pytest-pythonpath-shell-words-edge
language: python
category: import
expectation: edge
cites: "pytest, Configuration options: `pythonpath`, a list split as a shell splits it"
---

## Rule

pytest splits a `pythonpath` of an INI file with `shlex.split`, so a quoted part joins the text around it: `lib"/core"` is one directory.

## Files

```ini path=pytest.ini
[pytest]
pythonpath = lib"/core" other
```

```python path=lib/core/modx.py owner=core
V = 1
```

```python path=other/modx.py owner=other
V = 1
```

```python path=tests/test_a.py
from modx import V
```

## Expect

- tests/test_a.py:1 -> node:core
- tests/test_a.py:1 answers resolved lib/core/modx.py

## Why

Read as two words, the first directory was lost and the second one answered.
