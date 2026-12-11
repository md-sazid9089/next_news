import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTs,
  {
    // The admin previews arbitrary uploads (including blob: URLs), which next/image cannot optimise.
    files: ['src/admin/**/*.tsx'],
    rules: { '@next/next/no-img-element': 'off' },
  },
  {
    ignores: ['.next/**', 'src/migrations/**', '.vercel/**', '.pnpm-store/**', 'node_modules/**', 'next-env.d.ts', 'test-results/**', 'playwright-report/**', 'references/**'],
  },
];

export default config;
