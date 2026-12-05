import { describe, expect, it, vi } from 'vitest';

import { createPendingWork } from '../src/core/pending-work';
import { tick } from './helpers/tick';

describe('pending work', () => {
  it('is idle only once chained tasks have run, and says so once', async () => {
    const work = createPendingWork();
    const onIdle = vi.fn();
    work.onIdle(onIdle);
    work.defer(() => {
      work.defer(() => undefined);
    });
    expect(work.isIdle()).toBe(false);

    await tick();
    expect(work.isIdle()).toBe(true);
    expect(onIdle).toHaveBeenCalledOnce();
  });
});
