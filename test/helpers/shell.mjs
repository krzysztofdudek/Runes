// What the walk of a script says about each `.`: the line, where its path starts and what is left of it.
import { walkShellScript } from '../../dist/relations/extractors/shell.mjs';
import { pathFrom } from '../../dist/relations/extractors/shell-path.mjs';
import { withParsedFile } from './tree-sitter.mjs';

export async function shellCommands(code, file = 'app/a.sh') {
  const language = file.endsWith('.zsh') ? 'zsh' : 'bash';
  return withParsedFile(
    file,
    code,
    (tree) => {
      const commands = [];
      walkShellScript(tree.rootNode, { path: file, content: code, language }, (command) =>
        commands.push({
          name: command.words[0]?.text,
          words: command.words.map((w) => w.text),
          line: command.words[0]?.line,
          paths: command.words.slice(1).map((w) => pathFrom(command.folder, w.value, w.text)),
          lines: command.words.slice(1).map((w) => w.line),
          assignments: command.assignments.map((a) => a.name),
          functions: [...command.functions],
          testFolder: command.testFolder,
          command,
        }),
      );
      return commands;
    },
    language,
  );
}

/** Each `.` of the script as `line form specifier`, in the order of the file. */
export async function dots(code, file) {
  const found = (await shellCommands(code, file)).filter((c) => c.name === '.' && c.paths.length > 0);
  return found.sort((a, b) => a.lines[0] - b.lines[0]).map((c) => `${c.lines[0]} ${c.paths[0].callForm} ${c.paths[0].specifier}`);
}
