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

- **`npm run install:docker:ci`**: installs only the workspaces required for building the container prerequisites from the root `package-lock.json` via scoped `npm ci` ;
- **`npm run prerequisites:docker:ci`**: initializes the `build/` symlink, builds the `shared/*` workspaces, generates the OpenAPI clients, builds the extensions, and builds the front-end web distribution required for embedding inside the container ;
- **`npm run build:docker:ci`**: executes the container image build via Docker ;
- **`npm run deploy:docker:ci`**: pushes the tagged container image to Docker Hub.

### 4. OpenAPI client libraries pipeline

- **`npm run install:ws-client:ci`**: installs only the `@picteus/back-end` workspace from the root `package-lock.json` via scoped `npm ci` ;
- **`npm run build:ws-client:ci`**: generates and packages the TypeScript and Python OpenAPI client libraries ;
- **`npm run publish:ws-client:ci`**: publishes [`@picteus/ws-client`](https://www.npmjs.com/package/@picteus/ws-client) on npm and [`picteus-ws-client`](https://pypi.org/project/picteus-ws-client/) on PyPI.

### 5. SDKs pipeline

- **`npm run install:sdk:ci`**: installs only the `@picteus/specification-factory`, `@picteus/back-end`, and `@picteus/extension` workspaces from the root `package-lock.json` via scoped `npm ci` ;
- **`npm run prerequisites:sdk:ci`**: builds the specification factory — generating the TypeSpec models — and generates and packages the OpenAPI client libraries ;
- **`npm run build:sdk:ci`**: stages, renames, and builds the public TypeScript and Python SDKs into `tmp/publicsdk/` ;
- **`npm run publish:sdk:ci`**: publishes [`@picteus/extension-sdk`](https://www.npmjs.com/package/@picteus/extension-sdk) on npm and [`picteus-extension-sdk`](https://pypi.org/project/picteus-extension-sdk) on PyPI from `tmp/publicsdk/`.

---

## GitHub Actions

The repository defines automated CI workflows using GitHub Actions:
- **Back-end CI** via `.github/workflows/back-end.yml`: installs scoped back-end workspace dependencies, builds prerequisites and source code, and executes unit tests on pull requests and commits to the `master` branch ;
- **Electron CI** via `.github/workflows/electron.yml`: installs all workspace dependencies via `npm ci`, then builds, codesigns, notarizes, and deploys multi-platform desktop releases ;
- **Docker CI** via `.github/workflows/docker.yml`: triggered manually via `workflow_dispatch`, installs scoped workspace dependencies via `install:docker:ci`, builds the prerequisites, extensions, and front-end via `prerequisites:docker:ci`, builds the Docker image via `build:docker:ci`, logs in to Docker Hub, and publishes the tagged image via `deploy:docker:ci` — requiring the `PICTEUS_CHROME_EXTENSIONS_TOKEN`, `DOCKERHUB_USERNAME`, and `DOCKERHUB_TOKEN` repository secrets ;
- **OpenAPI Client Libraries CI** via `.github/workflows/ws-client.yml`: triggered manually via `workflow_dispatch`, installs scoped `@picteus/back-end` workspace dependencies, generates and packages the OpenAPI client libraries via `openApi:generateAndPackage`, and publishes [`@picteus/ws-client`](https://www.npmjs.com/package/@picteus/ws-client) on npm and [`picteus-ws-client`](https://pypi.org/project/picteus-ws-client/) on PyPI via `wsClient:publish` — requiring the `NODE_AUTH_TOKEN` and `TWINE_PASSWORD` repository secrets ;
- **SDKs CI** via `.github/workflows/sdk.yml`: triggered manually via `workflow_dispatch`, installs scoped `@picteus/specification-factory`, `@picteus/back-end`, and `@picteus/extension` workspace dependencies, generates the TypeSpec models and OpenAPI clients, builds the public SDKs via `sdk:public:build`, and publishes [`@picteus/extension-sdk`](https://www.npmjs.com/package/@picteus/extension-sdk) on npm and [`picteus-extension-sdk`](https://pypi.org/project/picteus-extension-sdk) on PyPI via `sdk:publish` — requiring the `NODE_AUTH_TOKEN` and `TWINE_PASSWORD` repository secrets.

### Repository secrets

The following GitHub Actions repository secrets must be configured for the workflows above — note that the built-in `GITHUB_TOKEN` is provisioned automatically by GitHub Actions and does not need manual setup. When running the corresponding npm scripts locally outside GitHub Actions, the matching environment variable must be defined in the local environment — using the same name as the secret unless a different runtime variable is noted below:

| Secret | Workflow | Definition & usage |
| --- | --- | --- |
| `PICTEUS_CHROME_EXTENSIONS_TOKEN` | `electron.yml`, `docker.yml` | GitHub personal access token — PAT — with read access to the private GitHub repository containing the Chrome extensions. Required on all OSes to configure Git authentication before building the extensions. |
| `MACOS_APPLICATION_CERTIFICATE_BASE64_CONTENT` | `electron.yml` | Base64-encoded content of the macOS "Developer ID Application" certificate in `.p12` format — obtained via `base64 -i <certificate.p12>`. Imported into a temporary keychain to code-sign macOS builds. |
| `MACOS_APPLICATION_CERTIFICATE_PASSWORD` | `electron.yml` | Password unlocking the `.p12` application certificate above, used when importing the certificate into the macOS keychain for code-signing. |
| `MACOS_NOTARIZE_APPLICATION_PASSWORD` | `electron.yml` | [Apple application-specific password](https://discussions.apple.com/thread/254805086?sortBy=rank) associated with the `Picteus` entry, used by `notarytool` to notarize the macOS distribution archive. |
| `GCP_GCS_SERVICE_ACCOUNT_CREDENTIALS` | `electron.yml` | JSON key of a Google Cloud Platform service account with write permissions on the destination Google Cloud Storage bucket, used to authenticate `gcloud` when deploying release artifacts and update feeds. |
| `DOCKERHUB_USERNAME` | `docker.yml` | Docker Hub username used by `docker/login-action` to authenticate before pushing the container image. |
| `DOCKERHUB_TOKEN` | `docker.yml` | Docker Hub personal access token with write permissions on the `koppasoft/picteus` repository, used by `docker/login-action` to push the container image. |
| `NODE_AUTH_TOKEN` | `ws-client.yml`, `sdk.yml` | npm access token with publish permissions for the `@picteus` scope, mapped to `NODE_AUTH_TOKEN` to publish [`@picteus/ws-client`](https://www.npmjs.com/package/@picteus/ws-client) and [`@picteus/extension-sdk`](https://www.npmjs.com/package/@picteus/extension-sdk) on npm. |
| `TWINE_PASSWORD` | `ws-client.yml`, `sdk.yml` | PyPI API token — created at `https://pypi.org/manage/account/token/` —, passed alongside `TWINE_USERNAME=__token__` to `twine upload` to publish [`picteus-ws-client`](https://pypi.org/project/picteus-ws-client/) and [`picteus-extension-sdk`](https://pypi.org/project/picteus-extension-sdk) on PyPI. |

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
- **Docker CI workflow**:
  ```bash
  act workflow_dispatch --workflows .github/workflows/docker.yml --container-architecture linux/amd64 -s PICTEUS_CHROME_EXTENSIONS_TOKEN="<github-pat>" -s DOCKERHUB_USERNAME="<dockerhub-user>" -s DOCKERHUB_TOKEN="<dockerhub-token>"
  ```
- **OpenAPI Client Libraries CI workflow**:
  ```bash
  act workflow_dispatch --workflows .github/workflows/ws-client.yml --container-architecture linux/amd64 -s NODE_AUTH_TOKEN="<npm-token>" -s TWINE_PASSWORD="<pypi-token>"
  ```
- **SDKs CI workflow**:
  ```bash
  act workflow_dispatch --workflows .github/workflows/sdk.yml --container-architecture linux/amd64 -s NODE_AUTH_TOKEN="<npm-token>" -s TWINE_PASSWORD="<pypi-token>"
  ```

#### Useful `act` execution flags
- Use `--bind` to avoid copying the workspace to the container on every run, which saves time when handling many dependencies ;
- For the back-end workflow, pass `--env skip="true"` to bypass the `prerequisites:back-end:ci` step when prerequisite artifacts are already built.
