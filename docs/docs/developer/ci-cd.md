# Continuous integration (CI) & deployment (CD)

This document provides information about the automated CI / CD pipelines and scripts used for managing, building, testing, packaging, and releasing the application components.

---

## CI / CD npm scripts

The root `package.json` file defines dedicated npm scripts for automating the build, validation, packaging, and deployment pipelines across all application components.

All CI/CD automation scripts adhere to a unified naming convention using the `:ci` suffix (formatted as `<action>:<component>:ci`). These scripts should be used to automate pipeline workflows in continuous integration environments and avoid reliance on interactive or platform-specific local developer configurations:

### 1. Back-end pipeline

- **`npm run install:back-end:ci`**: installs only the back-end workspace subset — `@picteus/specification-factory`, `@picteus/shared-core`, `@picteus/shared-back-end`, `@picteus/back-end`, and `@picteus/extension` — from the root `package-lock.json` via scoped `npm ci` ;
- **`npm run prerequisites:back-end:ci`**: initializes the `build/` symlink, compiles `@picteus/specification-factory`, `@picteus/shared-core`, and `@picteus/shared-back-end`, generates and packages the OpenAPI clients, and builds the extension SDKs ;
- **`npm run build:back-end:ci`**: generates the Prisma ORM client artifacts and compiles the back-end TypeScript source code ;
- **`npm run test:back-end:ci`**: runs the back-end automated test suite in non-interactive CI mode.

### 2. Electron desktop pipeline

- **`npm run prerequisites:electron:ci`**: runs `npm run prerequisites` — after `npm ci` has installed all workspaces at the root — to initialize the `build/` symlink, build the `shared/*` workspaces, generate and package the OpenAPI clients, and build the extension SDKs ;
- **`npm run build:electron:ci`**: builds the back-end, extensions, front-end, and Electron desktop application ;
- **`npm run distribute:electron:ci`**: packages, signs, and notarizes the desktop distribution bundle for the target operating system ;
- **`npm run deploy:electron:ci`**: uploads and releases the signed distribution package to cloud storage.

### 3. Docker container pipeline

- **`npm run prerequisites:docker:ci`**: initializes the `build/` symlink, builds the `shared/*` workspaces, generates the OpenAPI clients, builds the extensions, and builds the front-end web distribution required for embedding inside the container ;
- **`npm run build:docker:ci`**: executes the container image build via Docker ;
- **`npm run deploy:docker:ci`**: pushes the tagged container image to Docker Hub.

---

## GitHub Actions

The repository defines automated CI workflows using GitHub Actions:
- **Back-end CI** via `.github/workflows/back-end.yml`: installs scoped back-end workspace dependencies, builds prerequisites and source code, and executes unit tests on pull requests and commits to the `master` branch ;
- **Electron CI** via `.github/workflows/electron.yml`: installs all workspace dependencies via `npm ci`, then builds, codesigns, notarizes, and deploys multi-platform desktop releases.

### Simulating workflows locally with `act`

You can simulate the GitHub Actions execution locally using [act](https://github.com/nektos/act):

- **Back-end CI workflow**:
  ```bash
  act --workflows .github/workflows/back-end.yml --container-architecture linux/amd64 -P macos-26=catthehacker/ubuntu:act-latest
  ```
- **Electron CI workflow**:
  ```bash
  act --workflows .github/workflows/electron.yml --container-architecture linux/amd64 -P macos-26=catthehacker/ubuntu:act-latest
  ```

#### Useful `act` execution flags
- Use `--bind` to avoid copying the workspace to the container on every run, which saves time when handling many dependencies ;
- For the back-end workflow, pass `--env skip="true"` to bypass the `prerequisites:back-end:ci` step when prerequisite artifacts are already built.
