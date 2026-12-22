---
id: python-config-root-pytest-pythonpath-package-dir-edge
language: python
category: import
expectation: edge
cites: "pytest, `pythonpath`: its directories, relative to the rootdir, are inserted at the start of `sys.path` for the test session"
---

## Rule

A `pythonpath` directory is a root although it holds `__init__.py`, and a script below the configuration reaches it when no other root holds the name (Apache Airflow's `scripts/`, where `ci/prek` is a package and its modules import each other by bare name).

## Files

```toml path=scripts/pyproject.toml
[project]
name = "scripts"
version = "0.1.0"

[tool.hatch.build.targets.wheel]
packages = ["ci"]

[tool.pytest.ini_options]
pythonpath = [".", "ci/prek"]
```

```python path=scripts/ci/__init__.py owner=ci
```

```python path=scripts/ci/prek/__init__.py owner=prek
```

```python path=scripts/ci/prek/common.py owner=prek
V = 1
```

```python path=scripts/ci/prek/hooks/check.py
from common import V
```

```python path=scripts/tests/test_common.py
from common import V
```

## Expect

- scripts/ci/prek/hooks/check.py:1 -> node:prek
- scripts/ci/prek/hooks/check.py:1 answers resolved scripts/ci/prek/common.py
- scripts/tests/test_common.py:1 -> node:prek
- scripts/tests/test_common.py:1 answers resolved scripts/ci/prek/common.py

## Why

Without the setting these imports were answered outside although the files are in the repository.
