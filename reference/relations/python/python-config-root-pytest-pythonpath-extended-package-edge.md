---
id: python-config-root-pytest-pythonpath-extended-package-edge
language: python
category: import
expectation: edge
cites: "Python `pkgutil.extend_path`: a package that extends its `__path__` holds the portions every entry of `sys.path` ships under its name"
---

## Rule

Two entries of `pythonpath` each ship a part of one package. The module comes from the entry that holds it, not from the first entry that holds the package.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.pytest.ini_options]
pythonpath = ["a", "b"]
```

```python path=a/ns/__init__.py owner=a
__path__ = __import__("pkgutil").extend_path(__path__, __name__)
```

```python path=b/ns/__init__.py owner=b
__path__ = __import__("pkgutil").extend_path(__path__, __name__)
```

```python path=b/ns/mod.py owner=b
V = 1
```

```python path=tests/test_a.py
from ns.mod import V
```

## Expect

- tests/test_a.py:1 -> node:b
- tests/test_a.py:1 answers resolved b/ns/mod.py

## Why

The package file of the first entry answered for a module it does not hold.
