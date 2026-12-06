import { describe, expect, it, vi } from 'vitest';

import { SECRET } from './helpers/fill';
import { connect, type Person } from './helpers/connect';
import { makeSpec } from './helpers/sample-form';

type Connected = Awaited<ReturnType<typeof connect>>;

const fill = async ({ call }: Connected) => {
  await call('set_field', { path: 'name', value: 'Ada Lovelace' });
  await call('set_field', { path: 'email', value: 'ada@example.com' });
  await call('set_field', { path: 'token', value: SECRET });
};

const run = async (connected: Connected) => {
  await fill(connected);
  const requested = await connected.call<{ ok: boolean; pendingId: string }>('request_submit');
  expect(requested.data.ok).toBe(true);
  return connected.call<{ status: string }>('confirm_submit', {
    pendingId: requested.data.pendingId,
  });
};

describe('approval by elicitation', () => {
  it('submits when the person ticks the box and accepts', async () => {
    const onSubmit = vi.fn();
    const person: Person = vi.fn(() => ({ action: 'accept' as const, content: { approve: true } }));
    const result = await run(await connect(makeSpec(onSubmit), person));
    expect(result.data.status).toBe('submitted');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('shows the person the title and values, never the secret, and asks for one unticked box', async () => {
    const seen: { message: string; schema: unknown }[] = [];
    const person: Person = (params) => {
      seen.push(params);
      return { action: 'decline' };
    };
    await run(await connect(makeSpec(), person));
    expect(seen).toHaveLength(1);
    expect(seen[0]?.message).toContain('"Sign up"');
    expect(seen[0]?.message).toContain('Name: "Ada Lovelace"');
    expect(seen[0]?.message).toContain('API token: [redacted]');
    expect(JSON.stringify(seen)).not.toContain(SECRET);
    expect(seen[0]?.schema).toMatchObject({
      type: 'object',
      required: ['approve'],
      properties: { approve: { type: 'boolean', default: false } },
    });
  });

  it.each([
    ['accepts without ticking', { action: 'accept', content: { approve: false } } as const],
    ['declines', { action: 'decline' } as const],
    ['cancels', { action: 'cancel' } as const],
  ])('does not submit when the person %s', async (_name, answer) => {
    const onSubmit = vi.fn();
    const result = await run(await connect(makeSpec(onSubmit), () => answer));
    expect(result.data.status).toBe('declined');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not submit when the client cannot ask anyone', async () => {
    const onSubmit = vi.fn();
    const result = await run(await connect(makeSpec(onSubmit)));
    expect(result.data.status).toBe('no-approval-channel');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not submit when the client fails while asking', async () => {
    const onSubmit = vi.fn();
    const broken: Person = () => {
      throw new Error('dialog crashed');
    };
    const result = await run(await connect(makeSpec(onSubmit), broken));
    expect(result.data.status).toBe('no-approval-channel');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not submit when the person takes longer than the time limit', async () => {
    const onSubmit = vi.fn();
    const slow: Person = () =>
      new Promise((resolve) =>
        setTimeout(() => {
          resolve({ action: 'accept', content: { approve: true } });
        }, 300),
      );
    const result = await run(await connect(makeSpec(onSubmit), slow, { ttlMs: 50 }));
    expect(result.data.status).not.toBe('submitted');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('ignores extra arguments that try to approve', async () => {
    const onSubmit = vi.fn();
    const connected = await connect(makeSpec(onSubmit), () => ({ action: 'decline' }));
    await fill(connected);
    const { data } = await connected.call<{ pendingId: string }>('request_submit');
    const result = await connected.call<{ status: string }>('confirm_submit', {
      pendingId: data.pendingId,
      approve: true,
      approved: true,
      confirmed: 'yes',
      action: 'accept',
    });
    expect(result.data.status).toBe('declined');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('runs the whole flow from fill to submit', async () => {
    const onSubmit = vi.fn();
    const connected = await connect(makeSpec(onSubmit), () => ({
      action: 'accept',
      content: { approve: true },
    }));
    const described = await connected.call<{ fields: { path: string }[] }>('describe_form');
    expect(described.data.fields).toHaveLength(5);
    const bad = await connected.call<{ accepted: boolean }>('set_field', {
      path: 'email',
      value: 'nope',
    });
    expect(bad.data.accepted).toBe(false);
    const early = await connected.call<{ ok: boolean }>('request_submit');
    expect(early.data.ok).toBe(false);
    const status = await run(connected);
    expect(status.data.status).toBe('submitted');
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ email: 'ada@example.com' });
    const state = await connected.call<{ submit: { status: string; pending: unknown } }>(
      'get_state',
    );
    expect(state.data.submit).toMatchObject({ status: 'success', pending: null });
  });
});
