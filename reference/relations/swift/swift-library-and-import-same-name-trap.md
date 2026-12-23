---
id: swift-library-and-import-same-name-trap
language: swift
category: trap
expectation: edge
cites: "recordShadowedDecls; the check of this design"
---

## Rule

KNOWN LIMIT. A library and an imported module of the repository give one name, and the compiler takes the one that has the member.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Date.swift
public struct Date { public static let gold = 1 }
```

```swift path=Sources/App/Use.swift
import Foundation
import Core
let a = Date.distantPast
let b = Date.gold
```

## Expect

- Sources/App/Use.swift:2 -> node:Core
- Sources/App/Use.swift:3 -> node:Core
- Sources/App/Use.swift:4 -> node:Core

## Why

The source does not say which members a type of a library has. Silence for every name an import of the repository shares with a library would drop the right edges with the wrong ones.
