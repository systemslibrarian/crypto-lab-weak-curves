import { configDefaults, defineConfig } from 'vitest/config';
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

// base must match the GitHub Pages project subpath:
// https://systemslibrarian.github.io/crypto-lab-weak-curves/
export default defineConfig({
  worker: { format: 'es' as const },
  // The Challenge runs Python inside the page and offers the same games as a download.
  plugins: [
    pyodideAssets(),
    pythonKit({ directory: 'python', fileName: 'weak-curves-python-kit.zip', prefix: 'weak-curves-python-kit' }),
  ],
  base: '/crypto-lab-weak-curves/',
  build: { target: 'es2022' },
  test: {
    // Colocated unit tests only; the Playwright specs in e2e/ are not unit tests.
    include: ['src/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'e2e/**'],
    testTimeout: 60_000,
  },
});
