import { globalsNamed, loadedAmong } from './lib/tree.mjs';

export async function check({ files: [file] }) {
  return [
    ...await loadedAmong(file, ['http', 'https', 'http2', 'net', 'tls', 'dgram', 'dns', 'undici']),
    ...await globalsNamed(file, ['fetch', 'WebSocket', 'EventSource']),
  ].map(({ name, line }) => ({ line, message: `reaches the network with ${name}; only src/grammars/build.mts downloads, so let the caller hand in the content` }));
}
