# Agent guidance

## Project

- This repository contains a Webapp3 plugin built with TypeScript, Vite, and
  `@pexip/plugin-api`.
- Keep changes reusable, and adapt implementations to the plugin requirements.
- The plugin entry point is `src/index.ts`; its Vitest test is
  `src/index.test.ts`. TypeScript uses strict checking (`tsconfig.json`).
- Root configuration files define Vite, ESLint, and Prettier settings.
  `.github/workflows/` contains the CI and release workflows.

For supported runtime versions, check the `engines` field in
[`package.json`](./package.json); for versions tested in CI, check
[`.github/workflows/`](./.github/workflows/).

## Commands

- `npm start` — start the development server. See the README for environment
  setup and server details.
- `npm test` — run tests with Vitest.
- `npm run lint` — lint with ESLint.
- `npm run format` — format files in place with Prettier.
- `npm run format:check` — check formatting without writing changes.
- `npm run build` — type-check with `tsc`, then create the production build in
  `dist/`.

## Change guidance

- Keep plugin implementation in `src/` and add or update colocated `*.test.ts`
  tests for behavior changes.
- Preserve the existing TypeScript, ESLint, and Prettier conventions.
- Run the relevant checks above; CI runs lint, formatting check, tests, and
  build.
- Use the README as the source of truth for setup, environment variables, and
  deployment instructions; avoid duplicating those details here.
- For Pexip product behavior, plugin API, compatibility, or deployment details,
  consult the [Pexip documentation](https://docs.pexip.com/) and
  [Developer Portal](https://developer.pexip.com/); do not infer product
  requirements from repository defaults alone.
