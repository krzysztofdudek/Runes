---
id: swift-global-function-inside-type-with-member-silence
language: swift
category: trap
expectation: silence
cites: "UnqualifiedLookup.cpp"
---

## Rule

Inside a type a method is found before a function of the module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Make.swift
func load() {}
```

```swift path=Sources/App/b/Screen.swift
struct Screen { func load() {}; func f() { load() } }
```

## Expect

- silence
