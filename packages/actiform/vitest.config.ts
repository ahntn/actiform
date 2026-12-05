import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // React tests opt in to a DOM with a `@vitest-environment jsdom` comment.
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
