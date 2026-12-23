---
id: python-config-root-setuptools-flat-services-config-silence
language: python
category: trap
expectation: silence
cites: "setuptools 84: the files the built wheel and an editable install hold"
---

## Rule

Two services each leave out their own `config.py`: a third project binds neither, and each service finds its own.

## Files

```toml path=one/pyproject.toml
[project]
name = "one"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["one"]
```

```toml path=two/pyproject.toml
[project]
name = "two"
version = "0.1.0"

[build-system]
requires = ["setuptools"]
build-backend = "setuptools.build_meta"

[tool.setuptools]
packages = ["two"]
```

```python path=one/one/__init__.py owner=one-pkg
```

```python path=one/config.py owner=one-config
V = 1
```

```python path=one/run.py owner=one-run
from config import V
```

```python path=two/two/__init__.py owner=two-pkg
```

```python path=two/config.py owner=two-config
V = 1
```

```python path=two/run.py owner=two-run
from config import V
```

```python path=jobs/__init__.py
```

```python path=jobs/job.py
from config import V
```

## Expect

- one/run.py:1 -> node:one-config
- two/run.py:1 -> node:two-config
- jobs/job.py:1 answers absent unfollowed

## Why

Neither wheel holds a `config.py`.
