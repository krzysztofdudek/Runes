/**
 * The uses of one Swift file: the names in the place of a type, at the start of an expression, after `extension` and in an attribute, and what swift-imports.mts, swift-macros.mts and swift-environment.mts find (docs/languages/swift.md, "What is a use" and "No use"). It reads the tree alone.
 *
 * Nothing is read under an `ERROR` node, in a branch of `#if false` or in the condition of `#if`. A name the file binds itself at that place is no use (swift-scope.mts).
 */
import type { Node } from 'web-tree-sitter';
import type { LineOf } from './lines.mjs';
import type { DetectedDep } from './types.mjs';
export declare function swiftUses(root: Node, lineOf: LineOf, count?: () => void): DetectedDep[];
