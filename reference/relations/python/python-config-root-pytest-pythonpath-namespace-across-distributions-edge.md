---
id: python-config-root-pytest-pythonpath-namespace-across-distributions-edge
language: python
category: import
expectation: edge
cites: "Python `pkgutil.extend_path`: a package that extends its `__path__` holds the portions every entry of `sys.path` ships under its name"
---

## Rule

A `pythonpath` directory that holds only a parent package of the module does not hide the roots that hold the module itself: a package that extends its path spans several distributions (Apache Airflow puts `airflow-core/src` on `pythonpath`, and `airflow.providers` comes from the other distributions).

## Files

```toml path=pyproject.toml
[tool.pytest]
pythonpath = ["core/src"]
```

```toml path=core/pyproject.toml
[project]
name = "acme-core"
version = "0.1.0"
```

```python path=core/src/acme/__init__.py
__path__ = __import__("pkgutil").extend_path(__path__, __name__)
```

```toml path=extra/pyproject.toml
[project]
name = "acme-extra"
version = "0.1.0"
```

```python path=extra/src/acme/__init__.py
__path__ = __import__("pkgutil").extend_path(__path__, __name__)
```

```python path=extra/src/acme/extra/__init__.py
```

```python path=extra/src/acme/extra/thing.py owner=extra
V = 1
```

```python path=tests/test_thing.py
from acme.extra.thing import V
```

## Expect

- tests/test_thing.py:1 -> node:extra
- tests/test_thing.py:1 answers resolved extra/src/acme/extra/thing.py

## Why

Taking the first `pythonpath` directory that holds `acme` for the whole answer lost the edge to the distribution that ships the module.
