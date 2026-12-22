---
id: python-config-root-uv-module-root-without-backend-edge
language: python
category: import
expectation: edge
cites: "uv, The uv build backend: `[tool.uv.build-backend]` configures `uv_build`; PEP 517: without a build system a project is built with setuptools"
---

## Rule

`module-root` says nothing where `[build-system]` does not name `uv_build`: a project without a build system is built by setuptools, which takes `src/`.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.uv.build-backend]
module-root = "lib"
```

```python path=svc/lib/shop/__init__.py owner=lib
```

```python path=svc/lib/shop/data.py owner=lib
V = 1
```

```python path=svc/src/shop/__init__.py owner=src
```

```python path=svc/src/shop/data.py owner=src
V = 1
```

```toml path=other/pyproject.toml
[project]
name = "other"
version = "0.1.0"
```

```python path=other/tests/test_a.py
from shop.data import V
```

## Expect

- other/tests/test_a.py:1 -> node:src
- other/tests/test_a.py:1 answers resolved svc/src/shop/data.py

## Why

Read without its backend, the setting moved the root to `svc/lib/`.
