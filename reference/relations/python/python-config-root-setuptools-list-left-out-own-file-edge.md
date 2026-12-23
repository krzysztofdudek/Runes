---
id: python-config-root-setuptools-list-left-out-own-file-edge
language: python
category: edge
expectation: edge
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

A package the `packages` list leaves out is still there for the project's own files, which run from its directory.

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

```python path=svc/run.py
from yaml.data import V
```

## Expect

- svc/run.py:1 -> node:yaml
- svc/run.py:1 answers resolved svc/yaml/data.py

## Why

Python puts the directory of the script it runs first on `sys.path`.
