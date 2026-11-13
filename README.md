# joq.dev

Personal desktop website built with Astro and TypeScript. The working app includes window management, About, a blog, browser-local Notes, and the mini-app launcher.

## Setup

Use the Node.js version in `.node-version` and npm 12.2.2.

```sh
npm ci
npm run dev
```

## Checks

```sh
npm run ci
npm run typecheck
npm test
npm run build
node scripts/check-desktop.mjs
npx playwright install chromium # once after installing dependencies
npm run test:desktop # library unit and mock-host browser tests
```

`npm run preview` serves the production build locally.

## Routes and content

- `/`: desktop with the blog open
- `/about/`: About
- `/blog/`: blog (empty until real articles are added)
- `/notes/`: private scratchpad saved in the visitor’s browser
- `/apps/`: mini-app launcher

The app catalog and article metadata live in `src/site/desktop/catalog.ts`. No sample articles are published. See [the desktop architecture](docs/web-desktop.md) for implementation and verification details.

## Cloudflare Pages

Build with `npm run build`, publish `dist`, and use the Node.js version in `.node-version`.

## Coding-agent and Git hooks

Claude and Codex share Astro-aware edit checks. Husky runs staged-file checks, type checks and tests before commits. Conventional commit messages are required only by the agent hooks. See [hook setup and verification](docs/hooks.md), including the Codex hook trust step. Run `npm run test:hooks` for hook regression tests or `npm run validate` for the full check suite.
