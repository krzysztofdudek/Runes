---
id: swift-header-in-extension-sees-extended-type-edge
language: swift
category: nested
expectation: edge
cites: "try 58 of the note; swift-cross-ui, BackendFeatures"
---

## Rule

The header of a type that stands in an extension sees the members of the extended type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/API.swift
enum API {}
```

```swift path=Sources/App/b/Core.swift
extension API { protocol Core { associatedtype Window } }
```

```swift path=Sources/App/c/Window.swift
struct Window {}
```

```swift path=Sources/App/d/Alerts.swift
extension API { protocol Alerts: Core { func show(_ w: Window) } }
```

## Expect

- Sources/App/b/Core.swift:1 -> node:a
- Sources/App/d/Alerts.swift:1 -> node:a
- Sources/App/d/Alerts.swift:1 -> node:b
