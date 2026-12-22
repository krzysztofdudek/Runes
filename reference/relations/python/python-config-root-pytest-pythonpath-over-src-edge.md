---
id: python-config-root-pytest-pythonpath-over-src-edge
language: python
category: import
expectation: edge
cites: "pytest, `pythonpath`: its directories, relative to the rootdir, are inserted at the start of `sys.path` for the test session"
---

## Rule

For a test module below the configuration, the directories of `pythonpath` stand on `sys.path` before the installed project, so `srcx/modx.py` wins over the file of the same name under the guessed `src/`. A script below the same configuration runs without pytest and keeps the answer it had.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.pytest]
pythonpath = ["srcx"]
```

```python path=srcx/modx.py owner=srcx
V = 1
```

```python path=src/modx.py owner=src
V = 1
```

```python path=tests/test_a.py
import modx
```

```python path=scripts/tool.py
import modx
```

## Expect

- tests/test_a.py:1 -> node:srcx
- tests/test_a.py:1 answers resolved srcx/modx.py
- scripts/tool.py:1 -> node:src
- scripts/tool.py:1 answers resolved src/modx.py

## Why

The reader did not read `pythonpath` and named `src/modx.py` for the test, a file the test does not import.
