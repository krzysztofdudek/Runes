/** One piece of a component in one language, every character outside it a space and every line end kept. */
export interface EmbeddedView {
  language: string;
  parsePath: string;
  content: string;
}

export function embeddedViews(_path: string, _content: string): EmbeddedView[] {
  return [];
}
