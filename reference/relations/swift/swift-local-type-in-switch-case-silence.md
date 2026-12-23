---
id: swift-local-type-in-switch-case-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Statements, Switch Statement; try 59 of the note"
---

## Rule

A type declared in a case of a `switch` is local to it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Row.swift
struct Row {}
```

```swift path=Sources/App/b/Use.swift
func f(_ a: Int) { switch a { case 1: struct Row {}; _ = Row(); default: break } }
```

## Expect

- silence
