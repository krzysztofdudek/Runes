---
id: python-config-root-pytest-pythonpath-beside-named-root-silence
language: python
category: trap
expectation: silence
cites: "pytest, `pythonpath`: its directories, relative to the rootdir, are inserted at the start of `sys.path` for the test session"
---

## Rule

`pythonpath` never replaces a root the packaging names: where both hold the module, neither is named.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.setuptools.packages.find]
where = ["lib"]

[tool.pytest]
pythonpath = ["srcx"]
```

```python path=lib/modx.py owner=lib
V = 1
```

```python path=srcx/modx.py owner=srcx
V = 1
```

```python path=tests/test_a.py
import modx
```

## Expect

- silence
- tests/test_a.py:1 answers ambiguous lib/modx.py, srcx/modx.py

## Why

A named root and a test path that disagree leave two candidates.
