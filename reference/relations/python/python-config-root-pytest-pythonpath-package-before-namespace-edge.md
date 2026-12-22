---
id: python-config-root-pytest-pythonpath-package-before-namespace-edge
language: python
category: import
expectation: edge
cites: "Python reference, 5.4.5 and PEP 420: a directory without `__init__.py` is a namespace portion only when no entry of the path holds a package or a module of the name"
---

## Rule

A namespace directory in the first entry of `pythonpath` gives way to a regular package in a later one, also for a helper that is no test module.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.pytest.ini_options]
pythonpath = ["a", "b"]
```

```python path=a/ns/mod.py owner=a
V = 1
```

```python path=b/ns/__init__.py owner=b
```

```python path=b/ns/mod.py owner=b
V = 1
```

```python path=tests/helper.py
from ns.mod import V
```

## Expect

- tests/helper.py:1 -> node:b
- tests/helper.py:1 answers resolved b/ns/mod.py

## Why

The first entry that held the file answered.
