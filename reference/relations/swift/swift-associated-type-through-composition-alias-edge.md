---
id: swift-associated-type-through-composition-alias-edge
language: swift
category: nested
expectation: edge
cites: "try 58 of the note; swift-cross-ui, BaseAppBackend.swift"
---

## Rule

A protocol inherited through an alias of `A & B` is searched part by part, so its associated type comes before the type of the module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/P.swift
protocol Panes { associatedtype Pane }
protocol Windows: Sendable { associatedtype Window }
```

```swift path=Sources/App/b/Base.swift
typealias Base = Panes & Windows
```

```swift path=Sources/App/c/Window.swift
struct Window {}
```

```swift path=Sources/App/d/Use.swift
protocol Stub: Base {}
extension Stub { func f(_ w: Window) {} }
```

## Expect

- Sources/App/b/Base.swift:1 -> node:a
- Sources/App/d/Use.swift:1 -> node:b
- Sources/App/d/Use.swift:2 -> node:a
