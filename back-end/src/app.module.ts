import { ServerResponse } from "node:http";

import { ClassTransformOptions, instanceToPlain, plainToInstance } from "class-transformer";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ClassProvider,
  ClassSerializerInterceptor,
  ClassSerializerInterceptorOptions,
  ExceptionFilter,
  FactoryProvider,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  MiddlewareConsumer,
  Module,
  NestMiddleware,
  NestModule,
  OnApplicationBootstrap,
  OnApplicationShutdown,
  OnModuleDestroy,
  OnModuleInit,
  Type,
  UnauthorizedException
} from "@nestjs/common";
import { NestExpressApplication } from "@nestjs/platform-express";
import { TransformerPackage } from "@nestjs/common/interfaces/external/transformer-package.interface";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { Request as ExpressRequest, Response as ExpressResponse } from "express";
import { RateLimiterMemory, RateLimiterRes } from "rate-limiter-flexible";
import HttpCodes from "http-codes";
import { headers, types } from "http-constants";
import compression from "compression";


import packageJson from "../package.json" with { type: "json" };
import { logger } from "./logger";
import { AuthenticationGuard } from "./app.guards";
import { RepositoryMode } from "./dtos/app.dtos";
import {
  AdministrationController,
  ApiSecretController,
  CollectionController,
  ExtensionController,
  GenerationController,
  ImageAttachmentController,
  ImageController,
  MarketplaceController,
  MiscellaneousController,
  RepositoryController,
  SearchController,
  SettingsController,
  validationPipeFactory
} from "./controllers/app.controllers";
import {
  AdministrationService,
  ApiSecretService,
  CollectionService,
  ExtensionAiModelService,
  ExtensionConnectionRegistry,
  ExtensionRegistry,
  ExtensionReportService,
  ExtensionService,
  ExtensionSettingsService,
  ExtensionsUiServer,
  ExtensionTaskExecutor,
  GenerationService,
  GenerativeAIService,
  HostService,
  ImageAnalyzerService,
  ImageAttachmentService,
  ImageService,
  MarketplaceService,
  MiscellaneousService,
  NotificationsGateway,
  NotifierService,
  RegularDatabaseService,
  RepositoryService,
  SearchService,
  SettingsService,
  VectorDatabaseAccessor,
  vectorDatabaseAccessorProvider,
  VectorDatabaseService
} from "./services/app.service";
import { networkSecurity } from "./services/utils/networkSecurity";
import { ControllerError, ServiceError } from "./app.exceptions";
import { Resizer } from "./resizer";


const { INTERNAL_SERVER_ERROR } = HttpCodes;


class CommonControllerExceptionFilter<RuntimeError extends Error | ControllerError | ServiceError> implements ExceptionFilter
{

  catch(exception: RuntimeError, host: ArgumentsHost)
  {
    const response: ServerResponse = host.switchToHttp().getResponse<ServerResponse>();
    const isHandledException = exception instanceof ServiceError || exception instanceof ControllerError;
    const handledException = exception as ServiceError | ControllerError;
    const isBuiltInException = exception instanceof HttpException;
    // @ts-ignore
    const message = (isBuiltInException === true && exception instanceof UnauthorizedException === false && exception instanceof ForbiddenException === false) ? (typeof exception.getResponse() === "object" ? (`${exception.getResponse().error}. Reason: '${exception.getResponse().message}'`) : exception.getResponse()) : exception.message;
    const code = isHandledException === true ? handledException.code : (isBuiltInException === true ? (exception instanceof BadRequestException ? 3 : (exception instanceof UnauthorizedException ? 1 : (exception instanceof ForbiddenException ? 2 : 4))) : -1);
    const body = { message, code };
    const statusCode: number = (isHandledException === true && "httpStatus" in exception) ? handledException.httpStatus : (isBuiltInException === true ? (exception as HttpException).getStatus() : INTERNAL_SERVER_ERROR);
    if (isHandledException === false && isBuiltInException === false)
    {
      logger.error(exception);
    }
    response.statusCode = statusCode;
    response.setHeader(headers.request.CONTENT_TYPE, types.json);
    response.end(JSON.stringify(body, undefined, 2));
  }

}

@Catch(Error)
class UnexpectedExceptionFilter extends CommonControllerExceptionFilter<Error>
{
}

@Catch(ControllerError)
class ControllerExceptionFilter extends CommonControllerExceptionFilter<ControllerError>
{
}

@Catch(ServiceError)
class ServiceExceptionFilter extends CommonControllerExceptionFilter<ServiceError>
{
}

/**
 * Discards all the "null" properties recursively of the object in the HTTP responses.
 */
class DiscardNullTransformerPackage implements TransformerPackage
{

  plainToInstance<T>(aClass: Type<T>, plain: unknown, options?: ClassTransformOptions): T[] | T
  {
    const instance = plainToInstance<T, unknown>(aClass, plain, options);
    return this.cleanEmpty(instance, [ null ]);
  }

  classToPlain(object: unknown, options?: ClassTransformOptions): Record<string, any> | Record<string, any>[]
  {
    if (Array.isArray(object) === true || Buffer.isBuffer(object) === true)
    {
      return object;
    }
    // Unfortunately, primitives such as a string can reach that point
    if (typeof object !== "object")
    {
      // @ts-ignore
      return object;
    }
    const plain = instanceToPlain(object, options);
    return this.cleanEmpty(plain, [ null ]);
  }

  // Inspired from https://gist.github.com/emmanuelnk/92ea809113ef47447b945d1948760221
  cleanEmpty(object: any, defaults = [ undefined, null, NaN, "" ]): any
  {
    if (defaults.includes(object) === true)
    {
      return;
    }

    if (Array.isArray(object) === true)
    {
      return object
        .map(value => value && typeof value === "object" ? this.cleanEmpty(value, defaults) : value)
        .filter(value => defaults.includes(value) === false);
    }
    return Object.entries(object).length
      ? Object.entries(object)
        .map(([ key, value ]) => ([ key, value && typeof value === "object" ? this.cleanEmpty(value, defaults) : value ]))
        .reduce((newObject, [ key, value ]) =>
        {
          return (defaults.includes(value) ? newObject : { ...newObject, [key]: value });
        }, {})
      : object;
  }

}

// We exclude the non-declared entities properties from responses. Good explanations are provided in https://stackoverflow.com/questions/71523999/using-excludeextraneousvalues-nestjs-flag-is-not-working and https://wanago.io/2020/06/08/api-nestjs-serializing-response-interceptors/
class DiscardNullClassSerializerInterceptor extends ClassSerializerInterceptor
{

  constructor(reflector: any, defaultOptions: ClassSerializerInterceptorOptions)
  {
    super(reflector, {
        ...defaultOptions,
        // This enables to recursively discard the "null" properties from the responses
        transformerPackage: new DiscardNullTransformerPackage()
      }
    );
  }

}

const unexpectedExceptionFilterProvider = { provide: APP_FILTER, useClass: UnexpectedExceptionFilter };

const classSerializerInterceptorProvider: ClassProvider<DiscardNullClassSerializerInterceptor> =
  {
    provide: APP_INTERCEPTOR,
    useClass: DiscardNullClassSerializerInterceptor
  };

const controllerExceptionFilterProvider: ClassProvider<ControllerExceptionFilter> =
  {
    provide: APP_FILTER,
    useClass: ControllerExceptionFilter
  };

const serviceExceptionFilterProvider: ClassProvider<ServiceExceptionFilter> =
  {
    provide: APP_FILTER,
    useClass: ServiceExceptionFilter
  };

const authenticationProvider: ClassProvider<AuthenticationGuard> =
  {
    provide: APP_GUARD,
    useClass: AuthenticationGuard
  };

const throttlerGuardProvider: ClassProvider<ThrottlerGuard> =
  {
    provide: APP_GUARD,
    useClass: ThrottlerGuard
  };

const validationPipeProvider: FactoryProvider = { provide: APP_PIPE, useFactory: validationPipeFactory };

@Injectable()
class ExtensionsUserInterfaceMiddleware implements NestMiddleware, OnModuleInit, OnModuleDestroy
{

  constructor(private readonly server: ExtensionsUiServer)
  {
    logger.debug("Instantiating an ExtensionsUserInterfaceMiddleware");
  }

  async onModuleInit(): Promise<void>
  {
    logger.info("The initializing of the ExtensionsUserInterfaceMiddleware is over");
  }

  async onModuleDestroy(): Promise<void>
  {
    logger.info("Destroying the ExtensionsUserInterfaceMiddleware");
    logger.info("Destroyed the ExtensionsUserInterfaceMiddleware");
  }

  async use(request: ExpressRequest, response: ExpressResponse): Promise<void>
  {
    await this.server.handle(request, response);
  }

}

const controllers = [ MiscellaneousController, AdministrationController, SettingsController, ApiSecretController, ExtensionController, GenerationController, MarketplaceController, RepositoryController, CollectionController, ImageController, ImageAttachmentController, SearchController ];

// This module is defined in order to initialize its providers first
@Module({
  providers: [ RegularDatabaseService, VectorDatabaseService, vectorDatabaseAccessorProvider ],
  exports: [ RegularDatabaseService, VectorDatabaseService, vectorDatabaseAccessorProvider ]
})
class PrerequisitesModule implements OnModuleInit, OnModuleDestroy
{

  constructor()
  {
    logger.debug("Instantiating a PrerequisitesModule");
  }

  async onModuleInit(): Promise<void>
  {
    logger.info("The initializing of the PrerequisitesModule is over");
  }

  async onModuleDestroy(): Promise<void>
  {
    logger.info("Destroying the PrerequisitesModule");
    logger.info("Destroyed the PrerequisitesModule");
  }

}

// This module is defined in order to handle any potential database migration and upgrades
@Module({
  imports:
    [
      PrerequisitesModule
    ],
  providers: [ AdministrationService ],
  exports: [ PrerequisitesModule, AdministrationService ]
})
class UpgradeModule implements OnModuleInit, OnModuleDestroy
{

  constructor(private readonly regularDatabaseService: RegularDatabaseService,
    private readonly vectorDatabaseAccessor: VectorDatabaseAccessor)
  {
    logger.debug("Instantiating an UpgradeModule");
  }

  async onModuleInit(): Promise<void>
  {
    await this.upgrade();
    logger.info("The initializing of the UpgradeModule is over");
  }

  async onModuleDestroy(): Promise<void>
  {
    logger.info("Destroying the UpgradeModule");
    logger.info("Destroyed the UpgradeModule");
  }

  private async upgrade()
  {
    const currentVersion: string = packageJson.version;
    const previousVersion = await this.regularDatabaseService.prismaClientWrapper.getVersion();
    try
    {
      const actualPreviousVersion = previousVersion ?? "0.17.0";
      if (currentVersion !== previousVersion)
      {
        logger.info(`Migrating from v${actualPreviousVersion} to v${currentVersion}`);
        await this.vectorDatabaseAccessor.migrate(actualPreviousVersion);
      }
    }
    finally
    {
      await this.regularDatabaseService.prismaClientWrapper.setVersion(currentVersion);
    }
  }

}

const applicativeProviders = [
  HostService,
  NotifierService,
  NotificationsGateway,
  SettingsService,
  ApiSecretService,
  MiscellaneousService,
  ExtensionRegistry,
  ExtensionConnectionRegistry,
  ExtensionSettingsService,
  ExtensionAiModelService,
  ExtensionReportService,
  ExtensionsUiServer,
  ExtensionService,
  MarketplaceService,
  ExtensionTaskExecutor,
  GenerationService,
  RepositoryService,
  CollectionService,
  SearchService,
  ImageService,
  ImageAnalyzerService,
  ImageAttachmentService,
  GenerativeAIService
];

// This module is defined in order to encapsulate all applicative domain services
@Module({
  imports:
    [
      UpgradeModule
    ],
  providers: applicativeProviders,
  exports: [ UpgradeModule, ...applicativeProviders ]
})
class ApplicativeModule implements OnModuleInit, OnModuleDestroy
{

  constructor()
  {
    logger.debug("Instantiating an ApplicativeModule");
  }

  async onModuleInit(): Promise<void>
  {
    logger.info("The initializing of the ApplicativeModule is over");
  }

  async onModuleDestroy(): Promise<void>
  {
    logger.info("Destroying the ApplicativeModule");
    logger.info("Destroyed the ApplicativeModule");
  }

}

export function fineTuneApplication(application: NestExpressApplication): void
{
  // We reject requests with untrusted Host header to prevent DNS rebinding attacks
  application.use((request: ExpressRequest, response: ExpressResponse, next: () => void) =>
  {
    const hostHeader = request.headers.host;
    if (networkSecurity.isAllowedHost(hostHeader) === false)
    {
      const hostHeaderName = headers.request.HOST;
      logger.warn(`Rejects the request with untrusted ${hostHeaderName} header with value '${hostHeader}'`);
      response.status(HttpStatus.FORBIDDEN).contentType(types.txt).send("Forbidden: Invalid Host header");
      return;
    }
    next();
  });
  // We configure strict CORS verification based on allowed origins
  application.enableCors({
    origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) =>
    {
      if (networkSecurity.isAllowedOrigin(origin) === true)
      {
        callback(null, true);
        return;
      }
      logger.warn(`Rejects the request from unauthorized CORS origin '${origin}'`);
      callback(null, false);
    },
    credentials: true
  });
  // We do not use the "setGlobalPrefix()" function on purpose, by prefixing every controller, instead
  // application.setGlobalPrefix("prefix");
  // We want to compress the network output
  application.use(compression());
  // 64 MB. of body payload should be enough
  const limit = "64mb";
  application.useBodyParser("urlencoded", { limit, extended: true });
  application.useBodyParser("json", { limit });
  application.useBodyParser("text", { limit });
  application.useBodyParser("raw", { limit, type: "*/*" });
}

export function computeMainModule(withThrotlling: boolean): Type<NestModule>
{

  @Injectable()
  class ImageResizerMiddleware implements NestMiddleware, OnModuleInit, OnModuleDestroy
  {

    private readonly resizer: Resizer = new Resizer();

    private readonly limiter?: RateLimiterMemory = withThrotlling === false ? undefined : new RateLimiterMemory({
      duration: 1,
      points: 200
    });

    constructor(private readonly repositoryService: RepositoryService)
    {
      logger.debug("Instantiating an ImageResizerMiddleware");
    }

    async onModuleInit(): Promise<void>
    {
      logger.info("The initializing of the ImageResizerMiddleware is over");
    }

    async onModuleDestroy(): Promise<void>
    {
      logger.info("Destroying the ImageResizerMiddleware");
      logger.info("Destroyed the ImageResizerMiddleware");
    }

    async use(request: ExpressRequest, response: ExpressResponse): Promise<void>
    {
      try
      {
        await this.limiter?.consume("", 1);
        await this.resizer.handle(request, response, (nodePath: string) =>
        {
          const repository = this.repositoryService.getImageRepository(nodePath);
          return repository === undefined ? "it does not belong to any repository" : (repository.mode === RepositoryMode.Disabled ? "it belongs to a disabled repository" : (repository.available === false ? "it belongs to a not-available repository" : undefined));
        });
      }
      catch (error)
      {
        if (error instanceof RateLimiterRes)
        {
          this.resizer.sendTooManyRequestsError(response);
        }
        else
        {
          // This should never happen
          throw error;
        }
      }
    }

  }

  // The orders in which the providers matter, because we want their "onModuleInit()" method invoked in the following order: "AdministrationService" => "RepositoryService"
  const mainProviders = [ unexpectedExceptionFilterProvider, classSerializerInterceptorProvider, controllerExceptionFilterProvider, serviceExceptionFilterProvider, validationPipeProvider, authenticationProvider, ...(withThrotlling === false ? [] : [ throttlerGuardProvider ]) ];

  @Module({
    imports:
      [
        EventEmitterModule.forRoot({ wildcard: true, delimiter: NotifierService.delimiter }),
        ...(withThrotlling === false ? [] : [ ThrottlerModule.forRoot({
          throttlers:
            [
              {
                ttl: 1_000,
                // We allow higher local request bursts so concurrent front-end and extension calls during indexing do not hit HTTP 429
                limit: 500
              }
            ]
        }) ]),
        ApplicativeModule
      ],
    controllers,
    providers: mainProviders
  })
  class MainModule implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy, OnApplicationShutdown, NestModule
  {

    constructor()
    {
      logger.debug("Instantiating a MainModule");
    }

    async onModuleInit(): Promise<void>
    {
      logger.info("The initializing of the AppModule is over");
    }

    onApplicationBootstrap(): any
    {
      logger.info("The AppModule is now initialized");
    }

    async onModuleDestroy(): Promise<void>
    {
      logger.info("Destroying the AppModule");
      logger.info("Destroyed the AppModule");
    }

    onApplicationShutdown(signal?: string): any
    {
      logger.info(`The AppModule is now shutting down${signal === undefined ? "" : ` with '${signal}' signal`}`);
    }

    configure(consumer: MiddlewareConsumer): void
    {
      consumer.apply(ImageResizerMiddleware).forRoutes(Resizer.webServerBasePath);
      consumer.apply(ExtensionsUserInterfaceMiddleware).forRoutes(ExtensionsUiServer.webServerBasePath);
    }

  }

  return MainModule;
}
