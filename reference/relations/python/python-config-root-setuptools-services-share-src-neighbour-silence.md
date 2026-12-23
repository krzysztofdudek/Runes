---
id: python-config-root-setuptools-services-share-src-neighbour-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel holds"
---

## Rule

A service without a manifest of its own calls its package `src`, and so does a neighbour that setuptools installs. An import of `src.config` from inside the first package never names the file of the neighbour.

## Files

```toml path=pyproject.toml
[project]
name = "services"
version = "0.1.0"
```

```toml path=backend/pyproject.toml
[project]
name = "backend"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["src"]
```

```python path=backend/src/__init__.py owner=backend-src
```

```python path=backend/src/config.py owner=backend-src
V = 1
```

```python path=training/src/__init__.py owner=training-src
```

```python path=training/src/config.py owner=training-src
V = 1
```

```python path=training/src/job.py
from src.config import V
```

## Expect

- silence
- training/src/job.py:1 answers absent unfollowed

## Why

The importing file is part of `training/src/`, so the package it names is the one it lies in. Runes does not search `training/`, a directory inside the root project, and the neighbour's file is wrong whatever the answer is.
