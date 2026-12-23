// Stall trial of the readers: long, deep and wide inputs of every shape a language has, whole and broken off, at two sizes. It names what holds the thread for a second, what takes four times as long at twice the size, and what a limit of time does not stop.
//
// Usage: node scripts/stall-trial.mjs <reader|resolve> [--only <regex of input names>] [--sizes 32768,65536] [--jobs 1] [--timeout 60] [--all]
// On GitHub, one job for each reader: npm run github -- stall [reader...]
//
// `resolve` takes the uses of shell and Swift files through the resolver, in repositories of thousands of files. Every input runs in its own process with a limit of time and 512 MiB of memory, --jobs of them at a time; more than one makes the pauses look longer. What it flags is a finding for a person, so the exit code is 0.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const EXT = { json: '.json', toml: '.toml', yaml: '.yaml', css: '.css', scss: '.scss', html: '.html', swift: '.swift', bash: '.sh', zsh: '.zsh', typescript: '.ts', python: '.py', javascript: '.js', java: '.java', kotlin: '.kt', csharp: '.cs', c: '.c', cpp: '.cpp', go: '.go', rust: '.rs', php: '.php', ruby: '.rb' };

// ---------- inputs ----------
const rep = (unit, n) => unit.repeat(Math.ceil(n / unit.length) + 1).slice(0, n);
const seq = (fn, n) => { const out = []; for (let i = 0, len = 0; len < n; i++) { const s = fn(i); out.push(s); len += s.length; } return out.join('').slice(0, n); };
const nest = (open, mid, close, n) => { const k = Math.max(1, Math.floor((n - mid.length) / (open.length + close.length))); return open.repeat(k) + mid + close.repeat(k); };
const indented = (line, n, step = 1) => seq((i) => ' '.repeat(i * step) + line(i) + '\n', n);

const FILLERS = [
  ['text', 'abc def '], ['spaces', ' '], ['tabs', '\t'], ['digits', '1234567890'], ['nonascii', 'ż'], ['astral', '😀'], ['nul', '\0'], ['cr', '\r'],
  ...[...'!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'].map((c) => [`p${c}`, c]),
  ['p" sp', '" '], ["p' sp", "' "], ['p` sp', '` '], ['newlines', '\n'], ['blank lines sp', ' \n'], ['crlf', '\r\n'],
];
const VALUE = {
  json: (f) => `{"a": ${f}}\n`, toml: (f) => `a = ${f}\n`, yaml: (f) => `a: ${f}\n`, css: (f) => `a { b: ${f}; }\n`, scss: (f) => `a { b: ${f}; }\n`,
  html: (f) => `<p title=${f}>x</p>\n`, swift: (f) => `let a = ${f}\n`, bash: (f) => `a=${f}\n`, zsh: (f) => `a=${f}\n`, typescript: (f) => `const a = ${f};\n`, python: (f) => `a = ${f}\n`,
};
const LONG = {
  json: { name: (x) => `{"${x}": 1}`, string: (x) => `{"a": "${x}"}`, comment: (x) => `{/* ${x} */"a":1}`, linecomment: (x) => `// ${x}\n{}`, number: (d) => `{"a": ${d}}` },
  toml: { name: (x) => `${x} = 1\n`, string: (x) => `a = "${x}"\n`, comment: (x) => `# ${x}\na = 1\n`, number: (d) => `a = ${d}\n`, table: (x) => `[${x}]\n`, mlstring: (x) => `a = """${x}"""\n`, mlliteral: (x) => `a = '''${x}'''\n` },
  yaml: { name: (x) => `${x}: 1\n`, string: (x) => `a: "${x}"\n`, sq: (x) => `a: '${x}'\n`, comment: (x) => `# ${x}\na: 1\n`, number: (d) => `a: ${d}\n`, anchor: (x) => `a: &${x} 1\nb: *${x}\n`, tag: (x) => `a: !${x} 1\n`, directive: (x) => `%TAG !a! ${x}\n---\na: 1\n` },
  css: { name: (x) => `.${x} { a: b }\n`, string: (x) => `a { b: "${x}" }\n`, comment: (x) => `/* ${x} */\na{}\n`, number: (d) => `a { b: ${d}px }\n`, url: (x) => `a { b: url(${x}) }\n`, prop: (x) => `a { ${x}: 1 }\n`, atrule: (x) => `@${x} { a{} }\n` },
  scss: { name: (x) => `.${x} { a: b }\n`, string: (x) => `a { b: "${x}" }\n`, comment: (x) => `/* ${x} */\na{}\n`, linecomment: (x) => `// ${x}\na{}\n`, number: (d) => `a { b: ${d}px }\n`, variable: (x) => `$${x}: 1;\n`, url: (x) => `a { b: url(${x}) }\n`, placeholder: (x) => `%${x} { a: b }\n` },
  html: { name: (x) => `<${x}></${x}>\n`, attrname: (x) => `<p ${x}=1></p>\n`, string: (x) => `<p a="${x}"></p>\n`, comment: (x) => `<!-- ${x} -->\n`, number: (d) => `<p a=${d}></p>\n`, entity: (x) => `<p>&${x};</p>\n`, doctype: (x) => `<!DOCTYPE ${x}>\n`, pi: (x) => `<?${x} ?>\n`, textarea: (x) => `<textarea>${x}</textarea>\n`, style: (x) => `<style>${x}</style>\n`, script: (x) => `<script>${x}</script>\n` },
  swift: { name: (x) => `let ${x} = 1\n`, string: (x) => `let a = "${x}"\n`, mlstring: (x) => `let a = """\n${x}\n"""\n`, comment: (x) => `/* ${x} */\n`, linecomment: (x) => `// ${x}\n`, number: (d) => `let a = ${d}\n`, backtick: (x) => `let \`${x}\` = 1\n`, regex: (x) => `let a = /${x}/\n`, operator: (x) => `a ${x.replace(/x/g, '+')} b\n` },
  bash: { name: (x) => `${x}=1\n`, string: (x) => `a="${x}"\n`, sq: (x) => `a='${x}'\n`, comment: (x) => `# ${x}\n`, number: (d) => `echo $((${d}))\n`, command: (x) => `${x}\n`, variable: (x) => `echo \${${x}}\n`, heredelim: (x) => `cat <<${x}\nhi\n${x}\n`, ansi: (x) => `a=$'${x}'\n` },
  typescript: { name: (x) => `const ${x} = 1;\n`, string: (x) => `const a = "${x}";\n`, comment: (x) => `/* ${x} */\n`, number: (d) => `const a = ${d};\n` },
  python: { name: (x) => `${x} = 1\n`, string: (x) => `a = "${x}"\n`, comment: (x) => `# ${x}\n`, number: (d) => `a = ${d}\n` },
};
LONG.zsh = LONG.bash;

// [name, open, middle, close]
const NEST = {
  json: [['array', '[', '1', ']'], ['object', '{"a":', '1', '}'], ['comment', '/*', '', '*/']],
  toml: [['array', '[', '1', ']'], ['inline', '{a=', '1', '}'], ['arraytable', '[', 'a', ']']],
  yaml: [['flowseq', '[', '1', ']'], ['flowmap', '{a: ', '1', '}'], ['dashes', '- ', 'a', ''], ['questions', '? ', 'a', ''], ['colons', 'a: ', '1', ''], ['anchored', '&a [', '1', ']'], ['tagged', '!!seq [', '1', ']']],
  css: [['block', 'a{', 'b:c', '}'], ['paren', '(', '1', ')'], ['bracket', '[', 'a', ']'], ['func', 'f(', '1', ')'], ['media', '@media x{', '', '}'], ['not', ':not(', 'a', ')']],
  scss: [['block', 'a{', 'b:c', '}'], ['paren', '(', '1', ')'], ['bracket', '[', 'a', ']'], ['interp', '#{', '1', '}'], ['interpstring', '"#{', '1', '}"'], ['map', '(a: ', '1', ')'], ['prop', 'a: {', 'b:c;', '}'], ['ifelse', '@if a {', '', '} @else {}'], ['func', 'f(', '1', ')'], ['selinterp', 'a#{', 'x', '}']],
  html: [['div', '<div>', 'x', '</div>'], ['inline', '<b>', 'x', '</b>'], ['p', '<p>', 'x', ''], ['li', '<ul><li>', 'x', '</li></ul>'], ['custom', '<x-y>', 'x', '</x-y>'], ['svg', '<svg>', '', '</svg>'], ['math', '<math><mi>', 'x', '</mi></math>'], ['table', '<table><tr><td>', 'x', '</td></tr></table>'], ['template', '<template>', 'x', '</template>']],
  swift: [['paren', '(', '1', ')'], ['bracket', '[', '1', ']'], ['brace', '{', '1', '}'], ['func', 'func f(){', '', '}'], ['struct', 'struct S{', '', '}'], ['generic', 'A<', 'B', '>'], ['interp', '"\\(', '1', ')"'], ['comment', '/*', 'x', '*/'], ['ifdef', '#if A\n', 'x\n', '#endif\n'], ['iffalse', '#if false\n', 'x\n', '#endif\n'], ['closure', 'a { x in ', '1', ' }'], ['rawinterp', '#"\\#(', '1', ')"#'], ['ternary', 'a ? ', '1', ' : 2'], ['attr', '@a(', '1', ')'], ['dot', 'a.b(', '1', ')'], ['typeparen', '((', 'Int', ')->Void)']],
  bash: [['subst', '$(', 'a', ')'], ['param', '${a:-', 'b', '}'], ['backquote', '`', 'a', '`'], ['subshell', '( ', 'a', ' )'], ['group', '{ ', 'a;', ' }'], ['arith', '$((', '1', '))'], ['quotesubst', '"$(echo ', 'a', ')"'], ['doublebracket', '[[ ( ', 'a', ' ) ]]'], ['if', 'if a; then\n', 'b\n', 'fi\n'], ['case', 'case a in b) ', 'c', ';; esac'], ['procsubst', '<(', 'a', ')'], ['for', 'for a in b; do\n', 'c\n', 'done\n'], ['paren', '(', 'a', ')'], ['bracket', 'a[', '1', ']'], ['brace', '{', 'a,b', '}'], ['arithcmd', '((', '1', '))'], ['extglob', '+(', 'a', ')'], ['func', 'f() {\n', 'a\n', '}\n']],
  typescript: [['paren', '(', '1', ')'], ['bracket', '[', '1', ']'], ['brace', '{', '', '}'], ['template', '`${', '1', '}`']],
  python: [['paren', '(', '1', ')'], ['bracket', '[', '1', ']'], ['brace', '{', '1', '}']],
};
NEST.zsh = NEST.bash;

const SIBLINGS = {
  json: { keys: (i) => `"k${i}": 1,\n`, objects: (i) => `{"a${i}": [1, 2]},`, comments: (i) => `// c${i}\n` },
  toml: { keys: (i) => `k${i} = 1\n`, tables: (i) => `[t${i}]\na = 1\n`, arrays: (i) => `[[t]]\na = ${i}\n`, dotted: (i) => `a.b.c${i} = 1\n` },
  yaml: { keys: (i) => `k${i}: 1\n`, items: (i) => `- k${i}: 1\n`, docs: (i) => `---\na: ${i}\n`, anchors: (i) => `k${i}: &a${i} *a${i}\n`, comments: (i) => `# c${i}\n`, flow: (i) => (i === 0 ? '[' : '') + `a${i}, ` },
  css: { rules: (i) => `.a${i} { b: c }\n`, decls: (i) => (i === 0 ? 'a {' : '') + `b${i}: c;\n`, selectors: (i) => `.a${i}, `, imports: (i) => `@import "a${i}.css";\n`, urls: (i) => `a${i}{b:url(x${i}.png)}\n` },
  scss: { rules: (i) => `.a${i} { b: c }\n`, decls: (i) => (i === 0 ? 'a {' : '') + `b${i}: c;\n`, selectors: (i) => `.a${i}, `, vars: (i) => `$v${i}: ${i};\n`, uses: (i) => `@use "a${i}";\n`, includes: (i) => `@include m${i}(1);\n`, pseudo: (i) => `a:b${i} `, colons: () => 'a:b ', semis: () => 'a: b; ' },
  html: { elements: (i) => `<a href="x${i}">y</a>\n`, attrs: (i) => (i === 0 ? '<p ' : '') + `a${i}=1 `, imgs: (i) => `<img src=x${i}.png>`, lis: (i) => `<li>x${i}`, names: (i) => `<x-${i}>`, strayclose: (i) => `</x-${i}>`, openthenstray: (i) => (i < 2000 ? `<x-${i}>` : `</y-${i}>`), styles: (i) => `<style>a{b:url(${i})}</style>`, scripts: (i) => `<script>a${i}</script>`, styleattr: (i) => `<p style="a:url(${i})">` },
  swift: { lets: (i) => `let a${i} = 1\n`, funcs: (i) => `func f${i}(a: Int) -> Int { a }\n`, types: (i) => `struct S${i}: P { var b: S${i + 1}? }\n`, cases: (i) => (i === 0 ? 'switch x {\n' : '') + `case .a${i}: break\n`, imports: (i) => `import M${i}\n`, attrs: (i) => `@a${i} `, modifiers: () => 'public ', chain: (i) => `.a${i}()`, operators: (i) => `a${i} + `, ifs: (i) => `#if A${i}\n#else\n#endif\n`, semis: () => 'a;', optionals: () => 'a?.', generics: (i) => `a<b${i}, ` },
  bash: { commands: (i) => `cmd${i} a b\n`, cases: (i) => (i === 0 ? 'case $x in\n' : '') + `p${i}) a;;\n`, sources: (i) => `source ./f${i}.sh\n`, pipes: (i) => `a${i} | `, ands: (i) => `a${i} && `, assigns: (i) => `v${i}=1 `, redirects: (i) => `>f${i} `, words: (i) => `w${i} `, substs: () => '$(a) ', arith: () => '((1)) ', dollars: () => '$a' },
  typescript: { lets: (i) => `const a${i} = 1;\n`, imports: (i) => `import a${i} from './a${i}';\n` },
  python: { lets: (i) => `a${i} = 1\n`, imports: (i) => `import a${i}\n` },
};
SIBLINGS.zsh = SIBLINGS.bash;

// Each special shape: (n) => text. They aim at the loops of the external scanners.
const unit = (u, head = '', tail = '') => (n) => head + rep(u, n) + tail;
const SPECIAL = {
  json: { unclosedcomment: unit('a', '/*'), stars: unit('* ', '/*'), trailingcommas: unit('1,', '['), escapes: unit('\\"', '{"a":"'), badvalues: unit('a: b, ', '{') },
  toml: { mlopen: unit('a\n', 'a = """\n'), mlquotes: unit('""x', 'a = """'), mlsq: unit("''x", "a = '''"), mlslash: unit('\\\n ', 'a = """'), blankthenx: unit(' ', 'a = 1', 'x\n'), crs: unit('\r', 'a = 1'), braces: unit('{ a = 1,\n', 'a = '), dots: unit('a.', '', 'a = 1\n') },
  yaml: {
    blockscalar: unit('  text\n', 'a: |\n'), folded: unit('  text\n\n', 'a: >+\n'), blockblank: unit('\n', 'a: |\n', '  x\n'), blockindent: unit(' ', 'a: |\n', 'x\n'), blockheader: unit('1', 'a: |'), blockheadersp: unit(' ', 'a: |', 'x'), blockheadercomment: unit('x', 'a: | #'),
    multiline: unit('  word\n', 'a: word\n'), multiblank: unit('\n', 'a: word\n', '  more\n'), multidq: unit('  w\n', 'a: "'), multisq: unit('  w\n', "a: '"), anchorsline: unit('&a ', 'a: '), aliasline: unit('*a ', 'a: '), tagsline: unit('!a ', 'a: '), quotesline: unit('""', 'a: '), squotesline: unit("''", 'a: '), colonsline: unit('a: ', 'x: '), colonnosp: unit('a:', 'x: '),
    escapes: unit('\\x', 'a: "'), uni: unit('\\U0001F600', 'a: "'), uriesc: unit('%41', 'a: !<', '> 1\n'), docmarks: unit('---\n'), docend: unit('...\n'), dashlines: unit('-\n'), percent: unit('%YAML 1.2\n'), blanks: unit(' \n', 'a:\n', 'b\n'), comments: unit('#\n', 'a:\n'), badthenblank: unit('\n', 'x: -\n'), badline: unit('a: b: ', ''), helm: unit('{{- if .x }}\n  a: 1\n{{- end }}\n'), questionflow: unit('? ', '[ '), flowcommas: unit(',', '['), flowcolons: unit(':', '{'), jsonlike: unit('"a":', '{'),
    deepindent: (n) => indented(() => 'a:', n), deepindentseq: (n) => indented(() => '-', n), deepthenbad: (n) => indented(() => 'a:', n / 2) + rep('x: - ', n / 2), indentdown: (n) => indented(() => 'a:', n / 2) + rep('b: 1\n', n / 2), nestblank: (n) => rep('- ', 500) + 'a\n' + rep('\n', n), plainunderindent: (n) => indented(() => '- a', n),
  },
  css: {
    colons: unit('a:', ''), colonsbrace: unit('a:', '', '{}'), pseudo: unit('a:b ', '', '{}'), declnoends: unit('a: b ', 'x {'), opencomment: unit('a', '/*'), slashslash: unit('//'), commentpieces: unit('/**/'), stars: unit('* ', '/*'), strings: unit('"a" ', 'a{b:'), unterminated: unit('a', 'a{b:"'), escapes: unit('\\61 ', '.'), units: unit('1a', 'a{b:'), numbersdots: unit('1.', 'a{b:'), numcomments: unit('1/**/', 'a{b:'), hashes: unit('#a', 'a{b:'), important: unit('! ', 'a{b:'), urlopen: unit('a', 'a{b:url('), atwords: unit('@a '), pipes: unit('a|', '', '{}'), amps: unit('&', 'a{', '{}}'), inheader: unit('a ', '@media ', '{}'), headerparen: unit('(a) and ', '@media ', '{}'), openheader: unit('a ', '@media '), damaged: unit('a; ', 'x { y: '), semis: unit(';', 'a{'), braces: unit('}', ''), customprop: unit('{a:b} ', 'a{--x:'), longdecl: unit('a ', 'a { b: ', ' }'), longsel: unit('a ', '', ' {}'), selnoopen: unit('a > b ', 'x { '),
  },
  scss: {
    colons: unit('a:', ''), colonsbrace: unit('a:', '', '{}'), pseudo: unit('a:b ', '', '{}'), declnoends: unit('a: b ', 'x {'), opencomment: unit('a', '/*'), slashslash: unit('//'), linecomments: unit('//a\n'), commentpieces: unit('/**/'), strings: unit('"a" ', 'a{b:'), unterminated: unit('a', 'a{b:"'), openinterp: unit('#{', ''), interpseq: unit('#{1}', 'a', '{}'), interpinvalue: unit('#{1} ', 'a{b:', '}'), interpstring: unit('#{1}', 'a{b:"', '"}'), interpcolon: unit('a#{b}:', ''), hashes: unit('#', 'a{b:'), numbersdots: unit('1.', 'a{b:'), numcomments: unit('1/**/', 'a{b:'), units: unit('1a', 'a{b:'), urlopen: unit('a', 'a{b:url('), urlinterp: unit('#{1}', 'a{b:url(', ')}'), inheader: unit('a ', '@media ', '{}'), headerparen: unit('(a) and ', '@media ', '{}'), openheader: unit('a ', '@media '), include: unit('a, ', '@include m(', ');'), each: unit('$a, ', '@each ', ' in b {}'), elses: unit('@else ', '@if a {} '), vars: unit('$a ', 'a{b:', '}'), unfinishedvar: unit(' ', '$a', ':'), damaged: unit('a; ', 'x { y: '), semis: unit(';', 'a{'), braces: unit('}', ''), longdecl: unit('a ', 'a { b: ', ' }'), longsel: unit('a ', '', ' {}'), selnoopen: unit('a > b ', 'x { '), amps: unit('&-', 'a{', '{}}'), pipes: unit('a|', '', '{}'), modules: unit('a.', 'a{b:', '}'), bangs: unit('! ', 'a{b:'),
  },
  html: {
    lt: unit('< '), ltword: unit('<a '), ltslash: unit('</'), comments: unit('<!---->'), opencomment: unit('a', '<!--'), commentdashes: unit('-', '<!--'), commentbang: unit('--!', '<!--'), almostscript: unit('</scrip', '<script>'), almostscript2: unit('</scriptx', '<script>'), scriptescapes: unit('<!--<script>', '<script>'), scriptdashes: unit('-', '<script><!--'), scriptlt: unit('<', '<script>'), almoststyle: unit('</styl', '<style>'), stylelt: unit('<', '<style>'), almosttextarea: unit('</textare', '<textarea>'), textareaamp: unit('&', '<textarea>'), textarealt: unit('<', '<textarea>'), titleamp: unit('&amp;', '<title>'), almosttitle: unit('</titl ', '<title>'), iframelt: unit('<', '<iframe>'), xmp: unit('</xm', '<xmp>'), plaintext: unit('<a>', '<plaintext>'), plaintextnul: unit('\0', '<plaintext>'), pi: unit('a', '<?x '), piopen: unit('?', '<?x '), pis: unit('<?x ?>'), piname: unit('a', '<?'), cdata: unit('a', '<![CDATA['), doctypeopen: unit('a ', '<!DOCTYPE '), bang: unit('<!'), amps: unit('&a'), ampsemis: unit('&amp;'), unfinishedtag: unit('a ', '<p '), unfinishedattr: unit('a', '<p x="'), attrquotes: unit('a=" ', '<p '), slashes: unit('/', '<p'), equals: unit('=', '<p a'), unquoted: unit('a{{b}}', '<p a='), tplbraces: unit('{{ a }} ', '<p ', '>'), implicitli: unit('<li><p>', '<ul>'), implicittd: unit('<tr><td>', '<table>'), ppp: unit('<p>'), deepclosep: (n) => rep('<b>', n / 2) + rep('</p>', n / 2), deepstray: (n) => rep('<b>', n / 2) + rep('</i>', n / 2), deepcustomstray: (n) => seq((i) => `<x${i}>`, n / 2) + seq((i) => `</y${i}>`, n / 2), svgbreakout: unit('<svg><p>'), mathtext: unit('<math><mi><div>'), longcustomstray: (n) => '<' + rep('a', n / 2) + '>' + rep('</a>', n / 2), crosscustom: (n) => '<' + rep('a', n / 2) + '>' + '</' + rep('a', n / 2 - 1) + 'b>', styleattrs: unit('a:url(x);', '<p style="', '">'), srcset: unit('a.png 1x, ', '<img srcset="', '">'),
  },
  swift: {
    opens: unit('(', ''), brackets: unit('[', ''), hashes: unit('#', ''), rawopen: (n) => rep('#', n / 2) + '"' + rep('a', n / 2), rawnear: (n) => rep('#', 200) + '"' + rep('"' + '#'.repeat(199) + ' ', n), rawclosed: (n) => rep('#', n / 3) + '"' + rep('a', n / 3) + '"' + rep('#', n / 3), rawmany: unit('#"a"# ', 'let x = '), rawml: unit('a\n', '#"""\n'), rawinterpopen: unit('#"\\#(', ''), manyhashesquote: unit('#"', ''), rawregex: unit('#/', ''), extregex: unit('a', '#/'), slashes: unit('/', ''), slashsp: unit('/ ', ''), regexish: unit('a /', 'x = '), regexopen: unit('a', 'x = /'), regexgroups: unit('(', 'x = /'), regexclass: unit('[', 'x = /'), regexescape: unit('\\x{', 'x = /', '/'), regexcomment: unit('(?#', 'x = #/'), regexquant: unit('a{1,', 'x = /', '/'), opencomment: unit('/*', ''), commentlines: unit('/*\n'), closecomments: unit('*/'), dashes: unit('-', ''), dots: unit('.', ''), ops: unit('+-', 'a '), opspaced: unit('a + ', 'x = '), lts: unit('<', 'a'), generics: unit('A<', 'let x: '), genericcalls: unit('a<b', 'x = '), ltgt: unit('a < b, ', 'x = f('), gts: unit('>', 'a<b'), questions: unit('?', 'a'), bangs: unit('!', 'a'), ats: unit('@', ''), attrsparen: unit('@a(', ''), attrsline: unit('@a ', '', 'var x = 1\n'), backticks: unit('`a` ', ''), openback: unit('`', 'a'), dollars: unit('$0 ', ''), ifcond: unit('A && ', '#if ', 'A\n#endif\n'), ifparen: unit('(', '#if '), ifnot: unit('!', '#if ', 'A\n#endif\n'), ifversion: unit('#if swift(>=5.0)\n#endif\n'), inactive: unit('a\n', '#if false\n'), inactivecomments: unit('/*', '#if false\n'), inactivestrings: unit('"""\n', '#if false\n'), inactivenest: unit('#if A\n', '#if false\n'), blanks: unit('\n', ''), errthenblank: unit('\n', ')\n'), errblanksp: unit(' \n', ')\n'), blankcomments: unit('//\n', 'a\n'), indent: (n) => indented(() => 'func f() {', n), indentml: (n) => 'let a = """\n' + indented(() => '\\(b)', n), mlindent: (n) => 'let a = """\n' + rep(' ', n / 2) + 'x\n' + rep(' \n', n / 2), stringlines: unit('"a\n', ''), mlopen: unit('a\n', '"""\n'), mlquotes: unit('""a', '"""\n'), interpopen: unit('\\(', '"'), effects: unit('async throws ', 'func f() '), modifiers: unit('public ', '', 'var x = 1\n'), arrows: unit('-> A ', 'let x: () '), tuples: unit('(a: Int, ', 'let x: '), closures: unit('{ a in ', ''), labels: unit('a: ', 'f('), trailingclosure: unit('a {} b: ', 'x = '), keypath: unit('\\.a', 'x = '), casts: unit('x as? T ', 'y = '), lines: unit('a\n.b\n', ''), semicolons: unit(';', ''), commas: unit('a,', 'let '), nonsense: unit('< [ ( { ', ''), yields: unit('yield ', 'var x: Int { _read { '), locations: unit('#sourceLocation(file: "a", line: 1)\n'),
  },
  bash: {
    heredocopen: unit('a\n', 'cat <<EOF\n'), heredocdollar: unit('$a ', 'cat <<EOF\n'), heredocsubst: unit('$(a) ', 'cat <<EOF\n'), heredocsubstopen: unit('$(', 'cat <<EOF\n'), heredocquoted: unit('a\n', "cat <<'EOF'\n"), heredocdash: unit('\ta\n', 'cat <<-EOF\n'), heredocnear: unit('EO\n', 'cat <<EOF\n'), heredocsline: unit('<<a ', 'cat ', '\n'), heredocslineclosed: (n) => 'cat ' + rep('<<a ', n / 2) + '\n' + rep('a\n', n / 4), heredocsdistinct: (n) => 'cat ' + seq((i) => `<<E${i} `, n / 2) + '\n' + seq((i) => `x\nE${i}\n`, n / 2), heredocslines: unit('a <<E\nx\nE\n', ''), heredocinsubst: unit('$(cat <<E\n', ''), heredoclongdelim: (n) => 'cat <<' + rep('a', n / 2) + '\n' + rep('a', n / 2), heredocmanyblank: unit('\n', 'cat <<EOF\n'), herestring: unit('<<< a ', 'cat '), arrows: unit('<<', ''), arrowsdash: unit('<<- ', ''), substopen: unit('$(', ''), substopensp: unit('$( ', ''), paramopen: unit('${', ''), arithopen: unit('$((', ''), parens: unit('(', ''), parenssp: unit('( ', ''), dparens: unit('((', ''), dbracket: unit('[[ ', ''), bracket: unit('[ ', ''), substarith: unit('$((1) ', ''), substcase: unit('$(case a in b) ', ''), substcomment: unit('# )\n', 'a=$('), substquotes: unit('"$(', ''), substheredoc: unit('$(<<a\n', ''), substlong: unit('a ', 'x=$(', ')'), substmany: unit('$(a)', 'x=', ''), substlines: unit('a\n', 'x=$(\n', ')\n'), substbody: unit('$(a) ', 'x=$(', ')'), arithbody: unit('1+', 'echo $((', '1))'), ambiguous: unit('$((a) || (b)) ', ''), backq: unit('` ', ''), dq: unit('"a ', ''), ansiopen: unit('\\x41', "$'"), ansi: unit('\\u0041', "a=$'", "'"), regex: unit('(a|b)', '[[ x =~ ', ' ]]'), regexopen: unit('(', '[[ x =~ '), regexlong: unit('a ', '[[ x =~ (', ') ]]'), extglob: unit('@(', ''), extglobbars: unit('a|', '!(', ')'), extglobquotes: unit('"a"|', '@(', ')'), casepat: unit('a|', 'case x in ', ') ;; esac'), caseopen: unit('a) b\n', 'case x in\n'), continuation: unit('\\\n', 'a'), contword: unit('a\\\n', ''), semis: unit(';', 'a'), words: unit('a ', ''), braceexp: unit('{1..', ''), dollars: unit('$', ''), dollarsp: unit('$ ', ''), test: unit('-a x ', '[ ', ']'), comments: unit('#\n', ''), comsub: unit('$(#\n', ''), funcs: unit('f() { ', ''), thens: unit('if a; then ', ''), assignsubscript: unit('a[', ''), vars: unit('a=$b', ''), indent: (n) => indented((i) => 'if a; then', n), indentblank: (n) => rep(' ', n / 2) + 'a\n' + rep('\t', n / 2) + 'b\n',
  },
  typescript: {}, python: { indent: (n) => indented(() => 'if a:', n) },
};
SPECIAL.zsh = { ...SPECIAL.bash, zparamflags: unit('${(f)', ''), zglob: unit('*(.) ', 'ls '), zmodifiers: unit(':h', 'a=${0', '}'), znested: unit('${${', '') };


// Shapes for what the shell extractor keeps: values, the folder, functions, and the words of a command.
const lines = (head, fn, tail = '') => (n) => head + seq(fn, Math.max(1, n - head.length - tail.length)).replace(/\n[^\n]*$/, '\n') + tail;
Object.assign(SPECIAL.bash, {
  xdouble: lines('a=xxxxxxxx\n', () => 'a=$a$a\n', 'source $a/x.sh\n'),
  xdoublequiet: lines('a=xxxxxxxx\n', () => 'a=$a$a\n'),
  xappend: lines('a=x\n', () => 'a=$a/x\n', '. $a/y.sh\n'),
  xplus: lines('a=x\n', () => 'a+=$a\n', '. $a/y.sh\n'),
  xchain: lines('v0=/x\n', (i) => `v${i + 1}=$v${i}\n`, '. $v1/a.sh\n'),
  xchaingrow: lines('v0=x\n', (i) => `v${i + 1}=$v${i}/d\n`),
  xchainuse: lines('v0=x\n', (i) => `v${i + 1}=$v${i}/d\nsource $v${i + 1}/a.sh\n`),
  xcd: lines('', () => 'cd a\n', './x.sh\n'),
  xcduse: lines('', () => 'cd a\n./x.sh\n'),
  xcdvar: lines('', (i) => `cd $D/a${i}\nsource ./x.sh\n`),
  xpushd: lines('', () => 'pushd a\n./x.sh\n'),
  xpopd: lines('', (i) => (i < 1000 ? 'pushd a\n' : 'popd\n')),
  xsourcevar: lines('x=lib\n', () => 'source "$x/a.sh"\n'),
  xsourceunknown: lines('', (i) => `source "$x${i}/lib/a.sh"\n`),
  xmanyvars: (n) => 'a=' + rep('b', n / 2) + '\necho ' + rep('$a', n / 2) + '\n',
  xmanyvarssrc: (n) => 'a=' + rep('b', n / 2) + '\n. ' + rep('$a', n / 2) + '/x\n',
  xcrword: (n) => '. ./a' + rep('\r', n) + 'b\n',
  xcrcmd: (n) => './a' + rep('\r', n) + 'b\n',
  xcrcomment: (n) => '# shellcheck disable=1' + rep(' #', n) + '\r' + 'x\nsource a\n',
  xslashes: (n) => 'd=$(dirname a' + rep('/', n) + 'b)\n. "$d/x.sh"\n',
  xslashes2: (n) => 'd=$X' + rep('/', n) + 'b\n. "$(dirname "$d")/x.sh"\n',
  xendslashes: (n) => '. ./a' + rep('/', n) + '\n',
  xdotdot: (n) => '. ' + rep('../', n) + 'x.sh\n',
  xbraceopen: (n) => '. "' + rep('${', n) + '"\n',
  xassignopen: (n) => 'sudo ' + rep('a=${', n) + ' ./x\n',
  xassignsubopen: (n) => 'env a=' + rep('$(', n / 2) + rep(')', n / 2) + ' ./x\n',
  xsudo: unit('sudo ', '', './x\n'),
  xxargs: unit('xargs ', '', './x\n'),
  xxargsI: unit('xargs -I{} ', '', './x\n'),
  xtimeenv: unit('env a=1 ', '', './x\n'),
  xargs: unit('./a ', 'x ', '\n'),
  xargsvar: unit('$a ', 'a=b\nx ', '\n'),
  xandand: unit('cd a && ', '', './x\n'),
  xandor: unit('a && cd b || ', '', './x\n'),
  xorchain: unit('cd a || ', '', './x\n'),
  xsamefn: lines('', () => 'f() { g; }\n'),
  xsamefnret: lines('', () => 'f() { f; g; h; }\n'),
  xfnchain: lines('', (i) => `f${i}() { f${i + 1}; cd a; v=1; }\n`, 'f0\n./x.sh\n'),
  xfncalls: lines('f() { v=1; cd a; }\n', () => 'f\n./x.sh\n'),
  xfnnest: (n) => nest('f(){\n', 'cd a\nv=1\n./x\n', '}\n', n),
  xloopset: (n) => nest('for i in 1; do\nv=$v/a\ncd a\n', './x $v\n', 'done\n', n),
  xifset: (n) => nest('if a; then\nv=b\ncd a\n', './x $v\n', 'fi\n', n),
  xcaseset: (n) => nest('case a in b)\nv=c\ncd a\n', './x $v\n', ';; esac\n', n),
  xsubnest: (n) => nest('$(dirname ', 'a/b', ')', n),
  xsubsource: (n) => '. ' + nest('"$(dirname ', 'a/b', ')"', n) + '/x\n',
  xheredocs: lines('', () => 'cat <<E\n$(./x.sh)\nE\n'),
  xshellcheck: lines('', (i) => `# shellcheck source=lib/a${i}.sh\nsource "$f"\n`),
  xshellcheckblock: lines('', () => '# shellcheck source=a\n', 'source b\n'),
  xshellchecknest: (n) => nest('# shellcheck source=a\n{\n', '. b\n', '}\n', n),
  xeval: (n) => 'eval "' + rep('a=1; ', n) + '"\n',
  xarith: (n) => '(( ' + rep('a=1,', n) + ' ))\n',
  xlet: (n) => 'let ' + rep('a=1 ', n) + '\n',
  xlocal: (n) => 'f(){ local ' + seq((i) => `v${i} `, n) + '\n}\nf\n',
  xsetmany: lines('', (i) => `v=${i} ./x.sh\n`),
  xbats: lines('', (i) => `@test "t${i}" {\n`),
  xprefixfn: lines('f(){ :; }\n', (i) => `a${i}=1 f\n`),
});
SPECIAL.zsh = { ...SPECIAL.bash, ...Object.fromEntries(Object.entries(SPECIAL.zsh).filter(([k]) => k.startsWith('z'))), znameless: lines('', () => '() { cd a }\n', './x\n') };

// ---------- the readers that had no trial before 1.3.0 ----------
const STATEMENT = {
  javascript: (x) => `${x}\n`, java: (x) => `class A {\n  void f() {\n    ${x}\n  }\n}\n`, kotlin: (x) => `fun f() {\n  ${x}\n}\n`, csharp: (x) => `class A {\n  void F() {\n    ${x}\n  }\n}\n`,
  c: (x) => `void f() {\n  ${x}\n}\n`, cpp: (x) => `void f() {\n  ${x}\n}\n`, go: (x) => `package a\n\nfunc f() {\n\t${x}\n}\n`, rust: (x) => `fn f() {\n    ${x}\n}\n`, php: (x) => `<?php\n${x}\n`, ruby: (x) => `${x}\n`,
};
const LET = { javascript: (f) => `let a = ${f};`, java: (f) => `int a = ${f};`, kotlin: (f) => `val a = ${f}`, csharp: (f) => `var a = ${f};`, c: (f) => `int a = ${f};`, cpp: (f) => `auto a = ${f};`, go: (f) => `a := ${f}`, rust: (f) => `let a = ${f};`, php: (f) => `$a = ${f};`, ruby: (f) => `a = ${f}` };
const TYPE = { javascript: ['class A {\n', '}\n'], java: ['class A {\n', '}\n'], kotlin: ['class A {\n', '}\n'], csharp: ['class A {\n', '}\n'], c: ['struct a {\n', '};\n'], cpp: ['struct A {\n', '};\n'], go: ['type A struct {\n', '}\n'], rust: ['mod a {\n', '}\n'], php: ['if ($a) {\n', '}\n'], ruby: ['class A\n', 'end\n'] };
const IMPORT = { javascript: (i) => `import a${i} from './a${i}';\n`, java: (i) => `import a.b.C${i};\n`, kotlin: (i) => `import a.b.C${i}\n`, csharp: (i) => `using A.B${i};\n`, c: (i) => `#include "a${i}.h"\n`, cpp: (i) => `#include "a${i}.h"\n`, go: (i) => `import "a/b${i}"\n`, rust: (i) => `use a::b${i}::C;\n`, php: (i) => `use A\\B${i};\n`, ruby: (i) => `require_relative 'a${i}'\n` };
const DECLARE = { javascript: (i) => `class C${i} extends D${i} {}\n`, java: (i) => `class C${i} extends D${i} { E${i} e; }\n`, kotlin: (i) => `class C${i} : D${i}() { val e: E${i} = E${i}() }\n`, csharp: (i) => `class C${i} : D${i} { E${i} e; }\n`, c: (i) => `struct c${i} { int a; };\n`, cpp: (i) => `class C${i} : public D${i} { E${i} e; };\n`, go: (i) => `type C${i} struct { e E${i} }\n`, rust: (i) => `struct C${i} { e: E${i} }\n`, php: (i) => `class C${i} extends D${i} {}\n`, ruby: (i) => `class C${i} < D${i}\nend\n` };
const FUNC = { javascript: (i) => `function f${i}(a) { return g${i}(a); }\n`, java: (i) => `int f${i}(int a) { return G${i}.g(a); }\n`, kotlin: (i) => `fun f${i}(a: Int) = g${i}(a)\n`, csharp: (i) => `int F${i}(int a) { return G${i}.H(a); }\n`, c: (i) => `int f${i}(int a) { return g${i}(a); }\n`, cpp: (i) => `int f${i}(int a) { return n::g${i}(a); }\n`, go: (i) => `func f${i}(a int) int { return g.G${i}(a) }\n`, rust: (i) => `fn f${i}(a: i32) -> i32 { g::h${i}(a) }\n`, php: (i) => `function f${i}($a) { return G${i}::h($a); }\n`, ruby: (i) => `def f${i}(a)\n  G${i}.h(a)\nend\n` };
const C_LIKE = ['javascript', 'java', 'kotlin', 'csharp', 'c', 'cpp', 'go', 'rust', 'php'];
for (const r of Object.keys(STATEMENT)) {
  const st = STATEMENT[r]; const hash = r === 'ruby';
  VALUE[r] = (f) => st(LET[r](f));
  LONG[r] = { name: (x) => st(LET[r](x)), string: (x) => st(LET[r](`"${x}"`)), char: (x) => st(LET[r](`'${x}'`)), number: (d) => st(LET[r](d)), hexnumber: (x) => st(LET[r](`0x${x.replace(/x/g, 'f')}`)), linecomment: (x) => `${r === 'php' ? '<?php\n' : ''}${hash ? '#' : '//'} ${x}\n`, comment: (x) => (hash ? `=begin\n${x}\n=end\n` : `${r === 'php' ? '<?php\n' : ''}/* ${x} */\n`) };
  const head = r === 'php' ? '<?php ' : '';
  NEST[r] = [['paren', '(', '1', ')'], ['bracket', '[', '1', ']'], ['brace', '{', '1', '}'], ['call', 'f(', '1', ')'], ['index', 'a[', '1', ']'], ['type', TYPE[r][0], '', TYPE[r][1]], ['ternary', 'a ? ', '1', ' : 2'], ['generic', 'A<', 'B', '>'], ['unary', '!', 'a', ''], ['minus', '- ', '1', ''], ['if', r === 'ruby' ? 'if a\n' : r === 'go' || r === 'rust' ? 'if a {\n' : 'if (a) {\n', 'b\n', r === 'ruby' ? 'end\n' : '}\n'], ['binary', '(a + ', '1', ')']].map(([n, o, m, c]) => [n, o, m, c, head]);
  if (C_LIKE.includes(r)) NEST[r].push(['comment', '/*', 'x', '*/', head]);
  const from = (fn) => (i) => (i === 0 && r === 'php' ? '<?php\n' : i === 0 && r === 'go' ? 'package a\n' : '') + fn(i);
  SIBLINGS[r] = { imports: from(IMPORT[r]), types: from(DECLARE[r]), funcs: from(FUNC[r]), values: from((i) => LET[r](i) + '\n'), args: from((i) => (i === 0 ? 'f(' : '') + `a${i}, `), chain: from((i) => (i === 0 ? 'a' : '') + `.b${i}()`), operators: from((i) => `a${i} + `), ltgt: from((i) => (i === 0 ? 'x = f(' : '') + `a${i} < b, `), semis: from(() => 'a;'), dots: from((i) => `a${i}.`), colons: from((i) => `a${i}::`), comments: from((i) => `${hash ? '#' : '//'} c${i}\n`), strings: from((i) => `"s${i}" `), blockcomments: from((i) => (hash ? `=begin\nc${i}\n=end\n` : `/* c${i} */ `)) };
}
const php = (u, h = '', t = '') => unit(u, `<?php\n${h}`, t);
Object.assign(SPECIAL, {
  javascript: { template: unit('a', '`'), templatesubst: unit('${a}', '`', '`'), templateopen: unit('`${', ''), escapes: unit('\\n', '"'), regex: unit('a', 'x = /'), regexclass: unit('[', 'x = /'), blanksbefore: unit('\n', 'a', 'b'), commentafter: unit('/* a */\n', 'a\n'), commentopen: unit('* ', 'a\n/*'), commentstars: unit('/*', 'a\n'), jsxtext: unit('a ', '<a>'), jsxopen: unit('<a>', ''), jsxblank: unit(' \n', '<a>'), arrows: unit('a => ', ''), htmlcomment: unit('<!--', '') },
  java: { textblock: unit('a\n', 'String a = \"\"\"\n'), textquotes: unit('""a', 'String a = \"\"\"\n'), annotations: unit('@A ', '', 'class B {}'), annotationsopen: unit('@A(', ''), casts: unit('(A) ', 'x = '), lambdas: unit('a -> ', 'x = '), generics: unit('A<B, ', 'x: '), genericcalls: unit('a<b>', ''), modifiers: unit('public ', '', 'class A {}'), arrays: unit('[]', 'int') , commentstars: unit('* ', '/*'), escapes: unit('\\n', 'a = "'), unicode: unit('\\u0041', '') },
  kotlin: { commentopen: unit('/*', ''), commentclose: unit('*/', ''), commentstars: unit('* ', '/*'), commentslashes: unit('/ ', '/*'), commentafter: unit('/* a */\n', 'val a = 1\n'), raw: unit('a\n', 'val a = \"\"\"'), rawquotes: unit('""a', 'val a = \"\"\"'), rawdollars: unit('$ ', 'val a = \"\"\"'), rawsubst: unit('$a ', 'val a = \"\"\"'), interp: unit('${', 'val a = "'), interpstring: unit('"${', 'val a = '), annotations: unit('@A ', 'val b = 1\n', 'class B'), annotationslines: unit('@A\n', 'val b = 1\n'), annotationlong: unit('a', 'val b = 1\n@'), annotationopen: unit('a, ', 'class A {\n val b: Int\n @B('), annotationopens: unit('@B(', 'class A {\n val b: Int\n '), annotationparens: unit('(', 'class A {\n val b: Int\n @B'), modifiers: unit('public ', 'val a = 1\n', 'val b = 2'), modifierslines: unit('public\n', 'val a = 1\n'), blankafter: unit('\n', 'val a = 1', 'val b = 2'), blankspaces: unit(' ', 'val a = 1', '\nval b = 2'), elseblank: unit('\n', 'if (a) b\nelse', ''), getblank: unit('\n', 'class A {\n val a: Int\n get'), setopen: unit('a ', 'class A {\n var a: Int\n set('), setopens: unit('\nset(', 'class A {\n var a: Int'), ctorblank: unit(' ', 'class A\nconstructor', '.'), notis: unit('!i', 'val a = b '), qdots: unit('?.a', 'val a = b'), qblanks: unit('? ', 'val a = b'), lambdas: unit('{ a -> ', ''), whens: unit('when (a) { ', ''), generics: unit('A<', 'val x: '), genericcalls: unit('a<b', 'x = '), dots: unit('.', 'a'), labels: unit('a@ ', ''), semis: unit(';', 'val a = 1') },
  csharp: { raw: unit('a\n', 'var a = \"\"\"\n'), rawquotes: unit('""a', 'var a = \"\"\"\n'), rawlongopen: unit('"', 'var a = '), interp: unit('{a}', 'var a = $"', '"'), interpopen: unit('$"{', 'var a = '), interpraw: unit('{a}', 'var a = $\"\"\"'), interpverbatim: unit('""', 'var a = $@"'), interpbraces: unit('{', 'var a = $"'), dollars: unit('$', 'var a = '), verbatim: unit('""', 'var a = @"'), lambdaparen: unit('(ref a, ', 'x = '), lambdalist: unit('ref a, ', 'x = (', ') => 1;'), lambdalistopen: unit('ref a, ', 'x = ('), lambdacomment: unit('/* a */', 'x = ('), lambdacommentopen: unit('* ', 'x = (/*'), lambdaparens: unit('(', 'x = '), lambdamany: unit('(in a) => ', 'x = '), blanks: unit('\n', 'x = '), attributes: unit('[A] ', '', 'class B {}'), attributesopen: unit('[A(', ''), preproc: unit('#if A\n', ''), preprocs: unit('#if A\n#endif\n', ''), regions: unit('#region a\n', ''), generics: unit('A<B, ', 'x = '), genericcalls: unit('f(a < b, ', 'x = '), patterns: unit('a is b and ', 'x = '), linq: unit('from a in b ', 'x = '), questions: unit('?', 'a'), casts: unit('(A) ', 'x = '), tuples: unit('(a, ', 'x = ') },
  c: { preproc: unit('#if A\n', ''), preprocs: unit('#if A\n#endif\n', ''), elifs: unit('#elif A\n', '#if A\n'), defineline: unit('a \\\n', '#define A '), definelong: unit('a ', '#define A '), definenest: unit('(', '#define A '), pointers: unit('*', 'int '), pointerparens: unit('(*', 'int '), casts: unit('(a)', 'x = '), sizeofs: unit('sizeof ', 'x = '), arrays: unit('[1]', 'int a'), macros: unit('A(b) ', ''), strings: unit('"a" ', 'x = '), escapes: unit('\\n', 'x = "'), inits: unit('{', 'int a = '), declarators: unit('a, ', 'int '), commentstars: unit('* ', '/*'), continuation: unit('\\\n', 'a'), includeopen: unit('a/', '#include "'), includeangle: unit('a/', '#include <'), attributes: unit('__attribute__((a)) ', '', 'int b;') },
  go: { raw: unit('a\n', 'package a\nvar b = `'), escapes: unit('\\n', 'package a\nvar b = "'), generics: unit('A[', 'package a\nvar b '), pointers: unit('*', 'package a\nvar b '), chans: unit('chan ', 'package a\nvar b '), slices: unit('[]', 'package a\nvar b '), funcs: unit('func(', 'package a\nvar b '), blanks: unit('\n', 'package a\nvar b = 1'), literals: unit('A{', 'package a\nvar b = '), selects: unit('select { case ', ''), commentstars: unit('* ', '/*'), importlist: unit('"a"\n', 'package a\nimport (\n', ')'), tags: unit('a int `b`\n', 'package a\ntype B struct {\n') },
  rust: { commentopen: unit('/*', ''), commentclose: unit('/*a*/', '/*', '*/'), commentstars: unit('* ', '/*'), docopen: unit('*', '/**'), linedocs: unit('/// a\n', ''), innerdocs: unit('//! a\n', ''), raw: unit('a', 'let a = r"'), rawhashes: unit('#', 'let a = r'), rawhashopen: (n) => 'let a = r' + rep('#', 200) + '"' + rep('"#', n), rawmany: unit('r"a" ', 'let a = '), string: unit('a', 'let a = "'), escapes: unit('\\n', 'let a = "'), floats: unit('1.', 'let a = '), floatlong: unit('1', 'let a = 1.'), exponents: unit('1e', 'let a = '), macros: unit('a!(', ''), macrotokens: unit('a + ', 'a!(', ')'), macrorules: unit('($a:expr) => { };', 'macro_rules! a { ', ' }'), attributes: unit('#[a] ', '', 'fn b() {}'), attributesopen: unit('#[a(', ''), generics: unit('A<', 'let x: '), turbofish: unit('a::<', ''), refs: unit('&', 'let x = '), lifetimes: unit("'a ", ''), closures: unit('|a| ', 'x = '), questions: unit('?', 'a'), uselist: unit('a::{', 'use '), usecommas: unit('a, ', 'use b::{', '};'), blanks: unit('\n', 'let a = ', '1;') },
  php: { html: unit('<p>a</p>\n'), tags: unit('<?php a ?>'), tagsopen: unit('<?php '), echotags: unit('<?= a ?>'), closetags: unit('?>', '<?php '), heredoc: php('a\n', '$a = <<<EOF\n'), heredocvars: php('$a ', '$a = <<<EOF\n'), heredocbraces: php('{$a}', '$a = <<<EOF\n'), heredocnear: php('EO\n', '$a = <<<EOF\n'), heredocblank: php('\n', '$a = <<<EOF\n'), heredocspaces: php(' ', '$a = <<<EOF\n'), heredocs: php('<<<A\n', '$a = '), heredoclong: (n) => '<?php $a = <<<' + rep('a', n / 2) + '\n' + rep('a', n / 2), nowdoc: php('a\n', "$a = <<<'EOF'\n"), nowdocblank: php('\n', "$a = <<<'EOF'\n"), dq: php('a', '$a = "'), dqvars: php('$a ', '$a = "'), dqarrows: php('$a->', '$a = "'), dqindex: php('$a[', '$a = "'), dqbraces: php('{$a', '$a = "'), dqescapes: php('\\', '$a = "'), dqhex: php('\\x', '$a = "'), exec: php('a', '$a = `'), dollars: php('$', ''), linecomments: php('//a\n', '$a'), commentblank: php('//\n', '$a = 1'), slashes: php('/', ''), attributes: php('#[A] ', '', 'function b() {}'), concat: php("'a' . ", '$a = '), casts: php('(int) ', '$a = '), arrays: php("'a' => [", '$a = ['), names: php('A\\', 'use '), fns: php('fn($a) => ', '$a = ') },
  ruby: { heredoc: unit('a\n', 'a = <<EOF\n'), heredocvars: unit('#{a} ', 'a = <<EOF\n'), heredocnear: unit('EO\n', 'a = <<EOF\n'), heredochash: unit('#', 'a = <<EOF\n'), heredocblank: unit('\n', 'a = <<EOF\n'), heredocspaces: unit(' ', 'a = <<~EOF\n'), heredocsline: unit('<<A ', 'a '), heredocslineclosed: (n) => 'a ' + rep('<<A, ', n / 2) + '\n' + rep('A\n', n / 4), heredoclong: (n) => 'a = <<' + rep('a', n / 2) + '\n' + rep('a', n / 2), heredocquoted: unit('a', "a = <<'"), interp: unit('#{', 'a = "'), interpstring: unit('"#{', 'a = '), shortinterp: unit('#@a ', 'a = "'), hashes: unit('#', 'a = "'), words: unit('a ', 'a = %w('), wordsopen: unit('%w(', ''), percent: unit('%', 'a = '), percentnest: unit('(', 'a = %q('), percentblank: unit('% ', ''), regex: unit('a', 'a = /'), regexclass: unit('[', 'a = /'), slashes: unit('/ ', 'a '), symbols: unit(':a ', ''), symbolops: unit(':', 'a '), symbolstring: unit(':"', ''), hashkeys: unit('a: ', 'f '), nameslong: unit('a', 'f ', ':'), blanks: unit('\n', 'a', '.b'), dotlines: unit('\n.a', 'a'), commentslines: unit('# a\n', 'a\n', '.b'), continuation: unit('\\\n', 'a '), backslashes: unit('\\', 'a '), stars: unit('*', 'f '), ampersands: unit('&', 'f '), minus: unit('-', 'f '), lambdas: unit('->(a) { ', ''), blocks: unit('a do |b|\n', ''), blockbraces: unit('a { |b| ', ''), defs: unit('def a\n', ''), rescues: unit('rescue A\n', 'begin\n'), questions: unit('a ? ', ''), charlits: unit('?a ', ''), data: unit('a\n', '__END__\n'), begincomment: unit('a\n', '=begin\n'), scopes: unit('A::', ''), brackets: unit('a [', '') },
});
SPECIAL.cpp = { ...SPECIAL.c, raw: unit('a', 'auto a = R"('), rawdelimiter: unit('a', 'auto a = R"abc('), rawnear: unit(')ab', 'auto a = R"abc('), rawcloses: unit(')', 'auto a = R"abc('), rawopen: unit('R"', 'auto a = '), rawlongdelimiter: unit('a', 'auto a = R"'), templates: unit('template <class A> ', '', 'class B {};'), templatesopen: unit('template <', ''), generics: unit('A<', ''), genericcalls: unit('a<b, ', 'x = f('), shifts: unit('a >> ', 'x = '), scopes: unit('A::', ''), lambdas: unit('[](){ ', 'x = '), operators: unit('operator', 'A '), attributes2: unit('[[a]] ', '', 'int b;'), namespaces: unit('namespace a { ', ''), modifiers: unit('const ', '', 'int a;'), parenscalls: unit('A(*', '') };

function inputs(reader) {
  const list = new Map();
  const value = VALUE[reader];
  // whole: the shape at n; cut: the shape built at 2n and broken off at n.
  const add = (name, make, { cut = true } = {}) => { list.set(`${name}/whole`, make); if (cut) list.set(`${name}/cut`, (n) => make(2 * n).slice(0, n)); };
  for (const [name, c] of FILLERS) {
    add(`line ${name}`, (n) => rep(c, n));
    add(`value ${name}`, (n) => value(rep(c, n)));
  }
  for (const [name, wrap] of Object.entries(LONG[reader])) add(`long ${name}`, (n) => wrap(name === 'number' ? rep('1234567890', n) : rep('x', n)));
  for (const [name, open, mid, close, head = ''] of NEST[reader]) {
    add(`nest ${name}`, (n) => head + nest(open, mid, close, n));
    add(`open ${name}`, (n) => head + rep(open, n), { cut: false });
  }
  if (['yaml', 'swift', 'bash', 'zsh', 'python'].includes(reader)) add('deep indentation', (n) => indented(() => ({ yaml: 'a:', swift: 'if a {', bash: 'if a; then', zsh: 'if a; then', python: 'if a:' })[reader], n));
  for (const [name, fn] of Object.entries(SIBLINGS[reader])) add(`many ${name}`, (n) => seq(fn, n));
  for (const [name, fn] of Object.entries(SPECIAL[reader])) add(`special ${name}`, fn);
  return list;
}

// ---------- child ----------
async function child(reader, grammarDir, mode, name, n) {
  const content = inputs(reader).get(name)(n);
  const req = createRequire(path.join(ROOT, 'package.json'));
  const TreeSitter = await import(pathToFileURL(req.resolve('web-tree-sitter')).href);
  const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
  const { createParserHost } = await load('dist/ast/index.mjs');
  const host = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'trial', grammarDirs: [grammarDir] });
  const say = (o) => writeSync(1, JSON.stringify(o) + '\n');
  const file = `x${EXT[reader]}`;
  await host.getParser(EXT[reader]);
  if (mode === 'limit') {
    const t0 = performance.now();
    let stopped = false;
    try {
      const tree = await host.parseFile(file, content, undefined, { progressCallback: () => performance.now() - t0 > 500 });
      tree.delete();
    } catch (e) {
      if (e.code !== 'EPARSESTOPPED') throw e;
      stopped = true;
    }
    say({ limitMs: Math.round(performance.now() - t0), stopped });
    return;
  }
  const measured = async (text, language, parsePath) => {
    say({ beat: Date.now(), gap: 0 });
    const t0 = performance.now();
    let last = t0;
    let gap = 0;
    let beat = t0;
    const tree = await host.parseFile(parsePath, text, language, {
      progressCallback: () => {
        const now = performance.now();
        if (now - last > gap) gap = now - last;
        last = now;
        if (now - beat > 100) { beat = now; say({ beat: Date.now(), gap: Math.round(gap) }); }
        return false;
      },
    });
    const end = performance.now();
    return { tree, parseMs: end - t0, gapMs: Math.max(gap, end - last) };
  };
  const main = await measured(content, undefined, file);
  say({ parseMs: Math.round(main.parseMs), gapMs: Math.round(main.gapMs), error: main.tree.rootNode.hasError });
  const rel = await load('dist/relations/index.mjs');
  const extractor = rel.extractorForLanguage(reader);
  if (!extractor) return;
  const run = (tree, text, language) => {
    const parsed = { path: file, content: text, tree, language, newParser: host.newParser };
    extractor.declarations?.(parsed);
    const uses = rel.extractorForLanguage(language).uses(parsed);
    say({ uses: uses.length, outChars: uses.reduce((n, u) => n + u.candidates.reduce((m, c) => m + String(c.specifier ?? c.symbolKey ?? '').length, 0), 0) });
  };
  const t0 = performance.now();
  run(main.tree, content, reader);
  say({ extractMs: Math.round(performance.now() - t0) });
  if (reader === 'html') {
    const t1 = performance.now();
    const views = rel.embeddedViews(file, content);
    let size = 0;
    for (const v of views) {
      size += v.content.length;
      if (size > 20e6) break;
      await host.withParsedFile(v.parsePath, v.content, (tree) => rel.extractorForLanguage(v.language).uses({ path: file, content: v.content, tree, language: v.language, newParser: host.newParser }), v.language);
    }
    say({ viewsMs: Math.round(performance.now() - t1), views: views.length });
  }
}


// ---------- the path of a use through the resolver, with 50,000 files ----------
async function resolveTrial(what, grammarDir, scale) {
  const req = createRequire(path.join(ROOT, 'package.json'));
  const TreeSitter = await import(pathToFileURL(req.resolve('web-tree-sitter')).href);
  const load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
  const { createParserHost } = await load('dist/ast/index.mjs');
  const rel = await load('dist/relations/index.mjs');
  const host = createParserHost({ runtime: TreeSitter, runtimeIdentity: 'trial', grammarDirs: [grammarDir] });
  const sources = new Map();
  const filler = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  let listed = [];
  let language = what.startsWith('shell') ? 'bash' : 'swift';
  const k = scale;
  if (what === 'shell-same') {
    listed = filler(50000, (i) => `d${i}/lib/x.sh`);
    sources.set('a/main.sh', lines('', (i) => `source "$U/lib/x.sh"\n./x.sh\n. x.sh\nsource $U${i}/d${i}/lib/x.sh\n`)(k * 40));
  } else if (what === 'shell-distinct') {
    listed = filler(50000, (i) => `d${i % 100}/lib/f${i}.sh`);
    sources.set('a/main.sh', lines('', (i) => `source "$U/lib/f${i}.sh"\n./f${i}.sh\n. "$U/lib/none${i}.sh"\n`)(k * 40));
  } else {
    listed = filler(50000, (i) => `Sources/Filler/d${i % 100}/F${i}.swift`);
    sources.set('Package.swift', 'let package = Package(name: "p", targets: [.target(name: "M"), .target(name: "Filler")])\n');
    const put = (name, fn) => sources.set(`Sources/M/${name}.swift`, filler(k, fn).join(''));
    if (what === 'swift-alias') { put('A', (i) => (i === 0 ? 'struct A0 { struct In {} }\n' : `typealias A${i} = A${i - 1}\n`)); sources.set('Sources/M/U.swift', filler(k, (i) => `let u${i}: A${i}.In\n`).join('')); }
    if (what === 'swift-aliasreverse') { put('A', (i) => (i === k - 1 ? `struct A${i} { struct In {} }\n` : `typealias A${i} = A${i + 1}\n`)); sources.set('Sources/M/U.swift', filler(k, (i) => `let u${i}: A${i}.In\n`).join('')); }
    if (what === 'swift-classes') { put('A', (i) => (i === 0 ? 'class C0 { struct In {} }\n' : `class C${i}: C${i - 1} {}\n`)); sources.set('Sources/M/U.swift', filler(k, (i) => `let u${i}: C${i}.In\nlet n${i}: C${i}.Nothing\n`).join('')); }
    if (what === 'swift-protocols') { put('A', (i) => (i === 0 ? 'protocol P0 { typealias In = Int }\n' : `protocol P${i}: P${i - 1} {}\n`)); sources.set('Sources/M/U.swift', filler(k, (i) => `let u${i}: P${i}.In\n`).join('')); }
    if (what === 'swift-extensions') { put('A', (i) => `struct T${i} {}\nextension T${i} { struct N {} }\nextension T${i}.N { func f() {} }\n`); sources.set('Sources/M/U.swift', filler(k, (i) => `let u${i}: T${i}.N\n`).join('')); }
    if (what === 'swift-extchain') { sources.set('Sources/M/A.swift', 'struct T {}\n' + filler(k, (i) => { const j = k - 1 - i; return `extension T${filler(Math.min(j, 30), (x) => `.N${x}`).join('')}${j > 30 ? '' : ''} { struct N${Math.min(j, 30)} {} }\n`; }).join('')); sources.set('Sources/M/U.swift', filler(k, () => 'let u: T.N0.N1\n').join('')); }
    if (what === 'swift-extalias') { put('A', (i) => (i === 0 ? 'struct T0 {}\n' : `extension T${i - 1} { typealias Next${i} = T${i - 1}\n }\ntypealias T${i} = T${i - 1}.Next${i}\n`)); sources.set('Sources/M/U.swift', filler(k, (i) => `let u${i}: T${i}\nextension T${i} { func g${i}() {} }\n`).join('')); }
    if (what === 'swift-sameext') { put('A', (i) => `extension T { struct N${i} {} }\n`); sources.set('Sources/M/T.swift', 'struct T {}\n'); sources.set('Sources/M/U.swift', filler(k, (i) => `let u${i}: T.N${i}\nlet n${i}: T.Nothing${i}\n`).join('')); }
    if (what === 'swift-files') { filler(k, (i) => sources.set(`Sources/M/G${i}.swift`, `struct S${i} {}\nextension S0 { struct E${i} {} }\n`)); sources.set('Sources/M/U.swift', filler(k, (i) => `let u${i}: S0.E${i}\n`).join('')); }
  }
  const all = [...new Set([...listed, ...sources.keys()])];
  const read = (p) => sources.get(p) ?? '';
  const view = rel.listedFileView(all, read);
  const say = (o) => writeSync(1, JSON.stringify(o) + '\n');
  const table = new rel.SymbolTable();
  const uses = [];
  let t0 = performance.now();
  for (const [file, content] of sources) {
    if (file === 'Package.swift') continue;
    await host.withParsedFile(file, content, (tree) => {
      const ex = rel.extractorForLanguage(language);
      const parsed = { path: file, content, tree, language, newParser: host.newParser };
      for (const d of ex.declarations(parsed)) table.declare(language, d.symbolKey, file);
      for (const u of ex.uses(parsed)) uses.push([file, u]);
    });
  }
  say({ extractAllMs: Math.round(performance.now() - t0), uses: uses.length });
  const ownerOf = (f) => path.posix.dirname(f);
  const resolvePathToFile = rel.makeResolvePathToFile('/nowhere', ownerOf, undefined, { files: view });
  const resolver = rel.makeResolver({ ownerIndex: { ownerOf }, symbolTable: table, resolvePathToFile });
  t0 = performance.now();
  let longest = 0; let done = 0; let resolved = 0; let beat = t0; let first;
  for (const [file, dep] of uses) {
    const t = performance.now();
    for (const cand of dep.candidates) {
      const outcome = resolver.classify(cand, file, language);
      if (outcome.kind === 'resolved') { resolved++; break; }
      if (outcome.kind === 'ambiguous') break;
    }
    const now = performance.now();
    first ??= Math.round(now - t);
    longest = Math.max(longest, now - t);
    done++;
    if (now - beat > 200) { beat = now; say({ done, resolveMs: Math.round(now - t0), longestMs: Math.round(longest), firstMs: first, resolved }); }
  }
  say({ done, resolveMs: Math.round(performance.now() - t0), longestMs: Math.round(longest), firstMs: first, resolved, complete: true, rssMiB: Math.round(process.memoryUsage().rss / 2 ** 20) });
}

function driveResolve(dir) {
  const kinds = { 'shell-same': [50, 100], 'shell-distinct': [500, 1000], 'swift-alias': [2000, 4000], 'swift-aliasreverse': [2000, 4000], 'swift-classes': [2000, 4000], 'swift-protocols': [2000, 4000], 'swift-extensions': [2000, 4000], 'swift-extchain': [2000, 4000], 'swift-extalias': [1000, 2000], 'swift-sameext': [4000, 8000], 'swift-files': [2000, 4000] };
  for (const [what, scales] of Object.entries(kinds)) for (const k of scales) {
    const r = spawnSync('timeout', ['-s', 'KILL', '120', 'node', '--max-old-space-size=1536', SELF, '--resolve-child', what, dir, String(k)], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 24 });
    const out = {};
    for (const line of (r.stdout ?? '').split('\n')) if (line.startsWith('{')) Object.assign(out, JSON.parse(line));
    const err = r.status === 0 ? '' : ` [${r.status ?? r.signal}: ${(r.stderr ?? '').split('\n').find((l) => /Error|memory/i.test(l))?.slice(0, 120) ?? ''}]`;
    console.log(`(sample) ${what} @${k} | ${JSON.stringify(out)}${err}`);
  }
}

// ---------- driver ----------
let seconds = 60;
const run = (args) => new Promise((resolve) => {
  const p = spawn('timeout', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  const r = { stdout: '', stderr: '' };
  p.stdout.on('data', (d) => { r.stdout += d; });
  p.stderr.on('data', (d) => { r.stderr += d; });
  p.on('close', (status, signal) => resolve({ ...r, status, signal }));
});
async function runOne(reader, grammarDir, mode, name, n) {
  const t0 = performance.now();
  const r = await run(['-s', 'KILL', String(seconds), 'node', '--max-old-space-size=512', SELF, '--child', reader, grammarDir, mode, name, String(n)]);
  const endedAt = Date.now();
  const wallMs = Math.round(performance.now() - t0);
  const out = { wallMs };
  let beatAt;
  for (const line of (r.stdout ?? '').split('\n')) {
    if (!line.startsWith('{')) continue;
    const o = JSON.parse(line);
    if (o.beat !== undefined) { beatAt = o.beat; out.beatGap = o.gap; } else Object.assign(out, o);
  }
  if (r.status !== 0) {
    out.failed = r.status === 137 || r.status === 124 || r.signal === 'SIGKILL' ? `timeout ${seconds} s` : `exit ${r.status ?? r.signal}: ${(r.stderr ?? '').split('\n').find((l) => /Error|abort|memory/i.test(l))?.slice(0, 140) ?? ''}`;
    if (mode === 'full' && out.parseMs === undefined) out.silentTailMs = Math.round(endedAt - (beatAt ?? endedAt - wallMs));
  }
  return out;
}

async function drive(argv) {
  const [reader, ...rest] = argv;
  if (reader !== 'resolve' && !Object.hasOwn(EXT, reader ?? '')) {
    console.error(`usage: node scripts/stall-trial.mjs <reader|resolve> [--only <regex>] [--sizes 32768,65536] [--jobs 1] [--timeout 60] [--all]\nreaders: ${Object.keys(EXT).join(' ')}`);
    process.exitCode = 2;
    return;
  }
  const opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d);
  const only = new RegExp(opt('--only', ''));
  const sizes = opt('--sizes', '32768,65536').split(',').map(Number);
  const dir = path.join(ROOT, '.grammars');
  console.log(`reader ${reader}, commit ${execFileSync('git', ['log', '-1', '--format=%h'], { cwd: ROOT, encoding: 'utf8' }).trim()}, node ${process.version}, ${os.cpus().length} cores ${os.cpus()[0].model}`);
  if (reader === 'resolve') { driveResolve(dir); return; }
  const names = [...inputs(reader).keys()].filter((k) => only.test(k));
  const rows = [];
  seconds = Number(opt('--timeout', '60'));
  let next = 0;
  await Promise.all(Array.from({ length: Number(opt('--jobs', '1')) }, async () => {
    while (next < names.length) {
      const at = next++;
      const name = names[at];
      const row = { name, by: {} };
      for (const n of sizes) {
        const full = await runOne(reader, dir, 'full', name, n);
        const slow = full.failed || (full.parseMs ?? 0) > 450;
        const limit = slow ? await runOne(reader, dir, 'limit', name, n) : undefined;
        row.by[n] = { ...full, limit };
        if (full.failed?.startsWith('timeout')) break;
      }
      rows[at] = row;
    }
  }));
  const [a, b] = sizes;
  const gapOf = (r) => Math.max(r?.gapMs ?? 0, r?.beatGap ?? 0, r?.silentTailMs ?? 0);
  const grows = (x, y) => x !== undefined && y !== undefined && y > 200 && y > 4.5 * Math.max(x, 10);
  const cell = (r) => (r === undefined ? '-' : `parse ${r.parseMs ?? '?'} gap ${gapOf(r)}${r.extractMs !== undefined ? ` extract ${r.extractMs}` : ''}${r.viewsMs !== undefined ? ` views ${r.viewsMs}(${r.views})` : ''}${r.limit ? ` limit ${r.limit.limitMs ?? r.limit.failed}${r.limit.stopped === false ? ' (not stopped)' : ''}` : ''}${r.failed ? ` [${r.failed}]` : ''}`);
  const flagged = [];
  let worst = { parse: [0, ''], gap: [0, ''], extract: [0, ''] };
  const top = (key, v, label) => { if (v > worst[key][0]) worst[key] = [v, label]; };
  for (const row of rows) {
    const x = row.by[a];
    const y = row.by[b];
    const why = [];
    for (const [n, r] of Object.entries(row.by)) {
      top('parse', r.parseMs ?? (r.failed ? r.wallMs : 0), `${row.name} @${n}`);
      top('gap', gapOf(r), `${row.name} @${n}`);
      top('extract', (r.extractMs ?? 0) + (r.viewsMs ?? 0), `${row.name} @${n}`);
      if (gapOf(r) > 1000) why.push('SILENT');
      if (r.failed) why.push('FAILED');
      if (r.limit && (r.limit.limitMs > 1500 || r.limit.failed)) why.push('LIMIT-LATE');
      if (r.parseMs > 1000) why.push('slow');
      if (r.extractMs > 1000 || r.viewsMs > 1000) why.push('slow-extract');
    }
    if (y) {
      if (grows(x.parseMs, y.parseMs)) why.push('GROWS-parse');
      if (grows(x.extractMs, y.extractMs)) why.push('GROWS-extract');
      if (grows(x.viewsMs, y.viewsMs)) why.push('GROWS-views');
      if (grows(gapOf(x), gapOf(y))) why.push('GROWS-gap');
    }
    if (why.length) flagged.push(`${row.name} | ${[...new Set(why)].join(' ')} | ${sizes.map((n) => `@${n}: ${cell(row.by[n])}`).join(' | ')}`);
  }
  console.log(`inputs ${rows.length} (x ${sizes.length} sizes)`);
  console.log(`slowest parse ${worst.parse[0]} ms: ${worst.parse[1]}`);
  console.log(`longest silence ${worst.gap[0]} ms: ${worst.gap[1]}`);
  console.log(`slowest extraction ${worst.extract[0]} ms: ${worst.extract[1]}`);
  console.log(`flagged ${flagged.length}`);
  for (const line of flagged) console.log(line);
  if (flagged.length === 0 || rest.includes('--all')) for (const row of rows.slice(0, rest.includes('--all') ? rows.length : 3)) console.log(`(sample) ${row.name} | ${sizes.map((n) => `@${n}: ${cell(row.by[n])}`).join(' | ')}`);
}

if (process.argv[2] === '--resolve-child') await resolveTrial(process.argv[3], process.argv[4], Number(process.argv[5]));
else if (process.argv[2] === '--child') await child(process.argv[3], process.argv[4], process.argv[5], process.argv[6], Number(process.argv[7]));
else await drive(process.argv.slice(2));
