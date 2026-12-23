---
id: python-config-root-setuptools-flat-package-left-out-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

Without a `src/` too, a package that the `packages` list leaves out is not installed: another project of the repository binds no file of it.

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

```python path=svc/yaml/__init__.py owner=yaml
```

```python path=svc/yaml/data.py owner=yaml
V = 1
```

```python path=svc/tests/__init__.py owner=tests
```

```python path=svc/tests/helpers.py owner=tests
V = 1
```

```python path=app/main.py
from yaml.data import V
from tests.helpers import V as W
```

## Expect

- silence
- app/main.py:1 answers absent unfollowed
- app/main.py:2 answers absent unfollowed

## Why

The `yaml` that another project imports is the installed one, and nothing of this project puts its `tests/` on that project's path.
