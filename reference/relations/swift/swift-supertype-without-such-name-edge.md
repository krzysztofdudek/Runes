---
id: swift-supertype-without-such-name-edge
language: swift
category: scoping
expectation: edge
cites: "swiftc 6.4.4; swift symbolgraph-extract of the standard library"
---

## Rule

A protocol of a library that brings no type of the name does not hide the repository's type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Models"), .target(name: "App")])
```

```swift path=Sources/Models/a/Decl.swift
public struct Output: Sendable { public init() {} }
```

```swift path=Sources/App/b/Use.swift
import Models
typealias Model = Codable & Sendable
struct Speaker: Equatable { var on: Output? }
struct Listener: Model { func f() { _ = Output() } }
```

## Expect

- Sources/App/b/Use.swift:1 -> node:a
- Sources/App/b/Use.swift:3 -> node:a
- Sources/App/b/Use.swift:4 -> node:a

## Why

`Equatable`, `Codable` and `Sendable` have no type called `Output`, so the compiler takes the one of `Models`.
