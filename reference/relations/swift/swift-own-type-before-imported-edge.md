---
id: swift-own-type-before-imported-edge
language: swift
category: trap
expectation: edge
cites: "recordShadowedDecls; tries 04, 44 of the note"
---

## Rule

A type of the own module comes before one of an imported module; the module written before the name asks that module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Row.swift
public struct Row { public init() {} }
```

```swift path=Sources/App/a/Row.swift
struct Row {}
```

```swift path=Sources/App/b/Use.swift
import Core
let r = Row()
let c = Core.Row()
```

## Expect

- Sources/App/b/Use.swift:1 -> node:Core
- Sources/App/b/Use.swift:2 -> node:a
- Sources/App/b/Use.swift:3 -> node:Core
