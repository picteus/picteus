import { createRequire } from "node:module";

import { Logger } from "winston";


export interface CliOptions
{
  readonly useSsl?: boolean;
  readonly useThrottling?: boolean;
  readonly host?: string;
  readonly allowedOrigins?: string[];
  readonly apiServerPortNumber?: number;
  readonly webServerPortNumber?: number;
  readonly vectorDatabasePortNumber?: number;
  readonly requiresApiKeys?: boolean;
  readonly unpackedExtensionsDirectoryPath?: string;
}

type UndefinedableCliOptionsKeys = "allowedOrigins" | "requiresApiKeys" | "unpackedExtensionsDirectoryPath";

type DefaultCliOptions = &
  { [K in UndefinedableCliOptionsKeys]: CliOptions[K] }
  & { [K in Exclude<keyof CliOptions, UndefinedableCliOptionsKeys>]: Exclude<CliOptions[K], undefined> };

export const defaultCliOptions: DefaultCliOptions =
  {
    useSsl: false,
    useThrottling: false,
    host: "127.0.0.1",
    allowedOrigins: undefined,
    apiServerPortNumber: 3001,
    webServerPortNumber: 2999,
    vectorDatabasePortNumber: 3002,
    requiresApiKeys: undefined,
    unpackedExtensionsDirectoryPath: undefined
  };

export const cliOptionsArguments =
  {
    useSsl: "useSsl",
    useThrottling: "useThrottling",
    host: "host",
    allowedOrigins: "allowedOrigins",
    apiServerPort: "apiServerPort",
    webServerPort: "webServerPort",
    vectorDatabasePort: "vectorDatabasePort",
    requiresApiKeys: "requiresApiKeys",
    unpackedExtensionsDirectoryPath: "unpackedExtensionsDirectoryPath"
  };

export const defaultCommand = "run";

export type Program = any;
export type ActionParameters = any;

export type parseCommandLineAndRunType = (logger: Logger, cliArguments: string[], name: string, version: string, isStrict: boolean, tuner: (program: Program) => Promise<void>, starter: (actionParameters: ActionParameters, cliOptions: CliOptions) => Promise<void>, exiter: (code: number, error?: Error) => void | Promise<void>) => Promise<void>;

export async function computeParseCommandLineAndRun(): Promise<parseCommandLineAndRunType>
{
  // We lazy-load Caporal via createRequire because of the issue with "process.argv" (https://github.com/mattallty/Caporal.js/issues/199) and because @caporal/core's ESM entry point is broken in Node.js ESM
  const Caporal: typeof import("@caporal/core") = createRequire(import.meta.url)("@caporal/core");
  const program = Caporal.program;
  // @ts-ignore
  type Program = Caporal.Program;
  // @ts-ignore
  const CaporalValidator = Caporal.CaporalValidator;
  // @ts-ignore
  type ActionParameters = Caporal.ActionParameters;

  // An interesting article regarding the comparison of different command line (CLI) parsers, including caporal, gluegun and oclif is available https://developer.vonage.com/en/blog/comparing-cli-building-libraries
  // noinspection UnnecessaryLocalVariableJS
  const parseCommandLineAndRun = async (logger: Logger, cliArguments: string[], name: string, version: string, isStrict: boolean, tuner: (program: Program) => Promise<void>, starter: (actionParameters: ActionParameters, cliOptions: CliOptions) => Promise<void>, exiter: (code: number, error?: Error) => void | Promise<void>): Promise<void> =>
  {
    if (Math.random() > 1)
    {
      logger.debug(`Setting up the command line interpreter with the command line arguments '${cliArguments.join(" ")}'`);
    }
    let exit = true;
    // noinspection RequiredAttributes
    const theProgram = program;
    theProgram.name(name).version(version).strict(isStrict);
    theProgram.command(defaultCommand, "Starts the application")
      .default()
      .option("--useSsl <enabled>", "Whether SSL is enabled", {
        validator: CaporalValidator.BOOLEAN,
        default: defaultCliOptions.useSsl
      })
      .option("--useThrottling <enabled>", "Whether requests throttling is enabled", {
        validator: CaporalValidator.BOOLEAN,
        default: defaultCliOptions.useThrottling
      })
      .option("--host <host>", "Indicates the network interface address the internal servers should bind to", {
        validator: CaporalValidator.STRING,
        default: defaultCliOptions.host
      })
      .option("--allowedOrigins <origins>", "Indicates the comma-separated list of extra allowed origins for CORS and WebSockets", {
        validator: CaporalValidator.STRING,
        default: undefined
      })
      .option("--apiServerPort <portNumber>", "Indicates the internal API server port number", {
        validator: CaporalValidator.NUMBER,
        default: defaultCliOptions.apiServerPortNumber
      })
      .option("--webServerPort <portNumber>", "Indicates the internal web server port number", {
        validator: CaporalValidator.NUMBER,
        default: defaultCliOptions.webServerPortNumber
      })
      .option("--vectorDatabasePort <portNumber>", "Indicates the internal vector database port number", {
        validator: CaporalValidator.NUMBER,
        default: defaultCliOptions.vectorDatabasePortNumber
      })
      .option("--requiresApiKeys <enabled>", "Indicates whether the internal HTTP server requires API keys to interact with it", {
        validator: CaporalValidator.BOOLEAN,
        default: defaultCliOptions.requiresApiKeys
      })
      .option("--unpackedExtensionsDirectoryPath <path>", "Indicates the directory path where unpacked extensions are located", {
        validator: CaporalValidator.STRING,
        default: undefined
      })
      .action((actionParameters: ActionParameters) =>
      {
        exit = false;
        const useSsl: boolean | undefined = actionParameters.options["useSsl"] as boolean;
        const useThrottling: boolean | undefined = actionParameters.options["useThrottling"] as boolean;
        const host: string | undefined = (actionParameters.options["host"] as string);
        const apiServerPort: number | undefined = actionParameters.options["apiServerPort"] as number;
        const webServerPort: number | undefined = actionParameters.options["webServerPort"] as number;
        const vectorDatabasePort: number | undefined = actionParameters.options["vectorDatabasePortNumber"] as number;
        const requiresApiKeys: boolean | undefined = actionParameters.options["requiresApiKeys"] as boolean;
        const unpackedExtensionsDirectoryPath: string | undefined = actionParameters.options["unpackedExtensionsDirectoryPath"] as string;
        const allowedOrigins: string[] | undefined = actionParameters.options["allowedOrigins"] === undefined ? undefined : (actionParameters.options["allowedOrigins"] as string).split(",").map(origin => origin.trim()).filter(origin => origin.length > 0);

        if (apiServerPort === webServerPort)
        {
          throw new Error("Cannot start the application, because the API server and the web server ports numbers are the same");
        }

        return starter(actionParameters, {
          useSsl,
          useThrottling,
          host,
          allowedOrigins,
          apiServerPortNumber: apiServerPort,
          webServerPortNumber: webServerPort,
          vectorDatabasePortNumber: vectorDatabasePort,
          requiresApiKeys,
          unpackedExtensionsDirectoryPath
        });
      });

    await tuner(theProgram);

    theProgram.run(cliArguments).then(async () =>
    {
      // This is a work-around to exit when the "--help" option is used
      if (exit === true)
      {
        await exiter(0);
      }
    }).catch(async (error: Error) =>
    {
      const message: string = error.message;
      logger.error("Could not start properly the process. Reason: '" + message + "'");
      // Unfortunately, the proposal https://github.com/mattallty/Caporal.js/issues/70 does not allow to print the help
      // const helpCommand: Command = (program.getCommands()).filter((command) => command.name === "help")[0];
      // await helpCommand.run({});
      await exiter(3, error);
    });
  };

  return parseCommandLineAndRun;
}
