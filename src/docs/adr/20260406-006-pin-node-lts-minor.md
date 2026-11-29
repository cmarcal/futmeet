# Pin Node to the current LTS minor in Docker, CI and engines

* Status: accepted (the Dockerfile it pinned is gone; the pin now applies to `.nvmrc`, `engines` and the CI `setup-node` steps)
* Date: 2026-11-28
* Branch/PR: chore/fm-67 (refs #67)

## Context and Problem Statement

The Dockerfiles used `node:26-alpine` and `ci.yml` used `node-version: '26'`, floating on the whole 26 line. Issue #67 states 26 is not an LTS line. Checked against https://nodejs.org/dist/index.json on 2026-11-28: Node 26 entered LTS ("Lithium") with v26.13.0 on 2026-10-28, so it is the current LTS line, and 24 ("Krypton") is the previous one. Which version do we pin, how tightly, and how do we keep every place in sync?

## Decision Drivers

* Production runs an LTS line
* Reproducible builds: a floating major lets a new minor change CI or the image silently
* One source of truth that a test can enforce
* No churn: the toolchain is already built and tested on 26

## Considered Options

* Option 1 - Stay on 26 (now LTS), pin to the minor `26.13`, add `engines`, enforce sync with a test
* Option 2 - Downgrade to 24 (previous LTS)
* Option 3 - Pin an exact patch (`26.13.1`)

## Decision Outcome

Chosen option: **Option 1**. The premise of the issue is out of date, so the lines stay on 26, but the floating major goes away.

* Dockerfiles: `node:26.13-alpine`. CI: `node-version: '26.13'` in every `setup-node` step. Both receive 26.13.x security patches without edits.
* Root `package.json`: `"engines": { "node": ">=26.13.0 <27" }`.
* `.nvmrc` stays `26` because `verify` compares majors only.
* `packages/sensors/src/__tests__/node-version-sync.test.mjs` fails if the Dockerfiles, CI, `engines` and `.nvmrc` disagree or the major is not even-numbered.
* Moving to the next LTS is a one-line bump in each place; the test lists them.

### Positive Consequences

* Predictable image and CI Node, still receiving patch releases
* Drift between Docker, CI and engines fails the test sensor

### Negative Consequences

* The minor must be bumped by hand to move to a newer 26.x minor
* The Docker build on 26.13 was not run in the authoring environment (no Docker daemon); CI exercises the same pin

## Pros and Cons of the Options

### Option 1 - Pin the 26.13 minor

* Good, because no runtime change and patches still flow
* Bad, because a manual bump is needed for new minors

### Option 2 - Downgrade to 24

* Good, because 24 is longer-tested
* Bad, because it downgrades a working toolchain for no gain; 26 is LTS too

### Option 3 - Exact patch

* Good, because fully reproducible
* Bad, because security patches need a PR every time
