import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/.next/**', '**/.next-*/**', '**/next-env.d.ts', 'coverage/**', '**/dist/**', 'playwright-report/**', 'test-results/**', '.data/**', 'storage/**',
      // Archived Python lab work: a local .venv or pytest-cov HTML report there ships .js files.
      'lab6/**', 'week5/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      'no-console': ['warn', { allow: ['warn', 'error', 'log'] }],
      eqeqeq: ['error', 'smart'],
    },
  },
  {
    files: ['web/**/*.{ts,tsx}', 'changelog/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, '@next/next': nextPlugin },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
  {
    // The frontends are API clients only: no database, domain or server-auth code may be imported.
    files: ['web/**/*.{ts,tsx}', 'changelog/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'mongoose', message: 'Frontends never talk to MongoDB. Call the API instead.' },
            { name: 'mongodb', message: 'Frontends never talk to MongoDB. Call the API instead.' },
            { name: 'next-auth', message: 'Authentication is owned by the API.' },
            { name: 'sharp', message: 'Image processing happens in the API.' },
          ],
          patterns: [{ group: ['@ijb/api', '@ijb/api/*', '**/api/src/**'], message: 'Frontends may only import @ijb/shared. Call the API over HTTP.' }],
        },
      ],
    },
  },
);
