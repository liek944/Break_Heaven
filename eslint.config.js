import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const SIM_RESTRICTED_GLOBALS = [
  'window',
  'document',
  'navigator',
  'location',
  'history',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'HTMLElement',
  'HTMLCanvasElement',
  'Element',
  'Node',
  'Event',
  'CustomEvent',
  'MouseEvent',
  'TouchEvent',
  'PointerEvent',
  'KeyboardEvent',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'performance',
  'AudioContext',
  'fetch',
  'Image',
  'MutationObserver',
  'ResizeObserver',
  'IntersectionObserver',
  'alert',
  'confirm',
  'prompt',
  'setTimeout',
  'setInterval',
  'clearTimeout',
  'clearInterval',
].map((name) => ({
  name,
  message: `Headless src/sim/ must stay pure TypeScript without browser/DOM global "${name}".`,
}));

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/sim/**'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ['tests/**/*.ts', 'vite.config.ts', 'eslint.config.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['src/sim/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {},
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'pixi.js',
              message: 'Headless src/sim/ must not import pixi.js.',
            },
            {
              name: 'react',
              message: 'Headless src/sim/ must not import react.',
            },
            {
              name: 'react-dom',
              message: 'Headless src/sim/ must not import react-dom.',
            },
          ],
          patterns: [
            {
              group: ['pixi.js/*', 'react/*', 'react-dom/*', '**/render/**', '**/ui/**', '**/platform/**'],
              message: 'Headless src/sim/ must remain isolated from rendering, UI, and platform layers.',
            },
          ],
        },
      ],
      'no-restricted-globals': ['error', ...SIM_RESTRICTED_GLOBALS],
    },
  },
);
