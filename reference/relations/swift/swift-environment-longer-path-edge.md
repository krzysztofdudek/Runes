---
id: swift-environment-longer-path-edge
language: swift
category: usage-site
expectation: edge
cites: "SwiftUI, Environment; swift-cross-ui, whose own EnvironmentValues is written as SwiftUI's; try of 23 December with swiftc 6.4.4"
---

## Rule

Of a longer key path of the environment the first name is the use, and a repository that declares EnvironmentValues itself is read like SwiftUI.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Values.swift
struct EnvironmentValues { var padding: Pad }
struct Pad { var x: Int }
```

```swift path=Sources/App/b/Act.swift
extension EnvironmentValues { var act: Pad { padding } }
```

```swift path=Sources/App/c/Use.swift
struct V { @Environment(\.padding.x) var a }
struct W { @Environment(\.act.x) var a }
let w = V().environment(\.act.x, 2)
```

## Expect

- Sources/App/b/Act.swift:1 -> node:a
- Sources/App/c/Use.swift:1 -> node:a
- Sources/App/c/Use.swift:2 -> node:b
- Sources/App/c/Use.swift:3 -> node:b
