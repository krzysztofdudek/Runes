---
id: python-config-root-setuptools-find-pattern-set-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

A `find` pattern with a character set is not read: what only it includes is not followed from elsewhere.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
include = ["[st]hop"]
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

```python path=app/main.py
from shop.data import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed

## Why

A pattern read wrongly would name a file that is not installed.
