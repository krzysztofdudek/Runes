import type { Node } from 'web-tree-sitter';
import type { ParsedFile } from './types.mjs';

/** Which nodes of a `.css` tree a browser throws away: ask once for a file, then about any node of it. */
export function cssDropped(_file: ParsedFile): (node: Node) => boolean {
  return () => false;
}
