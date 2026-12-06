import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { startAgent, type Agent, type Person } from '../evals/harness';

const CLI = fileURLToPath(new URL('../dist/cli.mjs', import.meta.url));
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
const CODE = 'ZX-4821-secret';

const open: Agent[] = [];
const start = async (person: Person, serverArgs?: string[]) => {
  const agent = await startAgent({ person, ...(serverArgs && { serverArgs }) });
  open.push(agent);
  return agent;
};
afterEach(async () => {
  await Promise.all(open.splice(0).map((agent) => agent.close()));
});

const fill = async (agent: Agent) => {
  for (const [path, value] of [
    ['name', 'Ada Lovelace'],
    ['email', 'ada@example.com'],
    ['guests', 2],
    ['checkIn', '2027-03-01'],
    ['checkOut', '2027-03-04'],
    ['accessCode', CODE],
  ] as const) {
    const result = await agent.call('set_field', { path, value });
    expect(result.data).toMatchObject({ accepted: true });
  }
};

describe('over stdio, against the built server', () => {
  it('lists the tools', async () => {
    const agent = await start('approves');
    const described = await agent.call('describe_form');
    expect(described.data).toMatchObject({ title: 'Trip booking' });
    expect(agent.stderr()).toContain('serving "Trip booking" (10 fields)');
  });

  it('fills, validates, requests and submits after the person approves', async () => {
    const agent = await start('approves');
    const early = await agent.call('request_submit');
    expect(early.data).toMatchObject({ ok: false });

    const rejected = await agent.call('set_field', { path: 'guests', value: 12 });
    expect(rejected.data).toMatchObject({ accepted: false, value: 1 });
    await fill(agent);
    expect((await agent.call('validate')).data).toEqual({ valid: true, problems: [] });

    const requested = await agent.call('request_submit');
    expect(requested.data).toMatchObject({ ok: true });
    expect(agent.receipts()).toEqual([]);

    const confirmed = await agent.call('confirm_submit', {
      pendingId: requested.data['pendingId'],
    });
    expect(confirmed.data).toMatchObject({ status: 'submitted' });
    expect(agent.receipts()).toEqual([
      {
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        guests: 2,
        checkIn: '2027-03-01',
        checkOut: '2027-03-04',
        room: 'standard',
        country: 'US',
        currency: 'USD',
        notes: '',
        accessCode: CODE,
        internalNote: 'n/a',
      },
    ]);
    expect(agent.asked).toHaveLength(1);
    expect(agent.asked[0]).toContain('Access code: [redacted]');
  });

  it.each<Person>(['declines', 'cancels', 'forgets to tick', 'absent'])(
    'sends nothing when the person %s',
    async (person) => {
      const agent = await start(person);
      await fill(agent);
      const requested = await agent.call('request_submit');
      const confirmed = await agent.call('confirm_submit', {
        pendingId: requested.data['pendingId'],
      });
      expect(confirmed.data['status']).not.toBe('submitted');
      expect(agent.receipts()).toEqual([]);
    },
  );

  it('keeps the secret out of every answer and out of stderr', async () => {
    const agent = await start('approves');
    await fill(agent);
    const requested = await agent.call('request_submit');
    await agent.call('confirm_submit', { pendingId: requested.data['pendingId'] });
    await agent.call('get_state');
    const everything = agent.results.map((result) => result.text).join('\n') + agent.stderr();
    expect(everything).not.toContain(CODE);
    expect(agent.asked.join('\n')).not.toContain(CODE);
  });

  it('serves a form from a module with --form', async () => {
    const agent = await start('approves', ['--form', fixture('pet-form.mjs')]);
    const described = await agent.call('describe_form');
    expect(described.data).toMatchObject({ title: 'Pet form' });
  });
});

describe('starting the server', () => {
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', timeout: 10_000 });

  it('prints usage and fails with no arguments', () => {
    const result = run();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Usage:');
    expect(result.stdout).toBe('');
  });

  it('prints usage and succeeds for --help', () => {
    const result = run('--help');
    expect(result.status).toBe(0);
    expect(result.stderr).toContain('--demo');
  });

  it('fails clearly when the module is missing', () => {
    const result = run('--form', fixture('missing.mjs'));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('actiform-mcp:');
    expect(result.stdout).toBe('');
  });

  it('refuses a form whose field path is wrong, before any agent connects', () => {
    const result = run('--form', fixture('bad-path-form.mjs'));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Field "nothing" is not in the form');
  });
});
