---
id: swift-import-split-module-silence
language: swift
category: import
expectation: silence
cites: "the rule of one owner (kotlin-wildcard-split-owner)"
---

## Rule

An import of a module whose files have two owners chooses none of them.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/a/Order.swift
public struct Order {}
```

```swift path=Sources/Core/b/Bill.swift
public struct Bill {}
```

```swift path=Sources/App/Use.swift
import Core
```

## Expect

- silence
- Sources/App/Use.swift:1 answers ambiguous Sources/Core/a/Order.swift, Sources/Core/b/Bill.swift
