// Runs heavy work of a pushed commit on GitHub, waits for it and ends once with one result.
//
// Usage: npm run github -- check [--push] ["<command>"...]            the checks of a finished change, and any further command (scripts/check-change.sh does this too)
//        npm run github -- faults [--parts <n>] [options of `npm run faults`]    a round of planted faults
//        npm run github -- stall|cut [language...]                     a long trial of the readers, one job for each language (default: all)
//        npm run github -- run "<command>"...                           commands that are none of these, such as a script of the branch; what they leave in $RUNES_OUT comes back too
// For all: --push pushes the branch first, --to <branch> names the branch on GitHub where the one here has another name, --no-wait starts the run and names it.
//
// Exit 0 when everything is green, 1 when something is red, 2 when nothing was run. Nothing is started for a commit or with a command that holds something private (scripts/private-lines.mjs): a run and what it was started with are public.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { namesFile, privateIn, privateLines, readNames } from './private-lines.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WORKFLOW = 'ci.yml';
/** How many work jobs of Runes are at work at once: the queues `runes-all-work-1` and `-2` of the workflow. */
const PLACES = 2;
/** The jobs the check of a finished change is made of, as the workflow names them. */
export const CHECKS = ['test (22, 1)', 'test (22, 2)', 'test (24, 1)', 'test (24, 2)', 'coverage', 'law', 'corpus (routine)'];
const POLL_MS = Number(process.env.RUNES_POLL_MS) || 10_000;

class NothingRun extends Error {}

const program = (name, args) => spawnSync(name, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30 });
function git(...args) {
  const r = program('git', args);
  if (r.status !== 0) throw new NothingRun(`git ${args[0]}: ${(r.stderr || r.error?.message || '').trim()}`);
  return r.stdout.trim();
}
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
/** What GitHub answers, asked again a few times: one lost connection must not lose the result of a run. */
async function ask(...args) {
  for (let left = 5; ; left--) {
    const r = program('gh', args);
    if (r.status === 0) return r.stdout;
    if (left === 0) throw new NothingRun(`gh ${args[0]} ${args[1]}: ${(r.stderr || r.error?.message || '').trim()}`);
    await pause(POLL_MS);
  }
}
const api = async (address) => JSON.parse(await ask('api', address));

const HERE = 'To check it on this computer instead: bash scripts/check-change.sh --here';

/** The commit, its branch on GitHub and the jobs `plan` makes, when GitHub may and can run them. */
function pushedCommit(push, to, plan) {
  if (git('status', '--porcelain') !== '') throw new NothingRun(`commit first:\n${git('status', '--short').split('\n').slice(0, 10).join('\n')}`);
  const here = git('branch', '--show-current');
  if (here === '') throw new NothingRun('no branch is checked out, and GitHub runs a branch. Check one out first.');
  if (['main', 'HEAD'].includes(to)) throw new NothingRun(`--to ${to}: name the branch of the change`);
  const branch = to ?? here;
  const commit = git('rev-parse', 'HEAD');
  if (program('gh', ['auth', 'status']).status !== 0) throw new NothingRun(`the GitHub command line (gh) is missing or not signed in here: install it and run gh auth login. ${HERE}`);
  git('fetch', '--quiet', 'origin');
  const jobs = plan();

  const file = namesFile();
  const names = readNames(file);
  if (names === undefined) throw new NothingRun(`there is no list of private names on this computer, so nobody can say that this commit holds none. Write it to ${file}, one name on a line (an empty file says there are none). ${HERE}`);
  // What stands in main or in another release branch is public and was read there.
  const known = git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin/main', 'refs/remotes/origin/release/').split('\n').filter((r) => r !== '' && r !== `refs/remotes/origin/${branch}`);
  const said = jobs.work.flatMap(({ run }) => run.split('\n').map((line) => [run, privateIn(line, names)])).filter(([, why]) => why !== undefined);
  const found = [...said.map(([run, why]) => `the command ${run.split('\n')[0].slice(0, 80)}: ${why}`), ...privateLines(ROOT, branch, [commit, '--not', ...known], names)];
  if (found.length > 0) throw new NothingRun(`this must not leave the computer, so nothing was pushed or started:\n  ${found.slice(0, 40).join('\n  ')}${found.length > 40 ? `\n  and ${found.length - 40} more` : ''}\nTake it out of every commit that holds it, not in a commit on top; a file that is no text stays out, or goes to the owner. If it has been pushed already, tell the owner.`);

  const there = () => git('ls-remote', 'origin', `refs/heads/${branch}`).split('\t')[0];
  if (there() !== commit) {
    if (!push) throw new NothingRun(`origin/${branch} is not at this commit. Push it: git push -u origin ${here === branch ? branch : `HEAD:${branch}`}, or give --push. ${HERE}`);
    const r = program('git', ['push', '--no-follow-tags', '--set-upstream', 'origin', `${commit}:refs/heads/${branch}`]);
    if (r.status !== 0) throw new NothingRun(`the push was refused:\n${r.stderr.trim()}`);
  }
  return { commit, branch, ...jobs };
}

const repository = async () => (await ask('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner')).trim();

/** The jobs of a run, as they stand now. A job that ran again counts by its last try. */
const jobsOf = async (repo, id) => (await api(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`)).jobs;

/** A run that has checked this commit, or is at it, with every job of CHECKS: green ones first. */
async function checkedAlready(repo, commit) {
  const { workflow_runs: runs } = await api(`repos/${repo}/actions/workflows/${WORKFLOW}/runs?head_sha=${commit}&per_page=50`);
  const ours = runs.filter((r) => ['push', 'workflow_dispatch'].includes(r.event) && (r.status !== 'completed' || r.conclusion === 'success'));
  for (const run of ours.sort((a, b) => (b.status === 'completed') - (a.status === 'completed'))) {
    const jobs = await jobsOf(repo, run.id);
    // GitHub lists the coverage job only once the jobs it waits for have ended.
    const listed = CHECKS.filter((name) => name !== 'coverage' || run.status === 'completed' || jobs.some((j) => j.name === name));
    if (listed.every((name) => jobs.some((j) => j.name === name && j.conclusion !== 'skipped'))) return run.id;
  }
  return undefined;
}

/** Starts a run on the branch and returns its number. */
async function start(repo, branch, commit, inputs) {
  const from = new Date(Date.now() - 60_000).toISOString();
  const r = program('gh', ['workflow', 'run', WORKFLOW, '--ref', branch, ...Object.entries(inputs).flatMap(([k, v]) => ['-f', `${k}=${v}`])]);
  if (r.status !== 0) throw new NothingRun(`GitHub did not start the run: ${r.stderr.trim()}`);
  const named = /\/actions\/runs\/(\d+)/.exec(r.stdout + r.stderr);
  if (named !== null) return Number(named[1]);
  for (let left = 12; left > 0; left--) {
    const { workflow_runs: runs } = await api(`repos/${repo}/actions/workflows/${WORKFLOW}/runs?event=workflow_dispatch&head_sha=${commit}&created=>${from}`);
    const mine = runs.find((run) => run.display_title === `${inputs.label} ${commit}`);
    if (mine !== undefined) return mine.id;
    await pause(POLL_MS);
  }
  throw new NothingRun('GitHub took the run and does not name it: look at the Actions page of the repository');
}

/** The tests a log says were skipped, with their reasons: the TAP and the spec reporter write them differently, and the corpus lists the oracles it skipped under a heading of its own. */
export function skipsIn(text) {
  const out = [];
  let listed = false;
  for (const line of text.split('\n')) {
    const test = /^\s*ok \d+ - (.*) # SKIP ?(.*)$/.exec(line) ?? /^\s*﹣ (.*) \([0-9.]+ms\) # ?(.*)$/.exec(line);
    if (test !== null) out.push(`${test[1]}: ${test[2] === '' || test[2] === 'SKIP' ? 'no reason given' : test[2]}`);
    listed = /^SKIPPED, not passed/.test(line) || (listed && line.startsWith('  '));
    if (listed && line.startsWith('  ')) out.push(line.trim());
  }
  return out;
}

const SUMMARY = /^(?:ℹ|#) (?:tests|pass|fail|skipped) |^dist\/|^corpus \w+: (?:passed|FAILED)|planted faults|^lawcheck:|^ℹ all files|^\d+ faults, /;
const RED = /^\s*(?:✖|not ok)|^error|^FAIL|^##\[error\]/;
/** A log as the command printed it: without the times GitHub puts before each line, and without colours. */
export const plain = (log) => log.replace(/^\uFEFF/, '').replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z ?/gm, '').replace(/\u001B\[[0-9;]*m/g, '').replace(/\r/g, '');
const secondsOf = (from, to) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));

/** The log of a job. A log holds colours, which gh writes out only when it is told to; an older gh does not know the word for it. */
function jobLog(repo, id) {
  for (const more of [['--allow-escape-sequences'], []]) {
    const r = program('gh', ['api', ...more, `repos/${repo}/actions/jobs/${id}/logs`]);
    if (r.status === 0) return r.stdout;
  }
  return 'GitHub gives no log of this job';
}

/** Waits for the run and prints it: one part for each job, with the skipped tests and, where it is red, what is red. Returns whether all of it is green. */
async function follow(repo, id, commit, logs, work) {
  let run;
  for (;;) {
    run = await api(`repos/${repo}/actions/runs/${id}`);
    // GitHub starts a run on what the branch holds at that moment, which another push may have moved.
    if (run.head_sha !== commit) throw new NothingRun(`${run.html_url} runs ${run.head_sha.slice(0, 12)} and not this commit: the branch has moved. Bring it together and start again.`);
    if (run.status === 'completed') break;
    await pause(POLL_MS);
  }
  const jobs = (await jobsOf(repo, id)).filter((j) => j.conclusion !== 'skipped');
  if (work.length > 0) program('gh', ['run', 'download', String(id), '--repo', repo, '--dir', path.join(logs, 'artifacts'), '--pattern', 'work-*']);
  for (const job of jobs) {
    const green = job.conclusion === 'success';
    const at = work.findIndex((w) => job.name === `work (${w.name})`);
    console.log(`\n== ${at < 0 ? job.name : work[at].run}: ${green ? 'green' : `RED, ${job.conclusion}`}, waited ${secondsOf(job.created_at, job.started_at)} s, ran ${secondsOf(job.started_at, job.completed_at)} s`);
    const own = path.join(logs, 'artifacts', `work-${at}`, 'log.txt');
    const single = path.join(logs, 'artifacts', 'log.txt');
    const file = path.join(logs, `${job.name.replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '')}.log`);
    const text = at >= 0 && (existsSync(own) || existsSync(single)) ? readFileSync(existsSync(own) ? own : single, 'utf8') : plain(jobLog(repo, job.id));
    writeFileSync(file, text);
    const lines = text.split('\n');
    if (at >= 0) {
      const told = lines.filter((l) => l !== '');
      console.log((told.length > 60 ? [`(the last 60 of ${told.length} lines; all: ${file})`, ...told.slice(-60)] : told).join('\n'));
    } else {
      for (const l of lines.filter((l) => SUMMARY.test(l)).slice(0, 8)) console.log(l);
      if (!green) console.log([...lines.filter((l) => RED.test(l)).slice(0, 20), '...', ...lines.filter((l) => l !== '').slice(-15), `the whole log: ${file}`].join('\n'));
    }
    for (const s of skipsIn(text)) console.log(`  skipped: ${s}`);
  }
  if (run.conclusion === 'cancelled') console.log('\nThe run was stopped before its end: by hand, by a newer run of the same kind on this branch, or because a hundred jobs were waiting in one queue already.');
  const all = secondsOf(run.created_at, run.updated_at);
  const green = run.conclusion === 'success' && jobs.length > 0;
  console.log(`\n${green ? 'All green' : 'RED'}: ${run.html_url}, ${all} s from start to end`);
  return green;
}

/** The commands as jobs, in the queues for work in turn. Runs begin at different queues, so single commands do not all wait in the first. */
export const asWork = (commands, from = 0) => commands.map(({ name, run }, i) => ({ name, run, slot: ((i + from) % PLACES) + 1 }));

const quoted = (arg) => (/^[\w./:=@^,+-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", "'\\''")}'`);

/** Takes `--name <value>` out of the arguments. */
function take(args, name) {
  const at = args.indexOf(name);
  return at < 0 ? undefined : args.splice(at, 2)[1];
}
function flag(args, name) {
  const at = args.indexOf(name);
  if (at >= 0) args.splice(at, 1);
  return at >= 0;
}

/** One job for each language: the readers the trial knows, or those named. */
const trial = (script, all, before = '') => (args) => {
  const option = args.find((a) => a.startsWith('--'));
  if (option !== undefined) throw new NothingRun(`${script} knows no ${option} here: npm run github -- run "${before}npm run trial:${script} -- <reader> <options>"`);
  const named = args;
  const unknown = named.filter((a) => !all.includes(a));
  if (unknown.length > 0) throw new NothingRun(`no such reader: ${unknown.join(', ')}. The readers: ${all.join(' ')}`);
  return { checks: false, work: (named.length === 0 ? all : named).map((l) => ({ name: `${script} ${l}`, run: `${before}npm run trial:${script} -- ${l}` })) };
};
const READERS = ['typescript', 'tsx', 'javascript', 'python', 'go', 'rust', 'java', 'csharp', 'c', 'cpp', 'php', 'ruby', 'json', 'kotlin', 'swift', 'yaml', 'css', 'scss', 'html', 'toml', 'bash', 'zsh'];

export const KINDS = {
  check: (args) => {
    const option = args.find((a) => a.startsWith('--'));
    if (option !== undefined) throw new NothingRun(`check knows no ${option}. ${HERE} [--landing]`);
    return { checks: true, work: args.map((run, i) => ({ name: `further ${i + 1}`, run })) };
  },
  faults: (args) => {
    const parts = Number(take(args, '--parts') ?? PLACES);
    if (!Number.isInteger(parts) || parts < 1) throw new NothingRun('--parts must be a number of jobs');
    // The commit it is compared with is named in full, so every part compares with the same one.
    const base = git('rev-parse', '--verify', `${take(args, '--base') ?? git('merge-base', 'origin/main', 'HEAD')}^{commit}`);
    return { checks: false, work: Array.from({ length: parts }, (_, i) => ({ name: `faults ${i + 1} of ${parts}`, run: ['npm run faults --', '--base', base, '--part', `${i + 1}/${parts}`, ...args.map(quoted)].join(' ') })) };
  },
  stall: trial('stall', [...READERS.filter((l) => l !== 'tsx'), 'resolve']),
  cut: trial('cut', READERS, 'npm run corpus:fetch && '),
  run: (args) => {
    if (args.length === 0) throw new NothingRun('run needs a command, in quotes');
    return { checks: false, work: args.map((run, i) => ({ name: `command ${i + 1}`, run })) };
  },
};

async function main(argv) {
  const [kind, ...args] = argv;
  if (!Object.hasOwn(KINDS, kind ?? '')) throw new NothingRun(`usage: npm run github -- ${Object.keys(KINDS).join('|')} [--push] [--to <branch>] [--no-wait] [...]`);
  const push = flag(args, '--push');
  const wait = !flag(args, '--no-wait');
  const to = take(args, '--to');
  const { commit, branch, checks, work } = pushedCommit(push, to, () => KINDS[kind](args));
  const repo = await repository();
  console.log(`commit ${git('log', '-1', '--format=%h %s')}`);

  let id = checks && work.length === 0 ? await checkedAlready(repo, commit) : undefined;
  if (id !== undefined) console.log('This commit has a run with the same jobs, so no other is started.');
  else id = await start(repo, branch, commit, { label: work.length > 0 && !checks ? `${kind} ${work[0].run.slice(0, 60)}`.replace(/[^\w./: -]/g, '') : kind, checks: String(checks), work: work.length === 0 ? '' : JSON.stringify(asWork(work, Date.now() % PLACES)) });
  console.log(`run https://github.com/${repo}/actions/runs/${id}`);
  if (!wait) return 0;
  const logs = mkdtempSync(path.join(tmpdir(), 'runes-check-'));
  mkdirSync(path.join(logs, 'artifacts'));
  console.log(`logs ${logs}`);
  return (await follow(repo, id, commit, logs, work)) ? 0 : 1;
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof NothingRun ? err.message : err.stack);
    process.exitCode = 2;
  }
}
