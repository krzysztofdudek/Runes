---
id: swift-library-scoped-import-takes-the-name-silence
language: swift
category: trap
expectation: silence
cites: "recordShadowedDeclsAfterTypeMatch; swift-nio, NIOFS/Exports.swift"
---

## Rule

`@_exported import struct` from a library gives the name to the whole module, before a type of an imported module of the repository.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/URL.swift
public protocol URL {}
```

```swift path=Sources/App/a/Exports.swift
@_exported import struct Foundation.URL
```

```swift path=Sources/App/b/Use.swift
import Core
let u: URL? = URL(string: "a")
```

## Expect

- Sources/App/b/Use.swift:1 -> node:Core
- Sources/App/b/Use.swift:2 answers absent outside
