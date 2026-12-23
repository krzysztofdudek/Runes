---
id: swift-same-name-in-unimported-module-edge
language: swift
category: trap
expectation: edge
cites: "SE-0444; try 08 of the note"
---

## Rule

A module the file does not import takes no part.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "Other"), .target(name: "App", dependencies: ["Core", "Other"])])
```

```swift path=Sources/Core/Row.swift
public struct Row { public init() {} }
```

```swift path=Sources/Other/Row.swift
public struct Row { public init() {} }
```

```swift path=Sources/App/Use.swift
import Core
let r = Row()
```

## Expect

- Sources/App/Use.swift:1 -> node:Core
- Sources/App/Use.swift:2 -> node:Core
