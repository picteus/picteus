import fs from "node:fs";
import path from "node:path";

import type { Config } from "@jest/types";
import { createDefaultEsmPreset, pathsToModuleNameMapper } from "ts-jest";


const tsConfigFileName = "tsconfig.json";
const testTsConfigJsonFilePath = tsConfigFileName;
const rootDirectoryPath = path.join("..");
const tsConfigJsonFilePath = path.join(rootDirectoryPath, tsConfigFileName);
const tsConfigJson = JSON.parse(fs.readFileSync(tsConfigJsonFilePath, { encoding: "utf8" }));

// This work-around comes from https://github.com/kulshekhar/ts-jest/issues/414 and at https://stackoverflow.com/questions/52860868/typescript-paths-not-resolving-when-running-jest
const moduleNameMapper = pathsToModuleNameMapper(tsConfigJson.compilerOptions.paths, { prefix: "<rootDir>/" });
export default {
  ...createDefaultEsmPreset({ tsconfig: testTsConfigJsonFilePath }),
  testEnvironment: "node",
  rootDir: rootDirectoryPath,
  reporters: [
    "<rootDir>/tests/utils/inlineReporter.ts",
    "summary"
  ],
  // The mappings after the first one are there to solve an issue caused by the Prisma generated client "client.ts" class code, which resorts to '.js' extensions in its import statements, and the work-around is taken from https://github.com/kulshekhar/ts-jest/issues/1057. Unfortunately, we cannot apply the  "(.+)\\.js": "$1" mapping, because this breaks other things
  moduleNameMapper: {
    ...moduleNameMapper,
    "^@nestjs/throttler$": "<rootDir>/tests/mocks/throttler.ts",
    "^file-type$": "<rootDir>/../node_modules/file-type/source/index.js",
    "\./enums\.js": "./enums",
    "\.internal/class\.js": "./internal/class",
    "\.internal/prismaNamespace\.js": "./internal/prismaNamespace"
  },
  cacheDirectory: "<rootDir>/../tmp/jest-cache"
} satisfies Config.InitialOptions;
