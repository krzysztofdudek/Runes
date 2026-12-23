---
id: swift-exported-name-through-other-module-silence
language: swift
category: trap
expectation: silence
cites: "recordShadowedDeclsAfterTypeMatch; swift-nio, NIOFS/Exports.swift"
---

## Rule

A name of a library that another module of the repository passes on is taken before a type of an imported module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "Files"), .target(name: "App", dependencies: ["Core", "Files"])])
```

```swift path=Sources/Core/URL.swift
public protocol URL {}
```

```swift path=Sources/Files/Exports.swift
@_exported import struct Foundation.URL
```

```swift path=Sources/App/Use.swift
import Core
import Files
let u: URL? = nil
```

## Expect

- Sources/App/Use.swift:1 -> node:Core
- Sources/App/Use.swift:2 -> node:Files
- Sources/App/Use.swift:3 answers absent outside
