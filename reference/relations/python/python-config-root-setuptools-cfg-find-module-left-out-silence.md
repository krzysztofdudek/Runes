---
id: python-config-root-setuptools-cfg-find-module-left-out-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

`find:` installs packages and no top-level module: a `config.py` beside them binds nothing elsewhere.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"
```

```ini path=svc/setup.cfg
[options]
packages = find:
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

```python path=svc/config.py owner=config
V = 1
```

```python path=app/main.py
from config import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed

## Why

Only `py_modules` installs a top-level module.
