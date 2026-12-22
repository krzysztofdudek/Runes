---
id: python-config-root-hatch-sources-rewrite-silence
language: python
category: trap
expectation: silence
cites: "Hatch, Rewriting paths: a `sources` mapping rewrites a path prefix in the wheel"
---

## Rule

A Hatch `sources` member that rewrites a prefix to another is not followed, and `src/` is not guessed.

## Files

```toml path=pyproject.toml
[project]
name = "shop"
version = "0.1.0"

[tool.hatch.build.targets.wheel]
only-include = ["lib/impl"]

[tool.hatch.build.targets.wheel.sources]
"lib/impl" = "shop"

[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"
```

```python path=lib/impl/data.py owner=impl
V = 2
```

```python path=src/shop/__init__.py owner=src
```

```python path=src/shop/data.py owner=src
V = 1
```

```python path=tests/test_data.py
from shop.data import V
```

## Expect

- silence
- tests/test_data.py:1 answers absent unfollowed

## Why

The guess named `src/shop/data.py`.
