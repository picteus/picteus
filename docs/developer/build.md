# Build

> This document explains how to build and run the application from the source code, but also how to package and distribute it.

## Prerequisites

- Node.js v22.17.1+ with npm — using npm workspaces — for installing dependencies and building the application's components and extensions ;
- Python v3.11+ for building the Python extensions ;
- Java v17+, accessible as the first Java runtime through the `PATH`, when generating the OpenAPI client code for the back-end module ;
- a Docker-compatible runtime, when building the container image.

## Compiling and building

The repository uses npm workspaces — `shared/*`, `back-end`, `front-end`, `electron`, `extensions`, and `skills` — backed by a single root `package-lock.json`. The `docs`, `extensions/sdk/typescript`, and `extensions/instances/*` directories remain standalone packages. Run the following commands from the repository root:

- Run `npm install` — or `npm ci` for a clean reproducible install — to install dependencies and link all internal workspaces into the root `node_modules` directory ;
- Run `npm run prerequisites` to create the `build` symlink, build the `shared/*` workspaces — including TypeSpec code generation —, generate and package the OpenAPI clients, and build the extension SDKs ;
- Run `npm run build` to build all components and extension bundles.

Most of the artifact files are located under the `build` directory, which is a symbolic link pointing to the `electron/build` directory.

## Cleaning

The following commands enable cleaning up the project. They should be run from the root `package.json` file:

- Run the `npm run clean` script for cleaning all artifacts coming from compilation and previous builds across all workspaces and the root directory ;
- Run the `npm run reset` script for resetting the state of the project's files to their git initial state — in particular, this deletes the `node_modules` directories.

## Versions

The versions of the various components are specified through the root `package.json` file via the `config` properties:
- `config.applicationVersion`: the version of the Electron application ;
- `config.backEndVersion`: the version of the back-end application ;
- `config.frontEndVersion`: the version of the front-end application ;
- `config.apiVersion`: the version of the API and its OpenAPI web services contract ;
- `config.sdkVersion`: the version of the SDK.

Whenever changing any of those versions, think of running the `npm run updateVersion` script from the root directory to propagate the version changes to the relevant submodules, which updates the `src/constants.ts` file accordingly and the SDK version and the extensions' dependency version accordingly.

### Back-end (server)

Its source-code and scripts are located under the `back-end` directory.

All the commands specified in that section should be run from the `back-end` subdirectory and all resource locations are expressed from that directory, unless stated otherwise explicitly.

#### Build

- After running `npm install` and `npm run shared:build` from the root folder, run `npm run back-end:prerequisites && npm run back-end:build` from the root folder to generate the OpenAPI clients and build the back-end ;
- To recompile it after having changed its code, run the `npm run build` script.

#### Run

To run the back-end, run the `npm run start` script. The environment variables which have an impact over the execution as well as the commands and parameters are described by running the `npm run start:help` script.

You may access to the SwaggerUI relative the OpenAPI specifications, captured through the JSON `openapi.json` file, open the browser to the [http://localhost:3001/swaggerui](http://localhost:3001/swaggerui) URL, 3001 being the back-end default port.

#### Development

- When changing the database Prisma schema:
  - run the `npm run prisma:generate` script to regenerate the Prisma client code,
  - then run the `npm run prisma:update` script to update the schema of the startup database file `database.db` and to add the new SQL migration script in the `prisma/migrations` directory (in case of a synchronization issue with the schema migration, read this article [Make Prisma Ignore a Migration Change](https://echobind.com/post/make-prisma-ignore-a-migration-change)),
  - and then run the `npm run prisma:seed` script to update the `settings` table value startup database file `database.db` with its settings set to the latest version of the migration.

- When changing the OpenAPI contract, run the `openApi:generateOpenApi` script to regenerate the `openapi.json` file.
  - Run `npm --prefix docs run gen-api-docs` from the repository root to regenerate the Docusaurus API reference from that file.
  - Think of updating the `config.apiVersion` property.
  - The `npm run openApi:typeScript:generateAndPackage` script generates the TypeScript OpenAPI client library into the directory `../generated/openapi/typescript-fetch`.
  - The `npm run openApi:python:generateAndPackage` script generates the Python OpenAPI client library into the directory `../generated/openapi/python`.
  - The `npm run openApi:generateAndPackage` script generates the 2 previous packages.

- Whenever the database schema changes, a file in the `secrets` or `assets` directory changes, run the `npm run build:copy` script to update the Electron application `dist` directory.

#### API web services client library publication

To publish a new version of the API web services client libraries — [`@picteus/ws-client`](https://www.npmjs.com/package/@picteus/ws-client) on npm and [`picteus-ws-client`](https://pypi.org/project/picteus-ws-client/) on PyPI —, run the `npm run wsClient:publish` script after having built the libraries via the previous `openApi:generateAndPackage` script:
- for publishing the Node.js package on npm, use the `npm login --scope=@koppasoft` command to log in first ;
- for publishing the Python package on PyPI, declare an API token at https://pypi.org/manage/account/token/ beforehand.

### Extensions

The SDKs and extensions and scripts are located in the `extensions` directory and the commands in the rest of this section should be run from that directory:
- the SDKs are in the `sdk` subdirectory ;
- the extensions are in the `instances` subdirectory.

For building the SDKs and extensions:
- run the `npm run sdk:build` script to build the SDKs ;
- run the `npm run instances:build` script to build the extensions ;
- run the `npm run build` script to build both ;
- run the `npm run schemas` script to regenerate `docs/static/jsonschema/manifest-v7.schema.json` and `docs/static/jsonschema/recipe-v2.schema.json` from `back-end/openapi.json`.

For running SDK automated tests:
- TypeScript SDK: run `npm test` from `extensions/sdk/typescript` ;
- Python SDK: run `python3 -m unittest discover -s tests` from `extensions/sdk/python` using the SDK virtual environment.

When a new version should be applied to all extensions, run the `npm run incrementVersion` script to increment their minor version.

### SDKs publication

To publish a new version of the SDKs — [`@picteus/extension-sdk`](https://www.npmjs.com/package/@picteus/extension-sdk) on npm and [`picteus-extension-sdk`](https://pypi.org/project/picteus-extension-sdk) on PyPI —, run the `npm run sdk:publish` script after having built the SDKs via the `sdk:public:build` script:
- for publishing the Node.js SDK package on npm, use the `npm login --scope=@koppasoft` command to log in first ;
- for publishing the Python SDK package on PyPI, declare an API token at https://pypi.org/manage/account/token/ beforehand.

### Front-end (web)

Its source-code and scripts are located under the `front-end` directory.

All the commands specified in that section should be run from the `front-end` subdirectory and all resource locations are expressed from that directory, unless stated otherwise explicitly.

#### Build

- After running `npm install` and `npm run prerequisites` from the root folder, run `npm run front-end:build` from the root folder — or `npm run build` from the `front-end` directory ;
- To recompile it after having changed its code, run the `npm run build` script ;
- To lint the front-end code, run `npm run lint` — from either the `front-end` directory or the root folder.

#### Run

To run the front-end component, run the `npm run start` script.

### Shared

Its source-code and scripts are located under the `shared` directory. It comprises four submodules:
- `shared/core`: core TypeScript utilities and shared data structures ;
- `shared/back-end`: Node.js code shared between the "back-end" and "electron" modules ;
- `shared/front-end`: front-end components and utilities shared with the "electron" module ;
- `shared/specification-factory`: TypeSpec grammar specifications and multi-language code generation factory for ViewKit schemas and React views, Intent models and schemas, generation parameter roles (`src/generation/index.tsp`), and extension SDK shared models (`src/sdk/index.tsp`).

- To build all shared submodules, run the `npm run shared:build` script from the root directory.
- To compile ViewKit, Intents, generation parameter roles, and SDK grammars and run code generation or tests independently, navigate to `shared/specification-factory` and run `npm run build` or `npm run test`.

### Electron

Its source-code and scripts are located under the `electron` directory.

- Run the `npm run start` script to start it on the local machine.
- Run the `npm run build` script to build it for the same target OS as the hosting machine, which outputs a runnable artifact inside the `dist` directory.
- Run the `npm run package` script to package it for the same target OS as the hosting machine.

### Container image

The container image specifications are classically defined through the `Dockerfile` file and the ignored files through the `.dockerignore` file.

#### Build

To build the container image of the back-end application via Docker, which also embeds the front-end application, run the `npm run docker:build` script from the root directory, which creates an image with the `koppasoft/picteus:latest` tag.

#### Publish

To publish a new version of the container image, run the `npm run docker:publish` script from the root directory, which pushes it against Docker Hub.

#### Run

Refer to [container.md](../manual/container.md) for running the container.

## Packaging and distributing

Refer to the [repository secrets](./ci-cd.md#repository-secrets) section of the CI / CD guide for the full definition and usage of the secrets and environment variables required during packaging, distribution, and deployment.

On all OSes, the `PICTEUS_CHROME_EXTENSIONS_TOKEN` environment variable must be set so that the build can access the private GitHub repository containing the Chrome extensions.

The Electron application:
1. is packaged via the `npm run package` script: this invokes the previously mentioned Electron `package` npm script ;
2. is distributed via the `npm run distribute` script — which also invokes the previous one —, which signs, zips, and notarizes the application distribution package on macOS. When run on macOS, the `MACOS_APPLICATION_CERTIFICATE_BASE64_CONTENT`, `MACOS_APPLICATION_CERTIFICATE_PASSWORD`, and `MACOS_NOTARIZE_APPLICATION_PASSWORD` environment variables must be set — see [repository secrets](./ci-cd.md#repository-secrets) ;
3. is deployed via the `npm run deploy` script, which uploads the previously generated application distribution package: the `gcloud login` command should have been run beforehand, with GCP credentials having permissions over the destination GCS bucket, or with the `CLOUDSDK_AUTH_CREDENTIAL_FILE_OVERRIDE` environment variable set with the contents of a GCP service account key with write permissions over the GCS bucket — matching `GCP_GCS_SERVICE_ACCOUNT_CREDENTIALS` in [repository secrets](./ci-cd.md#repository-secrets).
