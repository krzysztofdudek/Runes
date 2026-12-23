import { single } from './types.mjs';
import { lineReader } from './lines.mjs';
import { htmlAddress } from './html-address.mjs';
/** What opens a value another tool fills in. `%NAME%` needs three capital letters: `%CE%` is a piece of an encoded Greek letter. */
const SIGN = /\{\{|\{%|<%|<\?|\$\{|@\{|#\{|~\{|\[\[|^@|%(?=(?:[0-9_]*[A-Z]){3})[A-Z_][A-Z0-9_]*%/;
/** Where a tag that pulls in a file opens, and what closes it: Django and Jinja, then Go and Hugo, whose words also name values (`{{ block.super }}`), so a name or a variable has to follow. */
const OPENS = /(\{%)[-+]?\s*(?:extends|include|import|from)(?![\w-])|\{\{-?\s*(?:template|partialCached|partial|block)\s*(?=["'`$(])/g;
const THYMELEAF = new Set(['th:replace', 'th:insert', 'th:include']);
/** Whether an address holds a sign of another tool's template, so the page alone does not say which file it names. */
export function isTemplateAddress(address) {
    return SIGN.test(address);
}
const use = (specifier, line) => single({ kind: 'path', specifier, callForm: 'computed' }, 'import', line);
/** The tags written anywhere in the file, inside comments of HTML too: the tool that reads them knows nothing of HTML. */
function writtenTags(content) {
    const uses = [];
    const lineOf = lineReader(content);
    let row = 0;
    let counted = 0;
    const startOf = (index) => {
        for (let at = content.indexOf('\n', counted); at >= 0 && at < index; at = content.indexOf('\n', at + 1))
            row++;
        counted = index;
        return { startIndex: index, startPosition: { row, column: 0 } };
    };
    // The next close of each kind, looked for again only once the text has passed it.
    const closes = new Map();
    const opens = new RegExp(OPENS);
    for (let open = opens.exec(content); open !== null; open = opens.exec(content)) {
        const mark = open[1] === undefined ? '}}' : '%}';
        let close = closes.get(mark);
        if (close === undefined || (close >= 0 && close < opens.lastIndex))
            closes.set(mark, (close = content.indexOf(mark, opens.lastIndex)));
        if (close < 0)
            continue;
        uses.push(use(content.slice(open.index, close + 2), lineOf(startOf(open.index))));
        opens.lastIndex = close + 2;
    }
    return uses;
}
/** The attributes by which Thymeleaf pulls in a fragment of another file. */
function thymeleafAttributes(file) {
    if (!/th:(?:replace|insert|include)/i.test(file.content))
        return [];
    const uses = [];
    const lineOf = lineReader(file.content);
    const read = (attribute) => {
        if (!THYMELEAF.has(attribute.firstNamedChild?.text.toLowerCase() ?? ''))
            return;
        const value = htmlAddress(attribute);
        if (value !== undefined)
            uses.push(use(value.specifier, lineOf(value)));
    };
    const cursor = file.tree.walk();
    try {
        for (;;) {
            if (cursor.nodeType === 'attribute')
                read(cursor.currentNode);
            else if (cursor.gotoFirstChild())
                continue;
            while (!cursor.gotoNextSibling())
                if (!cursor.gotoParent())
                    return uses;
        }
    }
    finally {
        cursor.delete();
    }
}
/** The files another tool's template pulls in by a tag, which Runes does not follow. */
export function templateTagUses(file) {
    return [...writtenTags(file.content), ...thymeleafAttributes(file)];
}
