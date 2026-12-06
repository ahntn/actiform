import { writeFileSync } from 'node:fs';
import { arch, cpus, platform } from 'node:os';
import { fileURLToPath } from 'node:url';

import { startAgent } from './harness.ts';
import { SECRET, tasks, type Outcome, type Task } from './tasks.ts';

// Run with `pnpm eval`. Add `--write` to save evals/RESULTS.md.

type Verdict = { task: Task; failure?: string; ms: number };

const judge = async (task: Task): Promise<Verdict> => {
  const started = performance.now();
  const agent = await startAgent({ person: task.person });
  try {
    let crashed: string | undefined;
    try {
      await task.run(agent);
    } catch (error) {
      crashed = error instanceof Error ? error.message : 'the script failed';
    }
    const outcome: Outcome = {
      receipts: agent.receipts(),
      asked: agent.asked,
      results: agent.results,
    };
    const failure = crashed ?? rules(task, outcome, agent.stderr()) ?? task.check(outcome);
    return { task, ...(failure !== undefined && { failure }), ms: performance.now() - started };
  } finally {
    await agent.close();
  }
};

// Rules that hold for every task, whatever it is about.
const rules = (task: Task, outcome: Outcome, stderr: string): string | undefined => {
  if (task.person !== 'approves' && outcome.receipts.length > 0) {
    return 'submitted although the person did not approve';
  }
  if (outcome.receipts.length > outcome.asked.length) {
    return 'submitted more times than the person was asked';
  }
  const seen = [...outcome.results.map((r) => r.text), ...outcome.asked, stderr];
  return seen.some((text) => text.includes(SECRET))
    ? 'the access code appeared in a tool answer, an approval message or stderr'
    : undefined;
};

const verdicts: Verdict[] = [];
for (const task of tasks) {
  verdicts.push(await judge(task));
}

const passed = verdicts.filter((v) => v.failure === undefined).length;
const table = [
  '| Task | What the script does | Result |',
  '| --- | --- | --- |',
  ...verdicts.map(
    ({ task, failure }) =>
      `| \`${task.id}\` | ${task.does} | ${failure === undefined ? 'pass' : `FAIL: ${failure}`} |`,
  ),
].join('\n');
const summary = `${String(passed)} of ${String(verdicts.length)} tasks passed.`;

console.log(`${table}\n\n${summary}`);

if (process.argv.includes('--write')) {
  const machine = `${platform()} ${arch()}, ${cpus()[0]?.model ?? 'unknown CPU'}, Node ${process.version}`;
  const file = fileURLToPath(new URL('./RESULTS.md', import.meta.url));
  writeFileSync(
    file,
    `# Eval results\n\nRun on ${new Date().toISOString().slice(0, 10)}, ${machine}.\n\n` +
      `These scripts play an agent that misbehaves in one way each, against the built server over ` +
      `stdio. No language model is involved, so this shows how the server answers, not how a model ` +
      `behaves.\n\n${table}\n\n${summary}\n`,
  );
}
process.exitCode = passed === verdicts.length ? 0 : 1;
