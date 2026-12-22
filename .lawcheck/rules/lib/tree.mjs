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

/** The modules a file loads by a written name, in each form that can: `import`, `export … from`, `import()`, `require()`, `createRequire(…)()` and `getBuiltinModule()`. `typeOnly` is a whole `import type`, which the compiler erases. */
export async function loadedModules(file) {
  const { root } = await file.tree();
  const text = (node) => file.text.slice(node.start, node.end);
  const found = [];
  for (const node of nodes(root)) {
    if (node.type === 'import_statement' || node.type === 'export_statement') {
      const source = field(node, 'source');
      if (source) found.push({ name: text(source).slice(1, -1), line: source.line, typeOnly: node.children.some((child) => child.type === 'type') });
    }
    if (node.type === 'call_expression') {
      const callee = field(node, 'function');
      const first = field(node, 'arguments')?.children.find((child) => child.named);
      const loads = callee && (/^(import|require|(.*\.)?getBuiltinModule)$/.test(text(callee)) || (callee.type === 'call_expression' && /(^|\.)createRequire$/.test(text(field(callee, 'function')))));
      if (loads && first?.type === 'string') found.push({ name: text(first).slice(1, -1), line: node.line, typeOnly: false });
    }
  }
  return found;
}

/** The loaded modules among `names`, given without `node:`, a submodule such as `fs/promises` included. */
export async function loadedAmong(file, names) {
  return (await loadedModules(file)).filter(({ name, typeOnly }) => !typeOnly && names.includes(name.replace(/^node:/, '').split('/')[0]));
}

/** The calls and `new` of a global among `names`, also through `globalThis`. */
export async function globalsCalled(file, names) {
  const { root } = await file.tree();
  const found = [];
  for (const node of nodes(root)) {
    const callee = node.type === 'call_expression' ? field(node, 'function') : node.type === 'new_expression' ? field(node, 'constructor') : undefined;
    const name = callee && file.text.slice(callee.start, callee.end).replace(/^globalThis\./, '');
    if (names.includes(name)) found.push({ name, line: node.line });
  }
  return found;
}
