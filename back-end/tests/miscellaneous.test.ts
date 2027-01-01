import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { randomUUID } from "node:crypto";
import http from "node:http";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, test } from "@jest/globals";
import waitForExpect from "wait-for-expect";
import fastCartesian from "fast-cartesian";
import HttpCodes from "http-codes";
import Bottleneck from "bottleneck";

import { Prisma } from ".prisma/client";

import { paths } from "../src/paths";
import { logger } from "../src/logger";
import { Base, Core, SocketEventMessage } from "./base";
import {
  AiModel,
  AiModelModality,
  FieldLengths,
  GenerationRecipe,
  InstructionsPrompt,
  Manifest,
  PromptKind,
  RepositoryMode,
  SearchParameters,
  TextualPrompt,
  toMimeType
} from "../src/dtos/app.dtos";
import { plainToInstanceViaJSON } from "../src/utils";
import { ServiceError } from "../src/app.exceptions";
import {
  EventEntity,
  ImageEventAction,
  NotifierService,
  RepositoryEventAction,
  TextEventAction
} from "../src/services/notifierService";
import { AuthenticationGuard } from "../src/app.guards";
import {
  execute,
  forkWithWatchdog,
  getChildProcessIds,
  isProcessAlive,
  killProcess,
  killProcessViaId,
  logStds,
  ProcessResult,
  spawn,
  spawnNodeWithWatchdog,
  stopProcessGracefully,
  waitFor,
  wasSpawnViaShellWithFaultyProcessId,
  which
} from "../src/services/utils/processWrapper";
import { ensureDirectory, fixUtimesSync, getTemporaryDirectoryPath, move } from "../src/services/utils/downloader";
import { environmentVariableChecker, parametersChecker, StringNature } from "../src/services/utils/parametersChecker";
import {
  checkUiProperties,
  computeAjv,
  stripAndExtractParametersUiProperties,
  UIProperty,
  validateJsonSchema,
  validateSchema
} from "../src/services/utils/ajvWrapper";
import { DeepObjectPipeTransform } from "../src/controllers/app.pipes";
import { WatcherEvent, watchPath } from "../src/services/utils/pathWatcher";
import {
  computePythonVersion,
  getPythonFilePath,
  pythonExecutable,
  pythonVersion,
  spawnPythonWithWatchdog
} from "../src/services/utils/pythonWrapper";
import { Resizer } from "../src/resizer";
import { pickPort } from "pick-port";
import { VectorDatabaseService } from "../src/services/app.service";
import { networkSecurity } from "../src/services/utils/networkSecurity";
import { toInstanceAndValidate } from "../src/services/utils/classValidatorWrapper.ts";


const { OK, NOT_MODIFIED, BAD_REQUEST, FORBIDDEN, INTERNAL_SERVER_ERROR } = HttpCodes;

describe("Miscellaneous bare", () =>
{

  const core = new Core();

  const dummyExecutable = "/bin/dummybin";

  const isPlatformWindows = process.platform === "win32";

  const isPlatformWindowsOrLinux = isPlatformWindows || process.platform === "linux";

  const windowsPingExecutableFilePath = `C:\\Windows\\System32\\PING.EXE`;

  beforeAll(async () =>
  {
    await Core.beforeAll();
  });

  beforeEach(async () =>
  {
    await core.beforeEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    await core.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Core.afterAll();
  });

  test("which", async () =>
  {
    {
      const command = "dummybin";
      await expect(async () =>
      {
        await which(command);
      }).rejects.toThrow(new Error(`The '${command}' command is not accessible`));
    }
    {
      const isWindows = isPlatformWindows;
      const command = isWindows === true ? "ping" : "ls";
      const result = await which(command);
      const expectedLocation = isWindows === true ? `C:${path.sep}Windows${path.sep}System32${path.sep}PING.EXE` : `${process.platform === "linux" ? "/usr" : ""}/bin/ls`;
      expect(result).toEqual(expectedLocation);
    }
  });

  test.each([ false, true ])("getChildProcessIds with shell=%p", async (shell) =>
  {
    {
      // We assess with a non-existent process
      expect(await getChildProcessIds(123456789)).toEqual([]);
    }
    const directoryPath = core.getWorkingDirectoryPath();
    const pidFileName = "pid.txt";
    const pidFilePath = path.join(directoryPath, pidFileName);
    const childNodeJavaScript = `console.log('Child process with id ' + process.pid + ' started'); const fs = require('fs'); fs.writeFileSync('${pidFileName}', process.pid.toString(), { encoding: 'utf8' }); setTimeout(() => { process.exit(0); }, 1_000_000); setInterval(() => { console.log('Child process with id ' + process.pid + ' still running'); }, (1_000 / 60) * 5);`;
    const javaScriptFileName = "javascript.js";
    const javaScriptFilePath = path.join(core.getWorkingDirectoryPath(), javaScriptFileName);
    fs.writeFileSync(javaScriptFilePath, childNodeJavaScript);
    const childProcessArguments = `'${javaScriptFileName}'`;
    const parentProcessForkJavaScriptStatement = `const { fork } = require('node:child_process'); const childProcess = fork(${childProcessArguments}, { cwd: process.cwd() }); console.log('The parent started the process with id ' + childProcess.pid + ' started'); childProcess.on('exit', (code) => { console.info('Child process exited with code ' + code); }); childProcess.on('error', (error) => { console.error(error); });`;
    const parentProcessJavaScript = `console.info('Parent process starting with id ' + process.pid); setTimeout(() => { process.exit(0); }, 1_000_000); ${parentProcessForkJavaScriptStatement}`;
    const parentProcess = spawn(process.execPath, [ "--eval", shell === true ? `"${parentProcessJavaScript}"` : parentProcessJavaScript ], path.resolve(pidFilePath, ".."), undefined, shell);
    try
    {
      await core.wait(Core.fastestIntervalInMilliseconds * 5);
      expect(parentProcess.exitCode).toBeNull();
      await core.waitUntil(async () =>
      {
        return fs.existsSync(pidFilePath) && fs.readFileSync(pidFilePath, { encoding: "utf8" }).trim().length > 0;
      });
      const childProcessIds = await getChildProcessIds(parentProcess);
      expect(childProcessIds.length).toEqual(((isPlatformWindowsOrLinux === true) && shell === true) ? 2 : 1);
      const expectedChildProcessId = Number.parseInt(fs.readFileSync(pidFilePath, { encoding: "utf8" }), 10);
      const knownChildProcessId = childProcessIds[childProcessIds.length - 1];
      expect(knownChildProcessId).toEqual(expectedChildProcessId);
    }
    finally
    {
      const signal = "SIGKILL";
      let childProcessIds: number[] = [];
      try
      {
        childProcessIds = await getChildProcessIds(parentProcess);
        for (const childProcessId of childProcessIds)
        {
          killProcessViaId(childProcessId, signal);
        }
      }
      catch (error)
      {
        logger.warn(`Could not kill child processes during cleanup: ${(error as Error).message}`);
      }
      await killProcess(parentProcess, signal);
      const allProcessIds = [ ...childProcessIds ];
      if (parentProcess.pid !== undefined)
      {
        allProcessIds.push(parentProcess.pid);
      }
      await core.waitUntil(async () =>
      {
        return allProcessIds.filter((processId) => isProcessAlive(processId) === true).length === 0;
      });
    }
  });

  test.each([ true, false ])("execute with stdio=%p", async (withCallback: boolean) =>
  {
    const env = undefined;
    {
      // We assess with a non-existent binary executable
      const parameters = "--help";
      await expect(async () =>
      {
        await execute(dummyExecutable, [ parameters ], undefined, env, withCallback);
      }).rejects.toThrow(new Error(`Will not execute the the process command '${dummyExecutable} ${parameters}' because the executable binary '${dummyExecutable}' does not exist`));
    }

    {
      // We assess with a valid executable binary but which exits with a non-zero code
      const directoryPath = core.prepareEmptyDirectory("dummybin");
      const fileName = "file";
      fs.writeFileSync(path.join(directoryPath, fileName), "");

      function checkResult(result: ProcessResult, fileName: string)
      {
        expect(result.stderr).toEqual("");
        if (isPlatformWindows === true)
        {
          expect(result.stdout).toContain("ms");
        }
        else
        {
          expect(result.stdout).toEqual(fileName + "\n");
        }
      }

      const parameters = isPlatformWindows ? [ "localhost" ] : [];
      const executable = isPlatformWindows ? windowsPingExecutableFilePath : ((process.platform === "linux" ? "/usr" : "") + "/bin/ls");
      {
        // We separate the executable and the parameters
        const result = await execute(executable, parameters, directoryPath, env, withCallback);
        checkResult(result, fileName);
      }
      {
        // We combine both
        const result = await execute([ executable, ...parameters ].join(" "), null, directoryPath, env, withCallback);
        checkResult(result, fileName);
      }
    }
  });

  test("spawn", async () =>
  {
    {
      // We assess with a non-existent binary executable
      const option = "--help";
      expect(() =>
      {
        spawn(dummyExecutable, [ option ], undefined, undefined);
      }).toThrow(new Error(`Could not spawn with no shell the process through the command '${dummyExecutable} ${option}' because the binary '${dummyExecutable}' does not exist`));
    }
    {
      // We assess with a non-existent command in a shell
      const nonExistingCommand = "dummyCommand";
      const childProcess = spawn(nonExistingCommand, [], undefined, undefined, true);
      await expect(async () =>
      {
        await waitFor(childProcess);
      }).rejects.toThrow(new Error(`The process with id '${childProcess.pid}' exited with code ${isPlatformWindows === true ? 1 : 127}`));
    }
    for (const shell of [ false, true ])
    {
      // We assess with a command which exits with a non-zero code
      const command = process.execPath;
      const exitCode = 10;
      const options = [ "--eval", `process.exit(${exitCode});` ];
      const childProcess = spawn(command, options, undefined, undefined, shell);
      await expect(async () =>
      {
        await waitFor(childProcess);
      }).rejects.toThrow(new Error(`The process with id '${childProcess.pid}' exited with code ` + ((shell === true && isPlatformWindows === false) ? 2 : exitCode)));
    }
  });

  test("spawnNodeWithWatchdog", async () =>
  {
    const directoryPath = core.getWorkingDirectoryPath();

    {
      // We assess with a direct execution verification: we verify running a Node.js script with arguments and capturing output
      const testScriptFileName = "test_script.js";
      const testScriptFilePath = path.join(directoryPath, testScriptFileName);
      const outputFileName = "output.txt";
      const outputFilePath = path.join(directoryPath, outputFileName);
      fs.writeFileSync(testScriptFilePath, `const fs = require("node:fs");\nconsole.log("Process started");\nfs.writeFileSync("${outputFileName}", process.argv.slice(2).join(" "), { encoding: "utf8" });\nnew Promise((resolve) => { setTimeout(resolve, ${Core.fastestIntervalInMilliseconds * 30}); });\n`, { encoding: "utf8" });
      const testArguments = [ "alpha", "beta", "gamma" ];
      const directChildProcess = spawnNodeWithWatchdog(process.execPath, [ testScriptFilePath, ...testArguments ], directoryPath, undefined);
      logStds(directChildProcess, logger);
      await waitFor(directChildProcess);

      expect(directChildProcess.exitCode).toBe(0);
      expect(fs.existsSync(outputFilePath)).toBe(true);
      expect(fs.readFileSync(outputFilePath, { encoding: "utf8" })).toBe(testArguments.join(" "));
    }

    {
      // We assess the watchdog effectiveness upon abrupt parent termination: to that extent, we create a long-running Node.js child that writes a heartbeat file
      const heartbeatFileName = "heartbeat.txt";
      const heartbeatFilePath = path.join(directoryPath, heartbeatFileName);
      const longRunningScriptFileName = "long_running.js";
      const longRunningScriptFilePath = path.join(directoryPath, longRunningScriptFileName);
      fs.writeFileSync(longRunningScriptFilePath, `const fs = require("node:fs");\nsetInterval(() => {\n  fs.writeFileSync("${heartbeatFileName}", String(Date.now()), { encoding: "utf8" });\n}, 50);\n`, { encoding: "utf8" });

      // We create an intermediate Node.js parent process which launches the child using spawnNodeWithWatchdog
      const childPidFileName = "child_pid.txt";
      const childPidFilePath = path.join(directoryPath, childPidFileName);
      const processWrapperSourcePath = path.join(paths.serverDirectoryPath, "src", "services", "utils", "processWrapper.ts");
      const intermediateParentJavaScript = `
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const targetModulePath = ${JSON.stringify(processWrapperSourcePath)};
const childScriptPath = ${JSON.stringify(longRunningScriptFilePath)};
const childPidPath = ${JSON.stringify(childPidFilePath)};
const workingDirectory = ${JSON.stringify(directoryPath)};

(async () =>
{
  try
  {
    console.log("Parent process started");
    const { spawnNodeWithWatchdog, logStds } = await import(pathToFileURL(targetModulePath).href);
    const childProcess = spawnNodeWithWatchdog(process.execPath, [ childScriptPath ], workingDirectory);
    logStds(childProcess);
    fs.writeFileSync(childPidPath, String(childProcess.pid), { encoding: "utf8" });
  }
  catch (error)
  {
    console.error(error);
    process.exit(2);
  }
})();

setTimeout(() => {}, 1_000_000);
      `.trim();

      const nodeArguments = [ "--loader", "ts-node/esm", "--experimental-specifier-resolution=node", "--eval" ];
      const nodeEnvironment = { TS_NODE_TRANSPILE_ONLY: "true" };
      const parentProcess = spawn(process.execPath, [ ...nodeArguments, intermediateParentJavaScript ], paths.serverDirectoryPath, nodeEnvironment, false, "pipe");
      logStds(parentProcess, logger);

      // We wait until the child Node.js process has started and written its PID and heartbeat
      await core.waitUntil(async () =>
      {
        return fs.existsSync(childPidFilePath) === true && fs.existsSync(heartbeatFilePath) === true;
      });

      const childPidString = fs.readFileSync(childPidFilePath, { encoding: "utf8" }).trim();
      const childProcessId = Number.parseInt(childPidString);
      expect(Number.isNaN(childProcessId)).toBe(false);

      // We verify the child is running
      expect(isProcessAlive(childProcessId)).toBe(true);

      // We wait for some time
      await core.wait(Core.fastestIntervalInMilliseconds * 30);

      // We abruptly terminate the intermediate parent with SIGKILL
      const parentProcessId = parentProcess.pid!;
      killProcessViaId(parentProcessId, "SIGKILL");

      // We verify the parent process is dead
      await core.waitUntil(async () =>
      {
        return isProcessAlive(parentProcessId) === false;
      });

      // The watchdog in the child must detect parent termination and exit automatically
      await core.waitUntil(async () =>
      {
        return isProcessAlive(childProcessId) === false;
      });
    }

  });

  test("forkWithWatchdog", async () =>
  {
    const directoryPath = core.getWorkingDirectoryPath();

    {
      // We assess with a direct execution verification: we verify running a Node.js script with arguments via forkWithWatchdog and capturing output
      const testScriptFileName = "test_fork_script.js";
      const testScriptFilePath = path.join(directoryPath, testScriptFileName);
      const outputFileName = "output_fork.txt";
      const outputFilePath = path.join(directoryPath, outputFileName);
      fs.writeFileSync(testScriptFilePath, `const fs = require("node:fs");\nconsole.log("Process started");\nfs.writeFileSync("${outputFileName}", process.argv.slice(2).join(" "), { encoding: "utf8" });\nnew Promise((resolve) => { setTimeout(resolve, ${Core.fastestIntervalInMilliseconds * 30}); });\n`, { encoding: "utf8" });
      const testArguments = [ "delta", "epsilon", "zeta" ];
      const directChildProcess = forkWithWatchdog(testScriptFilePath, [ ...testArguments ], directoryPath);
      logStds(directChildProcess, logger);
      await waitFor(directChildProcess);

      expect(directChildProcess.exitCode).toBe(0);
      expect(fs.existsSync(outputFilePath)).toBe(true);
      expect(fs.readFileSync(outputFilePath, { encoding: "utf8" })).toBe(testArguments.join(" "));
    }

    {
      // We assess the watchdog effectiveness upon abrupt parent termination: to that extent, we create a long-running Node.js child that writes a heartbeat file
      const heartbeatFileName = "heartbeat_fork.txt";
      const heartbeatFilePath = path.join(directoryPath, heartbeatFileName);
      const longRunningScriptFileName = "long_running_fork.js";
      const longRunningScriptFilePath = path.join(directoryPath, longRunningScriptFileName);
      fs.writeFileSync(longRunningScriptFilePath, `const fs = require("node:fs");\nsetInterval(() => {\n  fs.writeFileSync("${heartbeatFileName}", String(Date.now()), { encoding: "utf8" });\n}, 50);\n`, { encoding: "utf8" });

      // We create an intermediate Node.js parent process which launches the child using forkWithWatchdog
      const childPidFileName = "child_fork_pid.txt";
      const childPidFilePath = path.join(directoryPath, childPidFileName);
      const processWrapperSourcePath = path.join(paths.serverDirectoryPath, "src", "services", "utils", "processWrapper.ts");
      const intermediateParentJavaScript = `
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const targetModulePath = ${JSON.stringify(processWrapperSourcePath)};
const childScriptPath = ${JSON.stringify(longRunningScriptFilePath)};
const childPidPath = ${JSON.stringify(childPidFilePath)};
const workingDirectory = ${JSON.stringify(directoryPath)};

(async () =>
{
  try
  {
    console.log("Parent process started");
    const { forkWithWatchdog, logStds } = await import(pathToFileURL(targetModulePath).href);
    const childProcess = forkWithWatchdog(childScriptPath, [], workingDirectory);
    logStds(childProcess);
    fs.writeFileSync(childPidPath, String(childProcess.pid), { encoding: "utf8" });
  }
  catch (error)
  {
    console.error(error);
    process.exit(2);
  }
})();

setTimeout(() => {}, 1_000_000);
      `.trim();

      const nodeArguments = [ "--loader", "ts-node/esm", "--experimental-specifier-resolution=node", "--eval" ];
      const nodeEnvironment = { TS_NODE_TRANSPILE_ONLY: "true" };
      const parentProcess = spawn(process.execPath, [ ...nodeArguments, intermediateParentJavaScript ], paths.serverDirectoryPath, nodeEnvironment, false, "pipe");
      logStds(parentProcess, logger);

      // We wait until the child Node.js process has started and written its PID and heartbeat
      await core.waitUntil(async () =>
      {
        return fs.existsSync(childPidFilePath) === true && fs.existsSync(heartbeatFilePath) === true;
      });

      const childPidString = fs.readFileSync(childPidFilePath, { encoding: "utf8" }).trim();
      const childProcessId = Number.parseInt(childPidString);
      expect(Number.isNaN(childProcessId)).toBe(false);

      // We verify the child is running
      expect(isProcessAlive(childProcessId)).toBe(true);

      // We wait for some time
      await core.wait(Core.fastestIntervalInMilliseconds * 30);

      // We abruptly terminate the intermediate parent with SIGKILL
      const parentProcessId = parentProcess.pid!;
      killProcessViaId(parentProcessId, "SIGKILL");

      // We verify the parent process is dead
      await core.waitUntil(async () =>
      {
        return isProcessAlive(parentProcessId) === false;
      });

      // The watchdog in the child must detect parent termination and exit automatically
      await core.waitUntil(async () =>
      {
        return isProcessAlive(childProcessId) === false;
      });
    }

  });

  test("Python executable", async () =>
  {
    const filePath = await getPythonFilePath(pythonVersion);
    expect(filePath).toBeDefined();
    expect(filePath.endsWith(isPlatformWindows === true ? pythonExecutable : `/bin/${pythonExecutable}`)).toBe(true);

    const version = await computePythonVersion(filePath);
    expect(version.startsWith("3.")).toBe(true);
  });

  test("spawnPythonWithWatchdog", async () =>
  {
    const pythonFilePath = await getPythonFilePath(pythonVersion);
    const directoryPath = core.getWorkingDirectoryPath();

    {
      // We assess with a direct execution verification: we verify running a Python script with arguments and capturing stdout
      const testScriptFileName = "test_script.py";
      const testScriptFilePath = path.join(directoryPath, testScriptFileName);
      const outputFileName = "output.txt";
      const outputFilePath = path.join(directoryPath, outputFileName);
      fs.writeFileSync(testScriptFilePath, `import sys\nwith open("${outputFileName}", "w", encoding="utf-8") as file:\n    file.write(" ".join(sys.argv[1:]))\n`, { encoding: "utf8" }
      );
      const testArguments = [ "alpha", "beta", "gamma" ];
      const directChildProcess = spawnPythonWithWatchdog(pythonFilePath, [ testScriptFilePath, ...testArguments ], directoryPath, undefined);
      await waitFor(directChildProcess);

      expect(directChildProcess.exitCode).toBe(0);
      expect(fs.existsSync(outputFilePath)).toBe(true);
      expect(fs.readFileSync(outputFilePath, { encoding: "utf8" })).toBe(testArguments.join(" "));
    }

    const nodeArguments = [ "--loader", "ts-node/esm", "--experimental-specifier-resolution=node", "--eval" ];
    const nodeEnvironment = { TS_NODE_TRANSPILE_ONLY: "true" };

    {
      // We assess the watchdog effectiveness upon abrupt parent termination: to that extent, we create a long-running Python child that writes its PID to stdout, then updates a heartbeat file
      const heartbeatFileName = "heartbeat.txt";
      const heartbeatFilePath = path.join(directoryPath, heartbeatFileName);
      const longRunningScriptFileName = "long_running.py";
      const longRunningScriptFilePath = path.join(directoryPath, longRunningScriptFileName);
      fs.writeFileSync(longRunningScriptFilePath, `import os, sys, time\npid = os.getpid()\nsys.stdout.write(f"{pid}\\n")\nsys.stdout.flush()\nwhile True:\n    with open("${heartbeatFileName}", "w", encoding="utf-8") as file:\n        file.write(str(time.time()))\n    time.sleep(0.05)\n`, { encoding: "utf8" }
      );

      // We create an intermediate Node.js parent process which launches the Python child using spawnPythonWithWatchdog
      const childPidFilePath = path.join(directoryPath, "child_pid.txt");
      const pythonWrapperSourcePath = path.join(paths.serverDirectoryPath, "src", "services", "utils", "pythonWrapper.ts");
      const intermediateParentJavaScript = `
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const pythonExecutable = ${JSON.stringify(pythonFilePath)};
const scriptPath = ${JSON.stringify(longRunningScriptFilePath)};
const childPidPath = ${JSON.stringify(childPidFilePath)};
const workingDirectory = ${JSON.stringify(directoryPath)};
const targetModulePath = ${JSON.stringify(pythonWrapperSourcePath)};

(async () =>
{
  try
  {
    const { spawnPythonWithWatchdog } = await import(pathToFileURL(targetModulePath).href);
    const childProcess = spawnPythonWithWatchdog(pythonExecutable, [ scriptPath ], workingDirectory, undefined, false, [ "pipe", "pipe", "inherit" ]);
    childProcess.stdout.on("data", (chunk) =>
    {
      const line = chunk.toString().trim().split("\\n")[0];
      if (line.length > 0)
      {
        fs.writeFileSync(childPidPath, line, { encoding: "utf8" });
      }
    });
  }
  catch (error)
  {
    console.error(error);
    process.exit(2);
  }
})();

setTimeout(() => {}, 1_000_000);
    `.trim();

      const parentProcess = spawn(process.execPath, [ ...nodeArguments, intermediateParentJavaScript ], paths.serverDirectoryPath, nodeEnvironment, false, "pipe");

      // We wait until the child Python process has started and written its PID and heartbeat
      await core.waitUntil(async () =>
      {
        return fs.existsSync(childPidFilePath) === true && fs.existsSync(heartbeatFilePath) === true;
      });

      const childPidString = fs.readFileSync(childPidFilePath, { encoding: "utf8" }).trim();
      const childProcessId = Number.parseInt(childPidString);
      expect(Number.isNaN(childProcessId)).toBe(false);

      // We verify the child is running
      expect(isProcessAlive(childProcessId)).toBe(true);

      // We abruptly terminate the intermediate parent with SIGKILL
      const parentProcessId = parentProcess.pid!;
      killProcessViaId(parentProcessId, "SIGKILL");

      // We verify the parent process is dead
      await core.waitUntil(async () =>
      {
        return isProcessAlive(parentProcessId) === false;
      });

      // The watchdog in the Python child must detect parent termination and exit automatically
      await core.waitUntil(async () =>
      {
        return isProcessAlive(childProcessId) === false;
      });
    }

    {
      // We assess the watch dog with Chroma
      const persistPath = core.prepareEmptyDirectory("chroma", directoryPath);
      await VectorDatabaseService.installChroma(persistPath);

      const childPidFilePath = path.join(directoryPath, "chroma_pid.txt");
      const childStdoutAndErrFilePath = path.join(directoryPath, "chroma_stdout_stderr.txt");
      const vectorDatabaseServiceSourcePath = path.join(paths.serverDirectoryPath, "src", "services", "vectorDatabaseService.ts");
      const portNumber = await pickPort({ type: "tcp", minPort: 7000, maxPort: 8000 });
      const intermediateParentJavaScript = `
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const persistPath = ${JSON.stringify(persistPath)};
const childPidPath = ${JSON.stringify(childPidFilePath)};
const childStdoutAndErrFilePath = ${JSON.stringify(childStdoutAndErrFilePath)};
const portNumber = ${portNumber};
const targetModulePath = ${JSON.stringify(vectorDatabaseServiceSourcePath)};

(async () =>
{
  try
  {
    const { VectorDatabaseService } = await import(pathToFileURL(targetModulePath).href);
    const childProcess = await VectorDatabaseService.startChroma(persistPath, portNumber, "localhost", false);
    let output = "";
    childProcess.stdout.on("data", (chunk) =>
    {
      output += chunk.toString();
      console.log(chunk.toString());
      fs.writeFileSync(childStdoutAndErrFilePath, output, { encoding: "utf8" });
    });
    childProcess.stderr.on("data", (chunk) =>
    {
      output += chunk.toString();
      console.error(chunk.toString());
      fs.writeFileSync(childStdoutAndErrFilePath, output, { encoding: "utf8" });
    });
    fs.writeFileSync(childPidPath, String(childProcess.pid), { encoding: "utf8" });
  }
  catch (error)
  {
    console.error(error);
    process.exit(2);
  }
})();

setTimeout(() => {}, 1_000_000);
    `.trim();

      const parentProcess = spawn(process.execPath, [ ...nodeArguments, intermediateParentJavaScript ], paths.serverDirectoryPath, nodeEnvironment, false, "pipe");
      const parentProcessId = parentProcess.pid!;
      expect(isProcessAlive(parentProcessId)).toBe(true);
      let parentStderr = "";
      parentProcess.stdout!.on("data", (data: any) =>
      {
        logger.info(data.toString());
      });
      parentProcess.stderr!.on("data", (data: any) =>
      {
        const message = data.toString();
        parentStderr += message;
        logger.error(message);
      });

      try
      {
        // We wait until the Chroma PID is known
        await core.waitUntil(async () =>
        {
          if (isProcessAlive(parentProcessId) === false && fs.existsSync(childPidFilePath) === false)
          {
            throw new Error(`The parent process exited unexpectedly: ${parentStderr}`);
          }
          return fs.existsSync(childPidFilePath);
        });
        const childProcessId = Number.parseInt(fs.readFileSync(childPidFilePath, "utf8"));
        expect(isProcessAlive(childProcessId)).toBe(true);

        // We kill the parent process
        killProcessViaId(parentProcessId, "SIGKILL");

        // We verify the parent process is dead
        await core.waitUntil(async () =>
        {
          return isProcessAlive(parentProcessId) === false;
        });

        // Chroma process should be dead too
        await core.waitUntil(async () =>
        {
          return isProcessAlive(childProcessId) === false;
        });
      }
      finally
      {
        if (fs.existsSync(childPidFilePath) === true)
        {
          try
          {
            const childProcessId = Number.parseInt(fs.readFileSync(childPidFilePath, "utf8"));
            if (Number.isNaN(childProcessId) === false && isProcessAlive(childProcessId) === true)
            {
              killProcessViaId(childProcessId, "SIGKILL");
            }
          }
          catch
          {
            // We ignore cleanup errors
          }
        }
        if (isProcessAlive(parentProcessId) === true)
        {
          killProcessViaId(parentProcessId, "SIGKILL");
        }
      }
    }
  }, core.xxLargeTimeoutInMilliseconds);

  test.each(fastCartesian([ [ 0, 400 ], [ true, false ] ]))("spawn Node.js --eval with timeout=%p and shell=%p", async (timeoutInMilliseconds, shell) =>
  {
    const milliseconds = Date.now();
    // When Node.js is not run through a shell intermediate process, the spawn Node.js process exits immediately
    const childProcess = spawn(process.execPath, [ "--eval", `"setTimeout(() => {}, ${timeoutInMilliseconds});"` ], undefined, undefined, shell);
    let withExitCode: number | null = null;
    let withSignal: string | null = null;
    childProcess.on("exit", (exitCode: number | null, signal: string | null) =>
    {
      withExitCode = exitCode;
      withSignal = signal;
    });
    await waitFor(childProcess);
    expect(withExitCode).toEqual(0);
    expect(withSignal).toEqual(null);
    const elapsedInMilliseconds = Date.now() - milliseconds;
    if (shell === false)
    {
      if (timeoutInMilliseconds > 0)
      {
        expect(elapsedInMilliseconds).toBeLessThan(timeoutInMilliseconds);
      }
    }
    else
    {
      expect(elapsedInMilliseconds).toBeGreaterThanOrEqual(timeoutInMilliseconds);
    }
  });

  test("kill shell process", async () =>
  {
    const getPs = async (processIds: number[]): Promise<Map<number, string>> =>
    {
      const psProcess = spawn("ps", [ "-aef", "|", "cat" ], core.getWorkingDirectoryPath(), undefined, true, "pipe");
      let psStdout = "";
      psProcess.stdout?.on("data", (stdout: string) =>
      {
        psStdout += stdout;
      });
      await waitFor(psProcess);
      const lines = psStdout.split("\n");
      const perIdString: Map<number, string> = new Map();
      for (const line of lines)
      {
        for (const processId of processIds)
        {
          const index = line.indexOf(` ${processId} `);
          if (index !== -1)
          {
            let matches = true;
            for (const otherProcessId of processIds)
            {
              if (otherProcessId === processId)
              {
                continue;
              }
              const otherIndex = line.indexOf(` ${otherProcessId} `);
              if (otherIndex !== -1 && otherIndex < index)
              {
                matches = false;
                break;
              }
            }
            if (matches === true)
            {
              perIdString.set(processId, line);
            }
          }
        }
      }
      return perIdString;
    };
    const filePath = path.join(core.getWorkingDirectoryPath(), "running.txt");
    const childProcess = spawn(process.execPath, [ "--eval", `"${core.computeProcessJavaScriptCode(path.basename(filePath), false)}"` ], core.getWorkingDirectoryPath(), undefined, true);
    await core.wait(Core.fastestIntervalInMilliseconds * 15);
    const childProcessIds = await getChildProcessIds(childProcess);
    expect(childProcessIds.length).toBe(isPlatformWindowsOrLinux === true ? 1 : 0);
    const childProcessId = childProcessIds[0];

    const assessViaPs = process.platform === "linux" || process.platform === "darwin";
    const processId = childProcess.pid!;
    const allProcessesIds = [ processId ];
    if (childProcessId !== undefined)
    {
      allProcessesIds.push(childProcessId);
    }
    if (assessViaPs === true)
    {
      const perIdString = await getPs(allProcessesIds);
      const isLinux = process.platform === "linux";
      expect(perIdString.size).toBe(isLinux === true ? 2 : 1);
      expect(perIdString.get(isLinux === true ? childProcessId : processId)).toContain(" --eval ");
      if (isLinux === true)
      {
        expect(perIdString.get(processId)).toContain("/bin/sh");
      }
    }
    await killProcess(childProcess, "SIGTERM");
    await core.wait(Core.fastestIntervalInMilliseconds * 15);
    if (assessViaPs === true)
    {
      const perIdString = await getPs(allProcessesIds);
      expect(perIdString.size).toBe(0);
    }
    for (const processId of allProcessesIds)
    {
      expect(isProcessAlive(processId)).toBe(false);
    }
  });

  test.each([ false, true ])("stop shell process and reject SIGTERM=%p", async (willNotRespondToTermination) =>
  {
    const filePath = path.join(core.getWorkingDirectoryPath(), "running.txt");
    const childProcess = spawn(process.execPath, [ "--eval", `"${core.computeProcessJavaScriptCode(path.basename(filePath), false, undefined, willNotRespondToTermination)}"` ], core.getWorkingDirectoryPath(), undefined, true);
    const processIds = await getChildProcessIds(childProcess);
    const effectDurationInMilliseconds = Core.fastestIntervalInMilliseconds * 30;
    await core.wait(effectDurationInMilliseconds);
    await killProcess(childProcess, "SIGTERM");
    await core.wait(effectDurationInMilliseconds);
    fs.rmSync(filePath);
    await core.wait(effectDurationInMilliseconds);
    const willNotBeImmediatelyTerminated = willNotRespondToTermination === true && isPlatformWindows === false;
    expect(fs.existsSync(filePath)).toBe(willNotBeImmediatelyTerminated);
    const specificCheck = wasSpawnViaShellWithFaultyProcessId(childProcess);
    const shellChildProcessId = specificCheck === true ? processIds[0] : childProcess.pid!;

    const isProcessStillAlive = isProcessAlive(shellChildProcessId);
    expect(isProcessStillAlive).toBe(willNotBeImmediatelyTerminated);
    if (willNotBeImmediatelyTerminated === true)
    {
      // We kill the process so that there is no remaining zombie
      killProcessViaId(shellChildProcessId, "SIGKILL");
      await core.wait(effectDurationInMilliseconds);
      expect(isProcessAlive(shellChildProcessId)).toBe(false);
      if (isPlatformWindowsOrLinux === true)
      {
        await stopProcessGracefully(childProcess, 100);
      }
    }
  });

  test.each([ false, true ])("stop gracefully shell process and reject SIGTERM=%p", async (willNotRespondToTermination: boolean) =>
  {
    const filePath = path.join(core.getWorkingDirectoryPath(), "running.txt");
    const milliseconds = Core.fastestIntervalInMilliseconds;
    const childProcess = spawn(process.execPath, [ "--eval", `"${core.computeProcessJavaScriptCode(path.basename(filePath), false, undefined, willNotRespondToTermination, milliseconds, milliseconds * 3)}"` ], core.getWorkingDirectoryPath(), undefined, true);
    const effectDurationInMilliseconds = milliseconds * 30;
    await core.wait(effectDurationInMilliseconds);
    const gracePeriodDurationInMilliseconds = 200;
    await stopProcessGracefully(childProcess, gracePeriodDurationInMilliseconds);
    await core.wait(effectDurationInMilliseconds);
    fs.rmSync(filePath);
    await core.wait(effectDurationInMilliseconds);
    expect(fs.existsSync(filePath)).toBe(false);
    expect(isProcessAlive(childProcess.pid!)).toBe(false);
  });

  test("serialize", async () =>
  {
    {
      // We assess the "Manifest"
      const id = "id";
      const author = "KoppaSoft";
      const executable = "echo";
      const argument1 = "dummy";
      const string = `{ "id": "${id}", "author": "${author}", "instructions": [ { "execution": { "executable": "${executable}", "arguments": ["${argument1}"] } } ] }`;
      const object = JSON.parse(string);
      const manifest: Manifest = plainToInstanceViaJSON(Manifest, object);
      expect(manifest.id).toBe(id);
      expect(manifest.author).toBe(author);
      expect(manifest.instructions).toBeDefined();
      expect(manifest.instructions.length).toEqual(1);
      const instruction = manifest.instructions[0];
      expect(instruction.execution).toBeDefined();
      expect(instruction.execution.executable).toBe(executable);
      expect(instruction.execution.arguments[0]).toBe(argument1);
    }
    {
      // We assess the "GenerationRecipe"
      const id = `id`;
      const url = `http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia`;
      const aspectRatio = 1;
      const modelTag = "google/gemini-3-pro-image-preview";
      const inputAsset = "b9fa5182-0a9f-4c3c-a74c-70d860939651";
      const text = "Closeup body, a hyper-stylistic,, extremely detailed image is a breathtaking painting created from a combination of smeared black and gold metallic colors. the silhouette of a young woman is captured in streaks as if they were moving rapidly in the same direction. the black paint is applied in bold, dynamic strokes, creating a sense of energy and movement that contrasts beautifully with the gold accents. gold paint is used to highlight the female silhouette, adding a sense of depth and dimension to the image. the overall effect is an exciting, surreal dynamism, as if the viewer has captured a fleeting moment in time. every detail of the image is meticulously detailed, from the subtle, swirling patterns of the gold paint to the complex, textural patterns of the black paint. the contrasts between light and dark, color and texture create a sense of tension and energy that draws the viewer in, inviting them to explore the kinetic world of the painting. the highest quality, intricate detail, visually stunning, masterpiece, black and gold street backdrop";
      const instructions = `{"id":98780806,"url":"https://image.civitai.com/xG1nkqKTMzGDvpLrqFT7WA/13744eea-8388-41c5-9f34-2fb155df2bea/original=true/13744eea-8388-41c5-9f34-2fb155df2bea.jpeg","hash":"UHB{Y{9#NHxZ~UEQRkxZ%LxFE4bb-oxY9vxY","width":768,"height":1344,"nsfwLevel":"None","type":"image","nsfw":false,"browsingLevel":1,"createdAt":"2025-09-07T19:58:26.745Z","postId":21918779,"stats":{"cryCount":333,"laughCount":588,"likeCount":4816,"dislikeCount":0,"heartCount":1832,"commentCount":7},"meta":{"seed":3971715163,"vaes":["ae.sft"],"comfy":"{\\"prompt\\": {\\"10005\\": {\\"class_type\\": \\"UnetLoaderGGUF\\", \\"inputs\\": {\\"unet_name\\": \\"EMS-1085410-EMS.gguf\\"}, \\"_properties\\": null}, \\"10019\\": {\\"class_type\\": \\"CLIPLoader\\", \\"inputs\\": {\\"clip_name\\": \\"t5xxl_fp8_e4m3fn.safetensors\\", \\"device\\": \\"default\\", \\"type\\": \\"chroma\\"}, \\"_properties\\": null}, \\"10021\\": {\\"class_type\\": \\"T5TokenizerOptions\\", \\"inputs\\": {\\"clip\\": [\\"10019\\", 0], \\"min_length\\": 3, \\"min_padding\\": 0}, \\"_properties\\": null}, \\"10022\\": {\\"class_type\\": \\"LoraTagLoader\\", \\"inputs\\": {\\"clip\\": [\\"10021\\", 0], \\"model\\": [\\"10005\\", 0], \\"text\\": \\"ECHO_EMPTY\\"}, \\"_properties\\": null}, \\"10023\\": {\\"class_type\\": \\"VAELoader\\", \\"inputs\\": {\\"vae_name\\": \\"ae.sft\\"}, \\"_properties\\": null}, \\"10038\\": {\\"class_type\\": \\"CLIPTextEncode\\", \\"inputs\\": {\\"clip\\": [\\"10022\\", 1], \\"text\\": \\"Closeup body, A hyper-stylistic,, extremely detailed image is a breathtaking painting created from a combination of smeared black and gold metallic colors. The silhouette of a young  woman is captured in streaks as if they were moving rapidly in the same direction. The black paint is applied in bold, dynamic strokes, creating a sense of energy and movement that contrasts beautifully with the gold accents. Gold paint is used to highlight the female silhouette, adding a sense of depth and dimension to the image. The overall effect is an exciting, surreal dynamism, as if the viewer has captured a fleeting moment in time. Every detail of the image is meticulously detailed, from the subtle, swirling patterns of the gold paint to the complex, textural patterns of the black paint. The contrasts between light and dark, color and texture create a sense of tension and energy that draws the viewer in, inviting them to explore the kinetic world of the painting. the highest quality, intricate detail, visually stunning, masterpiece, black and gold street backdrop\\", \\"token_normalization\\": \\"none\\", \\"weight_interpretation\\": \\"comfy\\"}, \\"_properties\\": null}, \\"10039\\": {\\"class_type\\": \\"CLIPTextEncode\\", \\"inputs\\": {\\"clip\\": [\\"10022\\", 1], \\"text\\": \\"neck,(worst quality:1.2), (low quality:1.2), (normal quality:1.2), lowres, bad anatomy, bad hands, (Integration of fingers and fingers, melting fingers), signature, watermarks, ugly, imperfect eyes, error, extra limb, missing limbs, painting by , 3d art\\\\n\\\\nembedding:bad-artist\\", \\"token_normalization\\": \\"none\\", \\"weight_interpretation\\": \\"comfy\\"}, \\"_properties\\": null}, \\"10064\\": {\\"class_type\\": \\"EmptySD3LatentImage\\", \\"inputs\\": {\\"batch_size\\": 2, \\"height\\": 1344, \\"width\\": 768}, \\"_properties\\": null}, \\"11002\\": {\\"class_type\\": \\"KSampler\\", \\"inputs\\": {\\"cfg\\": 3.5, \\"denoise\\": 1, \\"ensd\\": 31337, \\"latent_image\\": [\\"10064\\", 0], \\"model\\": [\\"10022\\", 0], \\"negative\\": [\\"10039\\", 0], \\"positive\\": [\\"10038\\", 0], \\"sampler_name\\": \\"dpmpp_2m\\", \\"scheduler\\": \\"sgm_uniform\\", \\"seed\\": 3971715163, \\"seed_mode\\": \\"A1111\\", \\"steps\\": 25}, \\"_properties\\": null}, \\"11021\\": {\\"class_type\\": \\"VAEDecode\\", \\"inputs\\": {\\"samples\\": [\\"11002\\", 0], \\"vae\\": [\\"10023\\", 0]}, \\"_properties\\": null}, \\"12005\\": {\\"class_type\\": \\"SaveImage\\", \\"inputs\\": {\\"filename_prefix\\": \\"903908994664570572\\", \\"images\\": [\\"11021\\", 0]}, \\"_properties\\": null}}, \\"workflow\\": undefined}","steps":25,"width":768,"height":1344,"prompt":"Closeup body, A hyper-stylistic,, extremely detailed image is a breathtaking painting created from a combination of smeared black and gold metallic colors. The silhouette of a young  woman is captured in streaks as if they were moving rapidly in the same direction. The black paint is applied in bold, dynamic strokes, creating a sense of energy and movement that contrasts beautifully with the gold accents. Gold paint is used to highlight the female silhouette, adding a sense of depth and dimension to the image. The overall effect is an exciting, surreal dynamism, as if the viewer has captured a fleeting moment in time. Every detail of the image is meticulously detailed, from the subtle, swirling patterns of the gold paint to the complex, textural patterns of the black paint. The contrasts between light and dark, color and texture create a sense of tension and energy that draws the viewer in, inviting them to explore the kinetic world of the painting. the highest quality, intricate detail, visually stunning, masterpiece, black and gold street backdrop","denoise":1,"sampler":"DPM++ 2M","cfgScale":3.5,"scheduler":"sgm_uniform","negativePrompt":"neck,(worst quality:1.2), (low quality:1.2), (normal quality:1.2), lowres, bad anatomy, bad hands, (Integration of fingers and fingers, melting fingers), signature, watermarks, ugly, imperfect eyes, error, extra limb, missing limbs, painting by , 3d art\\n\\nembedding:bad-artist"},"username":"Sheat13","baseModel":"Chroma","modelVersionIds":[]}`;
      const prompts = [ `{"kind":"textual","text":"${text}"}`, `{"kind":"instructions","value":${instructions}}` ];
      for (const prompt of prompts)
      {
        const string = `{"schemaVersion":1,"id":"${id}","url":"${url}","modelTags":["${modelTag}"],"software":"picteus","inputAssets":["${inputAsset}"],"aspectRatio":${aspectRatio},"prompt":${prompt}}`;
        const object = JSON.parse(string);
        const recipe: GenerationRecipe = plainToInstanceViaJSON(GenerationRecipe, object);
        expect(recipe.id).toBe(id);
        expect(recipe.url).toBe(url);
        expect(recipe.aspectRatio).toBe(aspectRatio);
        expect(recipe.modelTags[0]).toBe(modelTag);
        expect(recipe.inputAssets![0]).toBe(inputAsset);
        expect(recipe.prompt).toEqual(recipe.prompt.kind === PromptKind.Textual ? new TextualPrompt(text) : new InstructionsPrompt(JSON.parse(instructions)));
      }
    }
  });

  test("fixUtimesSync", async () =>
  {
    const filePath = path.join(core.getWorkingDirectoryPath(), "file.txt");
    fs.writeFileSync(filePath, "content");
    const date = new Date(Date.now() - 5 * 1_000);
    if (process.platform === "win32")
    {
      date.setMilliseconds(0);
    }
    fixUtimesSync(filePath, date);
    const stats = fs.lstatSync(filePath);
    expect(stats.mtime).toEqual(date);
    expect(stats.atime).toEqual(date);
    expect(stats.birthtime).toEqual(date);
  });

  test("ensureDirectory", async () =>
  {
    const mainDirectoryPath = path.join(core.getWorkingDirectoryPath(), "main");
    fs.mkdirSync(mainDirectoryPath, { recursive: true });
    {
      // We assess with no symbolic link
      {
        // We assess with a non-existing directory
        const directoryPath = path.join(mainDirectoryPath, "dir1");
        for (let index = 0; index < 2; index++)
        {
          ensureDirectory(directoryPath);
          expect(fs.existsSync(directoryPath)).toBe(true);
          expect(fs.lstatSync(directoryPath).isDirectory()).toBe(true);
        }
      }
      {
        // We assess with a non-existent symbolic directory
        const directoryPath = path.join(mainDirectoryPath, "dir2");
        fs.symlinkSync(mainDirectoryPath, directoryPath);
        for (let index = 0; index < 2; index++)
        {
          ensureDirectory(directoryPath);
          expect(fs.existsSync(directoryPath)).toBe(true);
          expect(fs.lstatSync(directoryPath).isSymbolicLink()).toBe(true);
        }
      }
      {
        // We assess with a file which already exists
        const nodePath = path.join(mainDirectoryPath, "path1");
        fs.writeFileSync(nodePath, "");
        expect(() => ensureDirectory(nodePath)).toThrow(new Error(`The path '${nodePath}' already exists and is not a directory`));
      }
      {
        // We assess with a symbolic link which does not exist
        const nodePath = path.join(mainDirectoryPath, "path2");
        fs.symlinkSync("/invalid/path", nodePath);
        expect(() => ensureDirectory(nodePath)).toThrow(new Error(`The path '${nodePath}' points to a symbolic link with a non-existing target`));
      }
    }
    {
      const secondDirectoryPath = path.join(core.getWorkingDirectoryPath(), "second");
      fs.mkdirSync(secondDirectoryPath, { recursive: true });
      // We assess with a symbolic link
      {
        // We assess with a non-existing directory
        const directoryPath = path.join(mainDirectoryPath, "dir3");
        for (let index = 0; index < 2; index++)
        {
          ensureDirectory(directoryPath, secondDirectoryPath, index === 1);
          expect(fs.existsSync(directoryPath)).toBe(true);
          expect(fs.lstatSync(directoryPath).isSymbolicLink()).toBe(true);
        }
      }
      {
        const targetDirectoryPath = path.join(core.getWorkingDirectoryPath(), "target");
        // We assess with a non-existent symbolic directory
        fs.symlinkSync(mainDirectoryPath, targetDirectoryPath);
        const directoryPath = path.join(mainDirectoryPath, "dir4");
        for (let index = 0; index < 1; index++)
        {
          ensureDirectory(directoryPath, targetDirectoryPath, index === 1);
          expect(fs.existsSync(directoryPath)).toBe(true);
          expect(fs.lstatSync(directoryPath).isSymbolicLink()).toBe(true);
        }
      }
      {
        // We assess with a file which already exists
        const nodePath = path.join(secondDirectoryPath, "path1");
        fs.writeFileSync(nodePath, "");
        expect(() => ensureDirectory(nodePath, secondDirectoryPath)).toThrow(new Error(`The path '${nodePath}' already exists and is not the expected symbolic link to '${secondDirectoryPath}'`));
        ensureDirectory(nodePath, secondDirectoryPath, true);
        expect(fs.existsSync(nodePath)).toBe(true);
        expect(fs.lstatSync(nodePath).isSymbolicLink()).toBe(true);
      }
      {
        // We assess with a symbolic link which does not exist
        const nodePath = path.join(secondDirectoryPath, "path2");
        fs.symlinkSync("/invalid/path", nodePath);
        expect(() => ensureDirectory(nodePath, secondDirectoryPath)).toThrow(new Error(`The path '${nodePath}' already exists and is not the expected symbolic link to '${secondDirectoryPath}'`));
        ensureDirectory(nodePath, secondDirectoryPath, true);
        expect(fs.existsSync(nodePath)).toBe(true);
        expect(fs.lstatSync(nodePath).isSymbolicLink()).toBe(true);
      }
    }
  });

  test("moveDirectory", async () =>
  {
    const sourceDirectoryPath = path.join(core.getWorkingDirectoryPath(), "source");
    const targetDirectoryPath = path.join(core.getWorkingDirectoryPath(), "target");
    const fileName = "file.txt";
    const filePath = path.join(targetDirectoryPath, fileName);
    {
      fs.mkdirSync(sourceDirectoryPath);
      fs.writeFileSync(path.join(sourceDirectoryPath, fileName), "");
      await move(sourceDirectoryPath, targetDirectoryPath);
      expect(fs.existsSync(sourceDirectoryPath)).toBe(false);
      expect(fs.existsSync(targetDirectoryPath)).toBe(true);
      expect(fs.existsSync(filePath)).toBe(true);
    }
    {
      fs.mkdirSync(sourceDirectoryPath);
      const newFilePath = path.join(sourceDirectoryPath, fileName);
      await move(filePath, newFilePath);
      expect(fs.existsSync(filePath)).toBe(false);
      expect(fs.existsSync(newFilePath)).toBe(true);
    }
  });

  test("ParametersChecker", async () =>
  {
    const name = "name";
    const errorCode = 3;
    {
      // We assess the file system node name
      {
        // We assess with an invalid value
        const values = [ `directory\\a-file-path`, `directory/a-file-path` ];
        for (const value of values)
        {
          await expect(async () =>
          {
            parametersChecker.checkString(name, value, FieldLengths.l128, StringNature.FileSystemFileName);
          }).rejects.toThrow(new ServiceError(`The parameter '${name}' with value '${value}' is invalid because it contains illegal characters`, BAD_REQUEST, errorCode));
        }
      }
      {
        // We assess with a valid value
        const values = [ `a-file-path`, `a file path` ];
        for (const value of values)
        {
          parametersChecker.checkString(name, value, FieldLengths.l128, StringNature.FileSystemFileName);
        }
      }
    }
    {
      // We assess the file node paths
      const directoryPath = getTemporaryDirectoryPath();
      const filePath = path.join(directoryPath, "file");
      fs.writeFileSync(filePath, "");
      const validSymbolicLinkDirectoryPath = path.join(directoryPath, "symbolicDirectory");
      fs.symlinkSync(directoryPath, validSymbolicLinkDirectoryPath);
      const brokenSymbolicLinkDirectoryPath = path.join(directoryPath, "brokenSymbolicDirectory");
      fs.symlinkSync(path.join(directoryPath, randomUUID()), brokenSymbolicLinkDirectoryPath);
      const validSymbolicLinkFilePath = path.join(directoryPath, "symbolicFile");
      fs.symlinkSync(filePath, validSymbolicLinkFilePath);
      const brokenSymbolicLinkFilePath = path.join(directoryPath, "brokenSymbolicFile");
      fs.symlinkSync(path.join(directoryPath, randomUUID()), brokenSymbolicLinkFilePath);

      {
        // We assess with invalid values
        for (const value of [ ".", "..", "./name", "../name", "path/name", "nameWith<", "nameWith>", "nameWith:", "nameWith\\", "nameWith*", "nameWith|", "nameWith?", "nameWith\"", "nameWith" + String.fromCodePoint(0) ])
        {
          await expect(async () =>
          {
            parametersChecker.checkString(name, value, FieldLengths.l128, StringNature.FileSystemFileName);
          }).rejects.toThrow(new ServiceError(`The parameter '${name}' with value '${value}' is invalid because it contains illegal characters`, BAD_REQUEST, errorCode));
        }
        for (const value of [ filePath, validSymbolicLinkFilePath ])
        {
          await expect(async () =>
          {
            parametersChecker.checkString(name, value, FieldLengths.l128, StringNature.FileSystemDirectoryPath);
          }).rejects.toThrow(new ServiceError(`The parameter '${name}' with value '${value}' is invalid because it does corresponds to a directory`, BAD_REQUEST, errorCode));
        }
        for (const value of [ directoryPath, validSymbolicLinkDirectoryPath ])
        {
          await expect(async () =>
          {
            parametersChecker.checkString(name, value, FieldLengths.l128, StringNature.FileSystemFilePath);
          }).rejects.toThrow(new ServiceError(`The parameter '${name}' with value '${value}' is invalid because it does corresponds to a file`, BAD_REQUEST, errorCode));
        }
        for (const value of [ brokenSymbolicLinkDirectoryPath, brokenSymbolicLinkFilePath ])
        {
          for (const nature of [ StringNature.FileSystemDirectoryPath, StringNature.FileSystemFilePath ])
          {
            await expect(async () =>
            {
              parametersChecker.checkString(name, value, FieldLengths.l128, nature);
            }).rejects.toThrow(new ServiceError(`The parameter '${name}' with value '${value}' is invalid because it corresponds to a broken symbolic link`, BAD_REQUEST, errorCode));
          }
        }
        for (const nature of Object.keys(StringNature) as StringNature[])
        {
          const value = "a".repeat(128 + 1);
          await expect(async () =>
          {
            parametersChecker.checkString(name, value, FieldLengths.l128, nature);
          }).rejects.toThrow(new ServiceError(`The parameter '${name}' with value '${value}' is invalid because it exceeds 128 characters`, BAD_REQUEST, errorCode));
        }
      }
      {
        // We assess with valid values
        parametersChecker.checkString(name, directoryPath, FieldLengths.l128, StringNature.FileSystemDirectoryPath);
        parametersChecker.checkString(name, validSymbolicLinkDirectoryPath, FieldLengths.l128, StringNature.FileSystemDirectoryPath);
        parametersChecker.checkString(name, filePath, FieldLengths.l128, StringNature.FileSystemFilePath);
        parametersChecker.checkString(name, validSymbolicLinkFilePath, FieldLengths.l128, StringNature.FileSystemFilePath);
        parametersChecker.checkString(name, "", FieldLengths.l128, StringNature.FileSystemRelativeDirectoryPath, false, true);
      }
    }
    {
      // We assess with a non-existing environment variable
      const environmentVariableName = randomUUID();
      await expect(async () =>
      {
        environmentVariableChecker.checkString(environmentVariableName, undefined, FieldLengths.l32, StringNature.Free);
      }).rejects.toThrow(new ServiceError(`The '${environmentVariableName}' environment variable is missing`, BAD_REQUEST, errorCode));
    }
  });

  test("JSON schema", async () =>
  {
    const ajv = computeAjv();
    const validate = ajv.getSchema("http://json-schema.org/draft-07/schema#");
    {
      expect(validate!({
        type: "object",
        properties:
          {
            foo: { type: "int" }
          },
        required: [ "foo" ]
      })).toBeFalsy();
      expect(validate?.errors).toBeDefined();
      expect(validate?.errors?.length).toEqual(3);
    }
    {
      expect(validate!({
        type: "object",
        properties:
          {
            foo: { type: "integer" },
            bar: { type: "string" }
          },
        required: [ "foo" ]
      })).toBeTruthy();
      expect(validate?.errors).toBeNull();
    }
    {
      expect(validate!({
        type: "object",
        properties:
          {
            userName: {
              type: "string2",
              description: "The identifier",
              minLength: 1,
              maxLength: 64,
              default: "id"
            }
          }
      })).toBeFalsy();
      expect(validate?.errors).toBeDefined();
    }

    {
      // We assess the JSON schema validation
      validateJsonSchema(ajv, {});
      await expect(async () =>
      {
        validateJsonSchema(ajv, { dummy: "value" });
      }).rejects.toThrow(new Error("strict mode: unknown keyword: \"dummy\""));
      await expect(async () =>
      {
        validateJsonSchema(ajv, { type: "invalid" });
      }).rejects.toThrow(new Error("the 'enum' property '/type' must be equal to one of the allowed values"));
    }
    {
      // We assess the JSON schema validation against a value
      {
        const schema =
          {
            type: "object",
            properties:
              {
                favoriteColor:
                  {
                    title: "Favorite color",
                    description: "What is your favorite color?",
                    type: "string",
                    default: "pink"
                  },
                likeChocolate:
                  {
                    title: "Chocolate?",
                    description: "Do you like chocolate?",
                    type: "boolean"
                  }
              },
            required: [ "favoriteColor" ],
            additionalProperties: false
          };
        const value = { favoriteColor: "pink", age: 35, likeChocolate: true };
        await expect(async () =>
        {
          validateSchema(ajv, schema, value);
        }).rejects.toThrow(new Error("the entity at '/' should not have the 'age' property"));
      }
      {
        // We assess with the unknown "uri" format
        const schema =
          {
            "type": "object",
            "required": [
              "prompt"
            ],
            "properties": {
              "size": {
                "allOf": [
                  {
                    "enum": [
                      "1K",
                      "2K",
                      "4K",
                      "custom"
                    ],
                    "type": "string",
                    "title": "size",
                    "description": "An enumeration."
                  }
                ],
                "default": "2K",
                "description": "Image resolution: 1K (1024px), 2K (2048px), 4K (4096px), or 'custom' for specific dimensions."
              },
              "width": {
                "type": "integer",
                "title": "Width",
                "default": 2048,
                "maximum": 4096,
                "minimum": 1024,
                "description": "Custom image width (only used when size='custom'). Range: 1024-4096 pixels."
              },
              "height": {
                "type": "integer",
                "title": "Height",
                "default": 2048,
                "maximum": 4096,
                "minimum": 1024,
                "description": "Custom image height (only used when size='custom'). Range: 1024-4096 pixels."
              },
              "prompt": {
                "type": "string",
                "title": "Prompt",
                "description": "Text prompt for image generation"
              },
              "max_images": {
                "type": "integer",
                "title": "Max Images",
                "default": 1,
                "maximum": 15,
                "minimum": 1,
                "description": "Maximum number of images to generate when sequential_image_generation='auto'. Range: 1-15. Total images (input + generated) cannot exceed 15."
              },
              "image_input": {
                "type": "array",
                "items": {
                  "type": "string",
                  "format": "uri"
                },
                "title": "Image Input",
                "default": [],
                "description": "Input image(s) for image-to-image generation. List of 1-10 images for single or multi-reference generation."
              },
              "aspect_ratio": {
                "allOf": [
                  {
                    "enum": [
                      "match_input_image",
                      "1:1",
                      "4:3",
                      "3:4",
                      "16:9",
                      "9:16",
                      "3:2",
                      "2:3",
                      "21:9"
                    ],
                    "type": "string",
                    "title": "aspect_ratio",
                    "description": "An enumeration."
                  }
                ],
                "default": "match_input_image",
                "description": "Image aspect ratio. Only used when size is not 'custom'. Use 'match_input_image' to automatically match the input image's aspect ratio."
              },
              "enhance_prompt": {
                "type": "boolean",
                "title": "Enhance Prompt",
                "default": true,
                "description": "Enable prompt enhancement for higher quality results, this will take longer to generate."
              },
              "sequential_image_generation": {
                "allOf": [
                  {
                    "enum": [
                      "disabled",
                      "auto"
                    ],
                    "type": "string",
                    "title": "sequential_image_generation",
                    "description": "An enumeration."
                  }
                ],
                "default": "disabled",
                "description": "Group image generation mode. 'disabled' generates a single image. 'auto' lets the model decide whether to generate multiple related images (e.g., story scenes, character variations)."
              }
            },
            "additionalProperties": false
          };
        const value =
          {
            "size": "2K",
            "width": 2048,
            "height": 2048,
            "prompt": "prompt",
            "max_images": 1,
            "image_input": [],
            "aspect_ratio": "match_input_image",
            "enhance_prompt": true,
            "sequential_image_generation": "disabled"
          };
        validateSchema(ajv, schema, value);
      }
      {
        // We assess with the "date" format
        const schema =
          {
            type: "object",
            properties:
              {
                birthDate:
                  {
                    type: "string",
                    format: "date"
                  }
              },
            required: [ "birthDate" ]
          };
        validateSchema(ajv, schema, { birthDate: "2026-11-12" });
        await expect(async () =>
        {
          validateSchema(ajv, schema, { birthDate: "invalid-date" });
        }).rejects.toThrow();
      }
    }
  });

  test("AiModel", async () =>
  {
    const valid128Id = "a".repeat(128);
    const invalid129Id = "a".repeat(128 + 1);

    const valid = await toInstanceAndValidate(AiModel, {
      technicalId: valid128Id,
      name: "model",
      modalities: [ AiModelModality.ImageEmbeddings, AiModelModality.TextEmbeddings ]
    }, false, true);
    expect("success" in valid).toBe(true);

    const invalidLength = await toInstanceAndValidate(AiModel, {
      technicalId: invalid129Id,
      name: "model",
      modalities: [ AiModelModality.ImageEmbeddings ]
    }, false, true);
    expect("error" in invalidLength).toBe(true);

    const missingModalities = await toInstanceAndValidate(AiModel, {
      technicalId: "valid-id",
      name: "model",
      modalities: []
    }, false, true);
    expect("error" in missingModalities).toBe(true);
  });

  test.each([ [ false, false ], [ true, false ], [ true, true ] ])("watchPath with file preexisting=%p and with path as file=%p", async (isFilePreexisting: boolean, isNodeFile: boolean) =>
  {
    const directoryPath = core.prepareEmptyDirectory("watch");
    const fileName = "file";
    const filePath = path.join(directoryPath, fileName);
    if (isFilePreexisting === true)
    {
      fs.writeFileSync(filePath, "content", { encoding: "utf8" });
    }
    const millisecondsArray: number[] = [];
    const milliseconds = Core.fastestIntervalInMilliseconds * 3;
    const eventListener: (event: WatcherEvent, relativePath: string) => Promise<void> = jest.fn(async () =>
    {
      millisecondsArray.push(Date.now());
      return await new Promise<void>((resolve) =>
      {
        setTimeout(resolve, milliseconds);
      });
    });

    const terminator = await watchPath(isNodeFile === true ? filePath : directoryPath, undefined, eventListener, undefined);
    try
    {
      let calledTimes = 1;
      {
        fs.writeFileSync(filePath, "newContent", { encoding: "utf8" });
        await waitForExpect(async () =>
        {
          expect(eventListener).toHaveBeenCalledTimes(calledTimes);
          expect(eventListener).toHaveBeenCalledWith(isFilePreexisting === true ? WatcherEvent.Changed : WatcherEvent.Added, fileName);
        });
        fs.rmSync(filePath);
        calledTimes++;
        await waitForExpect(async () =>
        {
          expect(eventListener).toHaveBeenCalledTimes(calledTimes);
          expect(eventListener).toHaveBeenLastCalledWith(WatcherEvent.Deleted, fileName);
        });
      }

      if (isNodeFile !== true)
      {
        // We now copy two files in succession to make sure that both are detected
        const sourceFilePath = path.join(core.getWorkingDirectoryPath(), "file");
        fs.writeFileSync(sourceFilePath, "newContent", { encoding: "utf8" });
        const file1Name = "file1";
        const file1Path = path.join(directoryPath, file1Name);
        const file2Name = "file2";
        const file2Path = path.join(directoryPath, file2Name);
        fs.copyFileSync(sourceFilePath, file1Path);
        fs.copyFileSync(sourceFilePath, file2Path);
        calledTimes += 2;
        await waitForExpect(async () =>
        {
          expect(eventListener).toHaveBeenCalledTimes(calledTimes);
          expect(eventListener).toHaveBeenCalledWith(WatcherEvent.Added, file1Name);
          expect(eventListener).toHaveBeenCalledWith(WatcherEvent.Added, file2Name);
        });
        expect(millisecondsArray[millisecondsArray.length - 1] - millisecondsArray[millisecondsArray.length - 2]).toBeGreaterThanOrEqual(milliseconds * .95);
      }

      await terminator();

      // We make sure that the watcher is not operational anymore, once terminated
      fs.writeFileSync(filePath, "otherContent", { encoding: "utf8" });
      await core.wait();
      expect(eventListener).toHaveBeenCalledTimes(calledTimes);
    }
    finally
    {
      await terminator();
    }
  });

  test("DeepObjectPipeTransform", async () =>
  {
    const object: SearchParameters | unknown = new DeepObjectPipeTransform<SearchParameters>().transform({
        filter:
          {
            criteria: undefined,
            sorting: undefined
          },
        "filter[criteria][keyword][text]": "man",
        "filter[criteria][keyword][inName]": "true",
        "filter[criteria][keyword][inMetadata]": "true",
        "filter[criteria][keyword][inFeatures]": "false",
        "filter[criteria][formats]": "WEBP",
        "filter[sorting][property]": "creationDate",
        "filter[sorting][isAscending]": "false",
        range: undefined,
        "range[take]": "40",
        "range[skip]": "0"
      }, { type: "query", metatype: SearchParameters, data: undefined }
    );
    expect(object).toBeDefined();
    const imageSearchParameters: SearchParameters = object!;
    expect(imageSearchParameters).toEqual({
      "filter": {
        "criteria": {
          "formats": [
            "WEBP"
          ],
          "keyword": {
            "inFeatures": false,
            "inMetadata": true,
            "inName": true,
            "text": "man"
          }
        },
        "sorting": {
          "isAscending": false,
          "property": "creationDate"
        }
      },
      "range": {
        "skip": 0,
        "take": 40
      }
    });
  });

  test("Bottleneck", async () =>
  {
    const milliseconds = 50;
    const timeoutInMilliseconds = 2 * milliseconds;
    const options: Bottleneck.ConstructorOptions =
      {
        minTime: milliseconds,
        maxConcurrent: 1
      };
    const bottleneck = new Bottleneck(options);
    const notSetValue = -1;
    const taskTimestamps: { startMilliseconds: number, endMilliseconds: number }[] = Array(10).fill(0).map(() =>
      ({ startMilliseconds: notSetValue, endMilliseconds: notSetValue }));
    const generateCallback = (index: number) =>
    {
      return new Promise<void>(resolve =>
      {
        taskTimestamps[index].startMilliseconds = Date.now();
        logger.debug(`Starting the task with index ${index}`);
        setTimeout(() =>
        {
          taskTimestamps[index].endMilliseconds = Date.now();
          logger.debug(`Ending the task with index ${index}`);
          resolve();
        }, timeoutInMilliseconds);
      });
    };
    for (let index = 0; index < taskTimestamps.length; index++)
    {
      // noinspection ES6MissingAwait
      bottleneck.schedule(() => generateCallback(index));
    }
    await core.waitUntil(async () =>
    {
      return taskTimestamps.filter(entry => entry.startMilliseconds === notSetValue || entry.endMilliseconds === notSetValue).length === 0;
    });
    for (let index = 1; index < taskTimestamps.length; index++)
    {
      const previousTimestamp = taskTimestamps[index - 1];
      const nextTimestamp = taskTimestamps[index];
      expect(nextTimestamp.startMilliseconds - previousTimestamp.startMilliseconds).toBeGreaterThanOrEqual(timeoutInMilliseconds);
      expect(nextTimestamp.startMilliseconds - previousTimestamp.endMilliseconds).toBeGreaterThanOrEqual(0);
    }
  });

  test("networkSecurity", async () =>
  {
    networkSecurity.update("127.0.0.1", [ "http://my-domain.local:8080", "https://another-domain.com/" ], 2999, 3001);

    const expectedOrigins = [
      "http://localhost:2999",
      "https://localhost:2999",
      "http://127.0.0.1:2999",
      "https://127.0.0.1:2999",
      "http://my-domain.local:8080",
      "https://another-domain.com"
    ];
    for (const expectedOrigin of expectedOrigins)
    {
      expect(networkSecurity.computeAllowedOrigins()).toContain(expectedOrigin);
    }

    // We assess that computeAllowedHosts returns the expected hostnames
    const expectedHosts = [ "localhost", "127.0.0.1", "::1", "my-domain.local", "another-domain.com" ];
    for (const expectedHost of expectedHosts)
    {
      expect(networkSecurity.computeAllowedHosts()).toContain(expectedHost);
    }

    // We assess that computeAllowedOrigins and computeAllowedHosts cache their values
    const cachedOrigins = networkSecurity.computeAllowedOrigins();
    expect(networkSecurity.computeAllowedOrigins()).toBe(cachedOrigins);

    const cachedHosts = networkSecurity.computeAllowedHosts();
    expect(networkSecurity.computeAllowedHosts()).toEqual(cachedHosts);

    // We assess that update invalidates the cache
    networkSecurity.update("192.168.1.100", [ "http://extra-domain.org" ], 8080, 8081);
    expect(networkSecurity.computeAllowedOrigins()).not.toBe(cachedOrigins);
    expect(networkSecurity.computeAllowedOrigins()).toContain("http://192.168.1.100:8080");
    expect(networkSecurity.computeAllowedHosts()).not.toBe(cachedHosts);
    expect(networkSecurity.computeAllowedHosts()).toContain("extra-domain.org");

    // We reset to initial configuration for remaining checks
    networkSecurity.update("127.0.0.1", [ "http://my-domain.local:8080", "https://another-domain.com/" ], 2999, 3001);

    // We assess origin checks
    const originTestCases: [ string | undefined, boolean ][] = [
      [ undefined, true ],
      [ "http://localhost:2999", true ],
      [ "http://127.0.0.1:2999", true ],
      [ "http://my-domain.local:8080", true ],
      [ "https://another-domain.com", true ],
      [ "file:///index.html", true ],
      [ "app://picteus", true ],
      [ "vscode-webview://webview", false ],
      [ "http://malicious-website.com", false ],
      [ "http://localhost:4000", false ]
    ];
    for (const [ origin, isAllowed ] of originTestCases)
    {
      expect(networkSecurity.isAllowedOrigin(origin)).toEqual(isAllowed);
    }

    // We assess host checks
    const hostTestCases: [ string | undefined, boolean ][] = [
      [ undefined, false ],
      [ "localhost", true ],
      [ "localhost:3001", true ],
      [ "127.0.0.1", true ],
      [ "127.0.0.1:3001", true ],
      [ "[::1]:3001", true ],
      [ "::1", true ],
      [ "my-domain.local:8080", true ],
      [ "another-domain.com", true ],
      [ "attacker.com", false ],
      [ "attacker.com:3001", false ]
    ];
    for (const [ host, isAllowed ] of hostTestCases)
    {
      expect(networkSecurity.isAllowedHost(host)).toEqual(isAllowed);
    }
  });

});

describe("Miscellaneous via module", () =>
{

  const base = new Base(false);

  beforeAll(async () =>
  {
    await Base.beforeAll();
  });

  beforeEach(async () =>
  {
    await base.beforeEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    await base.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Base.afterAll();
  });

  test("referenceDatabaseFilePath", async () =>
  {
    const databaseFilePath = path.join(base.getWorkingDirectoryPath(), "newDatabase.db");
    await base.restart(async () =>
    {
      paths.referenceDatabaseFilePath = base.originalDatabaseDirectoryPath;
      paths.regularDatabaseFilePath = databaseFilePath;
    });
    expect(fs.existsSync(databaseFilePath)).toBe(true);
  });

  test("migrateDatabaseWithSuccess", async () =>
  {
    const migrationsDirectoryPath = base.prepareEmptyDirectory("migrations", base.getWorkingDirectoryPath());
    const firstMigrationDirectoryName = "0";
    writeMigration(migrationsDirectoryPath, firstMigrationDirectoryName, "");
    // We write the second script first to make sure that the migration scripts are run in the right order
    const type2 = "type2";
    const value2 = "value2";
    const thirdMigrationDirectoryName = "2";
    writeMigration(migrationsDirectoryPath, thirdMigrationDirectoryName, `-- InsertValue
INSERT INTO Test (type, value) VALUES ('${type2}','${value2}');`);
    const type1 = "type1";
    const value1 = "value1";
    const secondMigrationDirectoryName = "1";
    writeMigration(migrationsDirectoryPath, secondMigrationDirectoryName, `-- CreateTable
CREATE TABLE "Test" ("type" TEXT NOT NULL, "value" TEXT NOT NULL);
-- InsertValue
INSERT INTO Test (type, value) VALUES ('${type1}','${value1}');`);

    const prismaClientWrapper = base.getRegularDatabaseProvider().prismaClientWrapper;
    await prismaClientWrapper.setMigration(firstMigrationDirectoryName);
    paths.migrationDirectoryPath = migrationsDirectoryPath;
    await base.getAdministrationController().migrateDatabase();

    // noinspection SqlResolve
    expect(await prismaClientWrapper.prisma.$queryRaw(Prisma.sql([ `SELECT value
                                                                    from Test
                                                                    WHERE type = '${type1}';` ]))).toEqual([ { value: value1 } ]);
    // noinspection SqlResolve
    expect(await prismaClientWrapper.prisma.$queryRaw(Prisma.sql([ `SELECT value
                                                                    from Test
                                                                    WHERE type = '${type2}';` ]))).toEqual([ { value: value2 } ]);
    expect(await prismaClientWrapper.getMigration()).toEqual(thirdMigrationDirectoryName);
  });

  test("migrateDatabaseWithFailure", async () =>
  {
    const migrationsDirectoryPath = base.prepareEmptyDirectory("migrations", base.getWorkingDirectoryPath());
    const firstMigrationDirectoryName = "0";
    writeMigration(migrationsDirectoryPath, firstMigrationDirectoryName, "");
    const secondMigrationDirectoryName = "1";
    const TABLE = "TABLE";
    writeMigration(migrationsDirectoryPath, secondMigrationDirectoryName, `CREATE ${TABLE} "Dummy" ("type" TEXT NOT NULL, "value" TEXT NOT NULL);`);
    const thirdMigrationDirectoryName = "2";
    const nonexistentTableName = "Test";
    const fileName = writeMigration(migrationsDirectoryPath, thirdMigrationDirectoryName, `INSERT INTO ${nonexistentTableName} (type, value)
                                                                                           VALUES ('type', 'value');`);

    const prismaClientWrapper = base.getRegularDatabaseProvider().prismaClientWrapper;
    await prismaClientWrapper.setMigration(firstMigrationDirectoryName);
    paths.migrationDirectoryPath = migrationsDirectoryPath;
    await expect(async () =>
    {
      await base.getAdministrationController().migrateDatabase();
    }).rejects.toThrow(new ServiceError(`The migration script '${thirdMigrationDirectoryName}/${fileName}' was a failure. Reason: 'no such table: ${nonexistentTableName}'`, INTERNAL_SERVER_ERROR, -1));

    expect(await prismaClientWrapper.getMigration()).toEqual(secondMigrationDirectoryName);
  });

  test("EventEmitter", async () =>
  {
    const emitter = base.getEventEmitter();
    const eventPrefixName = "broadcast|";
    const eventName = eventPrefixName + "event.with.dots";
    const value = { key: "value" };
    const listener: (value: object) => Promise<void> = jest.fn(() =>
    {
      return Promise.resolve();
    });
    emitter.on(eventName, listener);
    // The event listener with wildcards does not work
    emitter.on(eventPrefixName + NotifierService.eventWildcardSuffix, listener);
    emitter.emit(eventName, value);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(value);
    {
      emitter.on(eventPrefixName, listener);
      emitter.emit(eventName, "otherValue");
      expect(listener).toHaveBeenCalledTimes(2);
    }
  });

  test("NotifierService", async () =>
  {
    const entityName = EventEntity.Image;
    const action = ImageEventAction.TagsUpdated;
    {
      const event = NotifierService.parseEvent(NotifierService.buildEvent(entityName, action));
      expect(event.eventEntity).toBe(entityName);
      expect(event.action).toBe(action);
    }
    {
      const action = ImageEventAction.EmbeddingsUpdated;
      const event = NotifierService.parseEvent(NotifierService.buildEvent(entityName, action));
      expect(event.eventEntity).toBe(entityName);
      expect(event.action).toBe(action);
    }
    {
      const state = "state";
      const event = NotifierService.parseEvent(NotifierService.buildEvent(entityName, action, state));
      expect(event.eventEntity).toBe(entityName);
      expect(event.action).toBe(action);
      expect(event.state).toBe(state);
    }
    {
      // We assess with and without a marker
      const notifier = base.getNotifierService();
      const eventEntity = EventEntity.Extension;
      const action = RepositoryEventAction.Created;
      const state = "state";
      const markers = [ undefined, "marker" ];
      for (const marker of markers)
      {
        const listener: (event: string, value: object, marker?: string) => Promise<void> = jest.fn(() =>
        {
          return Promise.resolve();
        });
        const offAllListener = notifier.onAll(async (event: string, value: object, marker?: string) =>
        {
          await listener(event, value, marker);
        });
        const offOnListener = notifier.on(eventEntity, action, state, async (event: string, value: object, marker?: string) =>
        {
          await listener(event, value, marker);
        });
        const value = { key: "value" };
        const event = eventEntity + NotifierService.delimiter + action + NotifierService.stateDelimiter + state;
        const expectedCallTimes = 2;
        {
          notifier.emit(eventEntity, action, state, value, marker);
          expect(listener).toHaveBeenCalledTimes(expectedCallTimes);
          expect(listener).toHaveBeenCalledWith(event, value, marker);
        }
        {
          // We make sure that we do not receive any more event when the listeners are removed
          offAllListener.off();
          offOnListener.off();
          notifier.emit(eventEntity, action, state, value, marker);
          expect(listener).toHaveBeenCalledTimes(expectedCallTimes);
          expect(listener).toHaveBeenCalledWith(event, value, marker);
        }
      }
    }
    {
      // We assess with a callback
      const notifierService = base.getNotifierService();
      const eventEntity = EventEntity.Text;
      const action = TextEventAction.ComputeEmbeddings;
      const state = "state";
      const marker = undefined;
      const onListener: (event: string, value: object, marker?: string) => Promise<void> = jest.fn(() =>
      {
        return Promise.resolve();
      });
      const returnedValue = "returnedValue";
      const resultValue = { value: returnedValue };
      notifierService.on(eventEntity, action, state, async (event: string, value: object, marker?: string, onResult?: (value: object) => void) =>
      {
        await onListener(event, value, marker);
        if (onResult !== undefined)
        {
          onResult(resultValue);
        }
      });
      const allListener: (event: string, value: object, marker?: string) => Promise<void> = jest.fn(() =>
      {
        return Promise.resolve();
      });
      notifierService.onAll(allListener);
      const callbackListener = jest.fn((_value: string) =>
      {
      });
      const value = { key: "value" };
      const result = notifierService.emit<string>(eventEntity, action, state, value, marker, callbackListener);
      expect(result).toEqual(true);
      expect(onListener).toHaveBeenCalledTimes(1);
      expect(onListener).toHaveBeenCalledWith(eventEntity + NotifierService.delimiter + action + NotifierService.stateDelimiter + state, value, marker);
      await waitForExpect(async () =>
      {
        expect(callbackListener).toHaveBeenCalledTimes(1);
        expect(callbackListener).toHaveBeenCalledWith(returnedValue);
        expect(allListener).toHaveBeenCalledTimes(1);
      });
    }
  });

  function writeMigration(migrationsDirectoryPath: string, migration: string, sqlStatements: string): string
  {
    const directoryPath = path.join(migrationsDirectoryPath, migration);
    fs.mkdirSync(directoryPath);
    const fileName = "migration.sql";
    fs.writeFileSync(path.join(directoryPath, fileName), sqlStatements);
    return fileName;
  }

});

describe("Miscellaneous via application", () =>
{

  const base = new Base(true);

  beforeAll(async () =>
  {
    await Base.beforeAll();
  });

  beforeEach(async () =>
  {
    await base.beforeEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    await base.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Base.afterAll();
  });

  test("socket", async () =>
  {
    const notifications: { channel: string, value: object }[] = [];
    const apiKey = AuthenticationGuard.generateApiKey();
    AuthenticationGuard.masterApiKey = apiKey;
    const ioClient = await base.openSocketClient(apiKey, ({ channel, value }: SocketEventMessage) =>
    {
      notifications.push({ channel, value });
    });

    const repository = await base.prepareEmptyRepository(undefined, RepositoryMode.Enabled);

    // We wait for the 3 notifications to be received, instead of assuming that the "repository.synchronize.stopped" has already been received
    await waitForExpect(async () =>
    {
      expect(notifications.length).toEqual(3);
    });
    let index = 0;
    {
      const notification = notifications[index++];
      expect(notification.channel).toBe(EventEntity.Repository + NotifierService.delimiter + RepositoryEventAction.Created);
      expect(notification.value).toEqual({ id: repository.id });
    }
    {
      const notification = notifications[index++];
      expect(notification.channel).toBe(EventEntity.Repository + NotifierService.delimiter + RepositoryEventAction.Synchronize + NotifierService.delimiter + "started");
      expect(notification.value).toEqual({ id: repository.id });
    }
    {
      const notification = notifications[index++];
      expect(notification.channel).toBe(EventEntity.Repository + NotifierService.delimiter + RepositoryEventAction.Synchronize + NotifierService.delimiter + "stopped");
      expect(notification.value).toEqual({ id: repository.id });
    }

    ioClient.disconnect();
  });

  test("resizer", async () =>
  {
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName);

    const baseUrl = `${paths.webServicesBaseUrl}/${Resizer.webServerBasePath}`;
    {
      // We assess with an invalid parameter
      const filePath = base.imageFeeder.copyImage(base.getWorkingDirectoryPath(), base.imageFeeder.pngImageFileName);
      const response = await fetch(`${baseUrl}?u=${filePath}`);
      expect(response.status).toEqual(FORBIDDEN);
      expect(await response.json()).toEqual({
        code: 8,
        message: `Could not resize the image with URL '${filePath}'. Reason: 'it does not belong to any repository'`
      });
    }
    {
      // We assess with a valid parameter
      const response = await fetch(`${baseUrl}?u=${image.uri}`);
      expect(response.status).toEqual(OK);
      const blob = await response.blob();
      expect(blob.type).toEqual(toMimeType(image.format));

      // We assess the "If-Modified-Since" header revalidation
      const lastModified = response.headers.get("last-modified");
      expect(lastModified).not.toBeNull();
      const ifModifiedSinceHeaderName = "If-Modified-Since";
      const notModifiedResponse = await fetch(`${baseUrl}?u=${image.uri}`, { headers: { [ifModifiedSinceHeaderName]: lastModified! } });
      expect(notModifiedResponse.status).toEqual(NOT_MODIFIED);
      const modifiedResponse = await fetch(`${baseUrl}?u=${image.uri}`, { headers: { [ifModifiedSinceHeaderName]: new Date(0).toUTCString() } });
      expect(modifiedResponse.status).toEqual(OK);
    }
    {
      // We assess concurrent identical resize requests return matching resized buffers
      const resizeUrl = `${baseUrl}?u=${encodeURIComponent(image.uri)}&w=64&h=64&r=inbox`;
      const responses = await Promise.all([ fetch(resizeUrl), fetch(resizeUrl), fetch(resizeUrl) ]);
      const buffers = await Promise.all(responses.map(async (response) =>
      {
        expect(response.status).toEqual(OK);
        return Buffer.from(await response.arrayBuffer());
      }));
      expect(buffers[0].length).toBeGreaterThan(0);
      expect(buffers[1].equals(buffers[0])).toBe(true);
      expect(buffers[2].equals(buffers[0])).toBe(true);
    }
    {
      // We assess when the repository is disabled
      await base.getRepositoryController().setMode(image.repositoryId, RepositoryMode.Disabled);
      const response = await fetch(`${baseUrl}?u=${image.uri}`);
      expect(response.status).toEqual(FORBIDDEN);
      expect(await response.json()).toEqual({
        code: 8,
        message: `Could not resize the image with URL '${image.uri}'. Reason: 'it belongs to a disabled repository'`
      });
      await base.getRepositoryController().setMode(image.repositoryId, RepositoryMode.Enabled);
      const reEnabledResponse = await fetch(`${baseUrl}?u=${image.uri}`);
      expect(reEnabledResponse.status).toEqual(OK);
    }
  });

  test("Host header", async () =>
  {
    const sendHttpRequest = async (hostHeader: string): Promise<{ statusCode: number, body: string }> =>
    {
      return new Promise((resolve, reject) =>
      {
        const request = http.request({
          hostname: "127.0.0.1",
          port: paths.webServicesPortNumber,
          path: "/miscellaneous/ping",
          method: "GET",
          headers: {
            host: hostHeader
          }
        }, (response) =>
        {
          let data = "";
          response.on("data", (chunk: Buffer) =>
          {
            data += chunk.toString();
          });
          response.on("end", () =>
          {
            resolve({ statusCode: response.statusCode || 0, body: data });
          });
        });
        request.on("error", reject);
        request.end();
      });
    };

    {
      // We assess that an untrusted Host header is rejected with 403 Forbidden
      const result = await sendHttpRequest("untrusted-attacker.com");
      expect(result.statusCode).toEqual(FORBIDDEN);
      expect(result.body).toContain("Forbidden: Invalid Host header");
    }
    {
      // We assess that a trusted Host header succeeds
      const result = await sendHttpRequest(`localhost:${paths.webServicesPortNumber}`);
      expect(result.statusCode).toEqual(OK);
      expect(result.body).toEqual("pong");
    }
  });

  test("CORS origin", async () =>
  {
    const url = `${paths.webServicesBaseUrl}/miscellaneous/ping`;
    {
      // We assess that an unauthorized CORS origin does not receive Access-Control-Allow-Origin
      const response = await fetch(url, { headers: { Origin: "http://untrusted-site.com" } });
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
    }
    {
      // We assess that an authorized CORS origin receives Access-Control-Allow-Origin
      const origin = `http://localhost:${paths.webServerPortNumber}`;
      const response = await fetch(url, { headers: { Origin: origin } });
      expect(response.headers.get("access-control-allow-origin")).toEqual(origin);
    }
  });

  test("ui.widget", (): void =>
  {
    // We verify that a nested schema with UI properties is properly extracted and stripped
    const schema =
      {
        type: "object",
        properties:
          {
            imageUrl:
              {
                type: "string",
                ui: { widget: "image" }
              },
            selectedImages:
              {
                type: "array",
                items:
                  {
                    type: "string",
                    ui: { widget: "image" }
                  },
                ui: { widget: "image", inline: true }
              },
            profile:
              {
                type: "object",
                properties:
                  {
                    age:
                      {
                        type: "integer",
                        ui: { widget: "range" }
                      },
                    bio:
                      {
                        type: "string",
                        ui: { widget: "textarea" }
                      }
                  }
              }
          }
      };

    const extractedUiProperties = stripAndExtractParametersUiProperties(schema);

    // We verify extraction count and property paths
    expect(extractedUiProperties).toHaveLength(5);
    const propertyPaths = extractedUiProperties.map(extractedUiProperty => extractedUiProperty.property);
    expect(propertyPaths).toEqual([
      "imageUrl",
      "selectedImages",
      "selectedImages.items",
      "profile.age",
      "profile.bio"
    ]);

    // We verify that UI properties are stripped from the schema
    const propertySchemasToCheck: Record<string, unknown>[] = [
      schema.properties.imageUrl,
      schema.properties.selectedImages,
      schema.properties.selectedImages.items,
      schema.properties.profile.properties.age,
      schema.properties.profile.properties.bio
    ];
    for (const propertySchema of propertySchemasToCheck)
    {
      expect(propertySchema.ui).toBeUndefined();
    }

    // We assess that valid extracted UI properties pass validation
    expect(() => checkUiProperties(extractedUiProperties)).not.toThrow();

    const expectInvalidUiProperty = (uiProperty: UIProperty, expectedErrorMessage: string): void =>
    {
      expect(() => checkUiProperties([ uiProperty ])).toThrow(expectedErrorMessage);
    };

    // We assess that a non-object UI definition is rejected
    expectInvalidUiProperty(
      { property: "foo", ui: "not-an-object" as unknown as Record<string, unknown> },
      "The parameter 'ui on 'foo'' with value 'not-an-object' is invalid"
    );

    // We assess that an unsupported property in a UI definition is rejected
    expectInvalidUiProperty(
      { property: "foo", ui: { widget: "image", invalidProperty: true } },
      "The parameter 'ui' with value 'invalidProperty' is invalid"
    );

    // We assess that empty, unknown, or deprecated widget names are rejected
    expectInvalidUiProperty(
      { property: "foo", ui: { widget: "" } },
      "The parameter 'ui.widget on 'foo'' with value '' is invalid"
    );
    expectInvalidUiProperty(
      { property: "foo", ui: { widget: "unknownWidget" } },
      "The parameter 'ui.widget on 'foo'' with value 'unknownWidget' is invalid"
    );
    expectInvalidUiProperty(
      { property: "foo", ui: { widget: "images" } },
      "the widget 'images' is not supported"
    );
    expectInvalidUiProperty(
      { property: "foo", ui: { widget: "tags" } },
      "the widget 'tags' is not supported"
    );

    // We assess that widgets incompatible with property schema types are rejected
    expectInvalidUiProperty(
      {
        property: "count",
        ui: { widget: "image" },
        propertySchema: { type: "integer" }
      },
      "the widget 'image' is not compatible with property type 'integer'"
    );
    expectInvalidUiProperty(
      {
        property: "rating",
        ui: { widget: "rating" },
        propertySchema: { type: "string" }
      },
      "the widget 'rating' is not compatible with property type 'string'"
    );
    expectInvalidUiProperty(
      {
        property: "score",
        ui: { widget: "tag" },
        propertySchema: { type: "integer" }
      },
      "the widget 'tag' is not compatible with property type 'integer'"
    );

    // We assess that a non-boolean inline option is rejected
    expectInvalidUiProperty(
      {
        property: "flag",
        ui: { widget: "checkbox", inline: "yes" as unknown as boolean },
        propertySchema: { type: "boolean" }
      },
      "The parameter 'ui.inline on 'flag'' with value 'yes' is invalid"
    );

    // We assess that number and integer types are compatible with range and updown widgets
    expect(() => checkUiProperties([
      {
        property: "amount",
        ui: { widget: "range" },
        propertySchema: { type: "number" }
      },
      {
        property: "count",
        ui: { widget: "updown" },
        propertySchema: { type: "integer" }
      },
      {
        property: "resolution",
        ui: { widget: "segmented" },
        propertySchema: { type: "string" }
      },
      {
        property: "dimensions",
        ui: { gridCols: 2 },
        propertySchema: { type: "object" }
      },
      {
        property: "stripMetadata",
        ui: { widget: "switch" },
        propertySchema: { type: "boolean" }
      }
    ])).not.toThrow();

    expectInvalidUiProperty(
      {
        property: "items",
        ui: { widget: "segmented" },
        propertySchema: { type: "array" }
      },
      "the widget 'segmented' is not compatible with property type 'array'"
    );
    expectInvalidUiProperty(
      {
        property: "label",
        ui: { widget: "switch" },
        propertySchema: { type: "string" }
      },
      "the widget 'switch' is not compatible with property type 'string'"
    );
    expectInvalidUiProperty(
      {
        property: "dimensions",
        ui: { gridCols: 0 },
        propertySchema: { type: "object" }
      },
      "it must be a positive integer"
    );
    expectInvalidUiProperty(
      {
        property: "width",
        ui: { gridCols: 2 },
        propertySchema: { type: "integer" }
      },
      "the 'gridCols' option is only supported on 'object' properties, not 'integer'"
    );
  });

});
