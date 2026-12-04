import { describe, expect, it } from 'vitest';

describe('entries', () => {
  it('loads every source entry without a DOM', async () => {
    const entries = await Promise.all([
      import('../src/core/index'),
      import('../src/react/index'),
      import('../src/zod/index'),
    ]);

    expect(entries).toHaveLength(3);
    expect(typeof document).toBe('undefined');
  });
});
