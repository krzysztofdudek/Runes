import path from 'node:path';

/** One piece of a component in one language, every character outside it a space and every line end kept. */
export interface EmbeddedView {
  language: string;
  parsePath: string;
  content: string;
}

export function embeddedViews(_path: string, _content: string): EmbeddedView[] {
  return [];
}

/** The script view of a single-file component the relation pass parses in place of its raw bytes. */
export interface SfcScriptView {
  /** Extractor language of the script blocks: `typescript`, `tsx` or `javascript`. */
  language: string;
  /** Path handed to the parser — the component's own path plus the grammar's extension. */
  parsePath: string;
  /** The component with every byte outside its `<script>` bodies blanked (line ends kept, a lone CR as well as an LF). */
  content: string;
}

const SFC_EXTENSIONS = new Set(['.vue', '.svelte']);

interface ScriptElement {
  attributes: string;
  tagStart: number;
  bodyStart: number;
  bodyEnd: number;
}

/** Elements whose content an HTML tokenizer reads as raw text, where a `<!--` is text. */
const RAW_TEXT_ELEMENTS = new Set(['iframe', 'noembed', 'noframes', 'noscript', 'style', 'textarea', 'title', 'xmp']);

/**
 * The `<script>` elements of a component, in document order. The markup is read as an
 * HTML tokenizer reads it: a `<!--` starts a comment only in markup text, so inside an
 * attribute value, a raw-text element, a Svelte `{…}` expression or a script body it is
 * text. A comment is skipped whole, and a `<!--` with no `-->` after it is text too.
 */
function scriptElements(content: string, svelte: boolean): ScriptElement[] {
  const elements: ScriptElement[] = [];
  const scriptOpen = /<script\b([^>]*)>/iy;
  const scriptClose = /<\/script\s*>/gi;
  const tagName = /[A-Za-z][^\s/>]*/y;
  let i = 0;
  let inTag = false;
  let quote = '';
  let previous = '';
  let name = '';
  let raw = '';
  let depth = 0;
  let stringQuote = '';
  // A search that finds no `-->` settles it for the rest of the component: no later `<!--` has one either.
  let noClose = false;
  // An opening tag needs a `>` after it, and its attributes reach to the first one, so none can start after the last `>`; trying one there would read to the end of the component every time.
  const lastClose = content.lastIndexOf('>');
  while (i < content.length) {
    if (content[i] === '<' && i < lastClose) {
      scriptOpen.lastIndex = i;
      const open = scriptOpen.exec(content);
      if (open !== null) {
        const bodyStart = i + open[0].length;
        scriptClose.lastIndex = bodyStart;
        const close = scriptClose.exec(content);
        if (close === null) break;
        elements.push({ attributes: open[1], tagStart: i, bodyStart, bodyEnd: close.index });
        i = close.index + close[0].length;
        inTag = false;
        quote = '';
        raw = '';
        depth = 0;
        stringQuote = '';
        continue;
      }
    }
    const c = content[i];
    if (raw !== '') {
      if (c === '<' && content.slice(i + 1, i + 2 + raw.length).toLowerCase() === `/${raw}`) raw = '';
      i++;
    } else if (depth > 0) {
      if (stringQuote !== '') {
        if (c === '\\') i++;
        else if (c === stringQuote) stringQuote = '';
      } else if (c === '"' || c === "'" || c === '`') {
        stringQuote = c;
      } else if (c === '{') {
        depth++;
      } else if (c === '}') {
        depth--;
      }
      i++;
    } else if (inTag) {
      const before = previous;
      if (!/\s/.test(c)) previous = c;
      if (quote !== '') {
        if (c === quote) quote = '';
      } else if ((c === '"' || c === "'") && before === '=') {
        quote = c;
      } else if (svelte && c === '{') {
        depth = 1;
      } else if (c === '>') {
        inTag = false;
        raw = RAW_TEXT_ELEMENTS.has(name) ? name : '';
      }
      i++;
    } else if (!noClose && content.startsWith('<!--', i)) {
      // `<!-->` and `<!--->` end the comment at once, as HTML reads them.
      const end = content.indexOf('-->', i + 2);
      if (end === -1) noClose = true;
      i = end === -1 ? i + 4 : end + 3;
    } else if (svelte && c === '{') {
      depth = 1;
      i++;
    } else {
      tagName.lastIndex = i + 1;
      const tag = c === '<' ? tagName.exec(content) : null;
      if (tag === null) {
        i++;
      } else {
        inTag = true;
        previous = '';
        name = tag[0].toLowerCase();
        i += 1 + tag[0].length;
      }
    }
  }
  return elements;
}

const SRC_ATTRIBUTE = /(?<=\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const SRC_RELATIVE = /^\.\.?\/[^"'\\\r\n]*$/;
// An LF, or a CR that no LF follows: the end of a line, as an editor shows it.
const LINE_END = /\n|\r(?!\n)/g;

/**
 * The import an element with a relative `src` and no body stands for, as `import "<src>";`.
 * It is written over the element's own tag, and only where it fits on the line the tag
 * starts on: the view must keep every line of the component where it was.
 */
function srcImport(element: ScriptElement, content: string): string | undefined {
  if (content.slice(element.bodyStart, element.bodyEnd).trim() !== '') return undefined;
  const m = SRC_ATTRIBUTE.exec(element.attributes);
  const src = m?.[1] ?? m?.[2] ?? m?.[3];
  if (src === undefined || !SRC_RELATIVE.test(src)) return undefined;
  const text = `import "${src}";`;
  LINE_END.lastIndex = element.tagStart;
  const lineEnd = LINE_END.exec(content)?.index ?? content.length;
  const roomEnd = Math.min(element.bodyStart, lineEnd);
  return element.tagStart + text.length <= roomEnd ? text : undefined;
}

/**
 * Vue and Svelte single-file components carry their imports in `<script>` blocks
 * (`<script>`, `<script setup lang="ts">`, `<script context="module">`). No shipped
 * grammar parses a whole component, so the relation pass parses a VIEW of it: every
 * byte outside a script body becomes a space (line ends are kept, a lone CR as
 * well as an LF, so every line number is the component's own), and the view is parsed with the TS, TSX or JS
 * grammar the blocks' `lang` names (`ts`/`typescript` → TS, `tsx` → TSX, otherwise
 * JS). Returns null for any other file, or a component with no script block outside
 * its HTML comments. A script element with a `src` and no body stands for the file it
 * names, as an import written over its own tag.
 */
export function sfcScriptView(filePath: string, content: string): SfcScriptView | null {
  if (!SFC_EXTENSIONS.has(path.posix.extname(filePath).toLowerCase())) return null;
  const elements = scriptElements(content, path.posix.extname(filePath).toLowerCase() === '.svelte');
  if (elements.length === 0) return null;
  let language = 'javascript';
  for (const element of elements) {
    const lang = /\blang\s*=\s*["']?([\w-]+)/i.exec(element.attributes)?.[1]?.toLowerCase();
    if (lang === 'tsx') language = 'tsx';
    else if ((lang === 'ts' || lang === 'typescript') && language !== 'tsx') language = 'typescript';
  }
  let view = '';
  let cursor = 0;
  const blanked = content.replace(/[^\n\r]|\r(?=\n)/g, ' ');
  for (const element of elements) {
    const injected = srcImport(element, content);
    const head = injected === undefined
      ? blanked.slice(cursor, element.bodyStart)
      : blanked.slice(cursor, element.tagStart) + injected + blanked.slice(element.tagStart + injected.length, element.bodyStart);
    view += head + content.slice(element.bodyStart, element.bodyEnd);
    cursor = element.bodyEnd;
  }
  view += blanked.slice(cursor);
  const ext = language === 'typescript' ? '.ts' : language === 'tsx' ? '.tsx' : '.js';
  return { language, parsePath: filePath + ext, content: view };
}
