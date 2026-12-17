import { describe, expect, it } from 'vitest';

import rootReadme from '../../../../README.md?raw';
import packageReadme from '../../README.md?raw';
import coreExample from './core.ts?raw';
import quickstartExample from './quickstart.tsx?raw';
import reactExample from './react.tsx?raw';
import zodExample from './zod.ts?raw';

// The example files are type-checked and run. This keeps the READMEs identical to them.
const examples = [coreExample, quickstartExample, reactExample, zodExample];
const codeBlocks = (markdown: string) =>
  Array.from(markdown.matchAll(/^```tsx?\n(.*?)^```$/gms), (match) => match[1]);

describe('README code', () => {
  it.each([
    ['README.md', rootReadme],
    ['packages/actiform/README.md', packageReadme],
  ])('every TypeScript block in %s is a checked example', (_name, markdown) => {
    const blocks = codeBlocks(markdown);

    expect(blocks.length).toBeGreaterThan(0);
    blocks.forEach((block) => {
      expect(examples).toContain(block);
    });
  });
});
