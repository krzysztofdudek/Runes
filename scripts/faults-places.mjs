// Finds the places of a source file where a fault can be planted and writes all of its faults into one text: every place asks __fault(<number>) at run time whether its own fault is the one switched on. One text, loaded once, so gives every faulty version of the file, and with none switched on it does what the source does.
//
// The faults: a condition always true or always false; a term of `&&`, `||` or `??` dropped; a comparison turned round (`<` for `<=`, and `===` for `!==` where the comparison is a value and no condition); an early `return`, `throw`, `break` or `continue` taken out; a `case` that never matches.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const git = (root, ...args) => {
  const r = spawnSync('git', ['-c', 'core.quotePath=false', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${(r.stderr || r.error?.message || '').trim()}`);
  return r.stdout;
};

/** The lines of `src/` the working tree adds or changes against `base`, by file. A file git does not track yet is changed in every line. */
export function changedLines(root, base, wanted = []) {
  const lines = new Map();
  let file;
  for (const line of git(root, 'diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-renames', base, '--', 'src').split('\n')) {
    if (line.startsWith('+++ ')) file = line.startsWith('+++ b/') ? line.slice(6).replace(/\t$/, '') : undefined;
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk === null || file === undefined) continue;
    if (!lines.has(file)) lines.set(file, new Set());
    for (let i = 0; i < Number(hunk[2] ?? 1); i++) lines.get(file).add(Number(hunk[1]) + i);
  }
  for (const f of git(root, 'ls-files', '--others', '--exclude-standard', '--', 'src').split('\n').filter(Boolean)) {
    lines.set(f, new Set(readFileSync(path.join(root, f), 'utf8').split('\n').map((_, i) => i + 1)));
  }
  const named = (f) => wanted.length === 0 || wanted.some((w) => f === w || f.startsWith(`${w.replace(/\/$/, '')}/`) || path.basename(f) === w);
  return new Map([...lines].filter(([f, set]) => f.endsWith('.mts') && set.size > 0 && named(f)).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The text of `source` as JavaScript with every fault of the lines `lines` in it, and what each fault is. Their numbers start at `first`. */
export function plantFaults(ts, file, source, lines, first = 0) {
  const K = ts.SyntaxKind;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const faults = [];
  const lineOf = (at) => sf.getLineAndCharacterOfPosition(at).line + 1;
  const start = (n) => n.getStart(sf);
  const touched = (n) => {
    for (let l = lineOf(start(n)), end = lineOf(n.end); l <= end; l++) if (lines.has(l)) return true;
    return false;
  };
  const text = (n) => n.getText(sf).replace(/\s+/g, ' ');
  const add = (n, change) => {
    faults.push({ id: first + faults.length, file, line: lineOf(start(n)), column: sf.getLineAndCharacterOfPosition(start(n)).character + 1, change, was: text(n) });
    return `__fault(${first + faults.length - 1})`;
  };

  const bare = (n) => { while (ts.isParenthesizedExpression(n)) n = n.expression; return n; };
  const up = (n) => { while (ts.isParenthesizedExpression(n.parent)) n = n.parent; return n; };
  const operator = (n) => (ts.isBinaryExpression(n) ? n.operatorToken.kind : undefined);
  const isLogic = (n) => [K.AmpersandAmpersandToken, K.BarBarToken].includes(operator(n));
  const isLoop = (n) => ts.isWhileStatement(n) || ts.isDoStatement(n) || ts.isForStatement(n);
  const isLiteral = (n) => [K.TrueKeyword, K.FalseKeyword].includes(n.kind);
  /** The statement or expression that decides by the value of `n` alone, when `n` is a whole condition. */
  const decider = (n) => {
    const top = up(n);
    const p = top.parent;
    return ((ts.isIfStatement(p) || ts.isWhileStatement(p) || ts.isDoStatement(p)) && p.expression === top) || ((ts.isConditionalExpression(p) || ts.isForStatement(p)) && p.condition === top) ? p : undefined;
  };
  /** Whether only the truth of `n` matters: a condition, or a term or the negation inside one. */
  const inCondition = (n) => {
    for (let at = up(n); ; at = up(at.parent)) {
      if (decider(at)) return true;
      if (!(isLogic(at.parent) || (ts.isPrefixUnaryExpression(at.parent) && at.parent.operator === K.ExclamationToken))) return false;
    }
  };
  const TURNED = new Map([[K.LessThanToken, '<='], [K.LessThanEqualsToken, '<'], [K.GreaterThanToken, '>='], [K.GreaterThanEqualsToken, '>']]);
  const EQUAL = [K.EqualsEqualsEqualsToken, K.ExclamationEqualsEqualsToken, K.EqualsEqualsToken, K.ExclamationEqualsToken];
  const leaves = (n) => ts.isReturnStatement(n) || ts.isThrowStatement(n) || ts.isBreakStatement(n) || ts.isContinueStatement(n);

  /** The text of `n` with the texts of its children written anew. */
  const inside = (n) => {
    const children = [];
    ts.forEachChild(n, (c) => { children.push(c); });
    let out = '';
    let at = start(n);
    for (const c of children.filter((c) => c.end > c.pos).sort((a, b) => start(a) - start(b))) {
      if (start(c) < at) continue;
      out += source.slice(at, start(c)) + write(c);
      at = c.end;
    }
    return out + source.slice(at, n.end);
  };

  /** One term of a chain of `&&`, `||` or `??`, dropped: what is left is the chain without it. */
  const term = (n, chain, isRight) => {
    const inner = write(n);
    // The chain on the left of the same operator has its own terms.
    if (!touched(n) || (!isRight && operator(bare(n)) === operator(chain))) return inner;
    const kind = operator(chain);
    const what = `without ${isRight ? text(chain.operatorToken) + ' ' : ''}${text(n)}${isRight ? '' : ` ${text(chain.operatorToken)}`}`;
    if (kind === K.QuestionQuestionToken) return isRight ? { kept: true, flag: add(n, what), inner } : inner;
    if (isRight && !inCondition(chain)) return { kept: true, flag: add(n, what), inner };
    return kind === K.AmpersandAmpersandToken ? `(${add(n, what)} || (${inner}))` : `(!${add(n, what)} && (${inner}))`;
  };

  const chain = (n) => {
    const left = term(n.left, n, false);
    const right = term(n.right, n, true);
    const token = n.operatorToken.getText(sf);
    if (typeof right === 'string') return `${left} ${token} ${right}`;
    // As a value the chain without its last term is the value of the rest, kept in a place of its own.
    const held = `__held[${right.flag.slice(8, -1)}]`;
    return `(${held} = ${/^\s*\(/.test(left) ? left : `(${left})`}) ${token} (${right.flag} ? ${held} : (${right.inner}))`;
  };

  const expression = (n) => {
    const kind = operator(n);
    let out;
    if (isLogic(n) || kind === K.QuestionQuestionToken) out = `(${chain(n)})`;
    else if (TURNED.has(kind) && touched(n)) {
      const [left, right] = [write(n.left), write(n.right)];
      out = `(${add(n, `${TURNED.get(kind)} for ${n.operatorToken.getText(sf)}`)} ? ${left} ${TURNED.get(kind)} ${right} : ${left} ${n.operatorToken.getText(sf)} ${right})`;
    } else if (EQUAL.includes(kind) && touched(n) && !inCondition(n)) {
      const token = n.operatorToken.getText(sf);
      out = `((${inside(n)}) !== ${add(n, `${token.startsWith('!') ? token.replace('!', '=') : token.replace('=', '!')} for ${token}`)})`;
    } else out = inside(n);
    const by = decider(n);
    if (by !== undefined && !ts.isParenthesizedExpression(n) && !isLiteral(n) && touched(n)) {
      // A loop whose condition is always true does nothing but reach its limit of time.
      if (!isLoop(by)) out = `(${add(n, 'always true')} || (${out}))`;
      out = `(!${add(n, 'always false')} && (${out}))`;
    }
    return out;
  };

  const write = (n) => {
    if (ts.isTypeNode(n)) return source.slice(start(n), n.end);
    if (ts.isExpression(n)) return expression(n);
    if (ts.isCaseClause(n) && touched(n.expression)) {
      const body = n.statements.length === 0 ? '' : source.slice(n.expression.end, start(n.statements[0])) + n.statements.map((s, i) => write(s) + source.slice(s.end, n.statements[i + 1] ? start(n.statements[i + 1]) : s.end)).join('');
      return `case (${add(n.expression, 'a case that never matches')} ? NaN : ${write(n.expression)})${body === '' ? source.slice(n.expression.end, n.end) : body}`;
    }
    // The only statement of an `if` goes with its condition always false, and the last of a function leaves nothing early.
    if (leaves(n) && touched(n) && (ts.isCaseClause(n.parent) || (ts.isBlock(n.parent) && n.parent.statements.length > 1 && !ts.isFunctionLike(n.parent.parent)))) {
      return `if (!${add(n, 'taken out')}) ${inside(n)}`;
    }
    return inside(n);
  };

  const planted = source.slice(0, start(sf)) + inside(sf) + source.slice(sf.end);
  const { outputText } = ts.transpileModule(planted, { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true, isolatedModules: true } });
  return { faults, text: outputText };
}
