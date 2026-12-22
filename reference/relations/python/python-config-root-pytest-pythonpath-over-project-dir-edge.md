---
id: python-config-root-pytest-pythonpath-over-project-dir-edge
language: python
category: import
expectation: edge
cites: "pytest, `pythonpath`: its directories, relative to the rootdir, are inserted at the start of `sys.path` for the test session"
---

## Rule

The same holds where the guess is the project's own directory: `modx.py` there loses to the one in a `pythonpath` directory.

## Files

```toml path=app/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.pytest.ini_options]
pythonpath = "srcx other"
```

```python path=app/srcx/modx.py owner=srcx
V = 1
```

```python path=app/other/modx.py owner=other
V = 1
```

```python path=app/modx.py owner=app
V = 1
```

```python path=app/tests/test_a.py
from modx import V
```

## Expect

- app/tests/test_a.py:1 -> node:srcx
- app/tests/test_a.py:1 answers resolved app/srcx/modx.py

## Why

`[tool.pytest.ini_options]` takes a string split on spaces too, and the first directory that holds the module wins.
