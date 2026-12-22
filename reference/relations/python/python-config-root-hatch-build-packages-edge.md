---
id: python-config-root-hatch-build-packages-edge
language: python
category: import
expectation: edge
cites: "Hatch, Build configuration: an option under `[tool.hatch.build]` holds for every target that does not set its own"
---

## Rule

`packages` under `[tool.hatch.build]` names the packages of the wheel when the wheel target names none.

## Files

```toml path=svc/pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.hatch.build]
packages = ["lib/shop"]

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"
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

- other/tests/test_a.py:1 -> node:lib
- other/tests/test_a.py:1 answers resolved svc/lib/shop/data.py

## Why

Passed over, it left `svc/src/` to be guessed.
