---
id: swift-environment-key-path-edge
language: swift
category: usage-site
expectation: edge
cites: "SwiftUI, Environment; a trial over a Swift application"
---

## Rule

The key path of SwiftUI's environment starts at `EnvironmentValues`, which the text does not say.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Env.swift
import SwiftUI
extension EnvironmentValues { var act: Int { 1 } }
```

```swift path=Sources/App/b/Use.swift
import SwiftUI
struct V { @Environment(\.act) var a }
let w = V().environment(\.act, 2)
```

## Expect

- Sources/App/b/Use.swift:2 -> node:a
- Sources/App/b/Use.swift:3 -> node:a
