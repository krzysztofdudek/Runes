---
id: swift-private-hides-imported-silence
language: swift
category: trap
expectation: silence
cites: "try 18 of the note"
---

## Rule

A `private` type hides the type of an imported module in its own file.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Engine.swift
public struct Engine { public init() {} }
```

```swift path=Sources/App/B.swift
import Core
private struct Engine {}
private let e = Engine()
```

## Expect

- Sources/App/B.swift:1 -> node:Core
