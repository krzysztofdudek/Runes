---
id: swift-focused-value-key-path-edge
language: swift
category: usage-site
expectation: edge
cites: "SwiftUI, FocusedValue, FocusedBinding, focusedValue(_:_:) and focusedSceneValue(_:_:): their key paths start at FocusedValues"
---

## Rule

The key path of a focused value starts at FocusedValues, which the text does not say.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Focus.swift
import SwiftUI
extension FocusedValues { var card: Int? { 1 } }
```

```swift path=Sources/App/b/Env.swift
import SwiftUI
extension EnvironmentValues { var card: Int { 1 } }
```

```swift path=Sources/App/c/Use.swift
import SwiftUI
struct V { @FocusedValue(\.card) var a }
struct W { @FocusedBinding(\.card) var a }
let w = V().focusedValue(\.card, 2)
let x = V().focusedSceneValue(\.card, 2)
```

## Expect

- Sources/App/c/Use.swift:2 -> node:a
- Sources/App/c/Use.swift:3 -> node:a
- Sources/App/c/Use.swift:4 -> node:a
- Sources/App/c/Use.swift:5 -> node:a
