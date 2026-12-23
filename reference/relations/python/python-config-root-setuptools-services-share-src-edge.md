---
id: python-config-root-setuptools-services-share-src-edge
language: python
category: edge
expectation: edge
cites: "setuptools 84: the files the built wheel holds; CPython 3.14: `sys.path` of a script and of `python -m`"
---

## Rule

Two services of one repository each install a package called `src`. A file finds the one of its own project, from beside the package and from inside it.

## Files

```toml path=one/pyproject.toml
[project]
name = "one"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["src"]
```

```python path=one/src/__init__.py owner=one-src
```

```python path=one/src/config.py owner=one-src
V = 1
```

```python path=one/run.py
from src.config import V
```

```python path=one/src/main.py
from src.config import V
```

```toml path=two/pyproject.toml
[project]
name = "two"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["src"]
```

```python path=two/src/__init__.py owner=two-src
```

```python path=two/src/config.py owner=two-src
V = 1
```

```python path=two/tests/test_config.py
from src.config import V
```

## Expect

- one/run.py:1 -> node:one-src
- one/run.py:1 answers resolved one/src/config.py
- one/src/main.py:1 -> node:one-src
- one/src/main.py:1 answers resolved one/src/config.py
- two/tests/test_config.py:1 -> node:two-src
- two/tests/test_config.py:1 answers resolved two/src/config.py

## Why

Python puts the directory a service runs from first on `sys.path`, and that directory holds the service's own `src`. The two services are never installed side by side: one `src` would overwrite the other.
