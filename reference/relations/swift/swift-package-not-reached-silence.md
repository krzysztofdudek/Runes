---
id: swift-package-not-reached-silence
language: swift
category: trap
expectation: silence
cites: "the same"
---

## Rule

A module of a package nothing reaches comes from outside, whatever its name.

## Files

```swift path=app/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "app", targets: [.target(name: "App")])
```

```swift path=other/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "other", targets: [.target(name: "Logging")])
```

```swift path=other/Sources/Logging/Logger.swift
public struct Logger {}
```

```swift path=app/Sources/App/Use.swift
import Logging
func f(_ l: Logger) {}
```

## Expect

- silence
- app/Sources/App/Use.swift:1 answers absent outside
- app/Sources/App/Use.swift:2 answers absent outside
