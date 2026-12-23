---
id: swift-scoped-import-breaks-tie-edge
language: swift
category: import
expectation: edge
cites: "try 05 of the note"
---

## Rule

An import of one name settles which of two imported modules gives it.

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
import Other
import struct Other.Row
let r = Row()
```

## Expect

- Sources/App/Use.swift:1 -> node:Core
- Sources/App/Use.swift:2 -> node:Other
- Sources/App/Use.swift:3 -> node:Other
- Sources/App/Use.swift:4 -> node:Other
