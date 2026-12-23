---
id: swift-internal-type-of-other-module-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Declarations, Access Control Levels; tries 12, 55 of the note"
---

## Rule

An `internal` type of another module does not hide a name of a library.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Hidden.swift
struct URL {}
public struct Seen {}
```

```swift path=Sources/App/Use.swift
import Core
import Foundation
let u: URL? = nil
```

## Expect

- Sources/App/Use.swift:1 -> node:Core
- Sources/App/Use.swift:3 answers absent outside
