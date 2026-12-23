---
id: swift-module-selector-edge
language: swift
category: usage-site
expectation: edge
cites: "SE-0491; tries 05, 27 of the note"
---

## Rule

`M::T` names the declaration of the module `M`.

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
let r: Core::Row = Core::Row()
```

## Expect

- Sources/App/Use.swift:1 -> node:Core
- Sources/App/Use.swift:2 -> node:Other
- Sources/App/Use.swift:3 -> node:Core
