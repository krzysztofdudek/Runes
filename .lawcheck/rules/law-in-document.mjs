import { readFileSync } from 'node:fs';

const DOCUMENT = 'docs/architecture.md';
const keys = ['rules', 'types', 'why', 'status', 'context', 'companion', 'about', 'paths', 'content', 'may_use', 'waivers'];

/** Judges the page and the law alike, because a change may touch only one of them. */
export function check() {
  const document = readFileSync(DOCUMENT, 'utf8');
  const ids = readFileSync('.lawcheck/law.yaml', 'utf8').matchAll(/^ +["']?([a-z0-9_-]+)["']?:(?=\s*(?:$|[#{&]))/gm);
  return [...ids]
    .map(([, id]) => id)
    .filter((id) => !keys.includes(id) && !document.includes(`\`${id}\``))
    .map((id) => ({ message: `${DOCUMENT} does not name \`${id}\`` }));
}
