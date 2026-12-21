# Uses the official Node.js 22 LTS slim image
FROM node:22-slim

LABEL org.opencontainers.image.authors="Édouard Mercier, KoppaSoft"
LABEL description="An image of the Picteus API back-end server and its front-end web application UI."
LABEL version="0.20.0"

# Installs OpenSSL
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/* /tmp/*
# This is required for the Python runtime, which is not able to find the CA certificates otherwise
ENV SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt

# Copies the prepared files
ARG buildDirectoryName=build
ARG backendDirectoryName=back-end
ARG frontendDirectoryName=front-end
ENV buildDirectoryName=${buildDirectoryName}
ENV backendDirectoryName=${backendDirectoryName}
ENV frontendDirectoryName=${frontendDirectoryName}

WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/core ./shared/core
COPY shared/back-end ./shared/back-end
COPY shared/front-end/package.json ./shared/front-end/package.json
COPY shared/specification-factory/package.json ./shared/specification-factory/package.json
COPY front-end/package.json ./front-end/package.json
COPY electron/package.json ./electron/package.json
COPY extensions/package.json ./extensions/package.json
COPY skills/package.json ./skills/package.json
COPY ${backendDirectoryName}/package.json ${backendDirectoryName}/gulpfile.mjs ${backendDirectoryName}/tsconfig.json ${backendDirectoryName}/package-pruning.json ${backendDirectoryName}/database.db ./${backendDirectoryName}/
COPY ${backendDirectoryName}/assets ./${backendDirectoryName}/assets
COPY ${backendDirectoryName}/secrets ./${backendDirectoryName}/secrets
COPY ${backendDirectoryName}/prisma ./${backendDirectoryName}/prisma
COPY ${backendDirectoryName}/src ./${backendDirectoryName}/src

# Installs only the back-end workspace subset and builds the runtime bundle
# Uses `--ignore-scripts` + selective `npm rebuild` because `npm ci` ignores `better-sqlite3@13`'s `"gypfile": false` and tries to run `node-gyp rebuild` (requiring Python).
RUN npm ci --ignore-scripts --include-workspace-root -w @picteus/shared-core -w @picteus/shared-back-end -w @picteus/back-end \
    && npm rebuild @prisma/engines prisma \
    && npm run build -w @picteus/shared-core -w @picteus/shared-back-end \
    # Installs the back-end runtime "node_modules" (must run before compile, which writes the minimal runtime package.json) \
    && npm run installNodeModulesForDockerfile -w @picteus/back-end \
    # Generates and compiles the back-end files \
    && npm run build:copy -w @picteus/back-end && npm run prisma:generate -w @picteus/back-end && npm run prisma:fix -w @picteus/back-end && npm run compile -w @picteus/back-end && npm run obfuscate -w @picteus/back-end \
    # Cleans up the unneeded files \
    && rm -rf node_modules package.json package-lock.json shared front-end electron extensions skills ${backendDirectoryName} tmp /root/.npm /root/.cache /tmp/*

# Copies the prepared files
WORKDIR /app/${buildDirectoryName}
COPY electron/${buildDirectoryName}/sdk ./sdk
COPY electron/${buildDirectoryName}/extensions ./extensions
COPY electron/${buildDirectoryName}/${frontendDirectoryName} ./${frontendDirectoryName}

ARG host=0.0.0.0
ARG allowedOrigins=""
ENV host=${host}
ENV allowedOrigins=${allowedOrigins}
ENV apiServerPort=3001
ENV webServerPort=2999
ENV vectorDatabasePort=3002
ENV useSsl=false
ENV useThrottling=false
ENV requiresApiKeys=false
ENV logsDirectoryPath=""
ENV unpackedExtensionsDirectoryPath=""
ENV execArgv=""
ENV extraCliArguments=""
# The "filesMountPath" environment variable must be set and point to the host's directory path which contains the accessible files

# Exposes the port numbers
EXPOSE ${apiServerPort}
EXPOSE ${webServerPort}
EXPOSE ${vectorDatabasePort}

# Sets the environment variables
ENV NODE_ENV=production
ENV INTERNAL_DIRECTORY_PATH=/app/internal
ENV EXTERNAL_DIRECTORY_PATH=/app/external
ENV FILES_DIRECTORY_PATH=/app/files

# Starts the server
WORKDIR /app
CMD ["sh", "-c", "if [ -z \"${filesMountPath}\" ]; then echo \"Error: The 'filesMountPath' environment variable must be set.\" 1>&2; exit 1; fi ; set -- run --host \"${host}\" --useSsl \"${useSsl}\" --useThrottling \"${useThrottling}\" --apiServerPort \"${apiServerPort}\" --requiresApiKeys \"${requiresApiKeys}\" --webServerPort \"${webServerPort}\" --webDirectoryPath \"/app/${buildDirectoryName}/${frontendDirectoryName}\" --vectorDatabasePort \"${vectorDatabasePort}\" ; if [ -n \"${allowedOrigins}\" ]; then set -- \"$@\" --allowedOrigins \"${allowedOrigins}\"; fi ; if [ -n \"${logsDirectoryPath}\" ]; then set -- \"$@\" --logsDirectoryPath \"${logsDirectoryPath}\"; fi ; if [ -n \"${unpackedExtensionsDirectoryPath}\" ]; then set -- \"$@\" --unpackedExtensionsDirectoryPath \"${unpackedExtensionsDirectoryPath}\"; fi ; if [ -n \"${extraCliArguments}\" ]; then set -- \"$@\" ${extraCliArguments}; fi ; NODE_OPTIONS=\"--max-http-header-size=131072\" REPOSITORY_MAPPING_PATHS=\"${FILES_DIRECTORY_PATH}=${filesMountPath}\" REFERENCE_DATABASE_FILE_PATH=\"/app/${buildDirectoryName}/${backendDirectoryName}/database.db\" REGULAR_DATABASE_FILE_PATH=\"${EXTERNAL_DIRECTORY_PATH}/database.db\" VECTOR_DATABASE_DIRECTORY_PATH=\"${EXTERNAL_DIRECTORY_PATH}/chroma\" REPOSITORIES_DIRECTORY_PATH=\"${EXTERNAL_DIRECTORY_PATH}/repositories\" SDK_DIRECTORY_PATH=\"./${buildDirectoryName}/sdk\" INSTALLED_EXTENSIONS_DIRECTORY_PATH=\"${INTERNAL_DIRECTORY_PATH}/extensions\" MODELS_CACHE_DIRECTORY_PATH=\"${INTERNAL_DIRECTORY_PATH}/models\" RUNTIMES_DIRECTORY_PATH=\"${INTERNAL_DIRECTORY_PATH}/runtimes\" exec node ${execArgv} \"./${buildDirectoryName}/${backendDirectoryName}/src/main.js\" \"$@\""]
