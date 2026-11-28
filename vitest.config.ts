import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

// Pure Node unit suites (no jsdom / @testing-library/jest-dom startup overhead).
// Files inside NODE_INCLUDE that touch DOM/window/localStorage are routed to jsdom via NODE_DOM_TESTS.
const NODE_INCLUDE = [
  'src/data/**/*.{test,spec}.ts',
  'src/utils/**/*.{test,spec}.ts',
  'src/test/a11y/**/*.{test,spec}.ts',
  'src/test/cheatsheet/**/*.{test,spec}.ts',
  'src/test/data/**/*.{test,spec}.ts',
  'src/test/hooks/**/*.{test,spec}.ts',
  'src/test/methodology/**/*.{test,spec}.ts',
  'src/test/notes/**/*.{test,spec}.ts',
  'src/test/seo/**/*.{test,spec}.ts',
  'src/test/utils/**/*.{test,spec}.ts',
  'src/test/writeup/**/*.{test,spec}.ts',
  'src/test/externalLinks.test.ts',
  'src/test/exam/examCompliance.test.ts',
  'src/test/exam/examPacing.test.ts',
  'src/store/useToastStore.test.ts',
];

const NODE_DOM_TESTS = [
  'src/test/notes/noteDateFormat.test.ts',
  'src/test/utils/deepStorageLoadFailure.test.ts',
  'src/test/utils/pivotCommandUtils.adversarial.test.ts',
  'src/test/utils/protocolRelativeImages.test.ts',
  'src/test/utils/whatsNewDiff.test.ts',
  'src/utils/afterFirstPaint.test.ts',
  'src/utils/audioAlerts.test.ts',
  'src/utils/backupImageProvider.test.ts',
  'src/utils/backupReminder.test.ts',
  'src/utils/chaosEngineering.test.ts',
  'src/utils/helpers.test.ts',
  'src/utils/imageStore.test.ts',
  'src/utils/machinesCsvImport.test.ts',
  'src/utils/notificationEngine.test.ts',
  'src/utils/openInNewTab.test.ts',
  'src/utils/safeLocalStorage.test.ts',
  'src/utils/scanParserUtils.test.ts',
  'src/utils/writeupHtmlExporter.test.ts',
];

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  test: {
    globals: true,
    testTimeout: 60000,
    hookTimeout: 60000,
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          setupFiles: './src/test/setupNode.ts',
          include: NODE_INCLUDE,
          exclude: [...configDefaults.exclude, ...NODE_DOM_TESTS],
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          setupFiles: './src/test/setup.ts',
          include: ['src/**/*.{test,spec}.{ts,tsx}'],
          exclude: [...configDefaults.exclude, ...NODE_INCLUDE],
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom-utils',
          environment: 'jsdom',
          setupFiles: './src/test/setup.ts',
          include: NODE_DOM_TESTS,
          exclude: [...configDefaults.exclude],
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      include: ['src/**/*.{ts,tsx}'],
      // Floors: measured level (stmts 61.9, branches 57.3, funcs 55.7, lines 64.6) rounded down to 5%.
      thresholds: { statements: 60, branches: 55, functions: 55, lines: 60 },
      exclude: ['src/**/*.{test,spec}.{ts,tsx}', 'src/test/**', 'src/data/**', 'src/**/*.d.ts'],
    },
  },
});
