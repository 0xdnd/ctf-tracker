import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'dist-tauri/**',
      'src-tauri/**',
      'node_modules/**',
      'promo-*/**',
      'design-preview/**',
      'ctftracker.com-audit/**',
      'coverage/**',
      'scripts/*.py',
      // Local tool directories that are not part of the repo
      '.claude/**',
      '.agents/**',
      '.kilo/**',
      'docs/**',
      'scratch/**',
      'second-brain/**',
      'tools/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-require-imports': 'warn',
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      'jsx-a11y/click-events-have-key-events': 'warn',
      'jsx-a11y/no-static-element-interactions': 'warn',
      'jsx-a11y/no-autofocus': 'warn',
      'jsx-a11y/label-has-associated-control': 'warn',
      'no-useless-escape': 'warn',
      'no-empty': 'warn',
      'jsx-a11y/interactive-supports-focus': 'warn',
      'jsx-a11y/no-noninteractive-element-interactions': 'warn',
      'jsx-a11y/media-has-caption': 'warn',
      'jsx-a11y/no-noninteractive-tabindex': 'warn',
      'no-irregular-whitespace': 'warn',
      'no-extra-boolean-cast': 'warn',
      'prefer-const': 'warn',
      'jsx-a11y/no-redundant-roles': 'warn',
      'jsx-a11y/no-interactive-element-to-noninteractive-role': 'warn',
      'no-control-regex': 'warn',
    },
  },  {
    // CommonJS build scripts legitimately use require().
    files: ['**/*.cjs'],
    languageOptions: { globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Store slices import helpers back from ctfStore.ts; loading a slice first would hit a TDZ error.
    // Only the store assembly may import them.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/store/ctfStore.ts', 'src/store/ctfStoreTypes.ts', 'src/store/slices/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['**/store/slices/*', './slices/*'], message: 'Import the store from src/store/useCtfStore, not a slice.' }],
      }],
    },
  },
);
