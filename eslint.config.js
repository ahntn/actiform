import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import storybook from 'eslint-plugin-storybook';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist/', '**/storybook-static/', '.claude/']),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        project: [
          'packages/*/tsconfig.json',
          'packages/*/tsconfig.core.json',
          'apps/*/tsconfig.json',
        ],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      curly: 'error',
      'func-style': ['error', 'expression'],
    },
  },
  storybook.configs['flat/recommended'],
  {
    // The core entry is used without React, so nothing in it may reach React.
    files: ['packages/actiform/src/core/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react/*', 'react-dom', 'react-dom/*', '**/react/**'],
              message: 'src/core must not depend on React.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/bench/**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        performance: 'readonly',
        URL: 'readonly',
        gc: 'readonly',
        document: 'readonly',
        setImmediate: 'readonly',
      },
    },
  },
);
