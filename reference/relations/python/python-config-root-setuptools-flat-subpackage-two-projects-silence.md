---
id: python-config-root-setuptools-flat-subpackage-two-projects-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

A subpackage that two projects hold under a listed package binds neither file.

## Files

```toml path=svc/pyproject.toml
[project]
name = "svc"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["shop"]
```

```toml path=two/pyproject.toml
[project]
name = "two"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["shop"]
```

```python path=svc/shop/__init__.py owner=shop
```

```python path=svc/shop/sub/__init__.py owner=sub
```

```python path=svc/shop/sub/data.py owner=sub
V = 1
```

```python path=two/shop/__init__.py owner=two
```

```python path=two/shop/sub/__init__.py owner=two
```

```python path=two/shop/sub/data.py owner=two
V = 1
```

```python path=app/main.py
from shop.sub.data import V
```

## Expect

- silence
- app/main.py:1 answers ambiguous svc/shop/sub/data.py, two/shop/sub/data.py

## Why

Which of the two is installed beside the importing file is not said anywhere.
