import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// Every story runs as a test in a real browser: focus and disabled fieldsets behave as
// they do for users, which jsdom does not reproduce.
export default defineConfig({
  plugins: [storybookTest()],
  test: {
    // So that story tests mount twice, as the dev server does.
    setupFiles: ['.storybook/vitest.setup.ts'],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
