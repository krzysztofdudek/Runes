/** Every node of a tree. A stack, because a long chain of calls is deeper than the call stack. */
export function* nodes(root) {
  const stack = root === null ? [] : [root];
  while (stack.length > 0) {
    const node = stack.pop();
    yield node;
    stack.push(...node.children);
  }
}

const field = (node, name) => node.children.find((child) => child.field === name);

/** The text of a string that is written out: `'x'`, or a template with nothing computed in it. */
const written = (node, text) => (node?.type === 'string' || (node?.type === 'template_string' && !node.children.some((child) => child.type === 'template_substitution')) ? text(node).slice(1, -1) : undefined);

/** The modules a file loads by a written name, in each form that can: `import`, `export … from`, `import x = require()`, `import()`, `require()`, `getBuiltinModule()` and what `createRequire()` gives, called at once or under a name. `typeOnly` is a whole `import type`, which the compiler erases. */
export async function loadedModules(file) {
  const { root } = await file.tree();
  const text = (node) => file.text.slice(node.start, node.end);
  const makesRequire = (node) => node?.type === 'call_expression' && /(^|\.)createRequire$/.test(text(field(node, 'function')));
  const all = [...nodes(root)];
  const requires = new Set(all.filter((node) => node.type === 'variable_declarator' && makesRequire(field(node, 'value'))).map((node) => text(field(node, 'name'))));
  const found = [];
  for (const node of all) {
    if (node.type === 'import_statement' || node.type === 'export_statement') {
      const source = field(node.children.find((child) => child.type === 'import_require_clause') ?? node, 'source');
      if (source) found.push({ name: text(source).slice(1, -1), line: source.line, typeOnly: node.children.some((child) => child.type === 'type') });
    }
    if (node.type === 'call_expression') {
      const callee = field(node, 'function');
      const name = written(field(node, 'arguments')?.children.find((child) => child.named), text);
      const loads = callee && (/^(import|require|(.*\.)?getBuiltinModule)$/.test(text(callee)) || requires.has(text(callee)) || makesRequire(callee));
      if (loads && name !== undefined) found.push({ name, line: node.line, typeOnly: false });
    }
  }
  return found;
}

/** The loaded modules among `names`, given without `node:`, a submodule such as `fs/promises` included. */
export async function loadedAmong(file, names) {
  return (await loadedModules(file)).filter(({ name, typeOnly }) => !typeOnly && names.includes(name.replace(/^node:/, '').split('/')[0]));
}

/** Each place that names a global among `names`, called or handed on, also through `globalThis` and `global`. `typeof x` in a type is none. */
export async function globalsNamed(file, names) {
  const { root } = await file.tree();
  const text = (node) => file.text.slice(node.start, node.end);
  const all = [...nodes(root)];
  const inTypes = new Set(all.filter((node) => node.type === 'type_query').flatMap((node) => node.children));
  const nameIn = (node) => {
    if (node.type === 'identifier' || node.type === 'shorthand_property_identifier') return text(node);
    if (node.type !== 'member_expression' && node.type !== 'subscript_expression') return undefined;
    if (!/^(globalThis|global)$/.test(text(field(node, 'object')))) return undefined;
    const index = field(node, 'index');
    return index ? written(index, text) : text(field(node, 'property'));
  };
  return all.filter((node) => !inTypes.has(node)).map((node) => ({ name: nameIn(node), line: node.line })).filter(({ name }) => names.includes(name));
}
