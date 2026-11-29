import fs from "node:fs";
import path from "node:path";
import Timers from "node:timers";
import { randomUUID } from "node:crypto";

import { ModuleRef } from "@nestjs/core";
import { ClassConstructor, instanceToPlain } from "class-transformer";
import { Prisma } from ".prisma/client";
import { fdir } from "fdir";
import AdmZip from "adm-zip";
import semver from "semver";
import { headers, types } from "http-constants";
import {
  forwardRef,
  HttpStatus,
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  StreamableFile
} from "@nestjs/common";
import { Request, Response } from "express";
import { fileTypeFromFile } from "file-type";
import { SyntaxValidator } from "fast-xml-validator";

import { HostCommandType } from "@picteus/shared-back-end";

import { logger } from "../logger";
import { paths } from "../paths";
import { deepCopy, plainToInstanceViaJSON, stringify } from "../utils";
import {
  ActionState,
  EventAction,
  EventEntity,
  ExtensionEventAction,
  ImageEventAction,
  NotifierService,
  OffListener,
  ProcessEventAction,
  TextEventAction
} from "./notifierService";
import { ExtensionsManager } from "../threads/managers";
import { AuthenticationGuard, ExtensionApiKey } from "../app.guards";
import {
  AiModel,
  AiModelModality,
  applicationXGzipMimeType,
  CaptionInstruction,
  CommandEntity,
  computeImageFormatsExtensions,
  ConfigurationCapability,
  ConfigurationExtensionCommand,
  ConstantsRegistry,
  EligibleTagsInstruction,
  EmbeddingInstruction,
  Extension,
  ExtensionActivities,
  ExtensionActivity,
  ExtensionActivityState,
  ExtensionAiModel,
  ExtensionAndManual,
  ExtensionCategory,
  ExtensionGenerationOptions,
  ExtensionsConfiguration,
  ExtensionSettings,
  ExtensionState,
  FieldLengths,
  ImageFormats,
  ImageTag,
  Manifest,
  ManifestCapability,
  ManifestCapabilityId,
  ManifestEvent,
  ManifestRuntime,
  ManifestRuntimeEnvironment,
  RepositoryMode,
  SearchParameters,
  UserInterfaceAnchor
} from "../dtos/app.dtos";
import { parametersChecker, StringNature } from "./utils/parametersChecker";
import { spawn, waitFor } from "./utils/processWrapper";
import {
  ensureNpm,
  installPackages,
  internalNodeSdkIdentifier,
  npmVersion,
  packageJsonFileName,
  runNpm
} from "./utils/npmWrapper";
import {
  computeVirtualEnvironmentPythonFilePath,
  ensureVirtualEnvironment,
  installViaVirtualEnvironmentRequirements,
  pythonVersion
} from "./utils/pythonWrapper";
import {
  addJsonSchemaAdditionalProperties,
  computeAjv,
  computeDefaultValueFromSchema,
  validateJsonSchema,
  validateSchema
} from "./utils/ajvWrapper";
import {
  computeAttachmentDisposition,
  computeCompressedType,
  ensureDirectory,
  generateTarGz,
  getTemporaryDirectoryPath,
  inflateZip,
  move,
  symlinkType
} from "./utils/downloader";
import { fromCapacityToImageEventAction, Json } from "../bos";
import { resize } from "./utils/images";
import { WatcherEvent, WatcherTerminator, watchPath } from "./utils/pathWatcher";
import { RegularDatabaseService } from "./regularDatabaseService";
import { VectorDatabaseAccessor } from "./vectorDatabaseAccessor";
import { ExtendedManifest, ExtensionArchiveReader, ExtensionMessage, ExtensionRegistry } from "./extensionRegistry";
import { ExtensionReportService } from "./extensionReportService";
import { ExtensionGenerator } from "./extensionGenerator";
import { ImageAttachmentService } from "./imageAttachmentService";
import { ExtensionTaskExecutor } from "./extensionTaskExecutor";
import { HostService } from "./hostService";
import { ImageService } from "./imageServices";
import { BasisInstruction } from "../dtos/extension.dtos";


type ExtensionBundleServe = { extensionApiKey: ExtensionApiKey, settings?: Json, directoryPath: string };

@Injectable()
export class ExtensionsUiServer
{

  static readonly webServerBasePath = "ui";

  static readonly extensionPathFragment = "extension";

  private static readonly bundlePathFragment = "bundle";

  private static readonly textPlain = types.txt;

  private static readonly imageExtensions: string[] = computeImageFormatsExtensions(ImageFormats);

  private static readonly iconEdgeInPixels = 24;

  private readonly defaultIconFilePath: string;

  private readonly perIdServedBundles: Map<string, ExtensionBundleServe> = new Map<string, ExtensionBundleServe>();

  constructor(private readonly extensionsRegistry: ExtensionRegistry)
  {
    logger.debug("Instantiating an ExtensionsUiServer");
    // We need to copy the default icon into a temporary directory, otherwise sharp cannot operate with a file within the ASAR archive
    const fileName = "extension-default-icon.svg";
    this.defaultIconFilePath = path.join(getTemporaryDirectoryPath(), fileName);
    fs.copyFileSync(path.join(paths.serverDirectoryPath, "assets", fileName), this.defaultIconFilePath);
  }

  async handle(request: Request, response: Response): Promise<void>
  {
    // By default, the cache is set to 10 seconds
    response.set(headers.request.CACHE_CONTROL, "private, max-age=10");

    const pathSeparator = "/";
    const pathTokens = request.path.split(pathSeparator);
    if (pathTokens.length < 2)
    {
      this.sendInvalidPathResponse(response);
      return;
    }
    const fragment = pathTokens[1];
    let pathIndex = 2;
    let extensionId: string;
    let uiPath: string;
    let filePath: string;
    let logFragment: string;
    if (fragment === ExtensionsUiServer.extensionPathFragment)
    {
      if (pathTokens.length < 3)
      {
        this.sendInvalidPathResponse(response);
        return;
      }
      extensionId = pathTokens[pathIndex++];
      uiPath = pathTokens.length < 4 ? "" : pathTokens.slice(pathIndex).join(pathSeparator);
      // We handle the parameters case
      if (uiPath === "")
      {
        this.sendExtensionParameters(request, response, extensionId);
        return;
      }

      const manifest: ExtendedManifest | undefined = this.extensionsRegistry.get(extensionId);
      if (manifest === undefined)
      {
        response.status(HttpStatus.NOT_FOUND).type(ExtensionsUiServer.textPlain).send(`Non-existent extension with id '${extensionId}'`);
        return;
      }

      logFragment = `the extension with id '${extensionId}'`;
      // Even if the extension is paused, we want to serve its icon
      const iconPng = "icon.png";
      const iconSvg = "icon.svg";
      if (uiPath === "icon")
      {
        if (fs.existsSync(path.join(manifest.directoryPath, iconSvg)) === true)
        {
          uiPath = iconSvg;
          filePath = path.join(manifest.directoryPath, uiPath);
        }
        else if (fs.existsSync(path.join(manifest.directoryPath, iconPng)) === true)
        {
          uiPath = iconPng;
          filePath = path.join(manifest.directoryPath, uiPath);
          const formatAndBuffer = await resize("extension icon", filePath, "PNG", ExtensionsUiServer.iconEdgeInPixels, ExtensionsUiServer.iconEdgeInPixels, "inbox", undefined, undefined, true, false);
          response.status(HttpStatus.OK).type(types.png).send(formatAndBuffer.buffer);
          return;
        }
        else
        {
          // We use the default SVG logo
          uiPath = iconSvg;
          filePath = this.defaultIconFilePath;
        }
      }
      else
      {
        filePath = path.join(manifest.directoryPath, uiPath);
      }

      if ((uiPath !== iconSvg && uiPath.endsWith(".svg") === false) && this.checkExtensionState(response, extensionId) === false)
      {
        return;
      }
    }
    else if (fragment === ExtensionsUiServer.bundlePathFragment)
    {
      if (pathTokens.length < 3)
      {
        this.sendInvalidPathResponse(response);
        return;
      }
      const bundleId = pathTokens[pathIndex++];
      const extensionBundleServe = this.perIdServedBundles.get(bundleId);
      if (extensionBundleServe === undefined)
      {
        this.sendInvalidPathResponse(response);
        return;
      }
      extensionId = extensionBundleServe.extensionApiKey.id;
      if (this.checkExtensionState(response, extensionId) === false)
      {
        return;
      }
      uiPath = pathTokens.length < 4 ? "" : pathTokens.slice(pathIndex).join(pathSeparator);
      // We handle the parameters case
      if (uiPath === "")
      {
        response.status(HttpStatus.OK).type(types.json).send({
          parameters:
            {
              extensionId,
              webServicesBaseUrl: paths.webServicesBaseUrl,
              apiKey: extensionBundleServe.extensionApiKey.key
            },
          settings: extensionBundleServe.settings
        });
        return;
      }
      filePath = path.join(extensionBundleServe.directoryPath, uiPath);
      logFragment = `the bundle with id '${bundleId}'`;
    }
    else
    {
      this.sendInvalidPathResponse(response);
      return;
    }
    if (fs.existsSync(filePath) === false)
    {
      response.status(HttpStatus.NOT_FOUND).type(ExtensionsUiServer.textPlain).send(`Non-existent file '${uiPath}' related to ${logFragment}`);
      return;
    }
    else
    {
      if (fs.lstatSync(filePath).isFile() === false && fragment == ExtensionsUiServer.extensionPathFragment)
      {
        // This enables to access to the extension parameters from any directory-linked path
        this.sendExtensionParameters(request, response, extensionId);
        return;
      }
    }
    const rawExtension = path.extname(filePath);
    const extension = rawExtension.startsWith(".") ? rawExtension.substring(1) : "";
    if (ExtensionsUiServer.imageExtensions.indexOf(extension) !== -1)
    {
      // This is supposed to be an icon
      const formatAndBuffer = await resize("icon", filePath, "PNG", ExtensionsUiServer.iconEdgeInPixels, ExtensionsUiServer.iconEdgeInPixels, "inbox", undefined, undefined, true, false);
      response.status(HttpStatus.OK).type(types.png).send(formatAndBuffer.buffer);
      return;
    }
    let mimeType: string;
    switch (extension)
    {
      default :
        mimeType = ExtensionsUiServer.textPlain;
        break;
      case "html":
        mimeType = types.html;
        break;
      case "js":
        mimeType = types.js;
        break;
      case "css":
        mimeType = types.css;
        break;
      case "json":
        mimeType = types.json;
        break;
      case "svg":
        mimeType = types.svg;
        break;
    }
    logger.debug(`Serving the file with path '${uiPath}' with MIME type '${mimeType}' related to ${logFragment}`);
    response.status(HttpStatus.OK).type(mimeType).sendFile(filePath);
  }

  async serveBundle(extensionApiKey: ExtensionApiKey, settings: Json | undefined, archive: Buffer): Promise<string>
  {
    const bundleId = randomUUID();
    const directoryPath = path.join(getTemporaryDirectoryPath(), bundleId);
    await inflateZip(archive, directoryPath, "archive");
    this.perIdServedBundles.set(bundleId, { extensionApiKey, settings, directoryPath });
    return `${paths.webServicesBaseUrl}/${ExtensionsUiServer.webServerBasePath}/${ExtensionsUiServer.bundlePathFragment}/${bundleId}`;
  }

  private checkExtensionState(response: Response, extensionId: string): boolean
  {
    if (this.extensionsRegistry.isPaused(extensionId) === true)
    {
      response.status(HttpStatus.FORBIDDEN).type(ExtensionsUiServer.textPlain).send(`The extension with id '${extensionId}' is paused`);
      return false;
    }
    return true;
  }

  private sendInvalidPathResponse(response: Response): void
  {
    response.status(HttpStatus.NOT_FOUND).type(ExtensionsUiServer.textPlain).send("Invalid path");
  }

  private sendExtensionParameters(request: Request, response: Response, extensionId: string): void
  {
    const refererExtensionId = AuthenticationGuard.extractExtensionIdFromRefererHeader(request);
    if (extensionId !== refererExtensionId)
    {
      response.status(HttpStatus.UNAUTHORIZED).type(ExtensionsUiServer.textPlain).send(refererExtensionId === undefined ? "Invalid 'Referer' HTTP header" : "Mismatching extension identifier");
      return;
    }
    response.status(HttpStatus.OK).type(types.json).send({
      parameters:
        {
          extensionId,
          webServicesBaseUrl: paths.webServicesBaseUrl,
          apiKey: AuthenticationGuard.registerExtensionApiKey(extensionId).key
        }
    });
  }

}

type Runnable = () => Promise<void>;

export type CapabilityResult<T> = { extensionId: string, value: T };

export type UIProperty =
  {
    property: string;
    ui: Record<string, any>;
    propertySchema?: Record<string, any>;
  };

type WithAiModel = { aiModel: AiModel };

type CapabilityAdditionalCaptions = WithAiModel & { question: string };

type CapabilityAdditionalEligibleTags = CapabilityAdditionalCaptions & { tags: ImageTag[] };

type CapabilityAdditionalEmbeddings = WithAiModel;

type CapabilityAdditionalParameters =
  { captions: CapabilityAdditionalCaptions[] } |
  { eligibleTags: CapabilityAdditionalEligibleTags[] } |
  { embeddings: CapabilityAdditionalEmbeddings[] };

export interface ExtensionSettingsVersions
{
  previous?: string;
  current: string;
  upgraded: boolean;
}

class InstallInstructions
{

  constructor(readonly reader: ExtensionArchiveReader)
  {
  }

}

class UpdateInstructions extends InstallInstructions
{

  constructor(reader: ExtensionArchiveReader, readonly id: string)
  {
    super(reader);
  }

}

class UnpackedInstructions
{

  constructor(readonly manifest: Manifest)
  {
  }

}

export class StateChangeOptions
{

  readonly state: ExtensionState | undefined;

  static withState(state: ExtensionState | undefined): StateChangeOptions
  {
    return new StateChangeOptions(state === undefined ? undefined : state == ExtensionState.Paused, state == ExtensionState.Paused ? undefined : true);
  }

  static withSynchronisation(state: ExtensionState, withSynchronisation: boolean): StateChangeOptions
  {
    return new StateChangeOptions(state === ExtensionState.Paused, withSynchronisation);
  }

  private constructor(isPause: boolean | undefined, readonly withSynchronisation: boolean | undefined)
  {
    this.state = isPause ? ExtensionState.Paused : ExtensionState.Enabled;
  }

}

export const perWidgetSupportedTypes: Record<string, string[]> =
  {
    // Picteus entity pickers
    image: [ "string", "array" ],
    collection: [ "number", "array" ],
    repository: [ "string", "array" ],
    tag: [ "string", "array" ],

    // Picteus custom pickers
    directory: [ "string" ],
    file: [ "string" ],

    // Standard & theme widgets
    radio: [ "string", "number", "integer", "boolean" ],
    checkboxes: [ "array" ],
    checkbox: [ "boolean" ],
    range: [ "integer", "number" ],
    updown: [ "integer", "number" ],
    rating: [ "integer", "number" ],
    textarea: [ "string" ],
    password: [ "string" ],
    color: [ "string" ],
    select: [ "string", "number", "integer", "boolean", "array" ],
    date: [ "string" ],
    "alt-date": [ "string" ],
    "date-time": [ "string" ],
    datetime: [ "string" ],
    "alt-datetime": [ "string" ],
    hidden: [ "string", "number", "integer", "boolean", "array", "object" ]
  };

const uiPropertyName = "ui";

export function stripAndExtractParametersUiProperties(parameters: Record<string, any>): UIProperty[]
{
  const uis: UIProperty[] = [];
  if (parameters === null || typeof parameters !== "object")
  {
    return uis;
  }

  function traverse(schemaNode: unknown, pathPrefix: string): void
  {
    if (schemaNode === null || typeof schemaNode !== "object" || Array.isArray(schemaNode) === true)
    {
      return;
    }

    const node = schemaNode as Record<string, any>;

    if (pathPrefix.length > 0 && uiPropertyName in node)
    {
      const ui = node[uiPropertyName];
      delete node[uiPropertyName];
      if (ui !== undefined)
      {
        uis.push({ property: pathPrefix, ui, propertySchema: node });
      }
    }

    if (node.properties !== null && typeof node.properties === "object" && Array.isArray(node.properties) === false)
    {
      for (const propertyName of Object.keys(node.properties))
      {
        const currentPath = pathPrefix.length > 0 ? `${pathPrefix}.${propertyName}` : propertyName;
        traverse(node.properties[propertyName], currentPath);
      }
    }

    if (node.items !== null && typeof node.items === "object")
    {
      if (Array.isArray(node.items) === true)
      {
        for (let index = 0; index < node.items.length; index++)
        {
          traverse(node.items[index], `${pathPrefix}[${index}]`);
        }
      }
      else if (Array.isArray(node.items) === false)
      {
        traverse(node.items, `${pathPrefix}.items`);
      }
    }

    for (const unionKey of [ "allOf", "anyOf", "oneOf" ])
    {
      if (Array.isArray(node[unionKey]) === true)
      {
        for (let index = 0; index < node[unionKey].length; index++)
        {
          traverse(node[unionKey][index], `${pathPrefix}.${unionKey}[${index}]`);
        }
      }
    }

    for (const defsKey of [ "definitions", "$defs" ])
    {
      if (node[defsKey] !== null && typeof node[defsKey] === "object" && Array.isArray(node[defsKey]) === false)
      {
        for (const defName of Object.keys(node[defsKey]))
        {
          traverse(node[defsKey][defName], `${pathPrefix}.${defsKey}.${defName}`);
        }
      }
    }
  }

  traverse(parameters, "");
  return uis;
}

export function checkUiProperties(uiProperties: UIProperty[]): void
{
  for (const uiProperty of uiProperties)
  {
    const ui = uiProperty.ui;
    if (ui === null || typeof ui !== "object" || Array.isArray(ui) === true)
    {
      parametersChecker.throwBadParameter(`ui on '${uiProperty.property}'`, ui, "it must be an object");
    }
    for (const property in ui)
    {
      switch (property)
      {
        case "widget":
        {
          const widget = ui.widget;
          if (typeof widget !== "string")
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.widget on '${uiProperty.property}'`, widget, "it must be a string");
          }
          const supportedTypes = perWidgetSupportedTypes[widget];
          if (supportedTypes === undefined)
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.widget on '${uiProperty.property}'`, widget, `the widget '${widget}' is not supported`);
          }
          const propertySchema = uiProperty.propertySchema;
          if (propertySchema !== undefined && propertySchema.type !== undefined)
          {
            const rawType = propertySchema.type;
            const normalizedTypes = (Array.isArray(rawType) ? rawType : [ rawType ]).filter((aType: string) => aType !== "null").map((aType: string) => (aType === "float" || aType === "double") ? "number" : aType);
            const isCompatible = normalizedTypes.some((aType: string) => supportedTypes.includes(aType) || (aType === "integer" && supportedTypes.includes("number")));
            if (normalizedTypes.length > 0 && isCompatible === false)
            {
              parametersChecker.throwBadParameter(
                `${uiPropertyName}.widget on '${uiProperty.property}'`,
                widget,
                `the widget '${widget}' is not compatible with property type '${rawType}'. Expected type(s): [${supportedTypes.join(", ")}]`
              );
            }
          }
          break;
        }
        case "inline":
        {
          const inline = ui.inline;
          if (typeof inline !== "boolean")
          {
            parametersChecker.throwBadParameter(`${uiPropertyName}.inline on '${uiProperty.property}'`, inline, "it must be a boolean");
          }
          break;
        }
        default:
          parametersChecker.throwBadParameter(uiPropertyName, property, "this property is not supported");
      }
    }
  }
}

@Injectable()
export class ExtensionService
  implements OnModuleInit, OnModuleDestroy
{

  private extensionsManager?: ExtensionsManager;

  private readonly perExtensionIdStates: Map<string, boolean> = new Map<string, boolean>();

  private readonly perExtensionIdProcesses: Map<string, boolean> = new Map<string, boolean>();

  private readonly perExtensionIdConnections: Map<string, boolean> = new Map<string, boolean>();

  private readonly perExtensionIdRunnables: Map<string, Runnable[]> = new Map<string, Runnable[]>();

  private readonly errorExtensionIds: Set<string> = new Set<string>();

  private unpackedExtensionDirectoryWatcherTerminator?: WatcherTerminator;

  private readonly detectedUnpackedExtensionIds: Set<string> = new Set<string>();

  private readonly perUnpackedExtensionIdPathsMap: Map<string, {
    source: string,
    target: string
  }> = new Map<string, { source: string, target: string }>();

  private readonly ignoredPackedExtensionDirectoryPaths: Set<string> = new Set<string>();

  private readonly perExtensionIdWatcherTerminatorMap: Map<string, WatcherTerminator> = new Map<string, WatcherTerminator>();

  private readonly perExtensionIdChromeExtensionNameMap: Map<string, string[]> = new Map<string, string[]>();

  private imageEventsOffListener?: OffListener;

  private readonly pendingImageEventPromises: Set<Promise<unknown>> = new Set<Promise<unknown>>();

  constructor(private readonly regularDatabaseService: RegularDatabaseService, private readonly vectorDatabaseAccessor: VectorDatabaseAccessor, private readonly extensionRegistry: ExtensionRegistry, private readonly extensionReportService: ExtensionReportService, private readonly extensionTaskExecutor: ExtensionTaskExecutor, @Inject(forwardRef(() => ImageAttachmentService)) private readonly imageAttachmentService: ImageAttachmentService, private readonly hostService: HostService, private readonly notifierService: NotifierService, private readonly moduleRef: ModuleRef)
  {
    logger.debug("Instantiating an ExtensionService");
  }

  async onModuleInit(): Promise<void>
  {
    const installedExtensionsDirectoryPath = paths.installedExtensionsDirectoryPath;
    logger.debug(`Ensuring that the installed extensions directory '${installedExtensionsDirectoryPath}' exists'`);
    ensureDirectory(installedExtensionsDirectoryPath);
    const modelsCacheDirectoryPath = paths.modelsCacheDirectoryPath;
    logger.debug(`Ensuring that the models cache directory '${modelsCacheDirectoryPath}' exists'`);
    ensureDirectory(modelsCacheDirectoryPath);

    // We manage the unpacked extensions
    await this.registerUnpackedExtensions();

    // We install or update the built-in extensions
    await this.installOrUpdateBuiltInExtensions();

    // We start all the extensions
    const manifests = await this.extensionRegistry.list(false);
    const extensionIds = manifests.map((manifest) => manifest.id);
    this.extensionsManager = new ExtensionsManager();
    await this.extensionsManager.start(paths.webServicesBaseUrl, AuthenticationGuard.registerExtensionsApiKeys(extensionIds), async (message: ExtensionMessage) =>
    {
      const extensionId = message.extensionId;
      if (message.type === "fatal")
      {
        this.errorExtensionIds.add(extensionId);
      }
      if (message.type === "started" || message.type === "stopped")
      {
        const hasExtensionStarted = message.type === "started";
        const manifest = this.extensionRegistry.get(extensionId);
        if (manifest === undefined)
        {
          logger.error(`Received a '${message.type}' message for the unknown extension with id '${extensionId}'`);
        }
        else
        {
          await this.notifyTaskExecutor(manifest, hasExtensionStarted);
        }
        this.perExtensionIdProcesses.set(extensionId, hasExtensionStarted);
        this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Process, hasExtensionStarted === true ? ActionState.Started : ActionState.Stopped, {
          id: extensionId
        });
      }
      else if (message.type === "error" || message.type === "fatal")
      {
        this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Error, undefined, {
          id: extensionId,
          message: message.value
        });
      }
    });

    // We listen to all the image events and propagate them to the extensions
    this.imageEventsOffListener = this.notifierService.onAll((event: string, value: object) =>
    {
      if (this.imageEventsOffListener === undefined)
      {
        // The instance has been destroyed, but lingering events may still flow: we ignore them
        return Promise.resolve();
      }
      const parsedEvent = NotifierService.parseEvent(event);
      const action: ImageEventAction = parsedEvent.action as ImageEventAction;
      if (parsedEvent.eventEntity === EventEntity.Image && action !== ImageEventAction.RunCommand)
      {
        const { id } = value as { id: string };
        const promise = (async () =>
        {
          await this.extensionsManager?.onImageEvent({ imageId: id, action });
          if (action === ImageEventAction.Created || action === ImageEventAction.Updated)
          {
            try
            {
              await this.triggerCapabilitiesOnImage(id);
            }
            catch (error)
            {
              logger.error(`Could not automatically trigger capabilities on the image with id '${id}'`, error);
            }
          }
        })();
        this.pendingImageEventPromises.add(promise);
        promise.finally(() =>
        {
          this.pendingImageEventPromises.delete(promise);
        });
      }
      return Promise.resolve();
    });

    logger.debug("The initializing of an ExtensionService is over");
  }

  async onModuleDestroy(): Promise<void>
  {
    logger.debug("Destroying an ExtensionService");
    if (this.imageEventsOffListener !== undefined)
    {
      this.imageEventsOffListener.off();
      this.imageEventsOffListener = undefined;
    }
    if (this.pendingImageEventPromises.size > 0)
    {
      await Promise.allSettled(this.pendingImageEventPromises);
      this.pendingImageEventPromises.clear();
    }
    if (this.extensionsManager !== undefined)
    {
      await this.extensionsManager.destroy();
      this.extensionsManager = undefined;
    }
    AuthenticationGuard.resetExtensionsApiKeys();
    await this.unregisterUnpackedExtensions();
    this.perExtensionIdStates.clear();
    this.perExtensionIdProcesses.clear();
    this.perExtensionIdConnections.clear();
    this.perExtensionIdRunnables.clear();
    this.errorExtensionIds.clear();
    logger.debug("Destroyed an ExtensionService");
  }

  onConnection(id: string, isConnected: boolean): void
  {
    logger.debug(`The extension with id '${id}' is now ${isConnected ? "connected" : "disconnected"}`);
    this.perExtensionIdConnections.set(id, isConnected);
    if (isConnected === true)
    {
      const runnables = this.perExtensionIdRunnables.get(id);
      if (runnables !== undefined)
      {
        while (runnables.length > 0)
        {
          const [ runnable ] = runnables.splice(0, 1);
          // We do not make the call synchronous, as we do not want to block the main thread
          // noinspection JSIgnoredPromiseFromCall
          runnable();
        }
      }
    }
  }

  async getConfiguration(): Promise<ExtensionsConfiguration>
  {
    const extensions = await this.extensionRegistry.list(false);
    const perCapabilityExtensionIds = new Map<ManifestCapability, string[]>();
    for (const extension of extensions)
    {
      for (const instructions of extension.instructions)
      {
        if (instructions.capabilities !== undefined)
        {
          for (const capability of instructions.capabilities)
          {
            let extensionIds: string[] | undefined;
            for (const aCapability of perCapabilityExtensionIds.keys())
            {
              if (aCapability.id === capability.id)
              {
                extensionIds = perCapabilityExtensionIds.get(aCapability);
                break;
              }
            }
            if (extensionIds === undefined)
            {
              extensionIds = [];
              perCapabilityExtensionIds.set(capability, extensionIds);
            }
            extensionIds.push(extension.id);
          }
        }
      }
    }
    const capabilities: ConfigurationCapability[] = Array.from(perCapabilityExtensionIds.entries()).map(([ capability, extensionIds ]) =>
    {
      return new ConfigurationCapability(capability, extensionIds.sort((extensionId1: string, extensionId2: string) =>
      {
        return extensionId1.localeCompare(extensionId2);
      }));
    }).sort((capability1: ConfigurationCapability, capability2: ConfigurationCapability) =>
    {
      return capability1.capability.id.localeCompare(capability2.capability.id);
    });
    const commands: ConfigurationExtensionCommand[] = [];
    for (const extension of extensions)
    {
      for (const instruction of extension.instructions)
      {
        if (instruction.commands !== undefined)
        {
          for (const command of instruction.commands)
          {
            commands.push(new ConfigurationExtensionCommand(extension.id, command));
          }
        }
      }
    }
    return new ExtensionsConfiguration(capabilities, commands.sort((command1: ConfigurationExtensionCommand, command2: ConfigurationExtensionCommand) =>
    {
      return command1.command.id.localeCompare(command2.command.id);
    }));
  }

  async list(search?: string, categories?: ExtensionCategory[]): Promise<Extension[]>
  {
    logger.info("Listing extensions" + (search === undefined ? "" : (`with the '${search}' search string`)) + (categories === undefined ? "" : (` with the [${categories.join(", ")}] categories`)));
    parametersChecker.checkString("search", search, FieldLengths.l64, StringNature.Free, true);
    if (categories !== undefined && categories.length === 0)
    {
      parametersChecker.throwBadParameter("category", undefined, "it should contain at least one item");
    }
    const normalizedSearch = search?.trim().toLocaleLowerCase();
    return (await this.extensionRegistry.list(true, true)).filter(manifest => (normalizedSearch === undefined || normalizedSearch.length === 0 || [ manifest.id, manifest.name, manifest.description, manifest.author ].some(value => value.toLocaleLowerCase().includes(normalizedSearch))) && (categories === undefined || manifest.categories.some(category => categories.includes(category)))).map((extendedManifest =>
    {
      // We need to remove the "directoryPath" property from the extended manifest
      const { directoryPath, ...manifest } = extendedManifest;
      return plainToInstanceViaJSON(Extension, {
        manifest,
        state: this.extensionRegistry.getState(extendedManifest.id)
      });
    }));
  }

  async activities(): Promise<ExtensionActivities>
  {
    logger.info("Getting the extensions activities");
    return (await this.extensionRegistry.list(false, true)).map((manifest =>
    {
      return plainToInstanceViaJSON(ExtensionActivity, {
        id: manifest.id,
        state: this.perExtensionIdStates.get(manifest.id) === true ? ExtensionActivityState.Started : ExtensionActivityState.Stopped,
        process: this.perExtensionIdProcesses.get(manifest.id) === true ? ExtensionActivityState.Started : ExtensionActivityState.Stopped,
        connection: this.perExtensionIdConnections.get(manifest.id) === true ? ExtensionActivityState.Started : ExtensionActivityState.Stopped,
        isInError: this.errorExtensionIds.has(manifest.id) === true
      });
    }));
  }

  async get(id: string): Promise<ExtensionAndManual>
  {
    logger.info(`Getting the extension with id '${id}'`);
    this.checkExtensionExists(id);
    const extendedManifest = this.extensionRegistry.get(id)!;
    const manual = this.extensionRegistry.getManual(extendedManifest);
    // We need to remove the "directoryPath" property from the extended manifest
    const { directoryPath, ...manifest } = extendedManifest;
    return plainToInstanceViaJSON(ExtensionAndManual, {
      manifest,
      state: this.extensionRegistry.getState(extendedManifest.id),
      manual
    });
  }

  async installOrUpdate(idWhenUpdating: string | undefined, archive: Buffer, options: StateChangeOptions, asUnpacked: boolean, shouldHandleProcesses: boolean): Promise<Extension>
  {
    let reader: ExtensionArchiveReader;
    try
    {
      reader = new ExtensionArchiveReader(archive, true);
    }
    catch (error)
    {
      parametersChecker.throwBadParameterError((error as Error).message);
    }

    let manifest: Manifest;
    if (asUnpacked === true)
    {
      if (paths.unpackedExtensionsDirectoryPath === undefined)
      {
        throw parametersChecker.throwBadParameterError("The unpacked extensions are disabled");
      }
      manifest = await reader.extractManifest();
      const extensionDirectoryPath = path.join(paths.unpackedExtensionsDirectoryPath, manifest.id);
      if (fs.existsSync(extensionDirectoryPath) === true)
      {
        parametersChecker.throwBadParameterError(`An unpacked extension with the same id '${manifest.id}' is already installed`);
      }
      const inflationDirectoryPath = getTemporaryDirectoryPath();
      await reader.extractFunction!(inflationDirectoryPath);
      // We mark the unpacked extension as ignored, so that it is not automatically registered
      this.ignoredPackedExtensionDirectoryPaths.add(extensionDirectoryPath);
      try
      {
        if (options.state === ExtensionState.Paused)
        {
          this.extensionRegistry.writeExtensionState(inflationDirectoryPath, ExtensionState.Paused);
        }
        await move(inflationDirectoryPath, extensionDirectoryPath);
        await this.prepareRuntimes(manifest.id, extensionDirectoryPath, manifest.runtimes, true, false);
        for (const runtime of [ ...new Map(manifest.runtimes.map(runtime => [ runtime.environment, runtime ])).values() ])
        {
          await this.compileRuntime(runtime, extensionDirectoryPath);
        }
      }
      finally
      {
        this.ignoredPackedExtensionDirectoryPaths.delete(extensionDirectoryPath);
      }
      let status: "paused" | "exists" | "noManifest" | "success";
      try
      {
        status = await this.registerUnpackedExtension(extensionDirectoryPath, false, shouldHandleProcesses);
      }
      catch (error)
      {
        // We delete the extension's directory on purpose
        if (fs.existsSync(extensionDirectoryPath) === true)
        {
          fs.rmSync(extensionDirectoryPath, { recursive: true });
        }
        logger.error(`The registration of the unpacked extension failed`, error);
        parametersChecker.throwBadParameterError((error as Error).message);
      }
      if (status === "exists")
      {
        parametersChecker.throwBadParameterError(`An extension with the same id '${manifest.id}' is already installed`);
      }
      else if (status === "noManifest")
      {
        parametersChecker.throwBadParameterError(`The extension contains no '${ExtensionRegistry.manifestFileName}' manifest file`);
      }
    }
    else
    {
      manifest = await this.register(idWhenUpdating === undefined ? new InstallInstructions(reader) : new UpdateInstructions(reader, idWhenUpdating), true, options, shouldHandleProcesses, true);
    }
    return plainToInstanceViaJSON(Extension, {
      manifest,
      state: this.extensionRegistry.getState(manifest.id)
    });
  }

  async uninstall(id: string, checkExistence: boolean): Promise<void>
  {
    // TODO: forbid this while a repository is synchronizing
    logger.info(`Uninstalling the extension with id '${id}'`);
    if (checkExistence === true)
    {
      this.checkExtensionExists(id);
    }
    const manifest = this.extensionRegistry.get(id);
    // The directory of the extension may have been deleted
    if (manifest !== undefined)
    {
      await this.startOrStopProcesses(manifest, true);
    }
    const isUnpackedExtension = this.perUnpackedExtensionIdPathsMap.has(id);
    if (isUnpackedExtension === true)
    {
      // In case the extension is unpacked, we unregister it
      await this.unregisterUnpackedExtension(id);
    }
    AuthenticationGuard.unregisterExtensionApiKeys(id);
    // We delete all the features computed by the extension
    await this.regularDatabaseService.imageFeature.deleteMany({ where: { extensionId: id } });
    // We delete all the embeddings computed by the extension
    await this.vectorDatabaseAccessor.deleteExtensionEmbeddings(id);
    // We delete all the tags set by the extension
    await this.regularDatabaseService.imageTag.deleteMany({ where: { extensionId: id } });
    // We delete the AI models declared by the extension
    await this.regularDatabaseService.aiModel.deleteMany({ where: { extensionId: id } });
    // We delete all the attachments set by the extension
    await this.imageAttachmentService.deleteForExtension(id);
    if ((await this.getPersistedSettings(id)) !== null)
    {
      // We delete the extension settings
      await this.regularDatabaseService.extensionSettings.delete({ where: { extensionId: id } });
    }
    if (isUnpackedExtension === false)
    {
      // We eventually delete the extension's folder
      this.deleteExtensionFolder(id);
    }
    this.perExtensionIdStates.delete(id);
    this.perExtensionIdProcesses.delete(id);
    this.perExtensionIdConnections.delete(id);
    this.perExtensionIdRunnables.delete(id);
    this.errorExtensionIds.delete(id);
    this.extensionReportService.clear(id, false);
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Uninstalled, undefined, { id });
  }

  async compile(id: string, checkExistence: boolean): Promise<void>
  {
    logger.info(`Compiling the extension with id '${id}'`);
    if (checkExistence === true)
    {
      this.checkExtensionExists(id);
    }
    const manifest = this.extensionRegistry.get(id)!;
    if (this.detectedUnpackedExtensionIds.has(manifest.id) === false)
    {
      parametersChecker.throwBadParameter("id", id, "that extension is non unpacked");
    }

    const extensionDirectoryPath = this.extensionRegistry.computeExtensionDirectoryPath(manifest.id);
    for (const runtime of [ ...new Map(manifest.runtimes.map(runtime => [ runtime.environment, runtime ])).values() ])
    {
      try
      {
        await this.compileRuntime(runtime, extensionDirectoryPath);
      }
      catch (error)
      {
        parametersChecker.throwBadParameterError(`The compilation for the '${runtime.environment}' environment failed`);
      }
    }
  }

  async changeState(id: string, state: ExtensionState): Promise<void>
  {
    logger.info(`Changes the extension with id '${id}' into state '${state}'`);
    const extensionAndManual = await this.get(id);
    if (this.extensionRegistry.getState(id) === state)
    {
      parametersChecker.throwBadParameter("state", state, `the extension with id '${id}' is already ${state === ExtensionState.Paused ? "paused" : "enabled"}`);
    }
    this.extensionRegistry.changeState(id, state);
    await this.startOrStopProcesses(extensionAndManual.manifest, state === ExtensionState.Paused, true);
  }

  async getPersistedSettings(id: string): Promise<Prisma.ExtensionSettingsGetPayload<true> | null>
  {
    return await this.regularDatabaseService.extensionSettings.findUnique({ where: { extensionId: id } });
  }

  async updatedPersistedSettings(id: string, versions: ExtensionSettingsVersions): Promise<void>
  {
    await this.regularDatabaseService.extensionSettings.update({
      where: { extensionId: id },
      data: { versions: stringify(versions, false) }
    });
  }

  async getSettings(id: string): Promise<ExtensionSettings>
  {
    logger.info(`Getting the settings of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    const entity = await this.getPersistedSettings(id);
    const value = entity?.value == null ? {} : entity.value;
    return new ExtensionSettings(value as Json);
  }

  async setSettings(id: string, settings: ExtensionSettings): Promise<void>
  {
    logger.info(`Setting the settings of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    const extension = this.extensionRegistry.get(id)!;
    const value = settings.value;
    const withStrippedUiPropertiesExtensionSettings = deepCopy(extension.settings);
    const uiProperties = stripAndExtractParametersUiProperties(withStrippedUiPropertiesExtensionSettings);
    addJsonSchemaAdditionalProperties(withStrippedUiPropertiesExtensionSettings);
    try
    {
      validateSchema(computeAjv(), withStrippedUiPropertiesExtensionSettings, value);
      checkUiProperties(uiProperties);
    }
    catch (error)
    {
      parametersChecker.throwBadParameter("settings", stringify(settings, false), `it does not comply with the settings JSON schema. Reason: '${(error as Error).message}'`);
    }
    const objectValue = { extensionId: id, value: value as Prisma.InputJsonValue };
    await this.regularDatabaseService.extensionSettings.upsert({
      where: { extensionId: id },
      create: objectValue,
      update: objectValue
    });
    // We indicate to the extension that its settings have changed so that it can take action
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Settings, undefined, { id, value }, id);
  }

  async resetSettings(id: string): Promise<ExtensionSettings>
  {
    logger.info(`Resets the settings of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    const extension = this.extensionRegistry.get(id)!;
    const withStrippedUiPropertiesExtensionSettings = extension.settings;
    stripAndExtractParametersUiProperties(withStrippedUiPropertiesExtensionSettings);
    const value = computeDefaultValueFromSchema(withStrippedUiPropertiesExtensionSettings);
    const objectValue = { extensionId: id, value: value as Prisma.InputJsonValue };
    await this.regularDatabaseService.extensionSettings.upsert({
      where: { extensionId: id },
      create: objectValue,
      update: objectValue
    });
    // We indicate to the extension that its settings have changed so that it can take action
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Settings, undefined, { id, value }, id);
    return new ExtensionSettings(value);
  }

  async setAiModels(id: string, models: AiModel[]): Promise<ExtensionAiModel[]>
  {
    logger.info(`Setting the AI models of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    const technicalIds = models.map((model: AiModel) => model.technicalId);
    const technicalIdsSet = new Set<string>(technicalIds);
    if (technicalIdsSet.size !== technicalIds.length)
    {
      parametersChecker.throwBadParameterError("The models contain duplicate technical identifiers");
    }

    for (let index = 0; index < models.length; index++)
    {
      const model = models[index];
      parametersChecker.checkString(`[${index}].technicalId`, model.technicalId, FieldLengths.l128, StringNature.TechnicalRelaxed);
      parametersChecker.checkString(`[${index}].name`, model.name, FieldLengths.l128, StringNature.Name);
      parametersChecker.checkString(`[${index}].comment`, model.comment, FieldLengths.l1k, StringNature.Free, true);
      if (model.modalities.length === 0)
      {
        parametersChecker.throwBadParameter(`[${index}].modalities`, model.modalities, "it must be a non-empty array");
      }
    }

    const operations: Prisma.PrismaPromise<Prisma.BatchPayload>[] = [ this.regularDatabaseService.aiModel.deleteMany({ where: { extensionId: id } }) ];
    if (models.length > 0)
    {
      operations.push(this.regularDatabaseService.aiModel.createMany({
        data: models.map((model: AiModel) => ({ extensionId: id, ...model }))
      }));
    }
    // We overwrite the previous models atomically
    await this.regularDatabaseService.prisma.$transaction(operations);

    // We delete the instruction items which do not have a matching "technicalId" with the latest AI models or whose model no longer supports that modality
    const perTechnicalIdModelsMap = new Map(models.map(model => [ model.technicalId, model ]));
    for (const instructionClass of [ CaptionInstruction, EligibleTagsInstruction, EmbeddingInstruction ])
    {
      const constructorClass: ClassConstructor<CaptionInstruction | EligibleTagsInstruction | EmbeddingInstruction> = instructionClass;
      const instructions = await this.getPersistedSettingsInstructions(id, constructorClass);
      const targetModality = instructionClass === CaptionInstruction ? AiModelModality.ImageCaptions : (instructionClass === EligibleTagsInstruction ? AiModelModality.ImageEligibleTags : AiModelModality.ImageEmbeddings);
      const filteredInstructions = instructions.filter(instruction =>
      {
        const model = perTechnicalIdModelsMap.get(instruction.aiModelTechnicalId);
        return model !== undefined && model.modalities.includes(targetModality);
      });
      if (filteredInstructions.length !== instructions.length)
      {
        await this.setPersistedSettingsInstructions(id, filteredInstructions, constructorClass);
      }
    }

    return await this.findAiModels(id);
  }

  async listAiModels(): Promise<ExtensionAiModel[]>
  {
    logger.debug("Listing all extensions AI models");
    return await this.findAiModels();
  }

  async getCaptionInstructions(id: string): Promise<CaptionInstruction[]>
  {
    logger.info(`Getting the caption instructions of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    return await this.getPersistedSettingsInstructions<CaptionInstruction>(id, CaptionInstruction);
  }

  async setCaptionInstructions(id: string, captionInstructions: CaptionInstruction[]): Promise<CaptionInstruction[]>
  {
    logger.info(`Setting the caption instructions of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    const instructions = await this.checkSettingsInstructions<CaptionInstruction>(id, captionInstructions, CaptionInstruction);
    await this.setPersistedSettingsInstructions<CaptionInstruction>(id, instructions, CaptionInstruction);
    return instructions;
  }

  async getEligibleTagsInstructions(id: string): Promise<EligibleTagsInstruction[]>
  {
    logger.info(`Getting the eligible tags instructions of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    return await this.getPersistedSettingsInstructions<EligibleTagsInstruction>(id, EligibleTagsInstruction);
  }

  async setEligibleTagsInstructions(id: string, eligibleTagsInstructions: EligibleTagsInstruction[]): Promise<EligibleTagsInstruction[]>
  {
    logger.info(`Setting the eligible tags instructions of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    const instructions = await this.checkSettingsInstructions<EligibleTagsInstruction>(id, eligibleTagsInstructions, EligibleTagsInstruction);

    const tagsPlaceholder = ConstantsRegistry.tagsPlaceholder;
    for (let index = 0; index < instructions.length; index++)
    {
      const instruction = instructions[index];
      if (instruction.question.includes(tagsPlaceholder) === false)
      {
        parametersChecker.throwBadParameter(`[${index}].question`, instruction.question, `it does not contain the '${tagsPlaceholder}' string`);
      }
    }
    await this.setPersistedSettingsInstructions<EligibleTagsInstruction>(id, instructions, EligibleTagsInstruction);
    return instructions;
  }

  async getEmbeddingInstructions(id: string): Promise<EmbeddingInstruction[]>
  {
    logger.info(`Getting the embedding instructions of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    return await this.getPersistedSettingsInstructions<EmbeddingInstruction>(id, EmbeddingInstruction);
  }

  async setEmbeddingInstructions(id: string, embeddingInstructions: EmbeddingInstruction[]): Promise<EmbeddingInstruction[]>
  {
    logger.info(`Setting the embedding instructions of the extension with id '${id}'`);
    this.checkExtensionExists(id);
    const instructions = await this.checkSettingsInstructions<EmbeddingInstruction>(id, embeddingInstructions, EmbeddingInstruction);
    await this.setPersistedSettingsInstructions<EmbeddingInstruction>(id, instructions, EmbeddingInstruction);
    return instructions;
  }

  async synchronize(id: string): Promise<void>
  {
    // TODO: add a start and a stop event, and for that, we need an acknowledgment from the extension for every action
    logger.info(`Synchronizing the images through the extension with id '${id}'`);
    const manifest: ExtendedManifest | undefined = this.extensionRegistry.get(id);
    if (manifest === undefined)
    {
      this.throwBadParameterId(id);
    }
    if (this.extensionRegistry.isPaused(id) === true)
    {
      parametersChecker.throwBadParameter("id", id, "the extension is paused");
    }
    for (const instructions of manifest.instructions)
    {
      if (instructions.capabilities !== undefined)
      {
        for (const capability of instructions.capabilities)
        {
          await this.synchronizeCapability(capability, manifest.id, instructions.events.indexOf(ManifestEvent.ProcessStarted) !== -1);
        }
      }
    }
  }

  async assess(id: string): Promise<void>
  {
    logger.info(`Requesting assessment for the extension with id '${id}'`);
    const manifest: ExtendedManifest | undefined = this.extensionRegistry.get(id);
    if (manifest === undefined)
    {
      this.throwBadParameterId(id);
    }
    if (this.extensionRegistry.isPaused(id) === true)
    {
      parametersChecker.throwBadParameter("id", id, "the extension is paused");
    }
    if (this.perExtensionIdConnections.get(id) !== true)
    {
      parametersChecker.throwBadParameter("id", id, "the extension is not connected");
    }
    const settings = await this.getSettings(id);
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Assess, undefined, { id, value: settings.value }, id);
  }

  async synchronizeImage(manifest: Manifest, imageId: string, capabilityIds: ManifestCapabilityId[]): Promise<void>
  {
    logger.info(`Synchronizing the image with id '${imageId}' through the extension with id '${manifest.id}'`);
    for (const instructions of manifest.instructions)
    {
      if (instructions.capabilities !== undefined)
      {
        for (const capability of instructions.capabilities)
        {
          // We skip the capabilities which are not part of the requested selection, if any
          if (capabilityIds.indexOf(capability.id) === -1)
          {
            continue;
          }
          const action = fromCapacityToImageEventAction(capability);
          if (action !== undefined && action !== null)
          {
            const additionalParameters = await this.computeCapabilityAdditionalParameters(manifest.id, capability, false);
            await this.synchronizeCapabilityForImage(manifest.id, imageId, additionalParameters, action, instructions.events.indexOf(ManifestEvent.ProcessStarted) !== -1, true);
          }
        }
      }
    }
  }

  async runCapability<T>(capability: ManifestCapability, value: object, extensionId?: string): Promise<CapabilityResult<T>>
  {
    logger.info(`Running the capability with id '${capability.id}'${extensionId === undefined ? "" : ` on extension with id '${extensionId}'`}`);
    let eventEntity: EventEntity;
    let action: EventAction;
    let state: string | undefined;
    // noinspection FallThroughInSwitchStatementJS
    switch (capability.id)
    {
      default:
        parametersChecker.throwInternalError(`The capability with id '${capability.id}' is not supported`);
      case ManifestCapabilityId.TextEmbeddings:
        eventEntity = EventEntity.Text;
        action = TextEventAction.ComputeEmbeddings;
        state = undefined;
        break;
    }
    const extensions: ExtendedManifest[] = await this.extensionRegistry.getExtensionsWithCapability(capability, false);
    if (extensions.length === 0)
    {
      parametersChecker.throwInternalError(`Cannot operate because no extension with the capability id '${capability.id}' is installed and enabled`);
    }
    let actualExtension: ExtendedManifest;
    if (extensionId !== undefined)
    {
      const target = extensions.find(extension => extension.id === extensionId);
      if (target === undefined)
      {
        parametersChecker.throwBadParameter("extensionId", extensionId, `the extension is not enabled or does not support the '${capability.id}' capability`);
      }
      actualExtension = target;
    }
    else
    {
      actualExtension = extensions[0];
    }
    const actualExtensionId = actualExtension.id;
    if (this.perExtensionIdConnections.get(actualExtensionId) !== true)
    {
      await new Promise<void>((resolve, reject) =>
      {
        let invoked = false;
        const timeout = Timers.setTimeout(() =>
        {
          if (invoked === false)
          {
            invoked = true;
            reject(new Error(`The extension with id '${actualExtensionId}' is not connected`));
          }
        }, 10_000);
        this.runWhenConnected(actualExtensionId, async () =>
        {
          if (invoked === false)
          {
            invoked = true;
            clearTimeout(timeout);
            resolve();
          }
        });
      });
    }
    return await new Promise<CapabilityResult<T>>((resolve) =>
    {
      this.notifierService.emit<T>(eventEntity, action, state, value, actualExtensionId, (value: T) =>
      {
        resolve({ extensionId: actualExtensionId, value });
      });
    });
  }

  async runCommand(entity: CommandEntity.Process | CommandEntity.Images, id: string, commandId: string, commandParameters: Record<string, any> | undefined, searchParameters: SearchParameters | undefined): Promise<void>
  {
    logger.info(`Running on the extension with id '${id}' the command with id '${commandId}' attached to the entity '${entity}'`);
    this.checkExtensionExists(id);
    if (this.extensionRegistry.getState(id) === ExtensionState.Paused)
    {
      parametersChecker.throwBadParameterError(`Cannot run the command with id '${commandId}' on the extension with id '${id}' because the latter is paused`);
    }
    const extension = this.extensionRegistry.get(id)!;
    const command = this.extensionRegistry.getCommand(extension, commandId);
    if (command === undefined)
    {
      parametersChecker.throwBadParameter("commandId", commandId, `the extension with id '${id}' has no command with id '${commandId}'`);
    }
    if (!(entity === CommandEntity.Images && (command.on.entity === CommandEntity.Images || command.on.entity === CommandEntity.Image)) && command.on.entity !== entity)
    {
      parametersChecker.throwBadParameter("commandId", commandId, `the command is not attached to the entity '${entity}'`);
    }
    if (command.parameters !== undefined)
    {
      const withStrippedUiPropertiesSchema = deepCopy(command.parameters);
      const uiProperties = stripAndExtractParametersUiProperties(withStrippedUiPropertiesSchema);
      addJsonSchemaAdditionalProperties(withStrippedUiPropertiesSchema);
      const interpretedParameters = commandParameters || {};
      try
      {
        validateSchema(computeAjv(), withStrippedUiPropertiesSchema, interpretedParameters);
        checkUiProperties(uiProperties);
      }
      catch (error)
      {
        parametersChecker.throwBadParameter("parameters", stringify(interpretedParameters, false), `it does not comply with the command with id '${commandId}' expected parameters. Reason: '${(error as Error).message}'`);
      }
    }
    let imageIds: string[] | undefined = undefined;
    if (searchParameters !== undefined)
    {
      imageIds = await this.moduleRef.get(ImageService).requestForImageIds(searchParameters, "Retrieving the image ids of the search parameters");
    }
    if (entity === CommandEntity.Images)
    {
      if (imageIds === undefined)
      {
        parametersChecker.throwInternalError(`The 'selector' parameter should be defined when the entity is '${CommandEntity.Images}'`);
      }
      if (new Set(imageIds).size !== imageIds.length)
      {
        parametersChecker.throwBadParameter("imageIds", imageIds, "an image identifier is repeated");
      }
      if (command.on.entity === CommandEntity.Image && imageIds.length > 1)
      {
        parametersChecker.throwBadParameter("imageIds", imageIds, `the command with id '${commandId}' can only be run on a single image`);
      }
      const entities = await this.regularDatabaseService.images.findMany({
        where: { id: { in: imageIds } },
        select: { id: true, tags: command.on.withTags !== undefined }
      });
      if (command.on.withTags !== undefined)
      {
        // We check that the images have the required tags
        for (const entity of entities)
        {
          if (entity.tags.find((tag) =>
          {
            return command.on.withTags!.indexOf(tag.value) !== -1;
          }) === undefined)
          {
            parametersChecker.throwBadParameter("imageIds", imageIds, "one or more image do not have the required tags");
          }
        }
      }
      const foundImageIds = entities.map((image) =>
      {
        return image.id;
      });
      const notFoundImageIds = imageIds.filter((imageId) =>
      {
        return foundImageIds.indexOf(imageId) === -1;
      });
      if (notFoundImageIds.length > 0)
      {
        parametersChecker.throwBadParameter("imageIds", imageIds, "one or more image do not exist");
      }
    }
    let eventEntity: EventEntity;
    let eventAction: EventAction;
    // noinspection FallThroughInSwitchStatementJS
    switch (entity)
    {
      default:
        parametersChecker.throwInternalError(`The entity '${entity}' is not supported to run commands`);
      case CommandEntity.Process:
        eventEntity = EventEntity.Process;
        eventAction = ProcessEventAction.RunCommand;
        break;
      case CommandEntity.Images:
        eventEntity = EventEntity.Image;
        eventAction = ImageEventAction.RunCommand;
        break;
    }
    this.notifierService.emit(eventEntity, eventAction, undefined, {
      commandId,
      parameters: commandParameters,
      imageIds
    }, extension.id);
  }

  async installChromeExtension(id: string, chromeExtensionName: string, archive: Buffer)
  {
    logger.debug(`Installing the Chrome extension with name '${chromeExtensionName}' for the extension with id '` + id + "'");
    if (archive.length > Extension.CHROME_EXTENSION_MAXIMUM_BINARY_WEIGHT_IN_BYTES)
    {
      parametersChecker.throwBadParameterError(`The provided Chrome extension archive exceeds the maximum allowed binary weight of ${Extension.CHROME_EXTENSION_MAXIMUM_BINARY_WEIGHT_IN_BYTES} bytes`);
    }
    this.checkExtensionExists(id);
    const type = computeCompressedType(archive);
    if (type === null)
    {
      parametersChecker.throwBadParameterError("The provided file is not a supported compressed archive");
    }
    let buffer: Buffer;
    if (type === "zip")
    {
      // We need to convert the .zip archive into a tar.gz archive
      const temporaryDirectoryPath = getTemporaryDirectoryPath();
      const logFragment = "Chrome extension archive";
      try
      {
        await inflateZip(archive, temporaryDirectoryPath, logFragment);
      }
      catch (error)
      {
        parametersChecker.throwBadParameterError(`The extraction of the archive failed. Reason: '${(error as Error).message}'`);
      }
      const filePath = path.join(temporaryDirectoryPath, "extension.tar.gz");
      await generateTarGz(temporaryDirectoryPath, filePath, logFragment);
      buffer = fs.readFileSync(filePath);
    }
    else
    {
      buffer = archive;
    }
    try
    {
      await this.hostService.send<void>({
        type: HostCommandType.InstallChromeExtension,
        name: chromeExtensionName,
        archive: buffer.toString("base64")
      });
      let chromeExtensionNames = this.perExtensionIdChromeExtensionNameMap.get(id);
      if (chromeExtensionNames === undefined)
      {
        chromeExtensionNames = [];
        this.perExtensionIdChromeExtensionNameMap.set(id, chromeExtensionNames);
      }
      chromeExtensionNames.push(chromeExtensionName);
    }
    catch (error)
    {
      parametersChecker.throwInternalError(`Could install the Chrome extension. Reason: '${(error as Error).message}'`);
    }
  }

  async generate(options: ExtensionGenerationOptions, withPublicSdk: boolean): Promise<StreamableFile>
  {
    logger.info(`Generating an extension with id '${options.id}', name '${options.name}' and for the '${options.environment}' runtime environment${options.sdkVersion === undefined ? "" : (` with the ${withPublicSdk ? "public" : "internal"} SDK v${options.sdkVersion}`)}`);
    const temporaryDirectoryPath = getTemporaryDirectoryPath();
    const extensionDirectoryPath = await new ExtensionGenerator().run(temporaryDirectoryPath, options, withPublicSdk);
    const zip = new AdmZip();
    zip.addLocalFolder(extensionDirectoryPath);
    const buffer: Uint8Array = zip.toBuffer();
    return new StreamableFile(buffer, {
      type: types.zip,
      disposition: computeAttachmentDisposition(`${options.id}-${options.version}.zip`)
    });
  }

  async build(archive: Buffer): Promise<StreamableFile>
  {
    let archiveReader: ExtensionArchiveReader;
    try
    {
      archiveReader = new ExtensionArchiveReader(archive, true);
    }
    catch (error)
    {
      parametersChecker.throwBadParameterError((error as Error).message);
    }
    const manifest = await archiveReader.extractManifest();
    logger.info(`Building an extension with id '${manifest.id}' and name '${manifest.name}'`);
    let buffer: Buffer;
    if (manifest.runtimes.map(runtime => runtime.environment).indexOf(ManifestRuntimeEnvironment.Node) !== -1)
    {
      const buildDirectoryPath = getTemporaryDirectoryPath();
      await archiveReader.extractFunction!(buildDirectoryPath);
      const packageJsonFilePath = this.checkNodePackageJson(buildDirectoryPath, true);
      if (packageJsonFilePath === undefined)
      {
        logger.warn(`The archive contains a '${ManifestRuntimeEnvironment.Node}' runtime but does not contain a '${packageJsonFileName}' file`);
        buffer = archive;
      }
      else
      {
        const sdkInfo = await ExtensionRegistry.getSdkInfo(ManifestRuntimeEnvironment.Node);
        await installPackages(packageJsonFilePath, false, sdkInfo.version, sdkInfo.filePath);
        {
          const childProcess = await runNpm([ "run", "build" ], buildDirectoryPath);
          await waitFor(childProcess);
        }
        {
          const packageJson: Record<string, any> = JSON.parse(fs.readFileSync(packageJsonFilePath, { encoding: "utf8" }));
          const dependencies = packageJson["dependencies"];
          if (dependencies[internalNodeSdkIdentifier] !== undefined)
          {
            // For the internal SDK, we revert the internal SDK dependency because the previous installation has set it to something like "file:../../../../../../../disk/root/…"
            dependencies[internalNodeSdkIdentifier] = sdkInfo.version;
            fs.writeFileSync(packageJsonFilePath, JSON.stringify(packageJson, undefined, 2));
          }
        }
        {
          const childProcess = await runNpm([ "pack", "--quiet" ], buildDirectoryPath);
          await waitFor(childProcess);
        }
        const tarballFilePaths = new fdir().withFullPaths().withMaxDepth(0).crawl(buildDirectoryPath).sync().filter(filePath => filePath.endsWith(".tgz"));
        if (tarballFilePaths.length !== 1)
        {
          parametersChecker.throwInternalError(`Could not find the built tarball`);
        }
        const tarballFilePath = tarballFilePaths[0];
        return new StreamableFile(fs.createReadStream(tarballFilePath), {
          type: applicationXGzipMimeType,
          disposition: computeAttachmentDisposition(path.basename(tarballFilePath))
        });
      }
    }
    else
    {
      buffer = archive;
    }
    return new StreamableFile(buffer, {
      type: types.zip,
      disposition: computeAttachmentDisposition(`${manifest.id}-${manifest.version}.zip`)
    });
  }

  private async registerUnpackedExtensions(): Promise<void>
  {
    const unpackedExtensionsDirectoryPath = paths.unpackedExtensionsDirectoryPath;
    if (unpackedExtensionsDirectoryPath === undefined)
    {
      return;
    }
    if (fs.existsSync(unpackedExtensionsDirectoryPath) === false)
    {
      logger.warn(`The directory '${unpackedExtensionsDirectoryPath}' which is supposed to contain the unpacked extensions does not exist`);
      return;
    }
    logger.info(`Handling the unpacked extensions available under directory '${unpackedExtensionsDirectoryPath}'`);
    const result = new fdir().withFullPaths().withMaxDepth(0).withDirs().withSymlinks().crawl(unpackedExtensionsDirectoryPath).sync();
    const directoryPaths = result.filter((nodePath) => nodePath !== unpackedExtensionsDirectoryPath).filter((nodePath) => fs.lstatSync(nodePath).isFile() === false).map((directoryPath) =>
    {
      // We remove the trailing path separator
      return path.resolve(directoryPath);
    });
    logger.debug(`Found ${directoryPaths.length} potential extension(s) in the unpacked directory '${unpackedExtensionsDirectoryPath}'`);
    for (const directoryPath of directoryPaths)
    {
      try
      {
        await this.registerUnpackedExtension(directoryPath, false, false);
      }
      catch (error)
      {
        logger.error(`The registration of the unpacked extension with in directory '${directoryPath}' failed`, error);
      }
    }

    // We monitor any added directory, which might be a new extension, or deleted directory, which might require an uninstallation
    logger.info(`Monitoring the unpacked extensions directory '${unpackedExtensionsDirectoryPath}'`);
    this.unpackedExtensionDirectoryWatcherTerminator = await watchPath(unpackedExtensionsDirectoryPath, {
      depth: 0,
      withDirectories: true,
      onlyDirectories: true
    }, async (event: WatcherEvent, relativePath: string) =>
    {
      if (event === WatcherEvent.Added || event === WatcherEvent.Deleted)
      {
        const nodePath = path.join(unpackedExtensionsDirectoryPath, relativePath);
        logger.info(`The directory '${nodePath}' in the unpacked extensions was ${event === WatcherEvent.Added ? "added" : "deleted"}`);
        if (event === WatcherEvent.Added)
        {
          if (this.ignoredPackedExtensionDirectoryPaths.has(nodePath) === true)
          {
            logger.debug(`The directory '${nodePath}' is ignored, hence the unpacked extension will not be registered`);
          }
          else
          {
            try
            {
              await this.registerUnpackedExtension(nodePath, false, true);
            }
            catch (error)
            {
              logger.error(`The registration of the unpacked extension with in directory '${nodePath}' failed`, error);
            }
          }
        }
        else
        {
          const entry = this.perUnpackedExtensionIdPathsMap.entries().find(([ _id, { source } ]) => source === nodePath);
          if (entry !== undefined)
          {
            const extensionId = entry[0];
            await this.uninstall(extensionId, false);
          }
        }
      }
    }, (error: Error) =>
    {
      console.error(`An unexpected error occurred when watching the directory '${unpackedExtensionsDirectoryPath}' for unpacked extensions`, error);
    });
  }

  private async unregisterUnpackedExtensions(): Promise<void>
  {
    for (const id of this.perUnpackedExtensionIdPathsMap.keys())
    {
      await this.unregisterUnpackedExtension(id);
    }
    this.ignoredPackedExtensionDirectoryPaths.clear();
    this.detectedUnpackedExtensionIds.clear();
    if (this.unpackedExtensionDirectoryWatcherTerminator !== undefined)
    {
      await this.unpackedExtensionDirectoryWatcherTerminator();
      this.unpackedExtensionDirectoryWatcherTerminator = undefined;
    }
  }

  private async registerUnpackedExtension(sourceDirectoryPath: string, installDependencies: boolean, shouldHandleProcesses: boolean): Promise<"paused" | "exists" | "noManifest" | "success">
  {
    logger.info(`Analyzing the unpacked extension under directory '${sourceDirectoryPath}'`);
    if (fs.existsSync(path.join(sourceDirectoryPath, ExtensionRegistry.manifestFileName)) === true)
    {
      const manifest = this.extensionRegistry.parseManifest(path.join(sourceDirectoryPath, ExtensionRegistry.manifestFileName));
      this.detectedUnpackedExtensionIds.add(manifest.id);
      logger.info(`Registering the unpacked extension with id '${manifest.id}' in directory '${sourceDirectoryPath}'`);
      const targetDirectoryPath = this.extensionRegistry.computeExtensionDirectoryPath(manifest.id);
      if (fs.existsSync(targetDirectoryPath) === false)
      {
        fs.symlinkSync(sourceDirectoryPath, targetDirectoryPath, symlinkType);
        logger.debug(`Created a symbolic link from the unpacked extension directory '${sourceDirectoryPath}' to the installed extensions directory '${targetDirectoryPath}'`);
      }
      if (fs.lstatSync(targetDirectoryPath).isSymbolicLink() === true && fs.realpathSync(targetDirectoryPath) === fs.realpathSync(sourceDirectoryPath))
      {
        // We do nothing for the extensions in "paused" state
        if (this.extensionRegistry.getExtensionWriteState(sourceDirectoryPath) === ExtensionState.Paused)
        {
          return "paused";
        }
        try
        {
          await this.register(new UnpackedInstructions(manifest), installDependencies, StateChangeOptions.withSynchronisation(ExtensionState.Enabled, false), shouldHandleProcesses, false);
          this.perUnpackedExtensionIdPathsMap.set(manifest.id, {
            source: sourceDirectoryPath,
            target: targetDirectoryPath
          });
        }
        catch (error)
        {
          logger.error(`The registration of the unpacked extension with id '${manifest.id}' failed`, error);
          this.perUnpackedExtensionIdPathsMap.delete(manifest.id);
          if (fs.existsSync(targetDirectoryPath) === true && fs.lstatSync(targetDirectoryPath).isSymbolicLink() === true)
          {
            fs.unlinkSync(targetDirectoryPath);
          }
          throw error;
        }
      }
      else
      {
        logger.warn(`The extension with id '${manifest.id}' is already installed: cannot override it with the unpacked extension`);
        return "exists";
      }

      const filePath = path.join(targetDirectoryPath, ExtensionRegistry.manifestFileName);
      const watcherTerminator = await watchPath(filePath, undefined, async (event: WatcherEvent, _relativePath: string) =>
      {
        if (event === WatcherEvent.Changed)
        {
          // TODO: do not stop or start the process if the extension is already being restarted because of a previous change and do not anything if the ExtensionRunner is not ready
          logger.info(`The manifest file '${filePath}' of the unpacked extension with id '${manifest.id}' has changed: hot reloading it`);
          try
          {
            await this.compile(manifest.id, false);
            await this.startOrStopProcesses(manifest, true);
            await this.startOrStopProcesses(manifest, false, false);
          }
          catch (error)
          {
            logger.error(`An error occurred during the hot reload of the extension with id '${manifest.id}'`, error);
          }
        }
      }, (error: Error) =>
      {
        console.error(`An unexpected error occurred when watching the manifest file '${filePath}' of the unpacked extension with id '${manifest.id}'`, error);
      });
      this.perExtensionIdWatcherTerminatorMap.set(manifest.id, watcherTerminator);
      return "success";
    }
    return "noManifest";
  }

  private async unregisterUnpackedExtension(id: string): Promise<void>
  {
    const paths = this.perUnpackedExtensionIdPathsMap.get(id);
    if (paths === undefined)
    {
      throw new Error(`Cannot unregister an unregistered unpacked extension with id '${id}'`);
    }

    const { target: targetDirectoryPath, source: sourceDirectoryPath } = paths;
    logger.info(`Unregistering the unpacked extension in directory '${targetDirectoryPath}'`);
    const terminator = this.perExtensionIdWatcherTerminatorMap.get(id);
    if (terminator !== undefined)
    {
      await terminator();
      this.perExtensionIdWatcherTerminatorMap.delete(id);
    }
    if (fs.lstatSync(targetDirectoryPath).isSymbolicLink() === true)
    {
      // We add an extra protection, which consists in only removing symbolic links
      fs.unlinkSync(targetDirectoryPath);
    }
    this.ignoredPackedExtensionDirectoryPaths.delete(sourceDirectoryPath);
    this.perUnpackedExtensionIdPathsMap.delete(id);
  }

  private async installOrUpdateBuiltInExtensions(): Promise<void>
  {
    logger.info(`Installing or updating the built-in extensions'`);
    const manifestPathArchives = await this.extensionRegistry.listPrebuiltExtensionArchivePaths(true);
    if (manifestPathArchives.length === 0)
    {
      return;
    }
    const extensions = await this.extensionRegistry.list(true);
    for (const manifestPathArchive of manifestPathArchives)
    {
      const manifest = manifestPathArchive.manifest;
      // We only install the extension if it is not already installed or if its version is greater than the installed one
      const alreadyInstalledExtension = extensions.find((extension) =>
      {
        return extension.id === manifest.id;
      });
      const shouldExtensionBeUpdated = alreadyInstalledExtension !== undefined && semver.gt(manifest.version, alreadyInstalledExtension.version) === true;
      if (alreadyInstalledExtension === undefined || shouldExtensionBeUpdated === true)
      {
        logger.debug(`${shouldExtensionBeUpdated === true ? "Updating" : "Installing"} the built-in extension with id '${manifest.id}' with version '${manifest.version}'`);
        try
        {
          // TODO: check whether it can be mutualise with the one created above
          const duplicatedReader = new ExtensionArchiveReader(manifestPathArchive.archive);
          await this.register(shouldExtensionBeUpdated === true ? new UpdateInstructions(duplicatedReader, manifest.id) : new InstallInstructions(duplicatedReader), true, StateChangeOptions.withState(ExtensionState.Enabled), false, true);
        }
        catch (error)
        {
          // We do not want to stop the process just because one extension failed to install or to be updated
          logger.error(`Could not ${shouldExtensionBeUpdated === true ? "update" : "install"} the built-in extension with id '${manifest.id}'`, error);
          if (shouldExtensionBeUpdated === false)
          {
            this.deleteExtensionFolder(manifest.id);
          }
        }
      }
    }
  }

  private checkExtensionExists(id: string): void
  {
    if (this.extensionRegistry.exists(id) === false)
    {
      this.throwBadParameterId(id);
    }
  }

  private throwBadParameterId(id: string): never
  {
    parametersChecker.throwBadParameter("id", id, "there is no extension with that identifier");
  }

  private async register(instructions: InstallInstructions | UpdateInstructions | UnpackedInstructions, installDependencies: boolean, options: StateChangeOptions, shouldHandleProcesses: boolean, isProduction: boolean): Promise<Manifest>
  {
    // TODO: forbid this while a repository is synchronizing
    const idWhenUpdating: string | undefined = instructions instanceof UpdateInstructions ? instructions.id : undefined;
    const readerOrManifest: ExtensionArchiveReader | Manifest = instructions instanceof InstallInstructions ? instructions.reader : instructions.manifest;
    const isUnpacked = instructions instanceof UnpackedInstructions;
    logger.info(isUnpacked === true ? `Registering the unpacked extension with id '${instructions.manifest.id}'` : ((idWhenUpdating === undefined ? "Installing an extension" : `Updating the extension with id '${idWhenUpdating}'`)) + (installDependencies === false ? "" : ", while installing its dependencies"));
    let manifest: Manifest;
    const useReader = readerOrManifest instanceof ExtensionArchiveReader;
    if (useReader == true)
    {
      const manifestObject = await readerOrManifest.extractManifest();
      manifest = await parametersChecker.checkObject<Manifest>(Manifest, manifestObject, `The manifest '${ExtensionRegistry.manifestFileName}' file does not respect the expected schema`);
      logger.info(`Found the extension declaration with id '${manifest.id}' in the archive`);
      if (idWhenUpdating !== undefined && idWhenUpdating !== manifest.id)
      {
        parametersChecker.throwBadParameter("id", idWhenUpdating, `the identifier '${manifest.id}' of the manifest '${ExtensionRegistry.manifestFileName}' does not match`);
      }

      const exists = this.extensionRegistry.exists(manifest.id);
      if (idWhenUpdating === undefined && exists === true)
      {
        parametersChecker.throwBadParameterError(`An extension with the same id '${manifest.id}' is already installed`);
      }
      else if (idWhenUpdating !== undefined && exists === false)
      {
        parametersChecker.throwBadParameterError(`There is no extension with id '${manifest.id}'`);
      }
    }
    else
    {
      manifest = await parametersChecker.checkObject<Manifest>(Manifest, readerOrManifest, `The manifest '${ExtensionRegistry.manifestFileName}' file does not respect the expected schema`);
    }

    await this.checkManifest(manifest, undefined);

    logger.debug(`Proceeding to the installation of the extension with id '${manifest.id}', name '${manifest.name}' and version '${manifest.version}'`);
    const extendedManifest = ExtensionRegistry.from(manifest, this.extensionRegistry.computeExtensionDirectoryPath(manifest.id));
    const directoryPath = extendedManifest.directoryPath;
    if (idWhenUpdating !== undefined)
    {
      if (shouldHandleProcesses === true)
      {
        await this.startOrStopProcesses(extendedManifest, true);
      }
      AuthenticationGuard.unregisterExtensionApiKeys(manifest.id);
    }
    if (isUnpacked === false && (idWhenUpdating === undefined || this.perUnpackedExtensionIdPathsMap.has(manifest.id) === true))
    {
      const terminator = this.perExtensionIdWatcherTerminatorMap.get(manifest.id);
      if (terminator !== undefined)
      {
        await terminator();
        this.perExtensionIdWatcherTerminatorMap.delete(manifest.id);
      }
      this.perUnpackedExtensionIdPathsMap.delete(manifest.id);
      // We delete any previous extension folder and create a new empty one
      if (fs.existsSync(directoryPath) === true)
      {
        this.deleteExtensionFolder(manifest.id);
      }
      fs.mkdirSync(directoryPath, { recursive: true });
    }

    if (useReader === true)
    {
      // We now extract the archive
      let extractionDirectoryPath = directoryPath;
      const actualDirectoryPrefix = readerOrManifest.directoryPrefix!;
      logger.debug(`Extracting the extension with id '${manifest.id}' archive into the directory '${directoryPath}'${actualDirectoryPrefix === "" ? "" : (` which is located in the archive in the path with prefix '${actualDirectoryPrefix}'`)}`);
      if (actualDirectoryPrefix !== "")
      {
        // The extension is located in a sub-path of the archive
        extractionDirectoryPath = getTemporaryDirectoryPath();
      }
      await readerOrManifest.extractFunction!(extractionDirectoryPath);
      if (actualDirectoryPrefix !== "")
      {
        // We only want to overwrite the sub-path files and leave the already existing files
        const subDirectoryPath = path.join(extractionDirectoryPath, actualDirectoryPrefix);
        logger.debug(`Moving the extension with id '${manifest.id}' archive file from directory '${subDirectoryPath}'`);
        const filePaths = new fdir().withDirs().withFullPaths().withSymlinks().withMaxDepth(1).crawl(subDirectoryPath).sync();
        for (const filePath of filePaths)
        {
          if (filePath !== `${subDirectoryPath}/` && path.join(filePath, "..") === subDirectoryPath)
          {
            await move(filePath, path.join(directoryPath, path.basename(filePath)), { overwrite: true });
          }
        }
      }
    }

    try
    {
      // We now check that the UI elements are valid, which we cannot perform as long as the archive is not inflated
      await this.checkManifest(manifest, extendedManifest);
    }
    catch (error)
    {
      // In case the runtime installation was not successful, we roll back the installation
      if (idWhenUpdating === undefined)
      {
        this.deleteExtensionFolder(manifest.id);
      }
      throw error;
    }

    if (useReader === true)
    {
      // We remove the undesired macOS artifacts
      const macOsUndesirableDirectoryPath = path.join(directoryPath, "__MACOSX");
      if (fs.existsSync(macOsUndesirableDirectoryPath) === true)
      {
        fs.rmSync(macOsUndesirableDirectoryPath, { recursive: true });
      }
    }

    try
    {
      await this.prepareRuntimes(extendedManifest.id, extendedManifest.directoryPath, extendedManifest.runtimes, installDependencies, isProduction);
    }
    catch (error)
    {
      // In case the runtime installation was not successful, we roll back the installation
      if (idWhenUpdating === undefined)
      {
        this.deleteExtensionFolder(manifest.id);
      }
      throw error;
    }

    const isCurrentlyPaused = this.extensionRegistry.isPaused(manifest.id);
    if (isCurrentlyPaused === false)
    {
      const extensionSettings = await this.getPersistedSettings(manifest.id);
      if (extensionSettings !== null)
      {
        const notDefinedVersion = "";
        let versions: ExtensionSettingsVersions = { current: notDefinedVersion, upgraded: false };
        if (extensionSettings.versions !== null)
        {
          try
          {
            versions = JSON.parse(extensionSettings.versions);
          }
          catch (error)
          {
          }
        }
        const currentVersion = versions.current;
        if (currentVersion !== manifest.version)
        {
          await this.updatedPersistedSettings(manifest.id, {
            previous: currentVersion !== notDefinedVersion ? currentVersion : undefined,
            current: manifest.version,
            upgraded: false
          });
        }
      }
      else
      {
        await this.regularDatabaseService.extensionSettings.create({
          data: {
            extensionId: manifest.id,
            versions: stringify({ current: manifest.version, upgraded: false })
          }
        });
      }
    }

    if (installDependencies === true)
    {
      this.notifierService.emit(EventEntity.Extension, idWhenUpdating !== undefined ? ExtensionEventAction.Updated : ExtensionEventAction.Installed, undefined, {
        id: manifest.id
      });
    }

    if (options.state === ExtensionState.Paused)
    {
      if (isCurrentlyPaused === false)
      {
        this.extensionRegistry.changeState(manifest.id, ExtensionState.Paused);
      }
    }
    else
    {
      if (shouldHandleProcesses === true && (options.state === ExtensionState.Enabled || isCurrentlyPaused === false))
      {
        if (isCurrentlyPaused === true)
        {
          this.extensionRegistry.changeState(manifest.id, ExtensionState.Enabled);
        }
        // We automatically synchronize the images via this extension, once it is installed
        await this.startOrStopProcesses(manifest, false, idWhenUpdating === undefined && options.withSynchronisation === true);
      }
    }
    return manifest;
  }

  private async checkManifest(manifest: Manifest, extendedManifest: ExtendedManifest | undefined): Promise<void>
  {
    logger.debug(`Checking that the extension with id '${manifest.id}' is valid${extendedManifest === undefined ? "" : " as far as its UI is concerned"}`);
    if (extendedManifest === undefined)
    {
      {
        // We check that the manifest is consistent regarding its events and capabilities
        for (const instructions of manifest.instructions)
        {
          if (instructions.throttlingPolicies !== undefined)
          {
            for (const throttlingPolicy of instructions.throttlingPolicies)
            {
              // If a throttling policy is defined for an event, the event must be declared
              for (const event of throttlingPolicy.events)
              {
                if (instructions.events.indexOf(event) === -1)
                {
                  parametersChecker.throwBadParameterError(`A throttling policy of the extension with id '${manifest.id}' refers to the '${event}' event which is not declared through the 'events' property`);
                }
              }
              if (throttlingPolicy.maximumCount === undefined && throttlingPolicy.durationInMilliseconds === undefined)
              {
                parametersChecker.throwBadParameterError(`A throttling policy of the extension with id '${manifest.id}' does not define the 'maximumCount' or the 'durationInMilliseconds' property`);
              }
            }
          }
          if (instructions.capabilities !== undefined)
          {
            for (const capability of instructions.capabilities)
            {
              if (instructions.events.indexOf(ManifestEvent.ProcessStarted) === -1)
              {
                parametersChecker.throwBadParameterError(`The capability of the extension with id '${manifest.id}', with id '${capability.id}' requires the '${ManifestEvent.ProcessStarted}' event`);
              }
              let requiredEvents: ManifestEvent[];
              // noinspection FallThroughInSwitchStatementJS
              switch (capability.id)
              {
                default:
                  parametersChecker.throwInternalError(`The capability with id '${(capability as ManifestCapability).id}' is not handled`);
                case ManifestCapabilityId.ImageFeatures:
                  requiredEvents = capability.isCaptions() === true ? [ ManifestEvent.ImageComputeFeatures ] : [ ManifestEvent.ImageCreated, ManifestEvent.ImageUpdated, ManifestEvent.ImageComputeFeatures ];
                  break;
                case ManifestCapabilityId.ImageEmbeddings:
                  requiredEvents = [ ManifestEvent.ImageComputeEmbeddings ];
                  break;
                case ManifestCapabilityId.ImageTags:
                  requiredEvents = capability.isEligibleTags() === true ? [ ManifestEvent.ImageComputeTags ] : [ ManifestEvent.ImageCreated, ManifestEvent.ImageUpdated, ManifestEvent.ImageComputeTags ];
                  break;
                case ManifestCapabilityId.TextEmbeddings:
                  requiredEvents = [ ManifestEvent.TextComputeEmbeddings ];
                  break;
              }
              requiredEvents = requiredEvents.filter((event) =>
              {
                return instructions.events.indexOf(event) === -1;
              });
              if (requiredEvents.length > 0)
              {
                parametersChecker.throwBadParameterError(`The capability of the extension with id '${manifest.id}', with id '${capability.id}' is missing the ${parametersChecker.stringify(requiredEvents)} events`);
              }
            }
          }
          if (instructions.commands !== undefined)
          {
            for (const command of instructions.commands)
            {
              const expectedCommands = [ ManifestEvent.ProcessStarted, command.on.entity === CommandEntity.Process ? ManifestEvent.ProcessRunCommand : ManifestEvent.ImageRunCommand ];
              const requiredEvents: ManifestEvent[] = expectedCommands.filter((event) =>
              {
                return instructions.events.indexOf(event) === -1;
              });
              if (requiredEvents.length > 0)
              {
                parametersChecker.throwBadParameterError(`The command of the extension with id '${manifest.id}', with '${command.id}' on entity '${command.on.entity}' is missing the ['${requiredEvents.join("', '")}'] events`);
              }
            }
          }
        }
      }
      if (manifest.settings === undefined)
      {
        parametersChecker.throwBadParameterError(`The settings of the extension with id '${manifest.id}' are undefined`);
      }
      else
      {
        const ajv = computeAjv();
        const checkParameters = (parameters: Record<string, any>, contextDescription: string): void =>
        {
          const withStrippedUiPropertiesParameters = deepCopy(parameters);
          const uiProperties = stripAndExtractParametersUiProperties(withStrippedUiPropertiesParameters);
          try
          {
            validateJsonSchema(ajv, withStrippedUiPropertiesParameters);
            checkUiProperties(uiProperties);
          }
          catch (error)
          {
            parametersChecker.throwBadParameterError(`${contextDescription}. Reason: '${(error as Error).message}'`);
          }
        };

        // We check that the manifest settings are valid
        checkParameters(manifest.settings, `The settings of the extension with id '${manifest.id}' do not respect the JSON schema`);

        // We check that the manifest command parameters are valid
        for (const instructions of manifest.instructions)
        {
          if (instructions.commands !== undefined)
          {
            for (const command of instructions.commands)
            {
              if (command.parameters !== undefined)
              {
                checkParameters(command.parameters, `The command of the extension with id '${manifest.id}', with id '${command.id}' contains parameters which present a definition that does not respect the JSON schema`);
              }
            }
          }
        }
      }
    }
    else
    {
      if (extendedManifest.ui !== undefined)
      {
        const ids = extendedManifest.ui.elements.map(element => element.id);
        if (new Set<string>(ids).size !== ids.length)
        {
          parametersChecker.throwBadParameterError(`The UI element of the extension with id '${manifest.id}' contain duplicated identifiers`);
        }
        for (const element of extendedManifest.ui.elements)
        {
          if (element.integration.anchor === UserInterfaceAnchor.ImageDetail)
          {
            parametersChecker.throwBadParameterError(`The UI element of the extension with id '${manifest.id}', with id '${element.id}' exposes the unsupported '${element.integration.anchor}' anchor`);
          }
          this.checkUri(extendedManifest, `'url' property of the UI element with id '${element.id}'`, element.url, false);
        }
      }
      for (const instructions of manifest.instructions)
      {
        if (instructions.commands !== undefined)
        {
          for (const command of instructions.commands)
          {
            if (command.ui !== undefined)
            {
              const filePath = this.checkUri(extendedManifest, `'ui.uri' property of the command with id '${command.id}'`, command.ui.iconUri, true);
              if (filePath !== undefined)
              {
                const result = await fileTypeFromFile(filePath);
                let isOk = false;
                if (result === undefined)
                {
                  try
                  {
                    SyntaxValidator.validate(fs.readFileSync(filePath, "utf8"), { xmlDeclaraion: { optional: true } });
                    isOk = true;
                  }
                  catch (_error)
                  {
                  }
                }
                else
                {
                  isOk = [ types.svg, types.svg, types.jpeg, types.webp, types.gif ].indexOf(result.mime) !== -1;
                }
                if (isOk === false)
                {
                  parametersChecker.throwBadParameterError(`The MIME type of the 'ui.uri' property of the command with id '${command.id}' is not one of the formats PNG, JPEG, WEBP, GIF`);
                }
              }
            }
          }
        }
      }
    }
  }

  private checkUri(extendedManifest: ExtendedManifest, elementName: string, uri: string, shouldStartWithSlash: boolean): string | undefined
  {
    const startsWithSlash = uri.startsWith("/") === true;
    if (shouldStartWithSlash === true && startsWithSlash === false)
    {
      parametersChecker.throwBadParameterError(`The ${elementName} of the extension with id '${extendedManifest.id}' must start with a '/'`);
    }
    if (startsWithSlash === true)
    {
      const filePath = path.join(extendedManifest.directoryPath, uri.substring(1));
      if (fs.existsSync(filePath) === false)
      {
        parametersChecker.throwBadParameterError(`The '${uri}' value of the ${elementName} of the extension with id '${extendedManifest.id}' has no corresponding file`);
      }
      return filePath;
    }
  }

  private checkNodePackageJson(directoryPath: string, checkForRunScript: boolean): string | undefined
  {
    const packageJsonFilePath = path.join(directoryPath, packageJsonFileName);
    if (fs.existsSync(packageJsonFilePath) === false)
    {
      logger.warn(`The archive contains a '${ManifestRuntimeEnvironment.Node}' runtime but does not contain a '${packageJsonFileName}' file`);
      return undefined;
    }
    else
    {
      if (checkForRunScript === true)
      {
        let packageJson: Record<string, any>;
        try
        {
          packageJson = JSON.parse(fs.readFileSync(packageJsonFilePath, { encoding: "utf-8" }));
        }
        catch (error)
        {
          parametersChecker.throwBadParameterError(`The archive is invalid because it contains the '${packageJsonFileName}' file, which is not a valid JSON content`);
        }
        if (packageJson?.scripts?.build === undefined)
        {
          parametersChecker.throwBadParameterError(`The archive is invalid because it contains the '${packageJsonFileName}' file, which does not contain a npm 'build' script`);
        }
      }
      return packageJsonFilePath;
    }
  }

  private async startOrStopProcesses(manifest: Manifest, shouldStop: boolean, withSynchronisation?: boolean): Promise<void>
  {
    // TODO: forbid this while a repository is synchronizing?
    const id = manifest.id;
    logger.info(`${shouldStop === true ? "Stops" : "Starts"} the processes of extension with id '${id}'`);
    await this.uninstallChromeExtensions(id);
    await this.notifyTaskExecutor(manifest, shouldStop === false);
    if (shouldStop === true)
    {
      await this.extensionsManager?.stopProcesses([ id ]);
      AuthenticationGuard.unregisterExtensionApiKeys(id);
      this.extensionReportService.clear(id, true);
    }
    else
    {
      this.extensionReportService.clear(id, true);
      await this.extensionsManager?.startProcesses([ AuthenticationGuard.registerExtensionApiKey(id) ]);
      if (withSynchronisation === true)
      {
        // We synchronize the images via this extension, once it is resumed
        await this.synchronize(id);
      }
    }
    this.perExtensionIdStates.set(manifest.id, shouldStop === false);
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.State, shouldStop === true ? ActionState.Stopped : ActionState.Started, { id });
  }

  private async prepareRuntimes(id: string, directoryPath: string, runtimes: ManifestRuntime[], installDependencies: boolean, isProduction: boolean): Promise<void>
  {
    logger.debug(`Preparing the runtime environment for the extension with id '${id}' in directory '${directoryPath}'`);
    try
    {
      for (const runtime of [ ...new Map(runtimes.map(runtime => [ runtime.environment, runtime ])).values() ])
      {
        if (runtime.environment === ManifestRuntimeEnvironment.Node)
        {
          // This requires a Node.js runtime environment to create: we install the dependency packages
          const packageJsonFilePath = this.checkNodePackageJson(directoryPath, false);
          if (packageJsonFilePath === undefined)
          {
            logger.warn(`There is no '${packageJsonFileName}' file in the extension with id '${id}', which relies on the '${ManifestRuntimeEnvironment.Node} runtime: no runtime will be prepared'`);
          }
          else
          {
            // We only install npm if necessary
            await ensureNpm(paths.npmDirectoryPath, npmVersion);
            if (installDependencies === true)
            {
              const sdkInfo = await ExtensionRegistry.getSdkInfo(ManifestRuntimeEnvironment.Node);
              await installPackages(packageJsonFilePath, isProduction, sdkInfo.version, sdkInfo.filePath);
            }
          }
        }
        else if (runtime.environment === ManifestRuntimeEnvironment.Python)
        {
          // There is a Python virtual environment to create: we prepare the necessary Python virtual environments and install their requirements
          await ensureVirtualEnvironment(pythonVersion, directoryPath);
          if (installDependencies === true)
          {
            const requirementsFileName = "requirements.txt";
            const requirementsFilePath = path.join(directoryPath, requirementsFileName);
            if (fs.existsSync(requirementsFilePath) === true)
            {
              const sdkInfo = await ExtensionRegistry.getSdkInfo(ManifestRuntimeEnvironment.Python);
              await installViaVirtualEnvironmentRequirements(requirementsFilePath, sdkInfo.version, sdkInfo.filePath);
            }
            else
            {
              logger.warn(`There is no '${requirementsFileName}' file in the extension with id '${id}', which relies on Python`);
            }
          }
        }
        else
        {
          parametersChecker.throwBadParameterError(`The runtime environment '${runtime.environment}' is not supported`);
        }
      }
    }
    catch (error)
    {
      const message = `Could not install properly the runtime environment for the extension with id '${id}'`;
      logger.error(message, error);
      parametersChecker.throwInternalError(`${message}. Reason: '${(error as Error).message}'`);
    }
  }

  private async compileRuntime(runtime: ManifestRuntime, directoryPath: string): Promise<void>
  {
    if (runtime.environment === ManifestRuntimeEnvironment.Node)
    {
      const packageJsonFilePath = this.checkNodePackageJson(directoryPath, true);
      if (packageJsonFilePath === undefined)
      {
        logger.warn(`The extension declares a '${ManifestRuntimeEnvironment.Node}' runtime but does not contain a '${packageJsonFileName}' file: nothing to compile`);
      }
      else
      {
        const childProcess = await runNpm([ "run", "build" ], directoryPath);
        await waitFor(childProcess);
      }
    }
    else if (runtime.environment === ManifestRuntimeEnvironment.Python)
    {
      const childProcess = spawn(computeVirtualEnvironmentPythonFilePath(directoryPath), [ "-m", "compileall", "-q", "-f", "-x", "\\.venv", "." ], directoryPath, undefined, false, [ "ignore", "inherit", "inherit" ]);
      await waitFor(childProcess);
    }
  }

  private deleteExtensionFolder(id: string): void
  {
    const directoryPath = this.extensionRegistry.computeExtensionDirectoryPath(id);
    logger.debug(`Deleting extension folder '${directoryPath}' related to extension the with id '${id}'`);
    fs.rmSync(directoryPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 2_000 });
  }

  private async synchronizeCapability(capability: ManifestCapability, id: string, viaSocket: boolean): Promise<void>
  {
    const runnable = async () =>
    {
      const getImageIdsByStatus = async (): Promise<{ allImageIds: string[], enabledImageIds: string[] }> =>
      {
        const imageSummaries = await this.regularDatabaseService.images.findMany({
          select: { id: true, repository: { select: { mode: true } } }
        });
        const allImageIds = imageSummaries.map(imageSummary => imageSummary.id);
        const enabledImageIds = imageSummaries.filter(imageSummary => imageSummary.repository.mode !== RepositoryMode.Disabled).map(imageSummary => imageSummary.id);
        return { allImageIds, enabledImageIds };
      };
      const cleanUpDirtyImageTagOrFeatures = async (allImageIds: string[], eligibleImageIds: string [], callback: (unexpectedImageIds: string []) => Promise<void>): Promise<void> =>
      {
        const unexpectedImageIds: string[] = eligibleImageIds.filter((id) =>
        {
          return allImageIds.indexOf(id) === -1;
        });
        if (unexpectedImageIds.length > 0)
        {
          // This happens when an image was deleted while its repository was not watching
          await callback(unexpectedImageIds);
        }
      };
      let imageIds: string[];
      // noinspection FallThroughInSwitchStatementJS
      switch (capability.id)
      {
        default:
          parametersChecker.throwInternalError(`The capability with id '${capability.id}' is not supported`);
        case ManifestCapabilityId.TextEmbeddings:
          return;
        case ManifestCapabilityId.ImageFeatures:
        {
          const featuresImageIds = (await this.regularDatabaseService.imageFeature.findMany({
            select: { imageId: true },
            where: { extensionId: id }
          })).map((imageFeature) => imageFeature.imageId);
          const { allImageIds, enabledImageIds } = await getImageIdsByStatus();
          imageIds = enabledImageIds.filter((id) => featuresImageIds.indexOf(id) === -1);
          await cleanUpDirtyImageTagOrFeatures(allImageIds, featuresImageIds, async (unexpectedImageIds: string[]) =>
          {
            logger.warn(`Deleting ${unexpectedImageIds} unexpected image feature(s) related to the extension with id '${id}'`);
            await this.regularDatabaseService.imageFeature.deleteMany({
              where:
                {
                  extensionId: id,
                  imageId: { in: unexpectedImageIds }
                }
            });
          });
        }
          break;
        case ManifestCapabilityId.ImageTags:
        {
          const tagsImageIds = (await this.regularDatabaseService.imageTag.findMany({
            select: { imageId: true },
            where: { extensionId: id }
          })).map((imageTag) => imageTag.imageId);
          const { allImageIds, enabledImageIds } = await getImageIdsByStatus();
          imageIds = enabledImageIds.filter((id) => tagsImageIds.indexOf(id) === -1);
          await cleanUpDirtyImageTagOrFeatures(allImageIds, tagsImageIds, async (unexpectedImageIds: string[]) =>
          {
            logger.warn(`Deleting ${unexpectedImageIds} unexpected image tag(s) related to the extension with id '${id}'`);
            await this.regularDatabaseService.imageTag.deleteMany({
              where:
                {
                  extensionId: id,
                  imageId: { in: unexpectedImageIds }
                }
            });
          });
        }
          break;
        case ManifestCapabilityId.ImageEmbeddings:
        {
          const withEmbeddingsImageIds = await this.vectorDatabaseAccessor.getImageIds(id);
          const { allImageIds, enabledImageIds } = await getImageIdsByStatus();
          const unexpectedImageIds: string[] = withEmbeddingsImageIds.filter((imageId) => allImageIds.indexOf(imageId) === -1);
          if (unexpectedImageIds.length > 0)
          {
            // This happens when an image was deleted while its repository was not watching
            logger.warn(`Deleting ${unexpectedImageIds} unexpected image embedding(s) related to the extension with id '${id}'`);
            await this.vectorDatabaseAccessor.deleteImagesEmbeddings(unexpectedImageIds, id);
          }
          const additionalParameters = await this.computeCapabilityAdditionalParameters(id, capability, false);
          if (additionalParameters === undefined || !("embeddings" in additionalParameters) || additionalParameters.embeddings.length === 0)
          {
            return;
          }
          const coveredIdsByModel = new Map<string, Set<string>>();
          for (const entry of additionalParameters.embeddings)
          {
            const coveredIds = new Set(await this.vectorDatabaseAccessor.getImageIds(id, entry.aiModel.technicalId));
            coveredIdsByModel.set(entry.aiModel.technicalId, coveredIds);
          }
          const action: ImageEventAction = fromCapacityToImageEventAction(capability)!;
          let syncCount = 0;
          for (const imageId of enabledImageIds)
          {
            const missingEmbeddings = additionalParameters.embeddings.filter(entry => coveredIdsByModel.get(entry.aiModel.technicalId)!.has(imageId) === false);
            if (missingEmbeddings.length > 0)
            {
              syncCount++;
              await this.synchronizeCapabilityForImage(id, imageId, { embeddings: missingEmbeddings }, action, viaSocket, false);
            }
          }
          logger.info(`Synchronizing ${syncCount} image(s) through the extension with id '${id}' for the capability with id '${capability.id}'`);
          return;
        }
      }
      logger.info(`Synchronizing ${imageIds.length} image(s) through the extension with id '${id}' for the capability with id '${capability.id}'`);
      const action: ImageEventAction = fromCapacityToImageEventAction(capability)!;
      // We compute the additional parameters once, as the configured entries cannot differ per image
      const additionalParameters = await this.computeCapabilityAdditionalParameters(id, capability, false);
      for (const imageId of imageIds)
      {
        await this.synchronizeCapabilityForImage(id, imageId, additionalParameters, action, viaSocket, false);
      }
    };
    if (viaSocket === true && this.perExtensionIdConnections.get(id) !== true)
    {
      // We wait for the extension to be connected
      this.runWhenConnected(id, runnable);
    }
    else
    {
      await runnable();
    }
  }

  private async synchronizeCapabilityForImage(id: string, imageId: string, additionalParameters: CapabilityAdditionalParameters | undefined, action: ImageEventAction, viaSocket: boolean, wait: boolean = false): Promise<void>
  {
    if (additionalParameters !== undefined)
    {
      if ("captions" in additionalParameters && additionalParameters.captions.length === 0)
      {
        return;
      }
      if ("eligibleTags" in additionalParameters && additionalParameters.eligibleTags.length === 0)
      {
        return;
      }
      if ("embeddings" in additionalParameters && additionalParameters.embeddings.length === 0)
      {
        return;
      }
    }
    logger.debug(`Synchronizing the image with id '${imageId}' for the extension with id '${id}' via the '${action}' action`);
    if (viaSocket === true)
    {
      const value: { id: string } & Partial<CapabilityAdditionalParameters> = { id: imageId, ...additionalParameters };
      if (wait === false)
      {
        this.notifierService.emit(EventEntity.Image, action, undefined, value, id);
      }
      else
      {
        return new Promise<void>(resolve =>
        {
          this.notifierService.emit(EventEntity.Image, action, undefined, value, id, () =>
          {
            resolve();
          });
        });
      }
    }
    else
    {
      await this.extensionsManager?.onImageEvent({ imageId, action });
    }
  }

  private async triggerCapabilitiesOnImage(imageId: string): Promise<void>
  {
    const manifests = await this.extensionRegistry.list(false);
    for (const manifest of manifests)
    {
      for (const instructions of manifest.instructions)
      {
        if (instructions.capabilities === undefined)
        {
          continue;
        }
        for (const capability of instructions.capabilities)
        {
          if (capability.isCaptions() === true || capability.isEligibleTags() === true || capability.isImageEmbeddings() === true)
          {
            const additionalParameters = await this.computeCapabilityAdditionalParameters(manifest.id, capability, true);
            const action = fromCapacityToImageEventAction(capability)!;
            await this.synchronizeCapabilityForImage(manifest.id, imageId, additionalParameters, action, instructions.events.indexOf(ManifestEvent.ProcessStarted) !== -1, false);
          }
        }
      }
    }
  }

  private async notifyTaskExecutor(manifest: Manifest, isStarting: boolean)
  {
    for (let index = 0; index < manifest.instructions.length; index++)
    {
      if (isStarting === true)
      {
        this.extensionTaskExecutor.onExtension(manifest.id, index, manifest.instructions[index].throttlingPolicies);
      }
      else
      {
        await this.extensionTaskExecutor.offExtension(manifest.id);
      }
    }
  }

  private runWhenConnected(id: string, runnable: Runnable): void
  {
    let runnables = this.perExtensionIdRunnables.get(id);
    if (runnables === undefined)
    {
      runnables = [];
      this.perExtensionIdRunnables.set(id, runnables);
    }
    runnables.push(runnable);
  }

  private async uninstallChromeExtensions(id: string): Promise<void>
  {
    const chromeExtensionNames = this.perExtensionIdChromeExtensionNameMap.get(id);
    if (chromeExtensionNames !== undefined)
    {
      for (const chromeExtensionName of chromeExtensionNames)
      {
        await this.hostService.send<void>({
          type: HostCommandType.UninstallChromeExtension,
          name: chromeExtensionName
        });
      }
      this.perExtensionIdChromeExtensionNameMap.delete(id);
    }
  }

  async getPersistedSettingsInstructions<T extends CaptionInstruction | EligibleTagsInstruction | EmbeddingInstruction>(id: string, theClass: ClassConstructor<T>): Promise<T[]>
  {
    const isForCaptions = theClass === (CaptionInstruction as any);
    const isForEligibleTags = theClass === (EligibleTagsInstruction as any);
    const select = isForCaptions ? { captions: true } : (isForEligibleTags ? { eligibleTags: true } : { embeddings: true });
    const result = await this.regularDatabaseService.extensionSettings.findUnique({
      select: select,
      where: { extensionId: id }
    });
    if (result == null)
    {
      return [];
    }
    const values: Prisma.JsonArray = (isForCaptions ? result.captions : (isForEligibleTags ? result.eligibleTags : (result as any).embeddings)) as Prisma.JsonArray;
    return values === null ? [] : values.map(value => plainToInstanceViaJSON(theClass, value as unknown as T));
  }

  async setPersistedSettingsInstructions<T extends CaptionInstruction | EligibleTagsInstruction | EmbeddingInstruction>(id: string, instructions: T[], theClass: ClassConstructor<T>): Promise<void>
  {
    const isForCaptions = theClass === (CaptionInstruction as any);
    const isForEligibleTags = theClass === (EligibleTagsInstruction as any);
    const value = instanceToPlain<T>(instructions);
    const update = isForCaptions ? { captions: value } : (isForEligibleTags ? { eligibleTags: value } : { embeddings: value });
    await this.regularDatabaseService.extensionSettings.upsert({
      where: { extensionId: id },
      create: { extensionId: id, ...update },
      update
    });
  }

  private async checkSettingsInstructions<T extends CaptionInstruction | EligibleTagsInstruction | EmbeddingInstruction>(id: string, instructions: T[], theClass: ClassConstructor<T>): Promise<T[]>
  {
    const technicalIds = instructions.map((entry) => entry.aiModelTechnicalId);
    if (new Set<string>(technicalIds).size !== technicalIds.length)
    {
      parametersChecker.throwBadParameterError(`There are duplicate technical identifiers`);
    }
    const checkedInstructions: T[] = [];
    for (let index = 0; index < instructions.length; index++)
    {
      checkedInstructions.push(await parametersChecker.checkObject<T>(theClass, instructions[index], `The item with index '${index}' is invalid`));
    }
    const models = await this.findAiModels(id);
    for (let index = 0; index < instructions.length; index++)
    {
      const instruction = instructions[index];
      const model = models.find((m) => m.technicalId === instruction.aiModelTechnicalId);
      if (model === undefined)
      {
        parametersChecker.throwBadParameter(`[${index}].aiModelTechnicalId`, instruction.aiModelTechnicalId, "there is no AI model with that technical identifier");
      }
      if (theClass === (CaptionInstruction as any))
      {
        if (model.modalities.includes(AiModelModality.ImageCaptions) === false)
        {
          parametersChecker.throwBadParameter(`[${index}].aiModelTechnicalId`, instruction.aiModelTechnicalId, `the AI model does not have the '${AiModelModality.ImageCaptions}' modality`);
        }
      }
      else if (theClass === (EligibleTagsInstruction as any))
      {
        if (model.modalities.includes(AiModelModality.ImageEligibleTags) === false)
        {
          parametersChecker.throwBadParameter(`[${index}].aiModelTechnicalId`, instruction.aiModelTechnicalId, `the AI model does not have the '${AiModelModality.ImageEligibleTags}' modality`);
        }
      }
      else if (theClass === (EmbeddingInstruction as any))
      {
        if (model.modalities.includes(AiModelModality.ImageEmbeddings) === false)
        {
          parametersChecker.throwBadParameter(`[${index}].aiModelTechnicalId`, instruction.aiModelTechnicalId, `the AI model does not have the '${AiModelModality.ImageEmbeddings}' modality`);
        }
      }
    }
    return checkedInstructions.sort((instruction1, instruction2) => instruction1.aiModelTechnicalId.localeCompare(instruction2.aiModelTechnicalId));
  }

  private async computeCapabilityAdditionalParameters(id: string, capability: ManifestCapability, appliesOnlyIfIsAuto: boolean): Promise<CapabilityAdditionalParameters | undefined>
  {
    if (capability.isCaptions() === false && capability.isEligibleTags() === false && capability.id !== ManifestCapabilityId.ImageEmbeddings)
    {
      return undefined;
    }

    function findAiModel<T extends BasisInstruction>(instruction: T, models: ExtensionAiModel[]): AiModel
    {
      const extensionAiModel = models.find((aiModel) => aiModel.technicalId === instruction.aiModelTechnicalId);
      // The AI model cannot be undefined, because of the harness in the "setAiModels()" method
      const { extensionId, creationDate, ...aiModel } = extensionAiModel!;
      return aiModel;
    }

    if (capability.id === ManifestCapabilityId.ImageFeatures)
    {
      const instructions = await this.getCaptionInstructions(id);
      let captions: CapabilityAdditionalCaptions[] = [];
      if (instructions.length > 0)
      {
        const models = await this.findAiModels(id);
        captions = instructions.filter(instruction => instruction.enabled === true && (appliesOnlyIfIsAuto === false || instruction.isAuto === true)).map(instruction =>
        {
          const aiModel = findAiModel(instruction, models);
          return { aiModel, question: instruction.question };
        });
      }
      return { captions };
    }
    else if (capability.id === ManifestCapabilityId.ImageTags)
    {
      const instructions = await this.getEligibleTagsInstructions(id);
      let eligibleTags: CapabilityAdditionalEligibleTags[] = [];
      if (instructions.length > 0)
      {
        const models = await this.findAiModels(id);
        eligibleTags = instructions.filter(instruction => instruction.enabled === true && (appliesOnlyIfIsAuto === false || instruction.isAuto === true)).map(instruction =>
        {
          const aiModel = findAiModel(instruction, models);
          return { aiModel, question: instruction.question, tags: instruction.tags };
        });
      }
      return { eligibleTags };
    }
    else if (capability.id === ManifestCapabilityId.ImageEmbeddings)
    {
      const instructions = await this.getEmbeddingInstructions(id);
      let embeddings: CapabilityAdditionalEmbeddings[] = [];
      if (instructions.length > 0)
      {
        const models = await this.findAiModels(id);
        embeddings = instructions.filter(instruction => instruction.enabled === true && (appliesOnlyIfIsAuto === false || instruction.isAuto === true)).map(instruction =>
        {
          const aiModel = findAiModel(instruction, models);
          return { aiModel };
        });
      }
      return { embeddings };
    }
    return undefined;
  }

  async findAiModels(extensionId?: string): Promise<ExtensionAiModel[]>
  {
    const entities = await this.regularDatabaseService.aiModel.findMany({
      where: extensionId === undefined ? undefined : { extensionId },
      orderBy: [ { extensionId: "asc" }, { technicalId: "asc" } ]
    });
    return entities.map((entity) =>
    {
      return new ExtensionAiModel(entity.extensionId, entity.technicalId, entity.name, entity.comment === null ? undefined : entity.comment, entity.modalities as unknown as AiModelModality[], entity.creationDate.getTime());
    });
  }

}
