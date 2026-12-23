---
id: swift-member-added-to-library-type-hidden-silence
language: swift
category: trap
expectation: silence
cites: "the same; Access Control Levels"
---

## Rule

The same member without `public`, in another module, is not seen. It does not compile, on purpose.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Ink.swift
import Foundation
extension Date { static let start = Date() }
```

```swift path=Sources/App/Use.swift
import Foundation
import Core
let c = Date.start
```

## Expect

- Sources/App/Use.swift:2 -> node:Core
- Sources/App/Use.swift:3 answers absent outside
