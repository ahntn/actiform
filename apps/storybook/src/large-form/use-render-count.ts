import { useEffect, useRef, type RefObject } from 'react';

import type { RenderTally } from './render-tally';

/**
 * Counts one component's committed renders and writes the number into an element, so
 * showing the count does not itself cause a render.
 */
export const useRenderCount = (id: string, tally: RenderTally): RefObject<HTMLElement | null> => {
  const output = useRef<HTMLElement>(null);
  const count = useRef(0);
  const counted = useRef<object>(null);
  // A new object per render. StrictMode runs the mount effect twice with the same one.
  const render = {};
  useEffect(() => {
    if (counted.current === render) {
      return;
    }
    counted.current = render;
    count.current += 1;
    if (count.current > 1) {
      tally.add(id);
    }
    if (output.current) {
      output.current.textContent = String(count.current);
    }
  });
  return output;
};
