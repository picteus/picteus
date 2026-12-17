import path from "node:path";
import fs from "node:fs";
import process from "node:process";
import os from "node:os";
import { createRequire } from "node:module";
import type { Server } from "node:http";

import { Express, Request, Response } from "express";
import { NestFactory } from "@nestjs/core";
import {
  DocumentBuilder,
  OpenAPIObject,
  OperationObject,
  SecuritySchemeObject,
  SwaggerCustomOptions,
  SwaggerModule
} from "@nestjs/swagger";
import { ExpressAdapter, NestExpressApplication } from "@nestjs/platform-express";
import { HttpStatus, NestApplicationOptions } from "@nestjs/common";
import { HttpsOptions } from "@nestjs/common/interfaces/external/https-options.interface";
import { WinstonModule } from "nest-winston";
import { headers, methods, types } from "http-constants";

import {
  addFileTransport,
  CliOptions,
  computeParseCommandLineAndRun,
  createIPCCommandSender,
  defaultCliOptions,
  defaultCommand,
  HostCommandType,
  WebServer
} from "@picteus/shared-back-end";

import { getBootstrapLogs, logger, stopBootstrapLogs } from "./logger";
import { product } from "./constants";
import { paths } from "./paths";
import { environmentVariableChecker, StringNature } from "./services/utils/parametersChecker";
import { ConstantsRegistry, ExtensionCategory, FieldLengths, ManifestRuntimeEnvironment } from "./dtos/app.dtos";
import { stringify } from "./utils";
import { networkSecurity } from "./services/utils/networkSecurity";
import { apiKeyHeaderName, AuthenticationGuard } from "./app.guards";
import { computeMainModule, fineTuneApplication } from "./app.module";
import { HostService } from "./services/hostService";
import { getTemporaryDirectoryPath } from "./services/utils/downloader";
import { ExtensionGenerator } from "./services/extensionGenerator";


class InternalServer
{

  private _application?: NestExpressApplication;

  async writeOpenApi(filePath: string): Promise<void>
  {
    logger.info(`Generating the Open API specifications into file '${filePath}'`);
    const document = await this.createOpenApiDocument();

    const directoryPath = path.dirname(filePath);
    fs.mkdirSync(directoryPath, { recursive: true });
    fs.writeFileSync(filePath, stringify(document));
  }

  async start(portNumber: number, useThrottling: boolean, secretsDirectoryPath: string | undefined, enableSwaggerUi: boolean): Promise<void>
  {
    const baseUrl = paths.webServicesBaseUrl;
    const swaggerUiPrefix = "swaggerui";
    logger.info(`Starting the HTTP server on host '${paths.host}'${secretsDirectoryPath !== undefined ? " with SSL " : ""}${useThrottling === true ? " with throttling" : ""} available at '${baseUrl}'${enableSwaggerUi === false ? "" : ` and Swagger UI available at '${baseUrl}/${swaggerUiPrefix}'`}`);
    this.checkEnvironmentVariables();
    const application = await this.createApplication(secretsDirectoryPath, useThrottling, portNumber);

    fineTuneApplication(application);
    {
      const httpAdapter: ExpressAdapter = application.getHttpAdapter() as ExpressAdapter;
      const instance: Express = httpAdapter.getInstance();
      // We disable the "etag" generation
      instance.set("etag", false);
    }
    {
      // We set an empty blank favicon, taken from https://github.com/KEINOS/blank_favicon_ico
      const directoryPath = getTemporaryDirectoryPath();
      const faviconFilePath = path.join(directoryPath, "favicon.ico");
      const buffer: Uint8Array = Buffer.from("AAABAAEAEBAAAAEAIABoBAAAFgAAACgAAAAQAAAAIAAAAAEAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A////AP///wD///8A//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAA==", "base64");
      fs.writeFileSync(faviconFilePath, buffer);
      application.useStaticAssets(faviconFilePath, { prefix: "/favicon.ico" });
    }

    if (enableSwaggerUi === true)
    {
      const document = await this.computeOpenApiDocument(application);
      const options: SwaggerCustomOptions =
        {
          swaggerUiEnabled: true,
          jsonDocumentUrl: "openapi.json",
          yamlDocumentUrl: "openapi.yaml",
          // We want to keep the authorization information when reloading the Swagger UI page
          swaggerOptions: { persistAuthorization: true }
        };
      SwaggerModule.setup(swaggerUiPrefix, application, document, options);
    }
    await application.listen(portNumber, paths.host);
  }

  async stop(): Promise<void>
  {
    if (this._application !== undefined)
    {
      logger.debug("Stopping the application server");
      // We need to explicitly close the HTTP server, otherwise the application closing will be hanging
      await this._application.getHttpAdapter().close();
      await this._application.close();
      this._application = undefined;
      logger.debug("The application server is now stopped");
    }
  }

  get application(): NestExpressApplication
  {
    if (this._application === undefined)
    {
      throw new Error("The application server is not started");
    }
    return this._application;
  }

  private async createApplication(secretsDirectoryPath: string | undefined, useThrottling?: boolean, portNumber?: number): Promise<NestExpressApplication>
  {
    let httpsOptions: HttpsOptions | undefined;
    if (secretsDirectoryPath !== undefined)
    {
      logger.debug(`Loading the SSL certificate files from folder '${secretsDirectoryPath}'`);
      const encoding = "utf8";
      // The explanation for generating a self-signed SSL certificate is available at https://dev.to/devland/how-to-generate-and-use-an-ssl-certificate-in-nodejs-2996
      // 1. openssl genrsa -out key.pem
      // 2. openssl req -new -key key.pem -out csr.pem
      // 3. openssl x509 -req -days 365 -in csr.pem -signkey key.pem -out cert.pem
      const privateKey: string = (await fs.promises.readFile(path.join(secretsDirectoryPath, "key.pem"))).toString(encoding);
      const certificate: string = (await fs.promises.readFile(path.join(secretsDirectoryPath, "cert.pem"))).toString(encoding);
      httpsOptions =
        {
          key: privateKey,
          cert: certificate
        };
    }
    const options: NestApplicationOptions =
      {
        // We do not want to abort the server on errors
        abortOnError: false,
        // We use the same logger as for the rest of the application
        logger: WinstonModule.createLogger({ instance: logger }),
        // This is not enough to prevent the application from hanging when closed, see https://docs.nestjs.com/faq/keep-alive-connections
        forceCloseConnections: true,
        // The SSL certificate
        httpsOptions
      };

    // This class is defined in order to start the HTTP server which responds to the "bootstrap" requests during the application start
    class CustomExpressAdapter extends ExpressAdapter
    {

      private readonly bootstrapUriPrefix = "/bootstrap";

      private listenCount = 0;

      constructor()
      {
        super();
        this.use((request: Request, response: Response, next: () => void) =>
        {
          const hostHeader = request.headers.host;
          if (networkSecurity.isAllowedHost(hostHeader) === false)
          {
            const hostHeaderName = headers.request.HOST;
            logger.warn(`Rejects the request with untrusted ${hostHeaderName} header with value '${hostHeader}'`);
            response.status(HttpStatus.FORBIDDEN).contentType(types.txt).send(`Invalid '${hostHeaderName}' header`);
            return;
          }
          const origin = request.headers.origin;
          if (origin !== undefined && networkSecurity.isAllowedOrigin(origin) === true)
          {
            response.setHeader(headers.response.ACCESS_CONTROL_ALLOW_ORIGIN, origin);
            response.setHeader(headers.response.VARY, headers.request.ORIGIN);
          }
          response.setHeader("Access-Control-Allow-Methods", `${methods.GET}, ${methods.POST}, ${methods.PUT}, ${methods.PATCH}, ${methods.DELETE}`);
          response.setHeader("Access-Control-Allow-Headers", `${headers.request.CONTENT_TYPE}, ${headers.request.AUTHORIZATION}`);
          next();
        });
      }

      listen(port: any, ...args: any[]): Server
      {
        if (this.listenCount === 1)
        {
          this.close();
          stopBootstrapLogs();
        }
        this.listenCount++;
        return this.httpServer.listen(port, paths.host, ...args);
      }

      bootstrap()
      {
        this.get(this.bootstrapUriPrefix, (_request: Request, response: Response) =>
        {
          if (this.listenCount >= 2)
          {
            response.status(HttpStatus.NOT_FOUND).contentType(types.txt).send();
          }
          else
          {
            response.status(HttpStatus.OK).contentType(types.json).json({ logs: getBootstrapLogs() });
          }
        });
      }

    }

    const httpAdapter = portNumber === undefined ? new ExpressAdapter() : new CustomExpressAdapter();
    this._application = await NestFactory.create<NestExpressApplication>(computeMainModule(useThrottling === true), httpAdapter, options);
    // We do not invoke the "this.application.enableShutdownHooks()" statement to prevent from receiving the "OnApplicationShutdown" event, because this causes duplicated "onModuleDestroy()" invocations. The https://github.com/hienngm/nestjs-graceful-shutdown is also supposed to help
    if (httpAdapter instanceof CustomExpressAdapter)
    {
      logger.debug("Starting the HTTP server to provide bootstrap information");
      httpAdapter.bootstrap();
      httpAdapter.listen(portNumber, paths.host);
    }

    return this._application;
  }

  private async computeOpenApiDocument(application: NestExpressApplication<any>): Promise<OpenAPIObject>
  {
    // We do not use anymore the Swagger metadata plugin, because it brings little added-value, and it causes issue with the obfuscation
    // await SwaggerModule.loadPluginMetadata(metadata);
    const name = "api-key";
    const apiKeyOptions: SecuritySchemeObject =
      {
        type: "apiKey",
        name: apiKeyHeaderName,
        description: "Forces the caller to be authenticated.",
        in: "header"
      };
    const documentBuilder: DocumentBuilder = new DocumentBuilder().setOpenAPIVersion("3.1.0").setTitle(product.name).setDescription(`The ${product.name} API`).setVersion(product.apiVersion).setLicense(product.license.name, product.license.url).setContact(product.author.name, product.author.url, product.author.email).addServer(paths.webServicesBaseUrl, `The ${product.name} local HTTP server`).addApiKey(apiKeyOptions, name).addSecurityRequirements(name, []);

    const document: OpenAPIObject = SwaggerModule.createDocument(application, documentBuilder.build(),
      {
        // We add an extra model which exposes all the constants
        extraModels: [ ConstantsRegistry ],
        // We change the generated Open API "operationId" property
        operationIdFactory: (controllerKey, methodKey) =>
        {
          // We remove the "Controller" key word, turn the controller name in lower case and remove any trailing "_" from the service name
          return `${controllerKey.substring(0, controllerKey.indexOf("Controller")).toLowerCase()}_${methodKey.indexOf("_") === 0 ? methodKey.substring(1) : methodKey}`;
        }
      });

    const schemaReferenceValue = "#/components/schemas/";
    {
      // Fixes an issue with the NestJS Open API specification files generation
      const schemaReferencePropertyName = "$ref";
      const fixSchemaReference = (object: Record<string, any>) =>
      {
        for (const property in object)
        {
          const subProperty = object[property];
          if (subProperty !== null && typeof subProperty === "object")
          {
            const schemaReference = subProperty[schemaReferencePropertyName];
            if (schemaReference === schemaReferenceValue)
            {
              delete subProperty[schemaReferencePropertyName];
            }
            fixSchemaReference(subProperty);
          }
        }
      };
      fixSchemaReference(document);
    }
    {
      // We ensure discriminator specifications on array properties are properly located on their inner items schema.
      // In the OpenAPI 3.x specification, an array schema cannot declare a discriminator directly. Discriminator metadata belongs exclusively on the schema containing the polymorphic composition (the "oneOf" or "anyOf" definition), which for array properties is located on the inner "items" schema.
      // When NestJS Swagger (@nestjs/swagger) compiles a DTO property with "isArray: true" alongside "discriminator" and "oneOf" options (such as "ManifestInstructions.capabilities"), it incorrectly attaches the "discriminator" metadata to the outer array property rather than inside the nested "items" schema.
      // As a consequence, client generators like OpenAPI Generator (typescript-fetch) fail to recognize that the array items form a discriminated union and fall back to sequential type guards ("instanceOf<Type>()") in alphabetical order of schema names. Because the base model ("ManifestCapability") only validates the existence of the "id" property, it matches every capability payload first, discarding subtype-specific fields such as "details".
      // By transferring the discriminator definition from the outer array property onto its "items" schema (and removing it from the outer array), OpenAPI Generator produces a proper switch statement on the discriminator property (e.g. "switch (json['id'])"), preserving subtype instances and their payload properties.
      const fixArrayDiscriminators = (openApiDocument: OpenAPIObject): void =>
      {
        const schemas = openApiDocument.components?.schemas;
        if (schemas !== undefined)
        {
          for (const schemaName in schemas)
          {
            const schemaObject = schemas[schemaName];
            if (schemaObject !== null && typeof schemaObject === "object" && "properties" in schemaObject && schemaObject.properties !== undefined)
            {
              const properties = schemaObject.properties as Record<string, any>;
              for (const propertyName in properties)
              {
                const propertySchema = properties[propertyName];
                if (propertySchema !== null && typeof propertySchema === "object" && propertySchema.type === "array" && propertySchema.discriminator !== undefined && propertySchema.items !== undefined && typeof propertySchema.items === "object")
                {
                  propertySchema.items.discriminator = propertySchema.discriminator;
                  delete propertySchema.discriminator;
                }
              }
            }
          }
        }
      };
      fixArrayDiscriminators(document);
    }
    const openApiHttpMethods = [ "get", "put", "post", "delete", "options", "head", "patch", "trace" ] as const;
    const forEachOperation = (openApiDocument: OpenAPIObject, callback: (operation: OperationObject) => void): void =>
    {
      for (const pathItem of Object.values(openApiDocument.paths ?? {}))
      {
        for (const method of openApiHttpMethods)
        {
          const operation = pathItem[method];
          if (operation !== undefined)
          {
            callback(operation);
          }
        }
      }
    };
    {
      // We ensure discriminator properties on referenced descendant schemas declare "type: string"
      const findDiscriminatorSchema = (propertySchema: unknown): Record<string, any> | undefined =>
      {
        if (propertySchema === null || typeof propertySchema !== "object")
        {
          return undefined;
        }
        const record = propertySchema as Record<string, any>;
        if (record.discriminator !== undefined)
        {
          return record;
        }
        if (record.items !== null && typeof record.items === "object" && record.items.discriminator !== undefined)
        {
          return record.items;
        }
        return undefined;
      };
      const applyDiscriminatorPropertyType = (discriminatorSchema: Record<string, any>, schemas: Record<string, any>): void =>
      {
        const discriminatorPropertyName = discriminatorSchema.discriminator.propertyName;
        const candidateSchemaNames: string[] = [];
        if (discriminatorSchema.discriminator.mapping !== undefined)
        {
          for (const mappingKey in discriminatorSchema.discriminator.mapping)
          {
            const mappingRef = discriminatorSchema.discriminator.mapping[mappingKey];
            const mappedSchemaName = mappingRef.replace(schemaReferenceValue, "");
            candidateSchemaNames.push(mappedSchemaName);
          }
        }
        if (Array.isArray(discriminatorSchema.oneOf))
        {
          for (const oneOfItem of discriminatorSchema.oneOf)
          {
            if (typeof oneOfItem.$ref === "string")
            {
              const referencedSchemaName = oneOfItem.$ref.replace(schemaReferenceValue, "");
              candidateSchemaNames.push(referencedSchemaName);
            }
          }
        }
        for (const candidateSchemaName of candidateSchemaNames)
        {
          const candidateSchema = schemas[candidateSchemaName];
          if (candidateSchema !== null && typeof candidateSchema === "object" && "properties" in candidateSchema && candidateSchema.properties !== undefined)
          {
            const candidateProperties = candidateSchema.properties as Record<string, any>;
            const discriminatorProperty = candidateProperties[discriminatorPropertyName];
            if (discriminatorProperty !== null && typeof discriminatorProperty === "object" && discriminatorProperty.type === undefined)
            {
              discriminatorProperty.type = "string";
            }
          }
        }
      };
      const fixDiscriminatorPropertyTypes = (openApiDocument: OpenAPIObject): void =>
      {
        const schemas = openApiDocument.components?.schemas;
        if (schemas !== undefined)
        {
          for (const schemaName in schemas)
          {
            const schemaObject = schemas[schemaName];
            if (schemaObject !== null && typeof schemaObject === "object" && "properties" in schemaObject && schemaObject.properties !== undefined)
            {
              const properties = schemaObject.properties as Record<string, any>;
              for (const propertyName in properties)
              {
                const discriminatorSchema = findDiscriminatorSchema(properties[propertyName]);
                if (discriminatorSchema !== undefined)
                {
                  applyDiscriminatorPropertyType(discriminatorSchema, schemas);
                }
              }
            }
          }
          // We also handle discriminators declared directly on operation requestBody schemas (e.g., GenerationJobReport)
          forEachOperation(openApiDocument, (operation: OperationObject) =>
          {
            const content = (operation.requestBody as Record<string, any> | undefined)?.content;
            if (content !== undefined)
            {
              for (const mediaType of Object.values(content) as Record<string, any>[])
              {
                const discriminatorSchema = findDiscriminatorSchema(mediaType?.schema);
                if (discriminatorSchema !== undefined)
                {
                  applyDiscriminatorPropertyType(discriminatorSchema, schemas);
                }
              }
            }
          });
        }
      };
      fixDiscriminatorPropertyTypes(document);
    }
    {
      // We fix the missing tags
      const tags: Set<string> = new Set<string>();
      forEachOperation(document, (operationObject: OperationObject) =>
      {
        operationObject.tags?.forEach((tag) =>
        {
          tags.add(tag);
        });
      });
      if (document.tags === undefined)
      {
        document.tags = [];
      }
      for (const tag of tags)
      {
        document.tags.push({ name: tag });
      }
    }

    return document;
  }

  private async createOpenApiDocument(): Promise<OpenAPIObject>
  {
    const application = await this.createApplication(undefined);
    return await this.computeOpenApiDocument(application);
  }

  private checkEnvironmentVariables()
  {
    logger.debug("Checking that the environment variables are properly set");
    const entries = paths.check();
    for (const entry of entries)
    {
      environmentVariableChecker.checkString(entry.name, entry.path, FieldLengths.l4k, entry.isFile === true ? StringNature.FileSystemFilePath : StringNature.FileSystemDirectoryPath);
    }
  }

}

function setExceptionHandlers(): void
{
  // The 2 centralized errors handlers
  process.on("uncaughtException", (error: Error) =>
  {
    logger.error("An unhandled error occurred", error);
  });
  process.on("unhandledRejection", (reason: unknown) =>
  {
    logger.error(`An unhandled rejection occurred during a promise, with reason '${reason}'`);
  });
}

async function sendFatalErrorToHost(error: unknown): Promise<void>
{
  if (process.send === undefined || process.connected === false)
  {
    return;
  }
  const message = error instanceof Error ? (error.message.length > 0 ? error.message : error.name) : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  const sendCommand = createIPCCommandSender(process, logger);
  let timeout: NodeJS.Timeout | undefined;
  try
  {
    await Promise.race([
      sendCommand<void>({ type: HostCommandType.FatalError, message, stack }).catch(() => undefined),
      new Promise<void>((resolve) =>
      {
        timeout = setTimeout(resolve, 1_000);
        timeout.unref();
      })
    ]);
  }
  finally
  {
    if (timeout !== undefined)
    {
      clearTimeout(timeout);
    }
  }
}

async function run(): Promise<void>
{
  // We lazy-load Caporal via createRequire because of the issue with "process.argv" (https://github.com/mattallty/Caporal.js/issues/199) and because @caporal/core's ESM entry point is broken in Node.js ESM
  const Caporal: typeof import("@caporal/core") = createRequire(import.meta.url)("@caporal/core");
  // @ts-ignore
  type Program = Caporal.Program;
  // @ts-ignore
  const CaporalValidator = Caporal.CaporalValidator;
  // @ts-ignore
  type ActionParameters = Caporal.ActionParameters;
  const { chalk } = Caporal;

  const webDirectoryPathOption = "webDirectoryPath";
  const logsDirectoryPathOption = "logsDirectoryPath";
  const storageDirectoryPathOption = "storageDirectoryPath";
  const cliArguments = process.argv.slice(2);
  const parseCommandLineAndRun = await computeParseCommandLineAndRun();
  await parseCommandLineAndRun(logger, cliArguments, product.name, product.applicationVersion, true, async (program: Program): Promise<void> =>
    {
      const commands = await program.getAllCommands();
      for (const command of commands)
      {
        if (command.name === defaultCommand)
        {
          command.option(`--${webDirectoryPathOption} <path>`, "Indicates that an HTTP server serving the contents present under that path should be started", {
            validator: CaporalValidator.STRING,
            default: undefined
          });
          command.option(`--${logsDirectoryPathOption} <path>`, "Indicates the path of the directory where the back-end will store its logs files", {
            validator: CaporalValidator.STRING,
            default: undefined
          });
          command.option(`--${storageDirectoryPathOption} <path>`, `Indicates the path of the directory where the back-end will store some files. This will set the '${paths.regularDatabaseFilePathEnvironmentVariable}', '${paths.vectorDatabaseDirectoryPathEnvironmentVariableName}', '${paths.repositoriesDirectoryPathEnvironmentVariableName}', '${paths.installedExtensionsDirectoryPathEnvironmentVariableName}', '${paths.modelsCacheDirectoryPathEnvironmentVariableName}', '${paths.runtimesDirectoryPathEnvironmentVariableName}' environment variables with a value prefixed with that directory path if they are not set`, {
            validator: CaporalValidator.STRING,
            default: undefined
          });
          command.help(`The following environment variables are taken into account:\n${paths.describeEnvironmentVariables().map((entry: {
            name: string,
            description: string
          }) =>
          {
            return `- ${chalk.green(entry.name)}: ${entry.description}`;
          }).join("\n")}`, { sectionName: "ENVIRONMENT VARIABLES", colorize: true });
        }
      }

      // noinspection RequiredAttributes
      program.command("generateOpenApi", "Generates the OAS OpenAPI JSON specifications file").option("--filePath <path>", "Indicates the path of the JSON file to produce", {
        validator: CaporalValidator.STRING,
        default: undefined
      }).action((actionParameters: ActionParameters): Promise<void> =>
      {
        const server = new InternalServer();
        const filePath: string = actionParameters.options["filePath"] as string;
        return server.writeOpenApi(filePath);
      });

      // noinspection RequiredAttributes
      program.command("generateExtension", "Generates the scaffolding of an extension")
        .option("--directoryPath <path>", "Indicates the path where the extension should be generated", {
          validator: CaporalValidator.STRING,
          required: true,
          default: undefined
        })
        .option("--environment <path>", "Indicates the runtime platform the extension should be written for", {
          validator: CaporalValidator.STRING,
          // choices: [ManifestRuntimeEnvironment.Python, ManifestRuntimeEnvironment.Node],
          required: true,
          default: ManifestRuntimeEnvironment.Python
        })
        .action((actionParameters: ActionParameters): Promise<string> =>
        {
          // TODO: make the parameter customizable
          return new ExtensionGenerator().run(actionParameters.options["directoryPath"] as string, {
            id: "id",
            version: ExtensionGenerator.version,
            name: "name",
            description: "description",
            categories: [ ExtensionCategory.Other ],
            author: "author",
            environment: actionParameters.options["environment"] as ManifestRuntimeEnvironment
          }, true);
        });
    },
    async (actionParameters: ActionParameters, cliOptions: CliOptions): Promise<void> =>
    {
      const secretsDirectoryPath = path.join(paths.serverDirectoryPath, "secrets");
      if (cliOptions.host !== undefined)
      {
        paths.host = cliOptions.host;
      }
      if (cliOptions.allowedOrigins !== undefined)
      {
        paths.allowedOrigins = cliOptions.allowedOrigins;
      }
      if (cliOptions.apiServerPortNumber !== undefined)
      {
        paths.setSecureAndPortNumber(undefined, cliOptions.apiServerPortNumber);
      }
      if (cliOptions.webServerPortNumber !== undefined)
      {
        paths.webServerPortNumber = cliOptions.webServerPortNumber;
      }
      if (cliOptions.useSsl !== undefined)
      {
        paths.setSecureAndPortNumber(cliOptions.useSsl);
      }
      if (cliOptions.vectorDatabasePortNumber !== undefined)
      {
        paths.vectorDatabasePortNumber = cliOptions.vectorDatabasePortNumber;
      }
      if (cliOptions.requiresApiKeys !== undefined)
      {
        paths.requiresApiKey = cliOptions.requiresApiKeys;
      }
      if (cliOptions.unpackedExtensionsDirectoryPath !== undefined)
      {
        paths.unpackedExtensionsDirectoryPath = path.resolve(cliOptions.unpackedExtensionsDirectoryPath);
      }
      {
        const logsDirectoryPath = actionParameters.options[logsDirectoryPathOption] as string;
        if (logsDirectoryPath !== undefined)
        {
          addFileTransport(logger, { name: "back-end", directoryPath: logsDirectoryPath });
        }
      }
      {
        const storageDirectoryPath = actionParameters.options[storageDirectoryPathOption] as string;
        if (storageDirectoryPath !== undefined)
        {
          paths.setStorageDirectoryPath(storageDirectoryPath);
        }
      }

      {
        let alreadyReceived = false;
        const terminator = async (): Promise<void> =>
        {
          if (alreadyReceived === false)
          {
            // In case the process takes time to end, the signal may be launched multiple times
            alreadyReceived = true;
            await server.stop();
            webServer?.stop();
            process.exit(0);
          }
        };
        const listener = async (signal: NodeJS.Signals) =>
        {
          logger.info(`The server process received the '${signal}' signal`);
          await terminator();
        };
        process.on("SIGINT", listener);
        process.on("SIGTERM", listener);
        process.on("disconnect", async () =>
        {
          // It is very likely the parent process was killed
          logger.error("The parent process of the server process was disconnected");
          await terminator();
        });
      }

      let webServer: WebServer;
      {
        const webDirectoryPath = actionParameters.options[webDirectoryPathOption] as string;
        if (webDirectoryPath !== undefined)
        {
          webServer = new WebServer(logger);
          await webServer.start(cliOptions.webServerPortNumber ?? defaultCliOptions.webServerPortNumber, cliOptions.useSsl ?? defaultCliOptions.useSsl, webDirectoryPath, secretsDirectoryPath, paths.host);
        }
      }

      const server = new InternalServer();
      try
      {
        await server.start(paths.webServicesPortNumber, cliOptions.useThrottling ?? defaultCliOptions.useThrottling, paths.isSecure === true ? secretsDirectoryPath : undefined, true);
        logger.info("The server is started");
      }
      catch (error)
      {
        logger.error("The server could not start properly", error);
        await sendFatalErrorToHost(error);
        return process.exit(1);
      }

      {
        // We send the master API key
        const apiKey = AuthenticationGuard.generateApiKey();
        AuthenticationGuard.masterApiKey = apiKey;
        const hostService: HostService = server.application.get(HostService);
        if (hostService.canSend === true)
        {
          try
          {
            await hostService.send<void>({ type: HostCommandType.ApiKey, apiKey });
          }
          catch (error)
          {
            logger.error("An unexpected error occurred while notifying the parent process that the server is ready", error);
          }
        }
      }
    },
    async (code: number, error?: Error): Promise<void> =>
    {
      if (error !== undefined)
      {
        await sendFatalErrorToHost(error);
      }
      process.exit(code);
    });
}

async function main(): Promise<void>
{
  logger.info(`Starting the back-end running on a machine with ${os.cpus().length} CPUs, under ${os.platform()} v${os.release()} OS and architecture '${os.arch()}', Node.js ${process.version}, with working directory set to '${process.cwd()}', with the command line arguments [${process.argv.join(", ")}]`);

  setExceptionHandlers();

  // We indicate that the server should be accessed via HTTPS
  paths.setSecureAndPortNumber(true);

  await run();
}

main().catch(async (error) =>
{
  console.error(error);
  await sendFatalErrorToHost(error);
  process.exit(1);
});
