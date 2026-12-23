---
id: python-config-root-setuptools-cfg-find-include-left-out-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

`include` of `[options.packages.find]` leaves a package out as in `pyproject.toml`.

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

[options.packages.find]
include = shop*, tool*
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
