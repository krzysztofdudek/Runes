# Shell scripts

Runes reads in shell scripts what they load and what they run: `source` and `.`, `load` of bats, ShellCheck's `source=`, `install=` of a `PKGBUILD`, and scripts and programs of the project named as a command. Runes 1.2.0 had no language for `.sh`. Its code readers already gave an edge to a script that a JavaScript `import` or a C `#include` names.

This page says what a consumer does to get the edges, what counts, which file each path leads to, and where the answer can be wrong.

A shell counts a path from the folder somebody stands in when they start the script. The script does not say which folder that is. So Runes asks another question: **how many files of the whole project can this path mean?** One file gives an edge. Several files, or none, and Runes says that it does not know.

These rules were counted on 22 December 2026 on 34 public projects, 17 861 scripts, among them Kubernetes, the Linux kernel, Kibana, git and OpenZFS:

| | Uses | One file | Several | Not known | Outside |
|---|---|---|---|---|---|
| `source` and `.` | 9949 | 82% | 4 uses | 17% | 1% |
| `load` of bats | 647 | 90% | none | 10% | none |
| programs and scripts that a script runs | 5435 | 41% | 2 uses | 58% | 1% |

Two rules have changed since. In these projects and 14 more they move four uses: three that had one file are `ambiguous`, because a path with a folder does not prefer the file beside the script, and one run of a Perl script is no use.

Most of what is not known does not lie in the project: `./configure`, a program the script has just built, a file in a temporary folder. 105 of the answers the rules guess at were read by eye, 59 of `source` and 46 of runs. One was wrong, and four named the script itself, which steps 3 and 4 now refuse.

## What a consumer does

| To get | Do |
|---|---|
| any tree of a script | ship the grammar `bash`; `zsh` uses the same file. **A consumer that names its grammars one by one and parses every file that has an extractor fails on the first script until it does** |
| edges | parse the script as any language; nothing else to call |
| scripts without a telling name | let your user name the language and pass the id on: `parseFile(path, text, 'bash')`, then `extractorForLanguage('bash')` and the same id to the resolver. Do not ask `getLanguageForExtension`, `grammarExtensionForPath` or `relationLanguageForPath` about such a file: they know the path alone |
| an error for a misspelt language | nothing: `parseFile` and `withParsedFile` reject an id that is not in the language table, with the `code` `EUNKNOWNLANGUAGE` |

A script declares no keys, so nothing has to be read before it. A consumer that wraps the function of `makeResolvePathToFile` passes `callForm` on: without it Runes cannot tell where a path starts, and answers `unfollowed`.

`specifier` is the path from its start and not always what the script wrote: `./x.sh` after `cd ..` is `../x.sh`, and `"$ROOT/lib/x.sh"` is `lib/x.sh`. A message that shows it names the line too.

**A misspelt language.** A given id is taken at its word: the grammar of that language, or the error. Runes 1.2.0 went by the ending of the path. `undefined` and `null` still mean "go by the path".

**Cost,** measured on one core. The 299 scripts of Kubernetes take 3.6 s, the start of the program included; `acme.sh`, the longest script at 337 KB, takes 0.3 to 0.8 s. The list of files by name is made once for a pass, when the first path asks for it: 0.26 s for the 142 675 files of Kibana in a listed view, 0.09 s for the 98 111 of Linux. From a disk it costs a read of every folder, 4 s for 4259 folders on a busy machine.

## The languages

| | bash | zsh |
|---|---|---|
| id | `bash` | `zsh` |
| endings | `.sh`, `.bash`, `.bats`, `.ksh`, `.command`, `.ebuild`, `.eclass` | `.zsh`, `.zsh-theme` |
| whole names, with or without the dot in front | `.bashrc`, `.bash_profile`, `.bash_login`, `.bash_logout`, `.bash_aliases`, `.bash_functions`, `.kshrc`, `.xinitrc`, `.xsession` | `.zshenv`, `.zprofile`, `.zshrc`, `.zlogin`, `.zlogout` |
| whole names, as they stand | `.profile`, `.envrc`, `PKGBUILD`, `APKBUILD` | |
| display name | Bash | Zsh |
| grammar file | `tree-sitter-bash.wasm` | the same |
| comment node | `comment` | `comment` |
| comment mark | `#` | `#` |

`bash` stands for the whole family of `sh`, `dash`, `ksh` and bats. The ending `.sh` does not say which shell runs the file, and all of them give the same tree. `zsh` has an id of its own because the grammar does not know much of its syntax: 247 of 601 zsh files give a tree with errors.

`profile` without the dot has no language, because files that are no script have that name too, such as the board outlines of ODB++. `/etc/profile` in the files of a system image is one a consumer names itself.

**Runes never reads the first line of a file to find its language.** One script in three has no ending. A consumer whose user names the language of such a file passes it on: see [What a consumer does](#what-a-consumer-does).

### The grammar

The pin is the npm package `@willbooster/tree-sitter-bash` 2.1.9 (its source is the commit `d60ac397733811881a47e96fb72485268126ceff`), taken as it is, without a patch: 1 105 746 bytes, 137 KB packed. The licence is MIT, `Copyright (c) 2017 Max Brunsfeld`; `grammars/licenses/bash.txt` holds the text.

Runes 1.2.0 pinned `tree-sitter-bash` 0.25.1, which loses commands and does not say so. The judge was bash 5.3, changed to print each command its own parser found in 5288 files:

| | `tree-sitter-bash` 0.25.1 | this one |
|---|---|---|
| files read without an error that lost a command | 461 | 0 |
| errors in files that bash accepts | 110 | 8 |
| 16 KB of `)` or `\|` | more than 1.5 s | 0.13 s |

The known gap is a base glued to an expansion, `$((0x${a}))` and `$((8#$(b)))`. It gives an error. The command in `$((8#$(b)))` is lost with it; the old grammar read that one. `$((8#$a))` and `$((16#${a}))` are read.

### What a rule meets in the tree

A rule or a tool that read the old trees of `bash` meets other names:

| Written | Old tree | New tree |
|---|---|---|
| `a=1` alone | `variable_assignment` | a `command` without a `name`, with the assignment in its field `assignment` |
| `a=1 b=2` | `variable_assignments` | one `command` with two fields `assignment` |
| `[ -f x ]` | `test_command` | a `command` named `[`. `test_command` stays for `[[ … ]]` |
| `((a++))` | `compound_statement` | `arithmetic_command` |
| `time a`, `coproc a` | a `command` named `time` or `coproc` | `timed_command`, `coproc_command` |
| `unset a` | `unset_command` | a `command` named `unset` |
| `{1..3}` | `brace_expression` | a `word` |
| `a <<E` | `heredoc_body` inside the `redirected_statement` | `heredoc_body` beside the command |
| `a) b;;` | the pattern in the field `value` | the pattern in the field `pattern` |
| `a >f` | a `redirected_statement` around the `command` | one `command`, with the redirection in its field `redirect`. `redirected_statement` stays for a loop, a condition or brackets |
| inside `[[ … ]]` | `unary_expression`, `binary_expression` | `unary_test`, `binary_test`, `regex_test`, `logical_test` |
| `1` as an argument or a value | `number` | `word` |
| `{a,b}` | `concatenation` | a `word` |
| `$1` | `simple_expansion` with a `variable_name` | `simple_expansion` with a `special_variable_name` |
| `$"a"` | `string` | `translated_string` |

- A `command` can have no name, so a rule asks for the name before it reads it.
- `@test "x" {` of bats is a command named `@test`, and the closing `}` is another command. What stands between them is on the same level. A test on one line, `@test "x" { load a; }`, is another matter: `{`, `load` and `a` are arguments of `@test`.
- `\source x` is a command named `\source`, with the backslash.
- `\r` shows as bash sees it. A script with Windows line ends gives an error where it has an `if` or a loop, and bash refuses it there too. The byte order mark leaves no trace in the tree.
- A missing `fi` or `done` turns the whole file into one `ERROR`. The commands are still in it.

## What is a use

The line of a use is the line its path starts on. The kind is `'import'`.

| Written | What it means |
|---|---|
| `source x`, `. x` | the first argument is the file, the rest are its arguments. `--` before it is skipped |
| `load x` in a `.bats` or `.bash` file | bats: `x.bash`, then `x` |
| `# shellcheck source=x` above a `source` | the author names the file. It goes first, and the path in the command after it. When the command starts from the folder of the script or the root of the repository, its own path goes first, because the shell reads that very file. `/dev/null` names nothing, and Runes reads the command as if the line were not there |
| `./x`, `a/x`, `"$D/x"` as a command | a program or a script of the project, in any language |
| `bash x`, also with `sh`, `dash`, `ash`, `ksh`, `mksh`, `zsh` | the first argument that is no option |
| `python x.py`, also with `python2`, `python3` and `python3.12` | the first argument that is no option, when it ends in `.py` |
| `node x.mjs` | the first argument that is no option, when it ends in `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts` or `.cts` |
| `install=x` in a `PKGBUILD` | the script of the package, beside the `PKGBUILD` |

Words that run another command do not hide it: `builtin`, `command`, `exec`, `sudo`, `env`, `time`, `timeout`, `nohup`, `nice`, `xargs`, and `run` in bats. Neither does the folder of a system program, `/usr/bin/env bash x`.

Runes knows the options of these words and which of them take a value. An option it does not know means no use, because nobody can tell which word is the command. So do the options that move the folder, hold the command in a string or run it elsewhere: `env -C`, `env -S`, `sudo -i`, `sudo -D`, `sudo -R` and `sudo -h`. `run` counts in a `.bats` file alone: a `.bash` helper does not say that bats reads it.

`bash -n x.sh` and `node --check x.mjs` check a file without running it, and they are uses too.

**ShellCheck's line** stands in the block of comment lines directly above the command, and holds for every `source` in that command, also inside an `if` or a function. A blank line ends the block. ShellCheck itself reads more: it passes over blank lines, and a line above the first command of a file holds for the whole file.

A use stands wherever the shell runs it: in a condition, a loop, a function, brackets, `$( … )`, and in a here-document whose mark has no quotes.

**No use at all:**

- **A command by its name alone,** `grep` or `x.sh`: the shell looks in `PATH`. A program by its full path, `/usr/bin/x` or `~/bin/x`, is a program of the machine in the same way.
- **A command that is only a variable,** `$CC`: most of them are programs.
- **Code in a string:** `eval "…"`, `bash -c "…"`, `trap "…"`, `ssh h "…"`, `python -c`, `python -m`.
- **Data:** `cat x`, `cp x y`, `[ -f x ]`, `awk -f x`, `docker build -f x`, `make -C x`, `source <(x)`.
- **Text:** a comment, a string, a here-document whose mark has quotes.
- **A function of the file:** a file that defines a function named `source`, `.` or `load`, or like a word that runs another command, a shell or an interpreter (`sudo`, `run`, `env`, `bash`, `python`), calls that function. `command sudo ./x.sh`, `/usr/bin/sudo ./x.sh` and `env bash x.sh` pass it by, and so they are uses.
- **A list in zsh,** `for f (a/x.zsh b/y.zsh)` or `files=(a/x.zsh(N))`, and `0="…"`, which gives `$0` a value. The grammar reads a command there, so Runes looks for them.
- **Names:** a function, a variable, an alias, `autoload` of zsh. The script does not say which file they come from.

## Where a path starts

Before Runes looks for a file it works out where the path starts, from the text of the script alone.

| Start | Written | `callForm` | `specifier` |
|---|---|---|---|
| the folder of the script | `$(dirname "$0")`, `${0%/*}`, the same with `${BASH_SOURCE[0]}`, `$BASH_SOURCE`, `${BASH_SOURCE[0]:-$0}`, `$BATS_TEST_DIRNAME` and `load` in a `.bats` file and in `setup_suite.bash`; zsh `${0:h}`, `${0:a:h}`, `${0:A:h}`; `install=` | `'script-file'` | the path from that folder, `../lib/x.sh` |
| the root of the repository | `$(git rev-parse --show-toplevel)` | `'script-root'` | the path from the root |
| the folder the shell stands in | `./x`, `../x`, `a/x`, `x`, `$PWD/x`, `$(pwd)/x`; a ShellCheck line | `'script-process'` | the path from there |
| a variable with an unknown value | `$ROOT/lib/x.sh`, `${D:-…}/lib/x.sh`; `load ../lib/x` in any other `.bash` file | `'script-part'` | what is left after the unknown start, `lib/x.sh` |
| nothing to go by | `$f`, `$D/x.sh`, `$(brew --prefix)/lib/x.sh`, `lib/*.sh`, `lib/{a,b}.sh`, `source -p` | `'computed'` | as it is written |

A path that starts with `/`, `~` or `$HOME` is `'script-process'` and keeps that start: `~/x`. A tilde in quotes is a plain character: `./~/x`.

bats counts `load` and `$BATS_TEST_DIRNAME` from the folder of the test, also inside a helper that lies elsewhere. So in a helper the start is not known: `load ../lib/x` leads to a file when one file of the project fits, `load x` alone is `unfollowed`, and `$BATS_TEST_DIRNAME` is an unknown variable. `setup_suite.bash` runs for the folder it lies in, so there both are known. No `cd` moves a `load`.

`'script-part'` needs a folder and a name. After an unknown start `..` goes away with what stands before it, so `$ROOT/../lib/x.sh` is `lib/x.sh` too.

**The commands Runes works out:** `dirname`, `realpath`, `readlink -f`, `cd … && pwd`, `echo`, one inside the other, with `$( … )` or backquotes, with `--` or without. Symbolic links are not followed. `${x%/}` and `${x:?…}` are `x`. Every other expansion has an unknown value. `git rev-parse --show-toplevel` is the root only where the folder is known to lie in the repository: after a `cd ..` from the folder the shell stands in, or one that climbs out of the repository, it is nothing to go by.

A path put together from two values that each have a start, `$A/$B/lib/x.sh` or `$(pwd)/$(dirname "$0")`, is nothing to go by. An expansion without quotes is nothing to go by when its value holds a space, `*`, `?` or `[`, and no word at all when its value is empty: `cd $D` with an empty `D` goes home.

In zsh and ksh `$0` inside a function is the name of the function, so there it is unknown. ksh keeps the script's name in a function written `f() { … }`, and Runes does not tell the two apart. In a `.bats` file `$0` and `BASH_SOURCE` are unknown everywhere, because bats runs a copy of the test from a folder of its own. zsh reads `$D:h`, `$D[1]`, `$=D`, `$~D`, `$^D` and `$+D` without braces, and those are nothing to go by.

A value or a folder longer than 4,096 characters, the longest path Linux takes, is nothing to go by, so a script that doubles one with every line costs no more than its text. What another program prints is nothing to go by, also when a variable carries it. `brew --prefix`, `nix-build` and `bazel info` name folders outside the project: of 63 such paths in the 34 projects, one led to a file of the project.

**A variable** has the value the script gave it last, read from top to bottom.

- What a branch, a loop, the right side of `||`, or of `&&` after a test, gives it holds inside. After that the value is unknown. So `[ -n "$X" ] && D=/opt` makes `D` unknown for the lines below.
- A name that a loop gives a value is unknown from the start of the loop: its second round begins with what the first one left. The folder is unknown there in the same way when the loop moves it.
- A loop that follows the links to the script, `while [ -h "$X" ]` with `X` holding the script's own file, ends at that file, so `X` is worth after it what it was before. The test is `-h` or `-L`, in `[ … ]`, `[[ … ]]` or after `test`, and stands alone. Every other name the loop sets is unknown after it, until the script gives it a value again: that value alone counts, for a function too. `readlink` anywhere else is nothing to go by.
- What brackets, `$( … )`, a pipe or a command sent off with `&` give it is gone after them. The last stage of a pipe in zsh and ksh, and in a script with `shopt -s lastpipe`, runs in the shell itself, so it counts as a branch. `${ …; }` is no process of its own.
- A test of bats, from `@test` to its `}`, runs as a process of its own, once the top level of the file has run. It reads what a function reads, and what it sets, or a folder it moves to, is gone after its `}`. In the tree its commands stand on the level of the file, so the reader has to look for the two words. In a test on one line, `@test "x" { load a; }`, the tree has the first command as arguments of `@test`. Runes reads it when its first word is `load`, `run`, `source`, `.`, a shell or a path. Behind any other first command nothing of that test has a known start.
- A function reads the value of a name the top level of the file gives one value, and then its own. When the top level gives a name several values, a function does not know which one holds when it is called. Neither does it know the value when the top level can call it before the line that gives one, when some other function of the file declares the name `local`, when a test of bats sets it, or when it stands in front of a call: `D=/opt f`.
- A name that a function sets without `local` is unknown everywhere else. When several functions set it, each knows its own value until it calls a function of the file that sets a name for its caller, itself or through another one.
- `read`, `for`, `getopts`, `printf -v`, `mapfile`, `let`, `unset`, `+=` and an array make the name unknown in the whole file.
- A name the script computes may be any name: `read "$v"`, `printf -v "$v"`, `unset "$v"`, `declare "$v=…"`, `export $(…)`, `eval "$v=…"`, and every value given to a reference (`declare -n`, `nameref`). Below such a place every variable of that scope is unknown until it gets a value again. A call of a function that does so counts as such a place, unless the function keeps the name to itself with `local`. In 133 public projects with 25 501 uses that takes the answer from 7 uses, all in one script of Airflow.
- `:`, `eval`, `export` and the other special commands keep an assignment written in front of them in `sh` and lose it in bash, so the name is unknown after them.
- `export D=a E=$D/b` gives `E` the value `D` had before the line. Only ksh goes word by word.
- A stretch the reader of the grammar cannot take apart counts as a loop, and what its text seems to assign or to move is unknown after it.

**`cd` moves the folder** for what comes after it, by the same rules:

- `cd ..` moves it by that path. `cd "$(dirname "$0")/.."` makes it known. `cd "$X"` makes it unknown, and `cd "$X/t"` followed by `./a.sh` reads as `t/a.sh` after an unknown start.
- `pushd` and `popd` do the same and go back.
- `cd`, `pushd` and `popd` are taken to succeed. `cd a || exit` counts as done, and so does `cd a || die "…"` when `die` is a function of the file whose every way ends in `exit`: its last command is `exit` or a call of another such function, in both arms of a last `if … else` too, and it holds no `return`. It has to be defined at the top level, above the line when that line is at the top level too. A function the file does not hold does not count. A `cd` in the condition of an `if` makes the folder unknown below the whole `if`. `cd -` always makes it unknown, and so does a plain name, `cd a`, once the script sets `CDPATH`. A `cd` in a branch, a loop or after a test makes the folder unknown below it. A test is every command before `&&` but an assignment, `cd`, `pushd`, `popd`, `mkdir`, `pwd`, `export`, `source`, `.`, `echo`, `printf`, `true` and `:`. So `mkdir -p x && cd x` moves the folder, and `grep -q x f && cd ..` makes it unknown. The same list decides what a variable is worth after `&&`.
- A function starts in the folder the script starts in, as long as the top level of the file never moves it and no call finds the folder moved: `(cd a; f)`, or `cd a` in the function that calls it. Otherwise the folder is unknown at the start of a function. A test of bats starts in the folder of the start unless the top level moves it. bats reads the file again for each test, from where the last reading ended, so in such a file the folder is unknown at the top level too, until a `cd` to a known place.
- A function of the file named `cd`, `pushd` or `popd` makes the folder unknown, unless it hands `"$@"` or `"$1"` to `builtin cd` or `command cd`. In zsh `command cd` moves nothing.
- `HOME=…` in the script changes what `~` and `cd` alone mean.

## Which file a path names

The first step that answers ends the search. A file is found only under the exact case of its name, a folder is never a target, and no ending is added but bats' `.bash`. The target needs no grammar: any file the `FileView` lists can be one.

1. **Outside.** A path that starts with `/` or `~`, or a path with a known start (`'script-file'`, `'script-root'`) that climbs out of the repository: `outside`. `../lib/x.sh` from an unknown folder is not outside: steps 3 and 4 read it.
2. **The start is known** (`'script-file'`, `'script-root'`): that very file, also when it is the script itself. When it is not there, `unfollowed`, and the search does not go on. The file is made by a build, or lies outside git.
3. **One file in the project.** The path has a folder and a name, and exactly one file of the project ends in them: that file. Whoever starts the script from whatever folder, the shell can read no other file of the project. A path that starts with `../` is compared without it, so `../x.sh` is a name alone. When that file is the script itself, `unfollowed`.
4. **A name alone, in one of two places,** for `'script-process'`: beside the script, or at the root of the repository, each moved by the `../` the path starts with, its own or that of a `cd ..` before it. So `../x.sh` in `app/a.sh` is `x.sh` at the root. One of the two holds the file: that file. Both do, and they are two files: `ambiguous`. The file is the script itself: `unfollowed`. A script that runs `./build.sh` and is named so runs another project's: in all ten such places of the 34 projects that is what happens. Other files of the same name elsewhere in the project change nothing.
5. **Several files** end in a path with a folder, or have the name of a name alone for `'script-process'` that neither of the two places holds: `ambiguous`, with all of them. A path with a folder does not prefer the file beside the script.
6. **Nothing found:** `unfollowed`. A name alone after an unknown start ends here, however many files have it.

**A use with two candidates,** a ShellCheck line beside a command or `load x` of bats, asks the first one first. An `ambiguous` first candidate ends the use. The second is asked only when the first names nothing.

| In `app/a.sh` | The project holds | Answer |
|---|---|---|
| `. "$(dirname "$0")/../lib/x.sh"` | `lib/x.sh`, `two/lib/x.sh` | `lib/x.sh`, step 2 |
| `. "$ROOT/lib/x.sh"` | `lib/x.sh`, `tools/x.sh` | `lib/x.sh`, step 3 |
| `. "$ROOT/lib/x.sh"` | `one/lib/x.sh`, `two/lib/x.sh` | `ambiguous`, step 5 |
| `. ./lib/x.sh` | `app/lib/x.sh`, `two/lib/x.sh` | `ambiguous`, step 5 |
| `. common.sh` | `app/common.sh` | `app/common.sh`, step 4 |
| `. common.sh` | `app/common.sh`, `two/common.sh` | `app/common.sh`, step 4 |
| `. common.sh` | `app/common.sh`, `common.sh` | `ambiguous`, step 4 |
| `. common.sh` | `one/common.sh`, `two/common.sh` | `ambiguous`, step 5 |
| `. "$TMP/common.sh"` | `app/common.sh` | `unfollowed`: a name alone after an unknown start |
| `./configure` | `third/configure` | `unfollowed`: a name alone is looked for in the two places and nowhere else |

**Which files count.** Every file the `FileView` lists counts, vendored and generated ones too, whatever the language: a second file of the same ending can make the answer `ambiguous`. Files the consumer excludes (`isExcluded`) do not count, as in every other language, and neither does anything under `.git` or `node_modules`. Without a `FileView` Runes reads the disk, and build output on it counts as well. So a consumer that wants the same answer on every machine passes a view.

## Known limits

A wrong edge or a missing one can come from these. None is reported by itself, so each says what to do.

| Limit | What you can do |
|---|---|
| The script reads something from outside the project, or a file made while it runs, and the project holds a file that ends the same way: steps 3 and 4 judge by what lies in the project. The one wrong answer of the 105 is of this kind: a test of Bazel runs `../../bin/bazel`, a stand-in it has just made, and the project holds a `bin/bazel`. In 122 projects the same shows: of 122 variables read by eye, none of the 63 with a folder and a name was wrong, and 5 of the 59 with a name alone were. | Check an edge to a file that the script makes or downloads. |
| The shell reads a file that does not count, one the consumer excludes or one under `node_modules`, and another file of the project ends the same way. | Do not exclude a file that scripts read, or check the edge. |
| A symbolic link to a folder is not followed. `. ./link/x.sh` leads to `other/link/x.sh` when that is the only file that ends so, and `link/../x.sh` is read as `x.sh`. | Write the real path. |
| `. x.sh` with a bare name is looked up in `PATH` by `sh`, `dash`, `ksh` and `zsh`. Runes takes the file beside the script or at the root. | Write `. ./x.sh`, or check the edge. |
| `$0` is the script somebody started. In a file that another script reads with `source`, it names the folder of that other script, and Runes takes the folder of the file itself. | Check an edge from a file that is only read with `source`. |
| `. "$(dirname "$0")/x"` after a `cd` holds only when the script was started by a full path, because `$0` can be relative. Runes takes the folder of the script. | Work the folder out before the `cd`, with `$(cd "$(dirname "$0")" && pwd)`. |
| A file read with `source` may set the same variable or move the folder, and Runes does not follow what it does. A function of the script may move the folder for its caller, and `setup` and `setup_file` of bats do it for every test; Runes does not follow that either. Over 7345 uses no answer changed when it did. | Name the file in a ShellCheck line. |
| Code in a string that runs later, `trap 'D=b' DEBUG`, and a function called through a variable, `"$@"` after `cd "$dir"`, change a name or the folder out of sight. | Name the file in a ShellCheck line. |
| `IFS` with a character of the path in it cuts an expansion without quotes there. | Put the expansion in quotes. |
| A number the shell writes into a name is not seen: `exec {D}>f`, `wait -p D`, and an assignment inside a subscript, inside `${x:…}` or before `-gt` in `[[ … ]]`. | Do not use one name for a number and a path. |
| `${(P)v::=…}` of zsh is not followed, and a loop of zsh without `do` can hide its first command in the arguments of another one. | Write the loop with `do`, and check an edge whose path goes through `v`. |
| In a file with a parse error a use can come from a word that is no command. In such a file a line that starts with `#` gives none in front of its first quote, backquote, `$(`, `${`, `<(`, `>(`, `=(`, `}` or `))`, unless the line above ends with `\`. Behind one of these, the line can be read as code, and what a comment seems to say after `cd` or `=` still moves the folder or sets the variable. The rule also hides a command that follows an index or a pattern begun on the line above, `a[1` and then `#2]=3; ./x.sh`. | Ask `rootNode.hasError`, and look at the line of an edge you doubt. |
| A base glued to an expansion, `$((0x${a}))` or `$((8#$(b)))`, gives a parse error, and the command in the second is lost. | Put the output in a variable first, `n=$(b)`, and write `$((8#$n))`. |

## Left out

| What | Why |
|---|---|
| the language from the first line, `#!/bin/bash` | the user names it, and Runes does not guess |
| `.install`, `.cgi`, `.fcgi`, `.tool`, `.trigger`, `.sh.in`, `gradlew`, `mvnw`, `configure`, git hooks | the name does not tell the language, or a tool writes the file. In Drupal `.install` is PHP. A consumer names the language where it knows it |
| fish, csh, PowerShell | other languages. This grammar gives errors or made-up commands for them |
| a better grammar for zsh | the one that is maintained, `georgeharker/tree-sitter-zsh`, ends the Node process with an out-of-memory error, 6 times out of 6 |
| functions and variables of another file | the last definition wins, and a name can be a program too. Runes would first have to know which files are loaded |
| code after an `exit` at the top level, and in `if false` | read like any other code. The 34 projects hold four `if false` and a dozen such `exit`, and no answer changes when Runes passes over what follows. One of them is `git-gui.sh`, which goes on in Tcl |
| `source=(…)` and `changelog=` of a `PKGBUILD` | patches and data, as for `cp` |
| `bats_load_library`, `autoload` of zsh, `FPATH` of ksh | a name looked up in folders that the environment lists. In the 122 projects only bats' own tests write the first one |
| `source_env` and `source_up` of direnv | none of the 122 projects writes them |
| `source-path=` and `.shellcheckrc` of ShellCheck | one file that fits is found by steps 3 and 4 without them, and among several Runes does not choose by a folder |
| runs of `ruby`, `perl` and `php` | one edge in 48 projects |
| scripts named in `package.json`, a `Makefile`, a `Dockerfile` or a workflow | uses written in other languages. Each needs a reader that takes the script out of the text |
| a script inside a string or a here-document | it can be put together from variables, and it often runs on another machine |
| a list of variables and their folders from the consumer | step 3 answers most of them |
