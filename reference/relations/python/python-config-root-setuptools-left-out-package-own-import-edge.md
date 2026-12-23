---
id: python-config-root-setuptools-left-out-package-own-import-edge
language: python
category: edge
expectation: edge
cites: "setuptools 84: the files the built wheel holds; CPython 3.14: `python -m` with the directory of the package on `sys.path`"
---

## Rule

A package in a `src/` that the `packages` list leaves out finds its own modules, also when the list names a package of the same name beside that `src/`. So does a left-out package in any other directory of the project.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["shop"]
```

```python path=svc/shop/__init__.py owner=listed
```

```python path=svc/shop/data.py owner=listed
V = 1
```

```python path=svc/src/shop/__init__.py owner=namesake
```

```python path=svc/src/shop/data.py owner=namesake
V = 1
```

```python path=svc/src/shop/use.py owner=user
from shop.data import V
```

```python path=svc/src/other/__init__.py owner=other
```

```python path=svc/src/other/data.py owner=other
V = 1
```

```python path=svc/src/other/use.py owner=user
from other.data import V
```

```python path=svc/tools/kit/__init__.py owner=kit
```

```python path=svc/tools/kit/data.py owner=kit
V = 1
```

```python path=svc/tools/kit/use.py owner=user
from kit.data import V
```

## Expect

- svc/src/shop/use.py:1 -> node:namesake
- svc/src/shop/use.py:1 answers resolved svc/src/shop/data.py
- svc/src/other/use.py:1 -> node:other
- svc/src/other/use.py:1 answers resolved svc/src/other/data.py
- svc/tools/kit/use.py:1 -> node:kit
- svc/tools/kit/use.py:1 answers resolved svc/tools/kit/data.py

## Why

A file runs as part of its package only with the directory above that package on `sys.path`, whatever setuptools installs.
