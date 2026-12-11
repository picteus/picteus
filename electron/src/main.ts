import path, { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import Timers from "node:timers";
import process from "node:process";
import os from "node:os";
import { ChildProcess, fork } from "node:child_process";
import { PassThrough } from "node:stream";
import { createRequire } from "node:module";
import zlib from "node:zlib";

import tar from "tar-fs";

import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  Menu,
  MenuItem,
  MenuItemConstructorOptions,
  nativeImage,
  Rectangle,
  screen,
  session,
  shell,
  Size,
  Tray
} from "electron";

import {
  CliOptions,
  cliOptionsArguments,
  computeParseCommandLineAndRun,
  defaultCliOptions,
  defaultCommand,
  FatalErrorHostCommand,
  HostCommandType,
  InstallChromeExtensionHostCommand,
  ShowDialogHostCommand,
  UninstallChromeExtensionHostCommand
} from "@picteus/shared-back-end";

import { logger } from "./logger";
import { Store } from "./store";
import { CommandsManager, SocketCoordinates } from "./commands";
import { autoUpdateApplication } from "./autoUpdater";
import { PersistentWindowManager } from "./persistentWindowManager";


const environment: "development" | "production" = app.isPackaged === true ? "production" : "development";
const applicationQuitting = "The application will quit";
const referenceDirectoryPath = dirname(fileURLToPath(import.meta.url));
const electronDirectoryPath = path.join(referenceDirectoryPath, "..");
const githubRepositoryUrl: string = (JSON.parse(fs.readFileSync(path.join(electronDirectoryPath, "package.json"), "utf8"))["homepage"] as string);
const applicationDirectoryPath = app.getPath("userData");
const logsDirectoryPath = app.getPath("logs");


class BackendServerExitErrorDetails
{

  readonly exitCode: number | null;

  readonly signal: NodeJS.Signals | null;

  readonly message?: string;

  readonly stack?: string;

  readonly stderr?: string;

  constructor(exitCode: number | null, signal: NodeJS.Signals | null, message?: string, stack?: string, stderr?: string)
  {
    this.exitCode = exitCode;
    this.signal = signal;
    this.message = BackendServerExitErrorDetails.normalizeText(message);
    this.stack = BackendServerExitErrorDetails.normalizeText(stack);
    this.stderr = BackendServerExitErrorDetails.normalizeText(stderr);
  }

  get exitDescription(): string
  {
    if (this.exitCode !== null)
    {
      return ` with code ${this.exitCode}`;
    }
    if (this.signal !== null)
    {
      return ` (signal '${this.signal}')`;
    }
    return "";
  }

  private static normalizeText(value: string | undefined): string | undefined
  {
    const trimmed = value?.trim();
    return trimmed !== undefined && trimmed.length > 0 ? trimmed : undefined;
  }

}

interface BackendServerApplicationCoordinator
{

  isApplicationQuitting: () => boolean;

  onError: (details: BackendServerExitErrorDetails) => void | Promise<void>;

}

class NetworkComputer
{

  private static _instance: NetworkComputer = new NetworkComputer();

  static get instance(): NetworkComputer
  {
    return NetworkComputer._instance;
  }

  public readonly localhost = "localhost";

  public readonly loopBackIpAddress = "127.0.0.1";

  computeHostAndPort(host: string | undefined, portNumber: number): string
  {
    return `${host === undefined ? defaultCliOptions.host : host}:${portNumber}`;
  }

  computeUrl(host: string | undefined, portNumber: number, useSsl: boolean, relativePath?: string): string
  {
    return `http${useSsl === true ? "s" : ""}://${this.computeHostAndPort(host, portNumber)}${relativePath === undefined ? "" : `/${relativePath}`}`;
  }

}

class BackendServer
{

  private static _instance: BackendServer = new BackendServer();

  private backendProcess?: ChildProcess;

  private _swaggerUiUrl ?: string;

  static get instance(): BackendServer
  {
    return BackendServer._instance;
  }

  private constructor()
  {
  }

  async start(backendDirectoryPath: string, emptyDatabaseFilePath: string, portNumber: number, useSsl: boolean | undefined, host: string | undefined, allowedOrigins: string [] | undefined, useThrottling: boolean | undefined, requiresApiKeys: boolean | undefined, unpackedExtensionsDirectoryPath: string | undefined, coordinator: BackendServerApplicationCoordinator, execArgv: string[] | undefined): Promise<string>
  {
    const backendSourceDirectoryPath = path.join(backendDirectoryPath, "src");
    const filePath = path.join(backendSourceDirectoryPath, "main.js");
    logger.info(`Starting the process back-end from the main file '${filePath}'${execArgv === undefined ? "" : (` with the --execArgv parameter set to '${execArgv}'`)}`);

    this._swaggerUiUrl = NetworkComputer.instance.computeUrl(host, portNumber, useSsl === undefined ? false : useSsl, "swaggerui");
    const backendNodeModulesPaths = [];
    if (environment === "production")
    {
      const nodeModules = "node_modules";
      backendNodeModulesPaths.push(path.join(backendDirectoryPath, nodeModules), path.join(electronDirectoryPath, nodeModules));
    }
    const environmentVariables: Record<string, string> =
      {
        NODE_ENV: environment,
        NODE_PATH: backendNodeModulesPaths.join(path.delimiter),
        // This prevents from experiencing the "Request Header Fields Too Large" error when the URL is too long, see https://www.electronjs.org/docs/latest/api/environment-variables
        NODE_OPTIONS: `--max-http-header-size=${4_096 * 32}`,
        REFERENCE_DATABASE_FILE_PATH: emptyDatabaseFilePath
      };
    const applicationFilePath = app.getAppPath();
    const unpackedAsarDirectoryPath = applicationFilePath + ".unpacked";
    const sdkDirectoryPaths = [ "build", "sdk" ];
    const unpackedSdkDirectoryPath = path.join(unpackedAsarDirectoryPath, ...sdkDirectoryPaths);
    const sdkDirectoryPath = environment === "production" ? (fs.existsSync(unpackedSdkDirectoryPath) === true ? unpackedSdkDirectoryPath : path.join(applicationFilePath, ...sdkDirectoryPaths)) : process.env.SDK_DIRECTORY_PATH;
    if (sdkDirectoryPath !== undefined)
    {
      logger.debug(`The SDK directory path is set to '${sdkDirectoryPath}'`);
      environmentVariables.SDK_DIRECTORY_PATH = sdkDirectoryPath;
    }
    const forkArguments = [ "--logsDirectoryPath", logsDirectoryPath, "--storageDirectoryPath", applicationDirectoryPath, `--${cliOptionsArguments.apiServerPort}`, portNumber.toString() ];
    if (useSsl !== undefined)
    {
      forkArguments.push(`--${cliOptionsArguments.useSsl}`, useSsl.toString());
    }
    if (host !== undefined)
    {
      forkArguments.push(`--${cliOptionsArguments.host}`, host);
    }
    if (allowedOrigins !== undefined)
    {
      forkArguments.push(`--${cliOptionsArguments.allowedOrigins}`, allowedOrigins.join(","));
    }
    if (useThrottling !== undefined)
    {
      forkArguments.push(`--${cliOptionsArguments.useThrottling}`, useThrottling.toString());
    }
    if (requiresApiKeys !== undefined)
    {
      forkArguments.push(`--${cliOptionsArguments.requiresApiKeys}`, requiresApiKeys.toString());
    }
    {
      let actualUnpackedExtensionsDirectoryPath: string;
      if (unpackedExtensionsDirectoryPath === undefined)
      {
        const homeDirectoryPath = app.getPath("home");
        actualUnpackedExtensionsDirectoryPath = path.join(homeDirectoryPath, "picteus", "extensions");
        fs.mkdirSync(actualUnpackedExtensionsDirectoryPath, { recursive: true });
      }
      else
      {
        actualUnpackedExtensionsDirectoryPath = unpackedExtensionsDirectoryPath;
      }
      forkArguments.push(`--${cliOptionsArguments.unpackedExtensionsDirectoryPath}`, actualUnpackedExtensionsDirectoryPath);
    }
    const backendProcess = fork(filePath, [ ...forkArguments ], {
      execArgv,
      env: { ...process.env, ...environmentVariables },
      silent: true
    });
    this.backendProcess = backendProcess;
    const getCapturedStderr = this.captureProcessOutput(backendProcess);
    this.watchProcessTermination(backendProcess, getCapturedStderr, coordinator);
    // We wait for the underlying back-end server to be ready
    return new Promise<string>((resolve) =>
    {
      CommandsManager.instance.once(HostCommandType.ApiKey, resolve);
    });
  }

  async stop(): Promise<void>
  {
    if (this.backendProcess !== undefined)
    {
      logger.info("Stopping the back-end process");
      const definedProcess = this.backendProcess!;
      this.backendProcess = undefined;
      return await new Promise<void>((resolve) =>
      {
        // We wait for the process to be killed
        definedProcess.once("close", (code: number | null, signal: NodeJS.Signals | null) =>
        {
          logger.info(`The back-end process is now killed and exited${code === null ? "" : `, with code ${code}`}${signal === null ? "" : `, with signal '${signal}'`}`);
          resolve();
        });
        definedProcess.kill("SIGINT");
      });
    }
  }

  get swaggerUiUrl(): string | undefined
  {
    return this._swaggerUiUrl;
  }

  private captureProcessOutput(backendProcess: ChildProcess): () => string
  {
    let capturedStderr = "";
    if (backendProcess.stdout !== null)
    {
      backendProcess.stdout.on("data", (chunk: Buffer) =>
      {
        if (process.stdout.writable === true)
        {
          process.stdout.write(chunk);
        }
      });
    }
    if (backendProcess.stderr !== null)
    {
      const maxCapturedStderrLength = 16_384;
      backendProcess.stderr.on("data", (chunk: Buffer) =>
      {
        if (process.stderr.writable === true)
        {
          process.stderr.write(chunk);
        }
        capturedStderr += chunk.toString("utf8");
        if (capturedStderr.length > maxCapturedStderrLength)
        {
          capturedStderr = capturedStderr.slice(capturedStderr.length - maxCapturedStderrLength);
        }
      });
    }
    return (): string =>
    {
      // We strip ANSI escape sequences from the captured 'stderr' output
      return capturedStderr.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "").trim();
    };
  }

  private watchProcessTermination(backendProcess: ChildProcess, getCapturedStderr: () => string, coordinator: BackendServerApplicationCoordinator): void
  {
    let lastFatalError: FatalErrorHostCommand | undefined;
    CommandsManager.instance.on(HostCommandType.FatalError, (command: FatalErrorHostCommand) =>
    {
      lastFatalError = command;
    });
    CommandsManager.instance.listenToProcess(backendProcess);

    let hasHandledTermination = false;
    const reportTermination = (code: number | null, signal: NodeJS.Signals | null, spawnError?: Error): void =>
    {
      if (hasHandledTermination === true)
      {
        return;
      }
      hasHandledTermination = true;
      if (this.backendProcess === backendProcess)
      {
        this.backendProcess = undefined;
      }
      const details = new BackendServerExitErrorDetails(
        code,
        signal,
        spawnError?.message ?? lastFatalError?.message,
        spawnError?.stack ?? lastFatalError?.stack,
        getCapturedStderr()
      );
      const prefix = "The back-end process exited";
      if (spawnError !== undefined)
      {
        logger.error(`Failed to start the back-end process. Reason: '${spawnError.message}'`, spawnError);
      }
      else if ((code === null || code === 0) && signal === null)
      {
        logger.info(prefix);
      }
      else
      {
        const errorTrace = details.stack ?? details.stderr;
        const message = `${prefix}${details.exitDescription}${details.message === undefined ? "" : `. Reason: '${details.message}'`}`;
        if (errorTrace !== undefined)
        {
          logger.error(message, { stack: errorTrace });
        }
        else
        {
          logger.error(message);
        }
      }
      if (coordinator.isApplicationQuitting() === false)
      {
        void coordinator.onError(details);
      }
    };
    backendProcess.once("error", (error: Error) =>
    {
      reportTermination(null, null, error);
    });
    backendProcess.once("close", (code: number | null, signal: NodeJS.Signals | null) =>
    {
      reportTermination(code, signal);
    });
  }

}

class TrayGenerator
{

  private readonly tray: Tray;

  private readonly rightClickMenu = () =>
  {
    const menu: MenuItemConstructorOptions[] = [
      {
        role: "quit",
        accelerator: "Command+Q"
      }
    ];
    this.tray.popUpContextMenu(Menu.buildFromTemplate(menu));
  };

  private readonly toggleWindow = () =>
  {
    if (this.window.isVisible() === true)
    {
      this.window.hide();
    }
    else
    {
      this.window.show();
    }
  };

  constructor(private readonly window: BrowserWindow)
  {
    const icon = nativeImage.createFromPath(path.join(referenceDirectoryPath, "..", "assets", "icon.png"));
    // Taken from https://stackoverflow.com/a/74713842/808618
    const trayIcon = icon.resize({ width: 16 });
    trayIcon.setTemplateImage(true);
    this.tray = new Tray(trayIcon);
    this.tray.setToolTip(`${app.getName()} — click to hide or display the application`);
    this.tray.setIgnoreDoubleClickEvents(true);
    this.tray.on("click", this.toggleWindow);
    this.tray.on("right-click", this.rightClickMenu);
  }

}

class ChromeExtensionManager
{

  private readonly useIntervalToKeepWorkerThreadAlive = Math.random() > 1;

  private readonly perExtensionIdTimersMap: Map<string, NodeJS.Timeout> = new Map();

  // TODO: enable this back once an extension will be able to install a Chromium extension
  // private async interceptRequests(): Promise<void>
  // {
  //   logger.info("Listening to all HTTP requests");
  //   const requestMonitor = new RequestMonitor<Buffer, Electron.WebContents>();
  //   const webRequest = session.defaultSession.webRequest;
  //   webRequest.onBeforeRequest({ urls: ["<all_urls>"] }, async (details: Electron.OnBeforeRequestListenerDetails, callback) =>
  //   {
  //     const bytes = (details.uploadData === undefined || details.uploadData.length === 0) ? undefined : details.uploadData[0].bytes;
  //     try
  //     {
  //       await requestMonitor.onBeforeRequest(async () => details.webContents!, details.url, details.method, bytes);
  //     }
  //     catch (error)
  //     {
  //       logger.error(`An unexpected error occurred at the start of the monitoring of the network request with URL '${details.url}'`, error);
  //     }
  //     callback({});
  //   });
  //   webRequest.onCompleted({ urls: ["<all_urls>"] }, async (details: Electron.OnCompletedListenerDetails) =>
  //   {
  //     try
  //     {
  //       await requestMonitor.onCompleted(details.url, details.method);
  //     }
  //     catch (error)
  //     {
  //       logger.error(`An unexpected error occurred at the end of the monitoring of the network request with URL '${details.url}'`, error);
  //     }
  //   });
  // }

  async listenToChromeExtensionEvents(): Promise<void>
  {
    logger.info("Listening to the Chrome extension events");
    const theSession: Electron.Session = session.defaultSession;
    // We clean the service workers cache so that the Chromium extension new version overwrites the previous version
    await theSession.clearStorageData({ storages: [ "serviceworkers" ] });
    const extensions = theSession.extensions || session;
    extensions.on("extension-loaded", (_event: Electron.Event, extension: Electron.Extension): void =>
    {
      logger.debug("The Chrome extension '" + extension.id + "' is loaded");
    });
    extensions.on("extension-unloaded", (_event: Electron.Event, extension: Electron.Extension): void =>
    {
      logger.debug("The Chrome extension '" + extension.id + "' is unloaded");
    });
    extensions.on("extension-ready", (_event: Electron.Event, extension: Electron.Extension): void =>
    {
      logger.debug("The Chrome extension '" + extension.id + "' is ready with URL '" + extension.url + "'");
    });
  }

  async load(extensionPath: string, extensionName: string): Promise<void>
  {
    logger.info(`Loading the Chrome extension with name '${extensionName}' located at '${extensionPath}'`);
    const existingExtension = this.getLoadedExtension(extensionName);
    if (existingExtension !== undefined)
    {
      throw new Error(`A Chrome extension with the same name '${extensionName}' is already loaded`);
    }
    const extension: Electron.Extension = await this.getExtensions().loadExtension(extensionPath, { allowFileAccess: true });
    logger.debug("The Chrome extension with id '" + extension.id + `' with version '${extension.version}' under path '${extension.path}' is being loaded`);
    const extensionId = extension.id;
    this.removeIntervalListener(extensionId);
    if (this.useIntervalToKeepWorkerThreadAlive === true)
    {
      const interval: NodeJS.Timeout = Timers.setInterval(async () =>
      {
        logger.debug("Making sure that the Chrome extension with '" + extensionId + `' background worker thread is running`);
        const scope = `chrome-extension://${extensionId}`;
        try
        {
          await this.getSession().serviceWorkers.startWorkerForScope(scope);
        }
        catch (error)
        {
          console.error(`Failed to start worker for extension with id '${extensionId}'`, error);
        }
      }, 5_000);
      this.perExtensionIdTimersMap.set(extensionId, interval);
    }
  }

  removeByExtensionName(extensionName: string): void
  {
    logger.info(`Removing the Chrome extension with name '${extensionName}'`);
    const extension = this.getLoadedExtension(extensionName);
    if (extension !== undefined)
    {
      this.removeByExtensionId(extension.id);
    }
    else
    {
      throw new Error(`There is no currently installed Chrome extension with name '${extensionName}'`);
    }
  }

  removeByExtensionId(extensionId: string): void
  {
    logger.info(`Removing the Chrome extension with id '${extensionId}'`);
    this.removeIntervalListener(extensionId);
    this.getExtensions().removeExtension(extensionId);
    logger.debug("The Chrome extension with id '" + extensionId + `has been removed`);
  }

  getLoadedExtension(extensionName: string): Electron.Extension | undefined
  {
    logger.info(`Getting the loaded Chrome extension with name '${extensionName}'`);
    const extensions = this.getExtensions().getAllExtensions();
    for (const extension of extensions)
    {
      if (extension.name === extensionName)
      {
        return extension;
      }
    }
    return undefined;
  }

  private removeIntervalListener(extensionId: string): void
  {
    if (this.useIntervalToKeepWorkerThreadAlive === true)
    {
      const interval = this.perExtensionIdTimersMap.get(extensionId);
      if (interval !== undefined)
      {
        Timers.clearInterval(interval);
        this.perExtensionIdTimersMap.delete(extensionId);
      }
    }
  }

  private getExtensions(): Electron.Extensions
  {
    return this.getSession().extensions;
  }

  private getSession(): Electron.Session
  {
    return session.defaultSession;
  }

}

export type WindowTuner = (window: BrowserWindow) => void;

export class ApplicationWrapper
{

  private static readonly _instance: ApplicationWrapper = new ApplicationWrapper();

  private isApplicationQuitting = false;

  private isApplicationUpgrading = false;

  private readonly chromeExtensionManager: ChromeExtensionManager = new ChromeExtensionManager();

  private readonly windowTuner: WindowTuner = (window: BrowserWindow): void =>
  {
    // We register a "CommandOrControl+W" key shortcut to close any window through this shortcut, except non-closeable ones: this is required because when removing the default menu on a window also removes its default key shortcut mechanism
    window.webContents.on("before-input-event", (event, input) =>
    {
      if (input.key === "w" && ((os.platform() === "darwin" && input.meta === true) || (os.platform() === "win32" && input.control === true)))
      {
        event.preventDefault();
        if (window.isClosable() === true)
        {
          window.close();
        }
      }
    });
  };

  private readonly persistentWindowManager: PersistentWindowManager = new PersistentWindowManager(path.join(applicationDirectoryPath, "window-states.json"), this.windowTuner, this.computeWindowOptions());

  private readonly shouldRegisterShortcut: boolean = false;

  private mainWindow?: BrowserWindow;

  static instance(): ApplicationWrapper
  {
    return ApplicationWrapper._instance;
  }

  private constructor()
  {
  }

  start(useSsl: boolean = defaultCliOptions.useSsl, useThrottling: boolean = defaultCliOptions.useThrottling, host: string = defaultCliOptions.host, allowedOrigins: string [] | undefined = defaultCliOptions.allowedOrigins, apiServerPortNumber: number = defaultCliOptions.apiServerPortNumber, webServerPortNumber: number = defaultCliOptions.webServerPortNumber, requiresApiKeys: boolean | undefined = defaultCliOptions.requiresApiKeys, unpackedExtensionsDirectoryPath: string | undefined = defaultCliOptions.unpackedExtensionsDirectoryPath, webApplicationUrl: string | undefined, logBrowser: boolean = false, execArg: string[] | undefined): void
  {
    const gotTheLock = app.requestSingleInstanceLock({});
    if (gotTheLock === false)
    {
      logger.error("Quitting the application because another instance is running");
      app.quit();
    }

    this.tweakCommandLine(logBrowser);

    app.on("ready", async () =>
    {
      logger.debug("The application is ready");

      if (this.shouldRegisterShortcut === true)
      {
        this.registerShortcut();
      }
      this.setMenu();
      await this.onVersion(app.getVersion());

      // This handles dialog commands
      CommandsManager.instance.on(HostCommandType.ShowDialog, async (command: ShowDialogHostCommand) =>
      {
        if (command.nature === "error")
        {
          dialog.showErrorBox(command.title, command.message);
        }
        else
        {
          dialog.showMessageBoxSync({ type: command.nature, message: command.title, detail: command.message });
        }
      });

      try
      {
        this.mainWindow = this.createMainWindow(useSsl, host, apiServerPortNumber, webServerPortNumber);
        await this.listenToChromeExtensionInstructions();
        new TrayGenerator(this.mainWindow);
        await this.handleAutoUpdate(this.mainWindow);

        const fileWithProtocol = "file://";
        const applicationRootDirectoryPath = path.join(referenceDirectoryPath, "..", "..");
        const backendDirectoryPath = path.join(applicationRootDirectoryPath, "back-end");
        const frontEndDirectoryPath = path.join(applicationRootDirectoryPath, "front-end");
        const electronDirectoryPath = path.resolve(path.join(applicationRootDirectoryPath, "electron"));

        let socketCoordinates;
        try
        {
          socketCoordinates = await this.startHttpProxyServer(webServerPortNumber, useSsl, frontEndDirectoryPath, backendDirectoryPath);
        }
        catch (error)
        {
          dialog.showErrorBox(applicationQuitting, `The internal web server could not start. Reason: '${(error as Error).message}'`);
          app.exit(2);
          return undefined;
        }

        const useBootstrap = Math.random() <= 1;
        if (useBootstrap === true)
        {
          // We load the web application in bootstrap mode
          await this.loadWebApplication(this.mainWindow, host, useSsl, apiServerPortNumber, socketCoordinates, webApplicationUrl);
        }
        else
        {
          // We load a temporary URL while waiting for the internal server to be ready
          await this.loadUrl(this.mainWindow, new URL(`${fileWithProtocol}${path.join(electronDirectoryPath, "assets", "index.html")}`));
        }

        {
          const coordinator: BackendServerApplicationCoordinator =
            {
              isApplicationQuitting: () =>
              {
                return this.isApplicationQuitting;
              },
              onError: (details: BackendServerExitErrorDetails) =>
              {
                return this.onFatalError(details);
              }
            };
          const apiKey = await BackendServer.instance.start(backendDirectoryPath, path.join(backendDirectoryPath, "database.db"), apiServerPortNumber, useSsl, host, allowedOrigins, useThrottling, requiresApiKeys, unpackedExtensionsDirectoryPath, coordinator, execArg);

          await this.loadWebApplication(this.mainWindow, host, useSsl, apiServerPortNumber, socketCoordinates, webApplicationUrl, apiKey);
        }

        // We restore the windows previous states
        this.persistentWindowManager.initialize();
        await this.persistentWindowManager.restore();
      }
      catch (error)
      {
        dialog.showErrorBox(applicationQuitting, `An internal error occurred while starting the application. Reason: '${(error as Error).message}'`);
        app.exit(4);
      }
    });

    app.on("window-all-closed", () =>
    {
      logger.debug("All windows are now closed");
      if (this.isApplicationUpgrading === false && process.platform !== "darwin")
      {
        app.quit();
      }
    });

    app.on("before-quit", async (event: Electron.Event) =>
    {
      // Turning this callback into an async function causes the application not to close: hence, we introduce a work-around taken from https://github.com/electron/electron/issues/9433
      if (this.isApplicationQuitting === false)
      {
        logger.debug("The application is about to quit");
        this.isApplicationQuitting = true;
        event.preventDefault();
        await CommandsManager.instance.stop();
        await BackendServer.instance.stop();
        this.persistentWindowManager.quit();
        if (this.mainWindow !== undefined)
        {
          // It may happen that the "mainWindow" is already destroyed during an application upgrade
          if (this.mainWindow.isDestroyed() === false)
          {
            // This is the way to make the window closable
            logger.debug("Marking the window as closable");
            this.mainWindow.closable = true;
          }
        }
        logger.debug("The application is now quitting");
        app.quit();
      }
    });

    app.on("will-quit", () =>
    {
      if (this.shouldRegisterShortcut === true)
      {
        this.unregisterShortcut();
      }
    });
  }

  async openWindow(id: string, url: string, isTransient: boolean, automaticallyReopen: boolean): Promise<void>
  {
    await this.persistentWindowManager.open({ id, url }, isTransient, automaticallyReopen, true);
  }

  private tweakCommandLine(logBrowser: boolean): void
  {
    if (Math.random() > 1)
    {
      logger.debug("Tweaking the Electron command line");
    }
    if (logBrowser === true)
    {
      // This redirects the Chromium log to the standard error, see https://www.electronjs.org/docs/latest/api/command-line-switches#--enable-loggingfile
      app.commandLine.appendSwitch("enable-logging", "");
    }
    // We only support the "en-US" locale for now
    app.commandLine.appendSwitch("lang", "en-US");
  }

  private async listenToChromeExtensionInstructions(): Promise<void>
  {
    await this.chromeExtensionManager.listenToChromeExtensionEvents();
    CommandsManager.instance.on(HostCommandType.InstallChromeExtension, async (command: InstallChromeExtensionHostCommand) =>
    {
      async function inflateArchive(archive: Buffer): Promise<string>
      {
        const temporaryDirectoryPath = fs.mkdtempSync(path.join(os.tmpdir(), "picteus-"));
        const directoryPath = path.join(temporaryDirectoryPath, "extension");
        logger.debug(`Inflating the archive to the temporary directory '${directoryPath}'`);

        fs.mkdirSync(directoryPath, { recursive: true });
        const stream = new PassThrough();
        stream.end(archive);
        const gunzip = zlib.createGunzip();
        const extractor = tar.extract(directoryPath);
        await new Promise<void>((resolve, reject) =>
        {
          extractor.on("finish", resolve);
          extractor.on("error", reject);
          gunzip.on("error", reject);
          stream.on("error", reject);
          stream.pipe(gunzip).pipe(extractor);
        });
        return directoryPath;
      }

      function checkManifest(directoryPath: string): string
      {
        // We check that provided Chrome extension name matches the manifest in the archive
        const manifestFileName = "manifest.json";
        const manifestFilePath = path.join(directoryPath, manifestFileName);
        if (fs.existsSync(manifestFilePath) === false)
        {
          throw new Error(`The Chrome extension '${manifestFileName}' file is missing`);
        }
        let manifestJson: Record<string, any>;
        try
        {
          manifestJson = JSON.parse(fs.readFileSync(manifestFilePath, "utf8"));
        }
        catch (error)
        {
          throw new Error(`The Chrome extension '${manifestFileName}' file does not contain a well-formed JSON content`);
        }
        if (manifestJson.name !== command.name)
        {
          throw new Error(`The Chrome extension '${manifestFileName}' file extension name '${manifestJson.name}' mismatches with the command name '${command.name}'`);
        }
        return manifestJson.name;
      }

      const buffer = Buffer.from(command.archive, "base64");
      const directoryPath = await inflateArchive(buffer);
      const extensionName = checkManifest(directoryPath);
      await this.chromeExtensionManager.load(directoryPath, extensionName);
    });
    CommandsManager.instance.on(HostCommandType.UninstallChromeExtension, async (command: UninstallChromeExtensionHostCommand) =>
    {
      this.chromeExtensionManager.removeByExtensionName(command.name);
    });
  }

  private computeWindowOptions(): Electron.BrowserWindowConstructorOptions
  {
    return {
      center: true,
      minimizable: true,
      maximizable: true,
      fullscreenable: true,
      autoHideMenuBar: true,
      webPreferences:
        {
          // We disable the access to the DevTools in production mode
          devTools: Math.random() < 1 || environment !== "production",
          // We disable the Node.js integration
          nodeIntegration: false,
          contextIsolation: true,
          webSecurity: true,
          scrollBounce: true
        }
    };
  }

  private computeMainWindowOptions(): Electron.BrowserWindowConstructorOptions
  {
    const isDarwin = process.platform === "darwin";
    const trafficLightPosition: Electron.Point = { x: 14, y: 9 };
    const otherOptions = { titleBarOverlay: { color: "#00000000", symbolColor: "#747880", height: 32 } };
    return {
      ...this.computeWindowOptions(),
      titleBarStyle: "hidden",
      ...(isDarwin ? { ...trafficLightPosition } : otherOptions)
    };
  }

  private createMainWindow(useSsl: boolean, host: string | undefined, apiServerPortNumber: number, webServerPortNumber: number): Electron.BrowserWindow
  {
    const store: Store = new Store("windows");
    const commonOptions: Electron.BrowserWindowConstructorOptions =
      {
        ...this.computeMainWindowOptions(),
        closable: false
      };
    const size: Size = screen.getPrimaryDisplay().workAreaSize;
    const bounds: Rectangle = store.get<Rectangle>("bounds", { x: 0, y: 0, width: size.width, height: size.height });
    const isWindows = os.platform() === "win32";
    const window: BrowserWindow = new BrowserWindow(isWindows === true ? commonOptions : {
      ...commonOptions,
      ...bounds
    });
    if (store.get<boolean>("fullScreen", false) === true)
    {
      window.fullScreen = true;
    }
    else if (isWindows === true)
    {
      bounds.x++;
      bounds.width--;
      window.setContentBounds(bounds);
    }

    const webContents: Electron.WebContents = window.webContents;
    const windowSession: Electron.Session = webContents.session;
    // TODO: reactivate this, but check that it does not prevent the Chrome extension "chrome.webRequest.onBeforeRequest.addListener()" listener from working
    const applyContentSecurityPolicy = !(Math.random() < 1);
    if (applyContentSecurityPolicy === true)
    {
      // We augment the "Content-Security-Policy", which addresses the Electron Security Warning
      const apiServerHostAndPortNumber = NetworkComputer.instance.computeHostAndPort(host, apiServerPortNumber);
      const httpPrefix = `http${useSsl === true ? "s" : ""}://`;
      const wsPrefix = `ws${useSsl === true ? "s" : ""}://`;
      const apiServerBaseUrl = `${httpPrefix}${apiServerHostAndPortNumber}`;
      const webServerHostAndPortNumber = NetworkComputer.instance.computeHostAndPort(host, webServerPortNumber);
      const webServerBaseUrl = `${httpPrefix}${webServerHostAndPortNumber}`;
      const styleSrcSha256s = [ "sha256-AkGc/9SiOd74zk72UnCdLs+k10sM4iy2uKmgoXkaHe0=" ];
      const contentSecurityPolicy = `default-src 'none'; connect-src ${apiServerBaseUrl} ${wsPrefix}${apiServerHostAndPortNumber} ${wsPrefix}${webServerHostAndPortNumber}; script-src 'self' 'unsafe-eval'; script-src-elem 'self'; frame-src ${apiServerBaseUrl}; style-src 'self' ${styleSrcSha256s.map(string => `'${string}'`).join(" ")}; style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.googleapis.com https://fonts.gstatic.com; img-src ${apiServerHostAndPortNumber};`;
      // noinspection HttpUrlsUsage
      // const additionalLocalhostItems = [`http://${this.localhost}:*`, `https://${this.localhost}:*`, `http://${this.loopBackIpAddress}:*`, `https://${this.loopBackIpAddress}:*`].join(" ");
      // const othersCsP = `default-src 'none'; connect-src ${additionalLocalhostItems}; script-src 'self' 'unsafe-eval'; script-src-elem 'self'; frame-src ${additionalLocalhostItems}; style-src 'self' 'unsafe-hashes' 'unsafe-inline'; style-src-elem 'self' 'unsafe-inline' ${additionalLocalhostItems}; font-src ${additionalLocalhostItems}; img-src ${additionalLocalhostItems};`;
      const webRequest: Electron.WebRequest = windowSession.webRequest;
      webRequest.onHeadersReceived((details, callback) =>
      {
        const isSelfUrl = details.url.startsWith(webServerBaseUrl) === true;
        const responseHeaders = details.responseHeaders || {};
        if (isSelfUrl === true)
        {
          responseHeaders["Content-Security-Policy"] = [ contentSecurityPolicy ];
        }
        callback({ responseHeaders });
      });
    }

    // We ignore the SSL certificate errors. Taken from https://stackoverflow.com/questions/38986692/how-do-i-trust-a-self-signed-certificate-from-an-electron-app
    windowSession.setCertificateVerifyProc((request, callback) =>
    {
      const { hostname, certificate, verificationResult, errorCode } = request;

      const issuer = certificate.issuer;
      let result: number;
      if (errorCode !== -202 || verificationResult !== "net::ERR_CERT_AUTHORITY_INVALID" || (hostname !== NetworkComputer.instance.localhost && hostname !== NetworkComputer.instance.loopBackIpAddress) || (issuer.commonName !== NetworkComputer.instance.localhost && issuer.commonName !== NetworkComputer.instance.loopBackIpAddress) || issuer.organizations.length !== 1 || issuer.organizations[0] !== "KoppaSoft")
      {
        result = errorCode;
      }
      else
      {
        result = 0;
      }
      callback(result);
    });

    // We open external HTTP(S) links in the OS default browser, while allowing local / internal windows
    webContents.setWindowOpenHandler((details: Electron.HandlerDetails) =>
    {
      try
      {
        const parsedUrl = new URL(details.url);
        const isLocalHost = parsedUrl.hostname === NetworkComputer.instance.localhost || parsedUrl.hostname === NetworkComputer.instance.loopBackIpAddress || (host !== undefined && parsedUrl.hostname === host);
        if ((parsedUrl.protocol === "https:" || parsedUrl.protocol === "http:") && isLocalHost === false)
        {
          void shell.openExternal(details.url);
          return { action: "deny" };
        }
      }
      catch
      {
        // Fall through to default window behavior for non-standard URLs
      }
      return {
        action: "allow",
        createWindow: (options: Electron.BrowserWindowConstructorOptions): Electron.WebContents =>
        {
          const newWindow = new BrowserWindow(options);
          return newWindow.webContents;
        }
      };
    });

    window.on("close", () =>
    {
      logger.debug("The main window is closing");
      store.set<Rectangle>("bounds", isWindows === true ? window.getContentBounds() : window.getBounds());
      store.set<boolean>("fullScreen", window.fullScreen);
    });

    return window;
  }

  private async handleAutoUpdate(window: Electron.CrossProcessExports.BrowserWindow): Promise<void>
  {
    const checkForUpdate = environment === "production" && (process.platform === "win32" || process.platform === "darwin");
    if (checkForUpdate === true)
    {
      // We check whether there is a newer version of the application
      try
      {
        const updateBaseUrl = "https://storage.googleapis.com/understitiel/picteus";
        const updateFeedUrl = `${updateBaseUrl}/feed-${process.platform}.json`;
        await autoUpdateApplication(window, updateFeedUrl, () =>
        {
          // We make the main window closable, otherwise, the "autoUpdater.quitAndInstall()" does not work, as stated on https://github.com/electron-userland/electron-builder/issues/3402
          window.closable = true;
          this.isApplicationUpgrading = true;
        });
      }
      catch (error)
      {
        // This should not break the application
        logger.warn(`The auto-update of the application failed. Reason: '${(error as Error).message}'`, error);
      }
    }
  }

  private async loadUrl(window: BrowserWindow, url: URL): Promise<void>
  {
    logger.debug(`Loading the URL '${url}'`);
    const options: Electron.LoadURLOptions = {};
    await window.loadURL(url.toString(), options);
  }

  private setMenu(): void
  {
    const template: Array<MenuItemConstructorOptions | MenuItem> =
      [
        { role: "fileMenu" },
        { role: "editMenu" },
        { role: "viewMenu" },
        { role: "windowMenu" },
        {
          role: "help",
          submenu: [
            {
              label: "Documentation",
              click: async () =>
              {
                await shell.openExternal("https://picteus.github.io/picteus");
              }
            },
            {
              label: "GitHub Project",
              click: async () =>
              {
                await shell.openExternal(githubRepositoryUrl);
              }
            }
          ]
        }
      ];
    const isDarwin = process.platform === "darwin";
    if (isDarwin === true)
    {
      template.splice(0, 0, { role: "appMenu" });
    }
    const menu = Menu.buildFromTemplate(template);
    menu.items.forEach((item) =>
    {
      // @ts-ignore
      if ((isDarwin === true && item.role === "appmenu") || (isDarwin === false && item.role === "filemenu"))
      {
        const subMenu: Menu | undefined = item.submenu;
        subMenu?.items.find((subItem, index) =>
        {
          if ((isDarwin === true && subItem.role === "services") || (isDarwin === false && index === 0))
          {
            if (isDarwin === true)
            {
              subMenu.insert(index++, new MenuItem({ type: "separator" }));
            }
            subMenu.insert(index++, new MenuItem({
                type: "normal",
                id: "applicationFolder",
                label: "Application Folder",
                click: async (): Promise<void> =>
                {
                  const directoryPath = applicationDirectoryPath;
                  const result = await shell.openPath(directoryPath);
                  if (result !== "")
                  {
                    await dialog.showMessageBox({
                      type: "error",
                      title: app.getName(),
                      message: `Cannot open the application folder located at '${directoryPath}'`,
                      buttons: [ "OK" ]
                    });
                  }
                }
              }
            ));
            subMenu.insert(index++, new MenuItem({
                type: "normal",
                id: "logsFolder",
                label: "Logs Folder",
                click: async (): Promise<void> =>
                {
                  const directoryPath = logsDirectoryPath;
                  const result = await shell.openPath(directoryPath);
                  if (result !== "")
                  {
                    await dialog.showMessageBox({
                      type: "error",
                      title: app.getName(),
                      message: `Cannot open the logs folder located at '${directoryPath}'`,
                      buttons: [ "OK" ]
                    });
                  }
                }
              }
            ));
            subMenu.insert(index++, new MenuItem({
                type: "normal",
                id: "swaggerUI",
                label: "Swagger UI",
                click: async (): Promise<void> =>
                {
                  await this.openWindow("picteus-swagger-ui", BackendServer.instance.swaggerUiUrl!, false, false);
                }
              }
            ));
            subMenu.insert(index++, new MenuItem({
                type: "normal",
                id: "releaseNotes",
                label: "Release Notes",
                click: async (): Promise<void> =>
                {
                  await shell.openExternal(`${githubRepositoryUrl}/releases`);
                }
              }
            ));
            if (environment !== "production")
            {
              subMenu.insert(index++, new MenuItem({ type: "separator" }));
              subMenu.insert(index++, new MenuItem({
                  type: "normal",
                  id: "test1",
                  label: "Test 1",
                  accelerator: "Command+1",
                  click: async (): Promise<void> =>
                  {
                    const window = new BrowserWindow({ width: 800, height: 600 });
                    await window.loadURL("https://gemini.google.com/");
                  }
                }
              ));
              subMenu.insert(index++, new MenuItem({
                  type: "normal",
                  id: "test2",
                  label: "Test 2",
                  accelerator: "Command+2",
                  click: async (): Promise<void> =>
                  {
                  }
                }
              ));
            }
            subMenu.insert(index++, new MenuItem({ type: "separator" }));
            return true;
          }
          return false;
        });
      }
      // @ts-ignore
      else if (item.role === "viewmenu" && environment === "production")
      {
        const subMenu: Menu | undefined = item.submenu;
        subMenu?.items.find((anItem) =>
        {
          // @ts-ignore
          if (anItem.role === "toggledevtools")
          {
            anItem.visible = false;
            return true;
          }
          return false;
        });
      }
    });
    Menu.setApplicationMenu(menu);
  }

  private async loadWebApplication(window: BrowserWindow, host: string | undefined, useSsl: boolean, processServerPortNumber: number, socketCoordinates: SocketCoordinates, webApplicationUrl?: string, apiKey?: string): Promise<URL>
  {
    // We load the web application
    const webServicesBaseUrl = NetworkComputer.instance.computeUrl(host, processServerPortNumber, useSsl);
    const rawUrl = webApplicationUrl ?? `${socketCoordinates.webCoordinates.baseUrl}/index.html`;
    const url = new URL(rawUrl);
    url.searchParams.set("webServicesBaseUrl", webServicesBaseUrl);
    if (apiKey !== undefined)
    {
      // When the API key is not provided, we are supposed to be running the web application in bootstrap mode, which means that the commands' socket coordinates are not necessary
      url.searchParams.set("apiKey", apiKey);
      url.searchParams.set("commandsSocketBaseUrl", socketCoordinates.webCoordinates.baseUrl);
      url.searchParams.set("commandsSocketSecret", socketCoordinates.secret);
    }
    await this.loadUrl(window, url);
    return url;
  }

  private async startHttpProxyServer(portNumber: number, useSsl: boolean, webDirectoryPath: string, serverDirectoryPath: string): Promise<SocketCoordinates>
  {
    return await CommandsManager.instance.start(portNumber, useSsl, webDirectoryPath, path.join(serverDirectoryPath, "secrets"));
  }

  private async onVersion(version: string): Promise<void>
  {
    const versionFilePath = path.join(applicationDirectoryPath, "version.txt");
    if (fs.existsSync(versionFilePath) === true)
    {
      const previousLaunchVersion = fs.readFileSync(versionFilePath, "utf8");
      if (previousLaunchVersion !== version)
      {
        logger.info(`Launching for the first time the application with version '${version}', while the previous launch was with version '${previousLaunchVersion}'`);
      }
    }
    else
    {
      logger.info(`Launching the application for the very first time`);
    }
    fs.writeFileSync(versionFilePath, version);
  }

  private async onFatalError(details: BackendServerExitErrorDetails): Promise<void>
  {
    await this.flushLogger();
    const applicationVersion = app.getVersion();
    const operatingSystemSummary = this.computeOperatingSystemSummary();
    const quitButtonIndex = 0;
    const openLogsButtonIndex = 1;
    const reportBugButtonIndex = 2;
    const response = dialog.showMessageBoxSync({
      type: "error",
      title: applicationQuitting,
      message: `The back-end process stopped unexpectedly${details.exitDescription}. ${applicationQuitting}.`,
      detail: this.formatBackendExitErrorDetail(details, applicationVersion, operatingSystemSummary),
      buttons: [ "Quit", "Open Logs Folder", "Report Bug on GitHub" ],
      defaultId: quitButtonIndex,
      cancelId: quitButtonIndex
    });
    try
    {
      if (response === openLogsButtonIndex)
      {
        await shell.openPath(logsDirectoryPath);
      }
      else if (response === reportBugButtonIndex)
      {
        await shell.openExternal(this.computeGitHubBugReportUrl(details, applicationVersion, operatingSystemSummary));
      }
    }
    finally
    {
      app.exit(1);
    }
  }

  private async flushLogger(timeoutInMilliseconds: number = 500): Promise<void>
  {
    // We flush the file logger before blocking on the modal and calling app.exit(1) so the back-end error trace is guaranteed to be written on disk
    await new Promise<void>((resolve) =>
    {
      const timeout = setTimeout(resolve, timeoutInMilliseconds);
      timeout.unref();
      logger.once("finish", () =>
      {
        clearTimeout(timeout);
        resolve();
      });
      logger.end();
    });
  }

  private truncateDetailText(value: string, maxLength: number, fromEnd: boolean): string
  {
    if (value.length <= maxLength)
    {
      return value;
    }
    const ellipsis = "…";
    if (fromEnd === true)
    {
      return `${ellipsis}\n${value.slice(value.length - maxLength).trimStart()}`;
    }
    return `${value.slice(0, maxLength).trimEnd()}\n${ellipsis}`;
  }

  private computeOperatingSystemSummary(): string
  {
    const platform = os.platform();
    const osName = platform === "darwin" ? "macOS" : (platform === "win32" ? "Windows" : (platform === "linux" ? "Linux" : platform));
    const osVersion = typeof process.getSystemVersion === "function" ? process.getSystemVersion() : os.release();
    return `${osName} ${osVersion} (${os.arch()})`;
  }

  private computeGitHubOperatingSystemOption(): string
  {
    const platform = os.platform();
    const arch = os.arch();
    if (platform === "darwin" && arch === "arm64")
    {
      return "macOS — Apple silicon (M1/M2/M3/M4)";
    }
    if (platform === "darwin" && arch === "x64")
    {
      return "macOS — Intel x64";
    }
    if (platform === "win32" && arch === "x64")
    {
      const buildNumber = Number(os.release().split(".")[2]);
      return Number.isNaN(buildNumber) === false && buildNumber >= 22_000 ? "Windows 11 x64" : "Windows 10 x64";
    }
    if (platform === "linux" && arch === "x64")
    {
      return "Linux x64";
    }
    return "Other — specify in additional context";
  }

  private formatBackendExitErrorDetail(details: BackendServerExitErrorDetails, applicationVersion: string, operatingSystemSummary: string): string
  {
    const maxDetailLength = 2_000;
    const sections: string[] = [];
    const { message, stack, stderr } = details;
    if (stack !== undefined)
    {
      if (message !== undefined && stack.includes(message) === false)
      {
        sections.push(`Reason: ${message}`);
      }
      sections.push(this.truncateDetailText(stack, maxDetailLength, false));
    }
    else if (message !== undefined)
    {
      sections.push(`Reason: ${message}`);
      if (stderr !== undefined && stderr.includes(message) === false)
      {
        sections.push(this.truncateDetailText(stderr, maxDetailLength, true));
      }
    }
    else if (stderr !== undefined)
    {
      sections.push(this.truncateDetailText(stderr, maxDetailLength, true));
    }
    sections.push([
      `Version: v${applicationVersion}`,
      `OS: ${operatingSystemSummary}`
    ].join("\n"));
    sections.push("If you file a bug report on GitHub, please include the error details above and attach the log files from the logs directory (picteus-electron.log and picteus-back-end.log).");
    return sections.join("\n\n");
  }

  private computeGitHubBugReportUrl(details: BackendServerExitErrorDetails, applicationVersion: string, operatingSystemSummary: string): string
  {
    const url = new URL(`${githubRepositoryUrl}/issues/new`);
    url.searchParams.set("template", "bug_report.yml");
    const { exitDescription, message, stack, stderr } = details;
    const titleSuffix = message !== undefined ? `: ${message.split("\n")[0].slice(0, 80)}` : "";
    url.searchParams.set("title", `[Bug]: Back-end process stopped unexpectedly${exitDescription}${titleSuffix}`);
    url.searchParams.set("description", `The back-end process stopped unexpectedly${exitDescription}.${message !== undefined ? `\n\nReason: ${message}` : ""}`);
    url.searchParams.set("component", "Back-end / NestJS server");
    url.searchParams.set("version", applicationVersion);
    url.searchParams.set("os", this.computeGitHubOperatingSystemOption());
    const rawLogs = stack ?? stderr;
    if (rawLogs !== undefined)
    {
      url.searchParams.set("logs", this.truncateDetailText(rawLogs, 2_500, stack === undefined));
    }
    url.searchParams.set("additional-context", `Application: ${app.getName()} v${applicationVersion}, OS: ${operatingSystemSummary} (kernel ${os.release()}), Node.js ${process.version}, Electron v${process.versions.electron}`);
    return url.toString();
  }

  private registerShortcut(): void
  {
    // This is a placeholder for registering a dedicated key shortcut working on all windows
    const success = globalShortcut.register("CommandOrControl+W", () =>
    {
      const focusedWindow = BrowserWindow.getFocusedWindow();
      if (focusedWindow !== null)
      {
        if (focusedWindow.isClosable() === true)
        {
          focusedWindow.close();
        }
      }
    });
    if (success === false)
    {
      // Even in case of error, we do not want to stop the application its flow
      logger.error("The shortcut registration failed");
    }
  }

  private unregisterShortcut(): void
  {
    globalShortcut.unregisterAll();
  }

}

async function main(): Promise<void>
{
  logger.info(`Starting the application v${app.getVersion()} running on a machine with ${os.cpus().length} CPUs, under ${os.platform()} v${os.release()} OS and architecture '${os.arch()}', Node.js ${process.version}, Electron v${process.versions.electron}, with working directory set to '${process.cwd()}', in the ${environment} environment, with the command line arguments [${process.argv.join(", ")}]`);
  const applicationWrapper = ApplicationWrapper.instance();

  if (environment === "production")
  {
    // This is a work-around on all OSes, otherwise Caporal fails to start properly on macOS because of the issue reported at https://github.com/mattallty/Caporal.js/issues/199 and does not work properly on Windows
    process.argv.splice(1, 0, process.execPath);
  }

  // We lazy-load Caporal via createRequire because of the issue with "process.argv" (https://github.com/mattallty/Caporal.js/issues/199) and because @caporal/core's ESM entry point is broken in Node.js ESM
  // noinspection JSUnusedLocalSymbols
  const Caporal: typeof import("@caporal/core") = createRequire(import.meta.url)("@caporal/core");
  // @ts-ignore
  type Program = Caporal.Program;
  // @ts-ignore
  const CaporalValidator = Caporal.CaporalValidator;
  // @ts-ignore
  type ActionParameters = Caporal.ActionParameters;

  const cliArguments: string[] = process.argv.slice(2);
  if (cliArguments.length === 0)
  {
    // TODO: understand why the default command does not apply
    cliArguments.push(defaultCommand);
  }
  const parseCommandLineAndRun = await computeParseCommandLineAndRun();
  const isStrict = environment === "production";
  const webApplicationUrlOption = "webApplicationUrl";
  const logBrowserOption = "logBrowser";
  const execArgvOption = "execArgv";
  await parseCommandLineAndRun(logger, cliArguments, app.getName(), app.getVersion(), isStrict, async (program: Program): Promise<void> =>
  {
    const commands = await program.getAllCommands();
    for (const command of commands)
    {
      if (command.name === defaultCommand)
      {
        command.option(`--${webApplicationUrlOption} <url>`, "Indicates URL of the web application that should be open in the internal browser", {
          validator: CaporalValidator.STRING,
          default: undefined
        });
        command.option(`--${logBrowserOption} <enabled>`, "Indicates whether the internal browser logs should be output", {
          validator: CaporalValidator.BOOLEAN,
          default: "false"
        });
        command.option(`--${execArgvOption} <string>`, "The additional arguments to pass to the process server, for debugging purposes, see https://nodejs.org/api/child_process.html#child-processforkmodulepath-args-options", {
          validator: CaporalValidator.STRING,
          default: undefined
        });
      }
    }
  }, async (actionParameters: ActionParameters, cliOptions: CliOptions): Promise<void> =>
  {
    const webApplicationUrl = actionParameters.options[webApplicationUrlOption] as string;
    const logBrowser = actionParameters.options[logBrowserOption] as boolean;
    const execArgv = actionParameters.options[execArgvOption] as string;
    const execArg = execArgv === undefined ? undefined : execArgv.replace(/^[“”"]+|[“”"]+$/g, "").split(" ");
    applicationWrapper.start(cliOptions.useSsl, cliOptions.useThrottling, cliOptions.host, cliOptions.allowedOrigins, cliOptions.apiServerPortNumber, cliOptions.webServerPortNumber, cliOptions.requiresApiKeys, cliOptions.unpackedExtensionsDirectoryPath, webApplicationUrl, logBrowser, execArg);
  }, (code: number): void =>
  {
    app.exit(code);
  });
}

main().catch(((error) =>
{
  console.error(error);
  throw error;
}));
