/** The key paths of SwiftUI's environment: `@Environment(\.act)`, `.environment(\.act, …)` and `.transformEnvironment(\.act)` use what adds `act` to `EnvironmentValues`. */
import type { Node } from 'web-tree-sitter';
import type { SwiftFound } from './swift-scope.mjs';
export declare function swiftEnvironmentUse(node: Node): SwiftFound | undefined;
