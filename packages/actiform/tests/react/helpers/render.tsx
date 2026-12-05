import { act, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, vi, expect } from 'vitest';

import { tick } from '../../helpers/tick';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: (() => void)[] = [];
// React reports render-phase updates and snapshot loops through console.error.
const errors = vi.spyOn(console, 'error');

afterEach(() => {
  mounted.splice(0).forEach((unmount) => {
    unmount();
  });
  expect(errors).not.toHaveBeenCalled();
  errors.mockClear();
});

/** Runs work, then lets queued microtasks and the resulting renders finish. */
export const settle = (work: () => unknown = () => undefined): Promise<void> =>
  act(async () => {
    work();
    await tick();
  });

export const render = async (ui: ReactNode, { strict = false } = {}) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  let isMounted = true;
  const unmount = () => {
    if (isMounted) {
      isMounted = false;
      act(() => {
        root.unmount();
      });
    }
  };
  mounted.push(unmount);
  await settle(() => {
    root.render(strict ? <StrictMode>{ui}</StrictMode> : ui);
  });
  return { container, unmount };
};
