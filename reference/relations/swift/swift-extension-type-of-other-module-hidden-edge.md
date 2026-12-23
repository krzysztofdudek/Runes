---
id: swift-extension-type-of-other-module-hidden-edge
language: swift
category: trap
expectation: edge
cites: "tries 45, 55 of the note"
---

## Rule

Two modules add a `Role` without `public` to one type; each sees its own.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "Kit", dependencies: ["Core"]), .target(name: "App", dependencies: ["Core", "Kit"])])
```

```swift path=Sources/Core/Theme.swift
public struct Theme {}
```

```swift path=Sources/Kit/Ext.swift
import Core
extension Theme { struct Role {} }
public struct Kit {}
```

```swift path=Sources/App/a/Role.swift
import Core
extension Theme { struct Role {} }
```

```swift path=Sources/App/b/Use.swift
import Core
import Kit
let r: Theme.Role? = nil
```

## Expect

- Sources/Kit/Ext.swift:1 -> node:Core
- Sources/App/a/Role.swift:1 -> node:Core
- Sources/App/b/Use.swift:1 -> node:Core
- Sources/App/b/Use.swift:2 -> node:Kit
- Sources/Kit/Ext.swift:2 -> node:Core
- Sources/App/a/Role.swift:2 -> node:Core
- Sources/App/b/Use.swift:3 -> node:Core
- Sources/App/b/Use.swift:3 -> node:a
