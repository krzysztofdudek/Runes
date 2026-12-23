---
id: python-config-root-setuptools-list-left-out-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

A package in the project's directory that the `packages` list leaves out is not installed: an import elsewhere in the repository binds no file of it.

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

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/data.py owner=shop
V = 1
```

```python path=svc/src/shop/__init__.py owner=src
```

```python path=svc/src/shop/data.py owner=src
V = 1
```

```python path=svc/yaml/__init__.py owner=yaml
```

```python path=svc/yaml/data.py owner=yaml
V = 1
```

```python path=app/main.py
from yaml.data import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed

## Why

The package of the same name that the import loads is an installed one: setuptools puts none of this project's in the wheel.
