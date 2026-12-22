import path from 'node:path';

/** One piece of a component in one language, every character outside it a space and every line end kept. */
export interface EmbeddedView {
  language: string;
  parsePath: string;
  content: string;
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

/** A `<script>` or `<style>` element of a text: offsets into it, `contentStart` equal to `contentEnd` for an element without content. */
export interface MarkupElement {
  name: string;
  attributes: ReadonlyMap<string, string>;
  startIndex: number;
  contentStart: number;
  contentEnd: number;
}

interface ScannedElement {
  name: string;
  attributes: string;
  startIndex: number;
  contentStart: number;
  contentEnd: number;
}

/** Elements whose content an HTML tokenizer reads as raw text, where a `<!--` is text. */
const RAW_TEXT_ELEMENTS = new Set(['iframe', 'noembed', 'noframes', 'noscript', 'style', 'textarea', 'title', 'xmp']);
/** Elements that have no closing tag, so they never hold another element. */
const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/**
 * The `<script>` elements of a component, and its `<style>` elements, in document order.
 * The markup is read as an HTML tokenizer reads it: a `<!--` starts a comment only in
 * markup text, so inside an attribute value, a raw-text element, a Svelte `{…}` expression
 * or a script body it is text. A comment is skipped whole, and a `<!--` with no `-->`
 * after it is text too. A script is found wherever it stands. A style is one of the
 * component's own only where no element and no Svelte block is open around it, since the
 * compilers of Vue and Svelte take no other for a sheet of the component.
 *
 * `forStyles` reads a style as those compilers do: a self-closing one ends at once, and a
 * `<script>` written inside one is text. The script view reads without it.
 */
function scanElements(content: string, svelte: boolean, forStyles = false): ScannedElement[] {
  const elements: ScannedElement[] = [];
  const scriptOpen = /<script\b([^>]*)>/iy;
  const scriptClose = /<\/script\s*>/gi;
  const tagName = /[A-Za-z][^\s/>]*/y;
  const openElements: string[] = [];
  const openCount = new Map<string, number>();
  const blockOpen = /\{#(?:if|each|await|key|snippet)\b/y;
  const blockClose = /\{\/(?:if|each|await|key|snippet)\s*\}/y;
  let blocks = 0;
  let written = '';
  let tagStart = 0;
  let style: ScannedElement | undefined;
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
    if (content[i] === '<' && i < lastClose && !(forStyles && style !== undefined)) {
      scriptOpen.lastIndex = i;
      const open = scriptOpen.exec(content);
      if (open !== null) {
        const bodyStart = i + open[0].length;
        scriptClose.lastIndex = bodyStart;
        const close = scriptClose.exec(content);
        if (close === null) break;
        elements.push({ name: content.slice(i + 1, i + 7), attributes: open[1]!, startIndex: i, contentStart: bodyStart, contentEnd: close.index });
        style = undefined;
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
      if (c === '<' && content.slice(i + 1, i + 2 + raw.length).toLowerCase() === `/${raw}`) {
        if (style !== undefined && /[\s/>]/.test(content[i + 2 + raw.length] ?? '')) elements.push({ ...style, contentEnd: i });
        style = undefined;
        raw = '';
      }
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
        const selfClosing = before === '/';
        raw = RAW_TEXT_ELEMENTS.has(name) && !(forStyles && selfClosing && written === 'style') ? name : '';
        if (written === 'style' && openElements.length === 0 && blocks === 0) {
          const attributes = content.slice(tagStart + 1 + written.length, i);
          const element = { name: written, attributes, startIndex: tagStart, contentStart: i + 1, contentEnd: i + 1 };
          if (selfClosing) elements.push(element);
          else style = element;
        }
        if (!selfClosing && raw === '' && !VOID_ELEMENTS.has(written)) {
          openElements.push(written);
          openCount.set(written, (openCount.get(written) ?? 0) + 1);
        }
      }
      i++;
    } else if (!noClose && content.startsWith('<!--', i)) {
      // `<!-->` and `<!--->` end the comment at once, as HTML reads them.
      const end = content.indexOf('-->', i + 2);
      if (end === -1) noClose = true;
      i = end === -1 ? i + 4 : end + 3;
    } else if (svelte && c === '{') {
      blockOpen.lastIndex = i;
      blockClose.lastIndex = i;
      if (blockOpen.test(content)) blocks++;
      else if (blocks > 0 && blockClose.test(content)) blocks--;
      depth = 1;
      i++;
    } else {
      if (c === '<' && content[i + 1] === '/') {
        tagName.lastIndex = i + 2;
        const closed = tagName.exec(content)?.[0];
        // A closing tag closes the elements left open inside its own; one that closes nothing is passed over.
        if (closed !== undefined && (openCount.get(closed) ?? 0) > 0) {
          let popped: string;
          do {
            popped = openElements.pop()!;
            openCount.set(popped, openCount.get(popped)! - 1);
          } while (popped !== closed);
        }
      }
      tagName.lastIndex = i + 1;
      const tag = c === '<' ? tagName.exec(content) : null;
      if (tag === null) {
        i++;
      } else {
        inTag = true;
        previous = '';
        written = tag[0];
        tagStart = i;
        name = written.toLowerCase();
        i += 1 + tag[0].length;
      }
    }
  }
  return elements;
}

const ATTRIBUTE = /([^\s/>=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

/** The attributes of an element by name, their values as written; the first of two with one name counts. */
function attributesOf(text: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const m of text.matchAll(ATTRIBUTE)) {
    if (!attributes.has(m[1]!)) attributes.set(m[1]!, m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attributes;
}

/** The `<script>` and `<style>` elements of a text, in its order. Of a component only; the reading of a page is not built yet. `svelte` reads `{…}` as a Svelte expression. */
export function findElements(content: string, kind: 'page' | 'component', svelte = false): MarkupElement[] {
  if (kind !== 'component') return [];
  return scanElements(content, svelte, true).map((e) => ({ ...e, attributes: attributesOf(e.attributes) }));
}

const SRC_ATTRIBUTE = /(?<=\s)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const SRC_RELATIVE = /^\.\.?\/[^"'\\\r\n]*$/;
// An LF, or a CR that no LF follows: the end of a line, as an editor shows it.
const LINE_END = /\n|\r(?!\n)/;

/**
 * The import an element with a relative `src` and no body stands for, as `import "<src>";`.
 * It is written over the element's own tag, and only where it fits on the line the tag
 * starts on: the view must keep every line of the component where it was.
 */
function srcImport(element: ScannedElement, content: string): string | undefined {
  const m = SRC_ATTRIBUTE.exec(element.attributes);
  return overTag(element, content, 'import', m?.[1] ?? m?.[2] ?? m?.[3]);
}

function overTag(element: Pick<MarkupElement, 'startIndex' | 'contentStart' | 'contentEnd'>, content: string, keyword: string, src: string | undefined): string | undefined {
  if (content.slice(element.contentStart, element.contentEnd).trim() !== '') return undefined;
  if (src === undefined || !SRC_RELATIVE.test(src)) return undefined;
  const text = `${keyword} "${src}";`;
  // Looked for in the tag alone: a search to the end of the line would read a long line once for every element on it.
  const tag = content.slice(element.startIndex, element.contentStart);
  const lineEnd = tag.search(LINE_END);
  return text.length <= (lineEnd === -1 ? tag.length : lineEnd) ? text : undefined;
}

/** The component with every character a space but the line ends. */
function blank(content: string): string {
  return content.replace(/[^\n\r]|\r(?=\n)/g, ' ');
}

/** The text over its blank: `text` written at `start` in place of as many spaces. */
function written(blanked: string, start: number, text: string): string {
  return blanked.slice(0, start) + text + blanked.slice(start + text.length);
}

const STYLE_LANGUAGES = new Map<string | undefined, 'css' | 'scss'>([[undefined, 'css'], ['css', 'css'], ['postcss', 'css'], ['scss', 'scss']]);

/** One view for each `<style>` element of a component in a language Runes reads. A `src` with nothing inside stands for the stylesheet it names, as a CSS `@import` written over the element's own tag. */
function styleViews(filePath: string, content: string, svelte: boolean): EmbeddedView[] {
  const views: EmbeddedView[] = [];
  let blanked: string | undefined;
  for (const element of findElements(content, 'component', svelte)) {
    if (element.name !== 'style') continue;
    const language = STYLE_LANGUAGES.get(element.attributes.get('lang'));
    if (language === undefined) continue;
    // A preprocessor of Svelte also takes the language from `type`, which is not read, so another type is left alone.
    const type = element.attributes.get('type');
    if (svelte && type !== undefined && type !== 'text/css') continue;
    const src = element.attributes.get('src');
    if (src === undefined) {
      blanked ??= blank(content);
      views.push({ language, parsePath: `${filePath}.${language}`, content: written(blanked, element.contentStart, content.slice(element.contentStart, element.contentEnd)) });
      continue;
    }
    const injected = overTag(element, content, '@import', src);
    if (injected === undefined) continue;
    blanked ??= blank(content);
    views.push({ language: 'css', parsePath: `${filePath}.css`, content: written(blanked, element.startIndex, injected) });
  }
  return views;
}

/** The views of the pieces of a component Runes can read: the script view `sfcScriptView` gives, when there is one, then one for each `<style>` element in order. Empty for any other file. */
export function embeddedViews(filePath: string, content: string): EmbeddedView[] {
  const extension = path.posix.extname(filePath).toLowerCase();
  if (!SFC_EXTENSIONS.has(extension)) return [];
  const script = sfcScriptView(filePath, content);
  return [...(script === null ? [] : [script]), ...styleViews(filePath, content, extension === '.svelte')];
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
  const elements = scanElements(content, path.posix.extname(filePath).toLowerCase() === '.svelte').filter((e) => e.name.toLowerCase() === 'script');
  if (elements.length === 0) return null;
  let language = 'javascript';
  for (const element of elements) {
    const lang = /\blang\s*=\s*["']?([\w-]+)/i.exec(element.attributes)?.[1]?.toLowerCase();
    if (lang === 'tsx') language = 'tsx';
    else if ((lang === 'ts' || lang === 'typescript') && language !== 'tsx') language = 'typescript';
  }
  let view = '';
  let cursor = 0;
  const blanked = blank(content);
  for (const element of elements) {
    const injected = srcImport(element, content);
    const head = injected === undefined
      ? blanked.slice(cursor, element.contentStart)
      : blanked.slice(cursor, element.startIndex) + injected + blanked.slice(element.startIndex + injected.length, element.contentStart);
    view += head + content.slice(element.contentStart, element.contentEnd);
    cursor = element.contentEnd;
  }
  view += blanked.slice(cursor);
  const ext = language === 'typescript' ? '.ts' : language === 'tsx' ? '.tsx' : '.js';
  return { language, parsePath: filePath + ext, content: view };
}
