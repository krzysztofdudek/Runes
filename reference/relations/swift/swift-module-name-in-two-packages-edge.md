---
id: swift-module-name-in-two-packages-edge
language: swift
category: import
expectation: edge
cites: "a trial over a Swift application"
---

## Rule

Each package sees its own module of a name.

## Files

```swift path=mac/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "mac", targets: [.target(name: "Check"), .target(name: "App", dependencies: ["Check"])])
```

```swift path=agent/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "agent", targets: [.target(name: "Check"), .target(name: "App", dependencies: ["Check"])])
```

```swift path=mac/Sources/Check/A.swift owner=mac-check
public struct Step {}
```

```swift path=agent/Sources/Check/A.swift owner=agent-check
public struct Step {}
```

```swift path=mac/Sources/App/Use.swift owner=mac-app
import Check
func f(_ a: Step) {}
```

```swift path=agent/Sources/App/Use.swift owner=agent-app
import Check
func f(_ a: Step) {}
```

## Expect

- mac/Sources/App/Use.swift:1 -> node:mac-check
- agent/Sources/App/Use.swift:1 -> node:agent-check
- mac/Sources/App/Use.swift:2 -> node:mac-check
- agent/Sources/App/Use.swift:2 -> node:agent-check
