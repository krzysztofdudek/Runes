---
id: python-config-root-outside-where-silence
language: python
category: trap
expectation: silence
cites: "setuptools, Configuring setuptools using pyproject.toml files: `[tool.setuptools.packages.find] where` lists the directories the packages are found in"
---

## Rule

A `where` that climbs out of the project names a directory the reader does not follow, and `src/` is not guessed.

## Files

```toml path=app/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.setuptools.packages.find]
where = ["../shared"]

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"
```

```python path=shared/shop/__init__.py owner=shared
```

```python path=shared/shop/data.py owner=shared
V = 1
```

```python path=app/src/shop/__init__.py owner=src
```

```python path=app/src/shop/data.py owner=src
V = 1
```

```python path=app/tests/test_data.py
from shop.data import V
```

## Expect

- silence
- app/tests/test_data.py:1 answers absent unfollowed

## Why

The guess named `app/src/shop/data.py`.
