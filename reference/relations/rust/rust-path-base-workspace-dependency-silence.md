---
id: rust-path-base-workspace-dependency-silence
language: rust
category: trap
expectation: silence
cites: "The Cargo Book, unstable features, path-bases: `base` names a directory of `[path-bases]` in the Cargo configuration that `path` is relative to"
---

## Rule

A `[workspace.dependencies]` entry with `base`, inherited with `workspace = true`, is not followed either.

## Files

```toml path=Cargo.toml
cargo-features = ["path-bases"]

[workspace]
members = ["app"]

[workspace.dependencies]
k = { base = "dev", path = "k" }
```

```toml path=app/Cargo.toml
cargo-features = ["path-bases"]

[package]
name = "app"
version = "0.1.0"
edition = "2021"

[dependencies]
k.workspace = true
```

```rust path=app/src/lib.rs owner=app
use k::X;
pub fn f() -> k::X { k::X }
```

```toml path=k/Cargo.toml
[package]
name = "k"
version = "0.1.0"
edition = "2021"
```

```rust path=k/src/lib.rs owner=k
pub struct X;
```

## Expect

- silence
- app/src/lib.rs:1 answers absent unfollowed
- app/src/lib.rs:2 answers absent unfollowed

## Why

Read from the workspace root, `path` named `k/`, another package.
