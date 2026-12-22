---
id: python-config-root-pytest-pythonpath-parent-dir-edge
language: python
category: import
expectation: edge
cites: "pytest, Configuration options: `pythonpath`"
---

## Rule

An entry of `pythonpath` is relative to the directory of the configuration and may climb out of it with `..`.

## Files

```toml path=svc/pyproject.toml
[project]
name = "svc"
version = "0.1.0"

[tool.pytest.ini_options]
pythonpath = ["../lib"]
```

```python path=lib/modx.py owner=lib
V = 1
```

```python path=svc/src/modx.py owner=src
V = 1
```

```python path=svc/tests/test_a.py
from modx import V
```

## Expect

- svc/tests/test_a.py:1 -> node:lib
- svc/tests/test_a.py:1 answers resolved lib/modx.py

## Why

Dropping the entry left `svc/src/` to be guessed, and with another entry after it, that entry to answer.
