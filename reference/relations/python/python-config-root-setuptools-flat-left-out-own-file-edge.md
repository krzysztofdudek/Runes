---
id: python-config-root-setuptools-flat-left-out-own-file-edge
language: python
category: import
expectation: edge
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

What the settings leave out is still there for the project's own files and tests.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools.packages.find]
include = ["shop*"]
```

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/data.py owner=shop
V = 1
```

```python path=svc/config.py owner=settings
V = 1
```

```python path=svc/yaml/__init__.py owner=yaml
```

```python path=svc/yaml/data.py owner=yaml
V = 1
```

```python path=svc/run.py owner=run
from yaml.data import V
```

```python path=svc/tests/test_a.py owner=tests
from config import V
```

## Expect

- svc/run.py:1 -> node:yaml
- svc/tests/test_a.py:1 -> node:settings

## Why

Python and pytest put the project's directory on `sys.path` for these files.
