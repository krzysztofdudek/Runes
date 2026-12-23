---
id: python-config-root-setuptools-setup-py-both-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

A `setup.py` is not read and may map the listed package into `src/` with `package_dir`: a name both directories hold binds no file, from another project or from the project's own tests.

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
packages = shop
```

```python path=svc/setup.py
from setuptools import setup

setup(package_dir={"": "src"})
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

```python path=svc/tests/test_shop.py
from shop.data import V
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed
- svc/tests/test_shop.py:1 answers absent unfollowed

## Why

Either file may be the installed one, and only the code of `setup.py` says which. The guess happened to name one of them.
