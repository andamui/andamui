# Contributing to andamui

Open an issue before you start a new component, a new feature, or support for another standard, so that the design is agreed first. Small fixes can go straight to a pull request.

Report security problems through [SECURITY.md](SECURITY.md) and keep them out of public issues.

## Setup

Install the Node.js version in [`.node-version`](.node-version) and the pnpm version in the `packageManager` field of [`package.json`](package.json). Then run:

```bash
pnpm install
pnpm dev
```

## Checks

Every pull request runs these checks. Run them locally before you push:

```bash
pnpm lint
pnpm lint:ds
pnpm typecheck
pnpm build
pnpm registry:verify
pnpm registry:install
```

- `lint:ds` checks the Tailwind classes and styles of the published sources.
- `registry:verify` checks the built registry, including that each item declares every npm package it imports. It needs the output of `pnpm build`.
- `registry:install` installs each item in a new application and type-checks it. Pass item names to test only those items.

## Code

- Files are kebab-case and start with the name of their component.
- Files that end in `-core` hold framework-agnostic logic. They contain no React imports.
- Files that end in `-demo.tsx` show a component in the development app, through their default export. They stay out of `registry.json`.
- User-facing strings have English defaults and can be overridden through the `i18n` prop.
- "Extension" refers to the extension mechanism of a standard. "Feature" refers to andamui code that plugs into a component.
- Every new source file under `registry/` starts with this header, with the current year:

  ```ts
  // Copyright 2026 The andamui Authors
  // SPDX-License-Identifier: Apache-2.0
  ```

- An item refers to another item of this registry as `@andamui/<item>` in `registryDependencies`, so that both install at the same version.
- Implementations are original work, written from the specification of the standard. If you include third-party code, say so in the pull request, keep its license notice, and add it to [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Pull requests

- Work on a branch and open a pull request against `main`.
- Write the title in English as a [Conventional Commit](https://www.conventionalcommits.org), with the registry item as the scope when one applies: `<type>(<item>): <description>`.
- Pull requests are squashed. The title becomes the commit message on `main`.
- With your first pull request, add yourself to the end of [AUTHORS](AUTHORS).

## Releases

The whole registry shares one version, which follows [Semantic Versioning](https://semver.org). Pull request titles decide the next one:

- `fix` raises the patch version.
- `feat` raises the minor version.
- A `!` before the colon marks a breaking change and raises the major version. Before `1.0.0` it raises the minor version.

A change is breaking when it renames or removes an item, a file, an export, a prop or an `i18n` key.

A release pull request stays open with the next version and its changelog, built from those titles. Merging it publishes the release. Published versions are final, and every correction ships as a new version.

## Sign your commits

Contributions are accepted under the [Apache License 2.0](LICENSE). Every commit carries a `Signed-off-by` line, which certifies that you have the right to submit the work under the [Developer Certificate of Origin](https://developercertificate.org).

Git adds the line with the `-s` option:

```bash
git commit -s
```

To add it to the commits already on your branch:

```bash
git rebase --signoff origin/main
```

The name and email address in this line become public. GitHub offers a [private `noreply` address](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-email-preferences/setting-your-commit-email-address) if you prefer to keep yours out of the history.
