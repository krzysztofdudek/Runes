---
id: rust-path-base-dependency-silence
language: rust
category: trap
expectation: silence
cites: "The Cargo Book, unstable features, path-bases: `base` names a directory of `[path-bases]` in the Cargo configuration that `path` is relative to"
---

## Rule

A path dependency with `base` is not followed: its `path` is relative to a directory the manifest does not give, not to the manifest's own.

## Files

```toml path=app/Cargo.toml
cargo-features = ["path-bases"]

[package]
name = "app"
version = "0.1.0"
edition = "2021"

[dependencies]
k = { base = "dev", path = "k" }
```

```rust path=app/src/lib.rs owner=app
use k::X;
pub fn f() -> k::X { k::X }
```

```toml path=app/k/Cargo.toml
[package]
name = "k"
version = "0.1.0"
edition = "2021"
```

```rust path=app/k/src/lib.rs owner=app-k
pub struct X;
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

Read from the manifest's directory, `path` named `app/k`, another package.
