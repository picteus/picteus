import path, { dirname } from "node:path";
import fs from "node:fs";
import os from "node:os";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import Timers from "node:timers";

import { expect, jest } from "@jest/globals";
import { pickPort } from "pick-port";
import AdmZip from "adm-zip";
import waitForExpect from "wait-for-expect";
import * as IO from "socket.io-client";
import { Abstract, StreamableFile, Type } from "@nestjs/common";
import { NestExpressApplication } from "@nestjs/platform-express";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { Test, TestingModule } from "@nestjs/testing";
import HttpCodes from "http-codes";
import { logger } from "../src/logger";
import { paths } from "../src/paths";
import { stringify } from "../src/utils";
import {
  AdministrationController,
  ApiSecretController,
  CollectionController,
  ExtensionController,
  GenerationController,
  ImageAttachmentController,
  ImageController,
  MarketplaceController,
  RepositoryController
} from "../src/controllers/app.controllers";
import {
  ExtensionRegistry,
  ExtensionSettingsService,
  GenerationService,
  RegularDatabaseService,
  SearchService,
  VectorDatabaseAccessor
} from "../src/services/app.service";
import { computeMainModule, fineTuneApplication } from "../src/app.module";
import {
  CommandEntity,
  Extension,
  ExtensionActivityState,
  ExtensionCategory,
  ExtensionGenerationOptions,
  ExtensionState,
  fileWithProtocol,
  GenerationRecipe,
  Image,
  ImageFormat,
  ImageSummary,
  InstructionsPrompt,
  Manifest,
  ManifestCapability,
  ManifestCapabilityId,
  ManifestEmbeddingsCapability,
  ManifestEvent,
  ManifestExecution,
  ManifestExtensionCommand,
  ManifestInstructions,
  ManifestRuntimeEnvironment,
  ManifestUserInterface,
  PromptKind,
  Repository,
  RepositoryActivityKind,
  RepositoryLocationType,
  RepositoryMode,
  RepositoryState,
  SearchImageSummaryResult,
  SearchParameters,
  TextualPrompt
} from "../src/dtos/app.dtos";
import {
  ActionState,
  CollectionEventAction,
  EventEntity,
  EventStateDoubleWildcardType,
  ExtensionEventAction,
  GenerationEventAction,
  ImageEventAction,
  NotifierService,
  ProcessEventAction,
  RepositoryEventAction,
  TextEventAction
} from "../src/services/notifierService";
import { ExtensionService } from "../src/services/extensionServices";
import { computeAttachmentDisposition } from "../src/services/utils/downloader";
import { ImageMiscellaneousMetadata, readMetadata, writeMetadata } from "../src/services/utils/images";
import { apiKeyHeaderName, ApiScope, PolicyContext } from "../src/app.guards";
import { ServiceError } from "../src/app.exceptions";
import { ControllerProxy } from "./controllerProxy";


const { io } = IO;
const { BAD_REQUEST, OK } = HttpCodes;


const backendDirectoryName = "back-end";
const nodeModulesDirectoryName = "node_modules";

function computePaths(): { directoryPath: string; rootDirectoryPath: string }
{
  let directoryPath: string;
  try
  {
    directoryPath = dirname(fileURLToPath(import.meta.url));
  }
  catch (error)
  {
    // This is expected when the runtime uses CommonJS
    directoryPath = __dirname;
  }
  const rootDirectoryPath = path.resolve(path.join(directoryPath, "..", ".."));
  const backendDirectoryPath = path.join(rootDirectoryPath, "build", backendDirectoryName);
  const nodePathEnvironmentVariableName = "NODE_PATH";
  const nodePathEnvironmentVariableValue = process.env[nodePathEnvironmentVariableName];
  logger.info(`\n+++++\nRunning the tests with ` + (nodePathEnvironmentVariableValue === undefined ? `no '${nodePathEnvironmentVariableName} environment variable set'` : `the '${nodePathEnvironmentVariableName}' environment variable set to '${nodePathEnvironmentVariableValue}'\n+++++`));
  {
    // We fix an issue with the "NODE_PATH" environment variable which is not taken into account when using the Node.js "--experimental-vm-modules" option
    const backendBuildNodeModulesDirectoryPath = path.join(backendDirectoryPath, nodeModulesDirectoryName);
    if (nodePathEnvironmentVariableValue !== undefined && fs.existsSync(backendBuildNodeModulesDirectoryPath) === false)
    {
      const tokens = nodePathEnvironmentVariableValue.split(path.delimiter);
      const existingToken = tokens.find((token) => fs.existsSync(path.resolve(token)) === true);
      if (existingToken !== undefined)
      {
        const nodePath = path.resolve(existingToken);
        logger.warn(`Creating a symbolic link to fix the '${nodePathEnvironmentVariableName}' environment variable from '${nodePath}' to '${backendBuildNodeModulesDirectoryPath}'`);
        fs.symlinkSync(nodePath, backendBuildNodeModulesDirectoryPath, process.platform === "win32" ? "junction" : "dir");
      }
    }
  }
  paths.workersDirectoryPath = path.join(backendDirectoryPath, "src", "workers");
  return { directoryPath, rootDirectoryPath };
}

const { directoryPath, rootDirectoryPath } = computePaths();

export class Defaults
{
  static readonly locationType = RepositoryLocationType.File;

  static readonly repositoryName = "name";

  static readonly emptyDirectoryName = "empty";
}

export class ImageFeeder
{

  readonly imagesDirectoryPath = path.resolve(path.join(Base.rootDirectoryPath, backendDirectoryName, "tests", "images"));

  readonly pngImageFileName = "Dali.png";

  readonly pngWithDescriptionImageFileName = "image-description.png";

  readonly jpegWithJpegExtensionImageFileName = "Pieta.jpeg";

  readonly jpegWithJpgExtensionImageFileName = "Apparition of the town of Delft.jpg";

  readonly jpegUserCommentImageFileName = "image-userComment-string.jpg";

  readonly jpegIptcImageFileName = "image-IPTC.jpg";

  readonly jpegIccImageFileName = "image-ICC.jpg";

  readonly webpWithoutMetadataImageFileName = "Hallucination Partielle.webp";

  readonly webpWithMetadataImageFileName = "see-and-rock.webp";

  readonly gifImageFileName = "Montres molles.gif";

  readonly gifWithMetadataImageFileName = "rose-with-metadata.gif";

  readonly avifFileName = "parrot.avif";

  readonly avifWithMetadataImageFileName = "irvine-with-metadata.avif";

  readonly heifFileName = "rock.heif";

  readonly heicFileName = "lake.heic";

  getImageFilePath(imageFileName: string): string
  {
    return path.join(this.imagesDirectoryPath, imageFileName);
  }

  readImage(imageFileName: string): Buffer
  {
    return fs.readFileSync(this.getImageFilePath(imageFileName));
  }

  copyImage(directoryPath: string, imageFileName: string): string
  {
    const imageFilePath = path.join(directoryPath, imageFileName);
    this.duplicateImage(path.join(this.imagesDirectoryPath, imageFileName), imageFilePath);
    return imageFilePath;
  }

  copyImages(directoryPath: string, imageFileNames: string[]): string[]
  {
    return imageFileNames.map(imageFileName => this.copyImage(directoryPath, imageFileName));
  }

  duplicateImage(sourceFilePath: string, destinationFilePath: string): void
  {
    fs.copyFileSync(sourceFilePath, destinationFilePath);
  }

  async prepareAutomatic1111Image(filePath: string): Promise<string>
  {
    this.duplicateImage(path.join(this.imagesDirectoryPath, this.pngImageFileName), filePath);
    const userComment = "anime, Futuristic utopia, Adventure, Aether, Kraken, Car, Nebula, Verdant, Canvas, Spontaneous Human Combustion, Voyage, Lovely, Grateful [:vintage cars:15], (Double exposure:1.3) photo of a noble lady made of mosaic of iridescent crystal glass with sub scattering mirror surface imposing onto transparent tree hollow trunk in living brocade underbust dress made out of flowers, bokeh sky by Peter Gric, Conrad Roset, Brandon Kidwell, Andreas Lie, Dan Mountford, Dan Witz, Agnes Cecile, Jeremy Mann, fine art, super dramatic moonshine, silhouette photo illustration, amazing depth, intricate detailed fine cracked surface, stunning atmosphere, mesmerizing whimsical vibrant scenery, complex masterwork by head of prompt engineering, black humanoid made of diamonds, upper body, bare-chested, male, ((masterpiece, best quality)), ultra detail, glass skin, white electricity coming through cracks, muscular male, (dragonborn:0.6), 8k Glitch art of a Nautical Woman, at Cityscape, split diopter, Weirdcore, F/2.8, (art by Chris Friel:1.0), white hair, outdoors, detailed background, (Anime Rage pose), (Cracked Skin:1.4), anime style, realistic, photorealistic, white hair, purple eyes, (((sexy school uniform))), wearing a stylish very sexy school uniform, with a funny expression on her face, Hellwalker, incoming death, hell, black bloody veins growing and intertwining out of the darkness, oozing thick yellow blood, veins growing and pumping blood, (female body:1.3), vascular networks growing, connecting, expanding, red veins everywhere, zdzislaw beksinski, (sharp colors:1.3), (rainbow skin:1.1), (Infrared:1.2), ultra detailed, intricate, oil on canvas, ((dry brush, ultra sharp)), (surrealism:1.4), (disturbing:1.5), beksinski style painting, satanic symbols, (full torso), full body in frame, centered body, (male:1.2), realistic, ((intricate details)), (pale gothic evil king), dynamic pose, perfect face, (realistic eyes), perfect eyes, ((dark gothic background)), sharp focus\nNegative prompt: bad quality, bad anatomy, worst quality, low quality, low resolution, extra fingers, blur, blurry, ugly, wrong proportions, watermark, image artifacts, lowres, ugly, jpeg artifacts, deformed, noisy\nSteps: 7, Sampler: DPM++ SDE Karras, CFG scale: 4, Seed: 376120860, Size: 768x1216, Model hash: 250e13115b, Model: DreamShaperXL_Turbo_5_00001_, Denoising strength: 0.55, ADetailer model: face_yolov8n.pt, ADetailer confidence: 0.3, ADetailer dilate/erode: 4, ADetailer mask blur: 4, ADetailer denoising strength: 0.4, ADetailer inpaint only masked: True, ADetailer inpaint padding: 32, ADetailer version: 23.10.1, Hires upscale: 1.4, Hires steps: 15, Hires upscaler: Latent (bicubic antialiased), Version: v1.6.0-2-g4afaaf8a";
    const metadata =
      {
        userComment
      };
    await this.writeImageMetadata(filePath, ImageFormat.PNG, metadata);
    return userComment;
  }

  async prepareMidjourneyImage(filePath: string): Promise<Record<string, any>>
  {
    this.duplicateImage(path.join(this.imagesDirectoryPath, this.pngImageFileName), filePath);
    const string = `{"ImageWidth":960,"ImageHeight":1200,"BitDepth":8,"ColorType":"RGB","Compression":"Deflate/Inflate","Filter":"Adaptive","Interlace":"Noninterlaced","Creation Time":"Thu, 20 Jun 2024 22:50:03 GMT","Author":"Grand Daron","Description":"https://s.mj.run/jhiJzyVBla8 Editorial fashion, photo by Tim Walker, Biomechatronic Chanel girl model within shimmering platinum fluid in code, made of fusion of antimatter, binary code, transistor, microphone, hard drive, static, fiber optics, in designer fashion style --chaos 16 --ar 4:5 --sref 4169606994 --personalize yfbxsj7 Job ID: d95be554-d446-4c51-ad75-e00d9f9bbb35","DigImageGUID":"d95be554-d446-4c51-ad75-e00d9f9bbb35","DigitalSourceType":"https://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"}`;
    const metadata = JSON.parse(string);
    await this.writeImageMetadata(filePath, ImageFormat.PNG, metadata);
    return metadata;
  }

  async prepareComfyUiImage(filePath: string): Promise<{ prompt: Record<string, any>; workflow: Record<string, any>; }>
  {
    this.duplicateImage(path.join(this.imagesDirectoryPath, this.pngImageFileName), filePath);
    const prompt = { 1: { inputs: [ { title: "Super node" } ] } };
    const workflow = { nodes: [ { id: 1, type: "Super workflow" } ] };
    const metadata =
      {
        prompt: JSON.stringify(prompt),
        workflow: JSON.stringify(workflow)
      };
    await this.writeImageMetadata(filePath, ImageFormat.PNG, metadata);
    return { prompt, workflow };
  }

  async writeImageMetadata(filePath: string, imageFormat: ImageFormat, metadata: Record<string, string>): Promise<void>
  {
    const buffer = await writeMetadata(filePath, imageFormat, metadata);
    fs.writeFileSync(filePath, buffer);
  }

  async verifyNoMetadata(buffer: Buffer, imageFormat: ImageFormat): Promise<ImageMiscellaneousMetadata>
  {
    const parsedMetadata = await readMetadata(buffer);
    expect(parsedMetadata.exif).toBeUndefined();
    expect(parsedMetadata.icc).toBeUndefined();
    expect(parsedMetadata.iptc).toBeUndefined();
    expect(parsedMetadata.xmp).toBeUndefined();
    expect(parsedMetadata.tiffTagPhotoshop).toBeUndefined();
    if (imageFormat !== ImageFormat.PNG)
    {
      expect(parsedMetadata.all).toBeUndefined();
    }
    return parsedMetadata;
  }

  computeRecipe(kind: PromptKind, modelTag: string = "google/gemini(high):3.5[dev]"): GenerationRecipe
  {
    const textualPrompt = new TextualPrompt("a beautiful photo");
    const instructionsPrompt = new InstructionsPrompt({ key1: "value1" });
    return new GenerationRecipe(2, [ modelTag ], kind === PromptKind.Textual ? textualPrompt : instructionsPrompt, "id", "https//generated.image/id", "picteus", [], 1.25);
  }

}

export class Core
{

  static readonly directoryPath: string = directoryPath;

  static readonly rootDirectoryPath: string = rootDirectoryPath;

  static readonly temporaryDirectoryPath: string = path.resolve(path.join(Core.rootDirectoryPath, "tmp"));

  static readonly testsDirectoryPath: string = path.resolve(path.join(Core.temporaryDirectoryPath, "back-end-tests"));

  private static readonly timeoutPlatformFactor: number = (process.platform === "win32" ? 1.5 : 1);

  static readonly beforeAfterTimeoutInMilliseconds: number = Math.round((60 * 1_000) * Core.timeoutPlatformFactor);

  static readonly defaultTimeoutInMilliseconds: number = Math.round((13 * 1_000) * Core.timeoutPlatformFactor);

  readonly largeTimeoutInMilliseconds: number = Math.round(Core.defaultTimeoutInMilliseconds * 1.5);

  readonly xLargeTimeoutInMilliseconds: number = Math.round(this.largeTimeoutInMilliseconds * 2);

  readonly xxLargeTimeoutInMilliseconds: number = Math.round(this.largeTimeoutInMilliseconds * 6);

  static readonly fastestIntervalInMilliseconds: number = 1_000 / 60;

  protected readonly checkingIntervalInMilliseconds: number = 100;

  private workingDirectoryPath?: string;

  protected intervals: NodeJS.Timeout[] = [];

  static readonly enabled: boolean = Math.random() <= 1;

  static readonly disabled: boolean = !Core.enabled;

  static async beforeAll(): Promise<void>
  {
  }

  static async afterAll(): Promise<void>
  {
  }

  public static createExtensionPolicyContext(extensionId: string, scopes: ApiScope[]): PolicyContext
  {
    return {
      extensionId,
      scopes
    };
  }

  async beforeEach(): Promise<void>
  {
    logger.debug("Running the 'beforeEach'");
    this.workingDirectoryPath = path.join(Core.testsDirectoryPath, `${randomUUID().substring(0, 13)}`);
    fs.mkdirSync(this.workingDirectoryPath, { recursive: true });
    logger.debug(`Using the working directory with path '${this.workingDirectoryPath}'`);
  }

  async afterEach(): Promise<void>
  {
    logger.debug("Running the 'afterEach'");
    for (const interval of this.intervals)
    {
      Timers.clearInterval(interval);
    }
    this.intervals.length = 0;
    await this.onAfterEach();
    if (fs.existsSync(this.getWorkingDirectoryPath()) === true)
    {
      logger.debug(`Deleting the working directory '${this.getWorkingDirectoryPath()}'`);
      // We allow retrying the removal of the directory a few times in case the OS still locks some files
      try
      {
        fs.rmSync(this.getWorkingDirectoryPath(), { recursive: true, force: true, maxRetries: 3, retryDelay: 1_000 });
      }
      catch (error)
      {
        logger.warn(`Could not delete the working directory '${this.getWorkingDirectoryPath()}'. Reason: ${(error as Error).message}`);
      }
    }
  }

  protected async onAfterEach()
  {
  }

  getWorkingDirectoryPath(): string
  {
    return this.workingDirectoryPath!;
  }

  prepareEmptyDirectory(directoryName: string, parentDirectoryPath?: string): string
  {
    const directoryPath = path.join(parentDirectoryPath ?? this.getWorkingDirectoryPath(), directoryName);
    if (fs.existsSync(directoryPath) === true)
    {
      fs.rmSync(directoryPath, { recursive: true, force: true });
    }
    fs.mkdirSync(directoryPath, { recursive: true });
    return directoryPath;
  }

  async waitUntil(checkFunction: () => Promise<boolean>, intervalInMilliseconds: number = this.checkingIntervalInMilliseconds): Promise<void>
  {
    await new Promise<void>((resolve) =>
    {
      const interval = Timers.setInterval(async () =>
      {
        const shouldStopWaiting = await checkFunction();
        if (shouldStopWaiting === true)
        {
          Timers.clearInterval(interval);
          resolve();
        }
      }, intervalInMilliseconds);
      this.intervals.push(interval);
    });
  }

  async wait(durationInMilliseconds?: number): Promise<void>
  {
    await new Promise((resolve) =>
    {
      Timers.setTimeout(resolve, durationInMilliseconds === undefined ? this.checkingIntervalInMilliseconds : durationInMilliseconds);
    });
  }

  computeProcessJavaScriptCode(startedFilePath: string, writeStartedFileOnlyOnce: boolean = true, signalFilePath: string | undefined = undefined, willNotRespondToTermination: boolean = false, frequencyInMilliseconds: number = Core.fastestIntervalInMilliseconds, delayAfterTerminationSignalToExitInMilliseconds: number = Core.fastestIntervalInMilliseconds, environmentVariable: string | undefined = undefined): string
  {
    function fixPath(nodePath: string | undefined): string | undefined
    {
      return nodePath === undefined ? undefined : (process.platform === "win32" ? nodePath.replaceAll(/\\/g, "\\\\") : nodePath);
    }

    const signal: NodeJS.Signals = "SIGTERM";
    startedFilePath = fixPath(startedFilePath)!;
    signalFilePath = fixPath(signalFilePath);
    const singleQuote = "\\'";
    const writeEnvironmentVariableStatement = environmentVariable === undefined ? "" : `fs.writeFileSync('${environmentVariable}.txt', process.env['${environmentVariable}'] || '', { encoding: 'utf8' });`;
    const signalStatement = `process.on('${signal}', () => { console.info('Received a ${singleQuote}${signal}${singleQuote} signal for the process with id ${singleQuote}' + process.pid + '${singleQuote} ${willNotRespondToTermination === true ? "but will not exit" : `and will exit in ${delayAfterTerminationSignalToExitInMilliseconds} ms`}');${signalFilePath === undefined ? "" : ` fs.writeFileSync('${signalFilePath}', '${signal}', { encoding: 'utf8' });`}${willNotRespondToTermination === true ? "" : ` setTimeout(() => { console.info('The process with id ${singleQuote}' + process.pid + '${singleQuote} is now exiting'); process.exit(0); }, ${delayAfterTerminationSignalToExitInMilliseconds});`} });`;
    const signalAbortionStatement = `process.on('SIGABRT', () => { console.info('Received a ${singleQuote}SIGABRT${singleQuote} signal for the process with id ${singleQuote}' + process.pid + '${singleQuote}');${willNotRespondToTermination === true ? "" : ` process.exit(0);`} });`;
    const mainFunction = "main";
    const hasBeenWrittenVariable = "hasBeenWritten";
    const setHasBeenWrittenStatement = writeStartedFileOnlyOnce === true ? ` ${hasBeenWrittenVariable} = true;` : "";
    const setIntervalStatement = `setInterval(() => { if (${hasBeenWrittenVariable} !== false) { return; } console.info('Writing into the file ${singleQuote}${startedFilePath}${singleQuote} from the process with id ${singleQuote}' + process.pid + '${singleQuote}'); try { fs.writeFileSync('${startedFilePath}', 'started', { encoding: 'utf8' });${setHasBeenWrittenStatement} } catch (error) { console.error('Could not write the file ${singleQuote}${startedFilePath}${singleQuote} from the process with id ${singleQuote}' + process.pid + '${singleQuote}', error); } }, ${frequencyInMilliseconds});`;
    const mainFunctionStatement = `async function ${mainFunction}() { let ${hasBeenWrittenVariable} = false; ${setIntervalStatement} await new Promise(() => { console.info('Running the process with id ${singleQuote}' + process.pid + '${singleQuote} under directory ${singleQuote}' + process.cwd() + '${singleQuote}'); }); }`;
    const mainFunctionInvocation = `${mainFunction}().then(() => {});`;
    const requirementsStatement = `const fs = require('fs'); const process = require('process');`;
    return `${requirementsStatement} ${signalStatement} ${signalAbortionStatement} ${writeEnvironmentVariableStatement} ${mainFunctionStatement} ${mainFunctionInvocation}`;
  }

  async expectAllToReject(operations: (() => Promise<unknown>)[], expectedError: Error | (new (...args: never[]) => Error)): Promise<void>
  {
    for (const operation of operations)
    {
      await expect(async () =>
      {
        await operation();
      }).rejects.toThrow(expectedError);
    }
  }

}

export type ListenerMock = jest.Mock<(command: string, value: object, marker?: string, onResult?: (value: object) => void) => Promise<void>>;

export type SocketEventMessage =
  {
    channel: string;
    contextId: string;
    milliseconds: number;
    value: object;
  };

export type SocketEventHandler = (message: SocketEventMessage, acknowledge?: (isSuccess: boolean) => void) => void | Promise<void>;

export interface ExtensionSocketConnection
{

  readonly socket: IO.Socket;

  readonly events: SocketEventMessage[];

  getChannelEvents: (channel: string) => SocketEventMessage[];

  disconnect: () => Promise<void>;

}

export interface ExtensionParameters
{

  readonly webServicesBaseUrl: string;

  readonly extensionId: string;

  readonly apiKey: string;

}

export type EventActionByEntity =
  {
    [EventEntity.Process]: ProcessEventAction | EventStateDoubleWildcardType;
    [EventEntity.Extension]: ExtensionEventAction | EventStateDoubleWildcardType;
    [EventEntity.Repository]: RepositoryEventAction | EventStateDoubleWildcardType;
    [EventEntity.Collection]: CollectionEventAction | EventStateDoubleWildcardType;
    [EventEntity.Image]: ImageEventAction | EventStateDoubleWildcardType;
    [EventEntity.Text]: TextEventAction | EventStateDoubleWildcardType;
    [EventEntity.Generation]: GenerationEventAction | EventStateDoubleWildcardType;
  };

export class ExtensionBasisBuilder
{

  static readonly nodeExecutable = process.execPath;

  static readonly startedJsFileName = "started.js";

  private static readonly startedJsFilePath = path.join(directoryPath, "extensions", "started", ExtensionBasisBuilder.startedJsFileName);

  computeStartedFileContent(): string
  {
    const nodeModulesDirectoryPath = path.resolve(path.join(rootDirectoryPath, "node_modules"));
    // We fix the path on Windows so that we discard the backslashes
    const fixedNodeModulesDirectoryPath = nodeModulesDirectoryPath.replaceAll("\\", "/");
    return fs.readFileSync(ExtensionBasisBuilder.startedJsFilePath, { encoding: "utf8" }).replaceAll("${nodeModulesDirectoryPath}", fixedNodeModulesDirectoryPath);
  }

}

export class Base extends Core
{

  public static readonly allPolicyContext = { scopes: [ ApiScope.All ] };

  public static readonly extensionParametersFileName = "parameters.json";

  private static readonly socketConnectEventName = "connect";

  private readonly createApplication: boolean;

  private isTerminating: boolean = false;

  private readonly openSockets: IO.Socket[] = [];

  private moduleRef?: TestingModule;

  private readonly resortToProxy: boolean = false;

  private controllerProxy?: ControllerProxy;

  private application?: NestExpressApplication;

  public readonly originalDatabaseDirectoryPath = path.resolve(path.join(Base.rootDirectoryPath, backendDirectoryName, "database.db"));

  readonly imageFeeder = new ImageFeeder();

  readonly internalErrorCode = -1;

  readonly badParameterCode = 3;

  readonly imageMaximumBinaryWeightInBytes = 32 * 1024 * 1024;

  static async beforeAll(): Promise<void>
  {
    paths.runMigrations = false;
    paths.startVectorDatabase = false;
    paths.useVectorDatabase = false;
  }

  static async afterAll(): Promise<void>
  {
  }

  public static createExtensionPolicyContext(extensionId: string, scopes: ApiScope[]): PolicyContext
  {
    return {
      extensionId,
      scopes
    };
  }

  constructor(createApplication: boolean)
  {
    super();
    this.createApplication = createApplication;
  }

  async beforeEach(justBeforeInitialize: (() => Promise<void>) | undefined = undefined): Promise<void>
  {
    await super.beforeEach();
    try
    {
      expect(this.moduleRef).toBeUndefined();
      expect(this.application).toBeUndefined();
      expect(this.isTerminating).toBe(false);
    }
    finally
    {
      if (this.moduleRef !== undefined || this.application !== undefined || this.isTerminating !== false)
      {
        this.moduleRef = undefined;
        this.application = undefined;
        this.isTerminating = false;
        logger.warn("Forced the clean-up of the previous test fixture state");
      }
    }
    const workingDirectoryPath = this.getWorkingDirectoryPath();
    const databaseFilePath = path.join(workingDirectoryPath, path.basename(this.originalDatabaseDirectoryPath));
    fs.cpSync(this.originalDatabaseDirectoryPath, databaseFilePath);
    paths.regularDatabaseFilePath = databaseFilePath;
    paths.installedExtensionsDirectoryPath = path.join(workingDirectoryPath, "extensions");
    paths.builtInExtensionsDirectoryPath = path.join(workingDirectoryPath, "built-in-extensions");
    paths.modelsCacheDirectoryPath = path.join(workingDirectoryPath, "models");
    paths.repositoryMappingPaths = new Map<string, string>();
    fs.mkdirSync(paths.modelsCacheDirectoryPath, { recursive: true });
    if (justBeforeInitialize !== undefined)
    {
      await justBeforeInitialize();
    }
    await this.initialize();
  }

  async afterEach(): Promise<void>
  {
    await super.afterEach();
    expect(this.isTerminating).toBe(false);
    expect(this.moduleRef).toBeUndefined();
    expect(this.application).toBeUndefined();
  }

  protected async onAfterEach(): Promise<void>
  {
    while (this.openSockets.length > 0)
    {
      const socket = this.openSockets.pop();
      socket?.close();
    }
    await this.terminate();
    await super.onAfterEach();
  }

  async restart(callback?: () => Promise<void>): Promise<void>
  {
    await this.terminate();
    if (callback !== undefined)
    {
      await callback();
    }
    await this.initialize();
  }

  private async initialize(): Promise<void>
  {
    if (this.createApplication === true)
    {
      await this.createNestApplication();
    }
    else
    {
      await this.createModuleRef();
    }
  }

  async terminate(): Promise<void>
  {
    if (this.createApplication === true)
    {
      await this.destroyNestApplication();
    }
    else
    {
      await this.destroyModuleRef();
    }
  }

  private async createModuleRef(): Promise<void>
  {
    logger.debug("Creating a Nest module");
    this.moduleRef = await this.createTestingModule();
    this.controllerProxy = new ControllerProxy(this.moduleRef);
    await this.moduleRef.init();
  }

  private async waitForTermination(entity: string): Promise<boolean>
  {
    if (this.isTerminating === true)
    {
      logger.warn(`The Nest ${entity} is already being terminated`);
      return new Promise<boolean>((resolve) =>
      {
        const interval = Timers.setInterval(() =>
        {
          if (this.isTerminating === false)
          {
            logger.debug(`The Nest ${entity} is now terminated`);
            Timers.clearInterval(interval);
            resolve(true);
          }
          else
          {
            logger.debug(`Waiting for the Nest ${entity} to be terminated`);
          }
        }, Core.fastestIntervalInMilliseconds);
      });
    }
    return false;
  }

  private async destroyModuleRef(): Promise<void>
  {
    if (this.moduleRef !== undefined)
    {
      if (await this.waitForTermination("module") === true)
      {
        return;
      }
      logger.debug("Destroying the Nest module");
      this.isTerminating = true;
      await this.moduleRef.close();
      this.isTerminating = false;
      this.moduleRef = undefined;
      this.controllerProxy = undefined;
      logger.debug("The Nest module is now destroyed");
    }
  }

  private async createNestApplication(): Promise<void>
  {
    logger.debug("Creating the Nest application");
    this.moduleRef = await this.createTestingModule();
    this.application = this.moduleRef.createNestApplication<NestExpressApplication>();
    fineTuneApplication(this.application);
    const portNumber = await pickPort({ type: "tcp", minPort: 7000, maxPort: 8000 });
    paths.setSecureAndPortNumber(undefined, portNumber);
    logger.debug(`The Nest application is listening incoming requests on port ${portNumber}`);
    await this.application.listen(paths.webServicesPortNumber, paths.host);
  }

  private async destroyNestApplication(): Promise<void>
  {
    if (this.application !== undefined)
    {
      if (await this.waitForTermination("application") === true)
      {
        return;
      }
      logger.debug("Destroying a Nest application");
      this.isTerminating = true;
      await this.application.close();
      this.isTerminating = false;
      this.application = undefined;
      this.moduleRef = undefined;
      logger.debug("The Nest application is now destroyed");
    }
    else
    {
      await this.destroyModuleRef();
    }
  }

  private async createTestingModule(): Promise<TestingModule>
  {
    return await Test.createTestingModule({ imports: [ computeMainModule(false) ] }).compile();
  }

  setSdkDirectoryPath(): void
  {
    paths.sdkDirectoryPath = path.join(Base.rootDirectoryPath, "build", "sdk");
  }

  hasModule(): boolean
  {
    return this.moduleRef !== undefined;
  }

  getModuleProvider<Provider extends object>(type: Type<Provider> | Abstract<Provider>, notViaProxy: boolean = false): Provider
  {
    if (this.resortToProxy === false || notViaProxy === true)
    {
      if (this.moduleRef === undefined)
      {
        throw new Error(`Cannot retrieve the '${type.name}' provider because the Nest module is not initialized`);
      }
      return this.moduleRef.get<Provider, Provider>(type);
    }
    // The proxy is only used for controllers, which are always concrete classes
    return this.controllerProxy!.createProxy(type as Type<Provider>);
  }

  getRegularDatabaseProvider(): RegularDatabaseService
  {
    return this.getModuleProvider(RegularDatabaseService);
  }

  getAdministrationController(): AdministrationController
  {
    return this.getModuleProvider(AdministrationController);
  }

  getApiSecretController(): ApiSecretController
  {
    return this.getModuleProvider(ApiSecretController);
  }

  getExtensionController(): ExtensionController
  {
    return this.getModuleProvider(ExtensionController);
  }

  getGenerationController(): GenerationController
  {
    return this.getModuleProvider(GenerationController);
  }

  getMarketplaceController(): MarketplaceController
  {
    return this.getModuleProvider(MarketplaceController);
  }

  getRepositoryController(): RepositoryController
  {
    return this.getModuleProvider(RepositoryController);
  }

  getCollectionController(): CollectionController
  {
    return this.getModuleProvider(CollectionController);
  }

  getImageController(): ImageController
  {
    return this.getModuleProvider(ImageController);
  }

  getImageAttachmentController(): ImageAttachmentController
  {
    return this.getModuleProvider(ImageAttachmentController);
  }

  getSearchService(): SearchService
  {
    return this.getModuleProvider(SearchService);
  }

  getExtensionService(): ExtensionService
  {
    return this.getModuleProvider(ExtensionService);
  }

  getExtensionSettingsService(): ExtensionSettingsService
  {
    return this.getModuleProvider(ExtensionSettingsService);
  }

  getGenerationService(): GenerationService
  {
    return this.getModuleProvider(GenerationService, true);
  }

  getVectorDatabaseAccessor(): VectorDatabaseAccessor
  {
    return this.getModuleProvider(VectorDatabaseAccessor);
  }

  getEventEmitter(): EventEmitter2
  {
    return this.getModuleProvider(EventEmitter2, true);
  }

  getNotifierService(): NotifierService
  {
    return this.getModuleProvider(NotifierService, true);
  }

  async createRepository(url: string, name: string = Defaults.repositoryName, comment: string | undefined = undefined, mode: RepositoryMode = RepositoryMode.Enabled): Promise<Repository>
  {
    return await this.getRepositoryController().create(Defaults.locationType, url, name, comment, mode);
  }

  async prepareEmptyRepository(directoryPath: string | undefined = undefined, mode: RepositoryMode = RepositoryMode.Watching): Promise<Repository>
  {
    const actualDirectoryPath = directoryPath !== undefined ? directoryPath : this.prepareEmptyDirectory(Defaults.emptyDirectoryName, this.getWorkingDirectoryPath());
    const repository = await this.createRepository(fileWithProtocol + actualDirectoryPath, path.basename(actualDirectoryPath), undefined, mode);
    if (mode !== RepositoryMode.Disabled)
    {
      await this.waitUntilRepositoryReady(repository.id);
    }
    return repository;
  }

  async prepareRepositoryWithImage(fileName: string, directoryName: string = Defaults.emptyDirectoryName, mode: RepositoryMode = RepositoryMode.Watching): Promise<{
    repository: Repository;
    image: Image
  }>
  {
    const { repository, images } = await this.prepareRepositoryWithImages([ fileName ], directoryName, mode);
    return { repository, image: images[0] };
  }

  async prepareRepositoryWithImages(fileNames: string[], directoryName: string = Defaults.emptyDirectoryName, mode: RepositoryMode = RepositoryMode.Watching): Promise<{
    repository: Repository;
    images: Image[]
  }>
  {
    const directoryPath = this.prepareEmptyDirectory(directoryName, this.getWorkingDirectoryPath());
    for (const fileName of fileNames)
    {
      fs.copyFileSync(path.join(this.imageFeeder.imagesDirectoryPath, fileName), path.join(directoryPath, fileName));
    }
    const repository = await this.createRepository(fileWithProtocol + directoryPath, directoryName, undefined, mode);
    const images: Image [] = [];
    if (mode !== RepositoryMode.Disabled)
    {
      await this.waitUntilRepositoryReady(repository.id);
      for (const fileName of fileNames)
      {
        const image = await this.getRepositoryController().getImageByUrl(fileWithProtocol + path.join(directoryPath, fileName));
        images.push(image);
      }
    }
    return { repository, images };
  }

  async prepareExtension(extensionId: string = "extensionId", events: ManifestEvent[] = [ ManifestEvent.ProcessStarted ], commands: ManifestExtensionCommand [] = [], capabilities: ManifestCapability[] | undefined = undefined): Promise<Extension>
  {
    const manifest: Manifest =
      {
        id: extensionId,
        version: "1.0.0",
        name: "Extension",
        description: "An extension for testing.",
        categories: [ ExtensionCategory.Other ],
        author: "Author",
        runtimes: [ { environment: ManifestRuntimeEnvironment.Node } ],
        instructions: [
          {
            events,
            capabilities,
            execution:
              {
                executable: capabilities === undefined ? "${node}" : ExtensionBasisBuilder.nodeExecutable,
                arguments: capabilities === undefined ? [ "--eval", this.computeExtensionJavaScriptCode("started.txt", false) ] : [ ExtensionBasisBuilder.startedJsFileName ]
              },
            commands
          }
        ],
        settings: { type: "object" }
      };
    const extraFiles: Record<string, string> | undefined = capabilities !== undefined ? { [ExtensionBasisBuilder.startedJsFileName]: new ExtensionBasisBuilder().computeStartedFileContent() } : undefined;
    return await this.installManifestExtension(manifest, extraFiles);
  }

  async installManifestExtension(manifest: Manifest, extraFiles?: Record<string, string | Buffer>, state: ExtensionState = ExtensionState.Enabled, isBuiltIn: boolean = false): Promise<Extension>
  {
    const archive = ExtensionBuilder.createManifestArchive(manifest, extraFiles);
    return await this.getExtensionController().install(state, isBuiltIn, archive);
  }

  readExtensionParameters(extensionId: string): ExtensionParameters
  {
    const parametersFilePath = path.join(paths.installedExtensionsDirectoryPath, extensionId, Base.extensionParametersFileName);
    return JSON.parse(fs.readFileSync(parametersFilePath, { encoding: "utf8" })) as ExtensionParameters;
  }

  async openSocketClient(apiKey: string, onEvent: SocketEventHandler, extensionId?: string): Promise<IO.Socket>
  {
    const ioClient = io(paths.webServicesBaseUrl, { autoConnect: false, transports: [ "websocket" ] });
    this.openSockets.push(ioClient);
    ioClient.on(paths.events, onEvent);
    await new Promise<void>(resolve =>
    {
      ioClient.once(Base.socketConnectEventName, () => resolve());
      ioClient.connect();
    });
    const basisMessage = { apiKey, isOpen: true };
    const connectionMessage = extensionId === undefined ? basisMessage : { ...basisMessage, extensionId };
    await new Promise<void>(resolve =>
    {
      ioClient.emit(paths.connection, connectionMessage, () => resolve());
    });
    return ioClient;
  }

  async waitForExtensionConnectionState(extensionId: string, expectedState: ExtensionActivityState = ExtensionActivityState.Started): Promise<void>
  {
    await waitForExpect(async () =>
    {
      const activity = (await this.getExtensionController().activities()).find(extensionActivity => extensionActivity.id === extensionId);
      expect(activity?.connection).toEqual(expectedState);
    });
  }

  async connectExtensionSocket(extensionId: string, apiKey: string, onEvent?: SocketEventHandler): Promise<ExtensionSocketConnection>
  {
    const events: SocketEventMessage[] = [];
    const handler: SocketEventHandler = onEvent !== undefined
      ? (message: SocketEventMessage, acknowledge?: (isSuccess: boolean) => void): void | Promise<void> =>
      {
        events.push(message);
        return onEvent(message, acknowledge);
      }
      : (message: SocketEventMessage, acknowledge?: (isSuccess: boolean) => void): void =>
      {
        acknowledge?.(true);
        events.push(message);
      };
    const ioClient = await this.openSocketClient(apiKey, handler, extensionId);
    await this.waitForExtensionConnectionState(extensionId, ExtensionActivityState.Started);
    return {
      socket: ioClient,
      events,
      getChannelEvents: (channel: string): SocketEventMessage[] => events.filter(socketEvent => socketEvent.channel === channel),
      disconnect: async (): Promise<void> =>
      {
        ioClient.close();
        await this.waitForExtensionConnectionState(extensionId, ExtensionActivityState.Stopped);
      }
    };
  }

  computeExtensionJavaScriptCode(startedFileName: string, willNotRespondToTermination: boolean, environmentVariable?: string): string
  {
    return this.computeProcessJavaScriptCode(startedFileName, true, undefined, willNotRespondToTermination, undefined, undefined, environmentVariable);
  }

  async waitUntilRepositoryReady(repositoryId: string): Promise<void>
  {
    const notifierService = this.getNotifierService();
    await new Promise(async (resolve) =>
    {
      const offListener = notifierService.on(EventEntity.Repository, RepositoryEventAction.Synchronize, ActionState.Stopped, async (_event: string, value: object) =>
      {
        if ("id" in value && value.id === repositoryId)
        {
          offListener.off();
          resolve(undefined);
        }
      });
      const repository = await this.getRepositoryController().get(repositoryId);
      logger.debug(`The repository with id '${repositoryId}' has the '${repository.state}' state`);
      if (repository.state === RepositoryState.Ready)
      {
        resolve(undefined);
        offListener.off();
        return;
      }
    });
  }

  async waitUntilRepositoryWatching(repositoryId: string): Promise<void>
  {
    await this.waitUntil(async () =>
    {
      const activities = await this.getRepositoryController().activities();
      const activity = activities.find((activity) =>
      {
        return activity.id === repositoryId;
      });
      return activity !== undefined && activity.kind === RepositoryActivityKind.Watching;
    });
  }

  async waitUntilImage(repositoryId: string, filePath: string, isAvailable: boolean, runner: (() => void) | undefined = undefined): Promise<ImageSummary>
  {
    let initialImageSummary: ImageSummary | undefined;
    const url = fileWithProtocol + filePath;
    if (isAvailable === false)
    {
      initialImageSummary = await this.getRepositoryController().getImageByUrl(url);
    }
    if (runner !== undefined)
    {
      Timers.setTimeout(runner, this.checkingIntervalInMilliseconds);
    }
    return await new Promise<ImageSummary>((resolve) =>
    {
      const interval = Timers.setInterval(async () =>
      {
        const result: SearchImageSummaryResult = await this.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repositoryId));
        const summary: ImageSummary | undefined = result.items.find((summary) =>
        {
          return summary.url === url;
        });
        if (summary !== undefined && isAvailable === true)
        {
          Timers.clearInterval(interval);
          resolve(summary);
        }
        else if (summary === undefined && isAvailable === false)
        {
          Timers.clearInterval(interval);
          resolve(initialImageSummary!);
        }
      }, this.checkingIntervalInMilliseconds);
      this.intervals.push(interval);
    });
  }

  async addImage(repositoryId: string, imageName: string): Promise<ImageSummary>
  {
    const repository = await this.getRepositoryController().get(repositoryId);
    const filePath = this.imageFeeder.copyImage(repository.getLocation().toFilePath(), imageName);
    return await this.waitUntilImage(repositoryId, filePath, true);
  }

  computeEventListener(): ListenerMock
  {
    return jest.fn((command: string): Promise<void> =>
    {
      logger.debug(`Mock listener called with command '${JSON.stringify(command)}'`);
      return Promise.resolve();
    });
  }

  registerEventListener<Entity extends EventEntity>(entity: Entity, action: EventActionByEntity[Entity], state?: string, once: boolean = false): ListenerMock
  {
    const listener = this.computeEventListener();
    const notifierService = this.getNotifierService();
    if (once === true)
    {
      notifierService.once(entity, action, state, listener);
    }
    else
    {
      notifierService.on(entity, action, state, listener);
    }
    return listener;
  }

  expectEvent<Entity extends EventEntity>(
    listener: ListenerMock,
    entity: Entity,
    action: EventActionByEntity[Entity],
    payload: object,
    state?: string,
    expectedCalls: number = 1,
    marker?: string,
    expectsCallback: boolean = false
  ): void
  {
    expect(listener).toHaveBeenCalledTimes(expectedCalls);
    const event = NotifierService.buildEvent(entity, action, state);
    if (marker !== undefined)
    {
      if (expectsCallback === true)
      {
        expect(listener).toHaveBeenLastCalledWith(event, payload, marker, expect.any(Function));
      }
      else
      {
        expect(listener).toHaveBeenLastCalledWith(event, payload, marker);
      }
    }
    else
    {
      expect(listener).toHaveBeenLastCalledWith(event, payload);
    }
  }

  async waitForEvent<Entity extends EventEntity>(
    listener: ListenerMock,
    entity: Entity,
    action: EventActionByEntity[Entity],
    payload: object,
    state?: string,
    expectedCalls: number = 1,
    marker?: string
  ): Promise<void>
  {
    await waitForExpect(() =>
    {
      this.expectEvent(listener, entity, action, payload, state, expectedCalls, marker);
    });
  }

  createBadParameterError(message: string): ServiceError
  {
    return new ServiceError(message, BAD_REQUEST, this.badParameterCode);
  }

  createInvalidParameterError(parameterName: string, value: string | number | boolean, reason: string): ServiceError
  {
    return this.createBadParameterError(`The parameter '${parameterName}' with value '${value}' is invalid because ${reason}`);
  }

  createInvalidIdError(id: string, reason: string): ServiceError
  {
    return this.createInvalidParameterError("id", id, reason);
  }

  verifyStreamableFileHeaders(streamableFile: StreamableFile, expectedFileName: string, expectedMimeType: string): void
  {
    const headers = streamableFile.getHeaders();
    expect(headers.type).toEqual(expectedMimeType);
    expect(headers.disposition).toEqual(computeAttachmentDisposition(expectedFileName));
  }

}

class ExtensionChecker
{

  constructor(private readonly base: Base, readonly extensionId: string)
  {
  }

  checkCacheControl(response: Response): void
  {
    expect(response.headers.get("Cache-Control")).toEqual("private, max-age=10");
  }

  async checkExtensionState(expectedState: ExtensionState): Promise<void>
  {
    const state = (await this.base.getExtensionController().get(this.extensionId)).state;
    expect(expectedState).toBe(state);
  }

  async checkExtensionNotExisting(): Promise<void>
  {
    await expect(async () =>
    {
      await this.base.getExtensionController().get(this.extensionId);
    }).rejects.toThrow(this.base.createInvalidIdError(this.extensionId, "there is no extension with that identifier"));
  }

  async checkIcon(shouldBePng: boolean = false): Promise<void>
  {
    const response = await fetch(`${paths.webServicesBaseUrl}/ui/extension/${this.extensionId}/icon`);
    this.checkCacheControl(response);
    if (shouldBePng === false)
    {
      expect(response.status).toEqual(HttpCodes.NOT_FOUND);
      return;
    }
    expect(response.status).toEqual(HttpCodes.OK);
    const blob = await response.blob();
    expect(blob.type).toEqual("image/png");
    const buffer = Buffer.from((await blob.arrayBuffer()));
    const metadata = await readMetadata(buffer);
    expect(metadata.width).toEqual(64);
    expect(metadata.height).toEqual(64);
    expect(metadata.format).toEqual("PNG");
  }

}

export class ExtensionBuilder extends ExtensionBasisBuilder
{

  static createManifestArchive(manifest: Manifest, extraFiles?: Record<string, string | Buffer>): Buffer
  {
    const zip = new AdmZip();
    zip.addFile(ExtensionRegistry.manifestFileName, Buffer.from(stringify(manifest), "utf8"));
    if (extraFiles !== undefined)
    {
      for (const [ fileName, content ] of Object.entries(extraFiles))
      {
        const fileBuffer = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
        zip.addFile(fileName, fileBuffer);
      }
    }
    return zip.toBuffer();
  }

  static computeGenerateOptions(environment: ManifestRuntimeEnvironment, id?: string, version?: string): ExtensionGenerationOptions
  {
    return {
      id: id ?? `id-${environment}`,
      name: "name",
      version: version ?? "1.0.0",
      author: "author",
      description: "description",
      categories: [ ExtensionCategory.Other ],
      environment
    };
  }

  static readonly dummyExecution: ManifestExecution =
    {
      executable: ExtensionBuilder.nodeExecutable,
      arguments: [ "--eval", "console.info('Started'); setTimeout(() => {}, 1_000_000);" ]
    };

  static readonly javaScriptFileName = "main.js";

  readonly checker: ExtensionChecker;

  readonly extensionId: string;

  readonly extensionName: string;

  readonly extensionVersion: string;

  readonly categories: ExtensionCategory[];

  readonly author: string;

  readonly extensionDirectoryPath: string;

  private readonly touchedFileName = "touched.txt";

  readonly touchedFilePath: string;

  private readonly startedFileName: string;

  readonly startedFilePath: string;

  readonly installedListener: ListenerMock;

  readonly processStartedListener: ListenerMock;

  readonly errorListener: ListenerMock;

  constructor(private readonly base: Base, isPrepareDirectory?: boolean, startedFileName?: string, extensionId?: string, extensionName?: string, extensionVersion?: string, categories: ExtensionCategory[] = [ ExtensionCategory.Other ], author: string = "Author")
  {
    super();
    this.extensionId = extensionId ?? (`id-${Math.round(Math.random() * 1_000_000)}`);
    this.checker = new ExtensionChecker(this.base, this.extensionId);
    this.extensionName = extensionName ?? "Test";
    this.extensionVersion = extensionVersion ?? `1.${Math.round(Math.random() * 10)}.0`;
    this.categories = categories;
    this.author = author;
    this.extensionDirectoryPath = path.join(paths.installedExtensionsDirectoryPath, this.extensionId);
    this.touchedFilePath = path.join(this.extensionDirectoryPath, this.touchedFileName);
    this.startedFileName = startedFileName === undefined ? "started.txt" : startedFileName;
    this.startedFilePath = path.join(this.extensionDirectoryPath, this.startedFileName);
    if (isPrepareDirectory === true)
    {
      this.base.prepareEmptyDirectory(this.extensionId, path.join(this.extensionDirectoryPath, ".."));
    }
    this.installedListener = this.base.registerEventListener(EventEntity.Extension, ExtensionEventAction.Installed);
    this.processStartedListener = this.base.registerEventListener(EventEntity.Extension, ExtensionEventAction.Process, ActionState.Started);
    this.errorListener = this.base.registerEventListener(EventEntity.Extension, ExtensionEventAction.Error);
  }

  computeSimpleManifest(javascriptFilePath?: string, viaNode?: boolean, willNotRespondToTermination?: boolean, processStartedExecutable ?: string, javaScriptCode?: string, settings?: Record<string, any>, ui?: ManifestUserInterface, environmentVariable?: string): Manifest
  {
    const nodeScriptCode = javaScriptCode ?? this.base.computeExtensionJavaScriptCode(this.startedFileName, willNotRespondToTermination === true, environmentVariable);
    if (javascriptFilePath !== undefined)
    {
      fs.writeFileSync(javascriptFilePath, nodeScriptCode);
    }
    return this.computeWithInstructionsManifest([
      {
        events: [ ManifestEvent.ProcessStarted ],
        execution:
          {
            // In case of the "--eval" CLI option, we need to run Node.js go through a shell intermediate process, otherwise the spawn Node.js process exits immediately
            executable: processStartedExecutable ?? (viaNode === true ? "${node}" : (javascriptFilePath !== undefined ? ExtensionBuilder.nodeExecutable : "${shell}")),
            arguments: javascriptFilePath !== undefined ? [ javascriptFilePath ] : [ ExtensionBuilder.nodeExecutable, "--eval", `"${nodeScriptCode}"` ]
          }
      },
      {
        events: [ ManifestEvent.ImageCreated ],
        execution:
          {
            executable: "${shell}",
            arguments: os.platform() === "win32" ? [ "echo", ".>", `"${this.touchedFileName}"` ] : [ "touch", `"${this.touchedFileName}"` ]
          }
      }
    ], this.extensionVersion, this.extensionName, "A test extension.", settings, ui);
  }

  computeStartedManifest(entity: CommandEntity = CommandEntity.Image, commands?: ManifestExtensionCommand[], throttlingDurationInMilliseconds?: number): Manifest
  {
    const throttableEvents = [ ManifestEvent.ImageCreated, ManifestEvent.ImageUpdated, ManifestEvent.ImageDeleted, ManifestEvent.ImageComputeFeatures, ManifestEvent.ImageComputeTags, ManifestEvent.TextComputeEmbeddings, entity == CommandEntity.Image ? ManifestEvent.ImageRunCommand : ManifestEvent.ProcessRunCommand ];
    return this.computeWithInstructionsManifest([
      {
        events: [ ManifestEvent.ProcessStarted, ...throttableEvents ],
        throttlingPolicies:
          [
            {
              events: throttableEvents,
              maximumCount: 1,
              durationInMilliseconds: Math.round(throttlingDurationInMilliseconds ?? Core.fastestIntervalInMilliseconds)
            }
          ],
        capabilities: [ new ManifestCapability(ManifestCapabilityId.ImageTags), new ManifestCapability(ManifestCapabilityId.ImageFeatures), new ManifestEmbeddingsCapability(ManifestCapabilityId.TextEmbeddings) ],
        execution:
          {
            executable: ExtensionBuilder.nodeExecutable,
            arguments: [ ExtensionBuilder.startedJsFileName ]
          },
        commands: commands ?? [
          {
            id: entity == CommandEntity.Image ? "logDimensions" : "askForSomething",
            on: { entity },
            parameters: entity == CommandEntity.Image ? undefined : [
              {
                id: "age",
                definition: {
                  type: "integer",
                  title: "Age",
                  description: "What is your age?",
                  minimum: 1,
                  maximum: 128,
                  default: 35
                }
              }
            ],
            specifications: [
              {
                locale: "en",
                label: entity == CommandEntity.Image ? "Logs dimensions" : "Asks the user",
                description: entity == CommandEntity.Image ? "Logs the image dimensions" : "Asks for something from the user"
              }
            ]
          }
        ]
      }
    ]);
  }

  computeWithInstructionsManifest(instructions: ManifestInstructions[], extensionVersion: string = this.extensionVersion, extensionName: string = this.extensionName, extensionDescription: string = "An extension for testing.", settings: Record<string, any> = {
    type: "object",
    properties: {}
  }, ui: ManifestUserInterface | undefined = undefined): Manifest
  {
    return {
      id: this.extensionId,
      version: extensionVersion,
      name: extensionName,
      description: extensionDescription,
      categories: this.categories,
      author: this.author,
      runtimes: [ { environment: ManifestRuntimeEnvironment.Node } ],
      instructions,
      settings,
      ui
    };
  }

  async createRepository(mode: RepositoryMode | undefined = undefined): Promise<Repository>
  {
    const directoryPath = this.base.prepareEmptyDirectory("images", this.base.getWorkingDirectoryPath());
    this.base.imageFeeder.copyImages(directoryPath, [ this.base.imageFeeder.pngImageFileName, this.base.imageFeeder.jpegWithJpegExtensionImageFileName ]);
    const repository = await this.base.createRepository(fileWithProtocol + directoryPath, undefined, undefined, mode);
    if (mode !== RepositoryMode.Disabled)
    {
      await this.base.waitUntilRepositoryReady(repository.id);
    }
    return repository;
  }

  async createRepositoryAndGetImages(mode: RepositoryMode | undefined = undefined): Promise<{
    repository: Repository,
    images: ImageSummary[]
  }>
  {
    const repository = await this.createRepository(mode);
    const result = await this.base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id));
    return { repository, images: result.items };
  }

  async waitUntilExtensionInstalled(): Promise<void>
  {
    await this.base.waitForEvent(this.installedListener, EventEntity.Extension, ExtensionEventAction.Installed, { id: this.extensionId });
  }

  async waitUntilExtensionProcessStarted(): Promise<void>
  {
    await this.base.waitForEvent(this.processStartedListener, EventEntity.Extension, ExtensionEventAction.Process, { id: this.extensionId }, ActionState.Started);
  }

  async checkExtensionRunning(checkStartedFile: boolean = true, checkImageTouchedFile: boolean = true, environment: {
    name: string,
    value: string
  } | undefined = undefined): Promise<void>
  {
    expect(fs.existsSync(this.extensionDirectoryPath)).toEqual(true);
    expect(fs.existsSync(path.join(this.extensionDirectoryPath, "manifest.json"))).toEqual(true);
    const parametersFilePath = path.join(this.extensionDirectoryPath, Base.extensionParametersFileName);
    expect(fs.existsSync(parametersFilePath)).toEqual(true);
    const cacheDirectoryPath = path.join(this.extensionDirectoryPath, ".cache");
    expect(fs.existsSync(cacheDirectoryPath)).toEqual(true);
    expect(fs.lstatSync(cacheDirectoryPath).isSymbolicLink()).toEqual(true);
    const parameters = this.base.readExtensionParameters(this.extensionId);
    expect(parameters.webServicesBaseUrl).toEqual(paths.webServicesBaseUrl);
    expect(parameters.extensionId).toEqual(this.extensionId);
    const apiKey = parameters.apiKey;
    expect(apiKey).toBeDefined();
    if (checkStartedFile === true)
    {
      expect(fs.existsSync(this.startedFilePath)).toEqual(true);
    }
    if (checkImageTouchedFile === true)
    {
      expect(fs.existsSync(this.touchedFilePath)).toEqual(true);
    }
    if (environment !== undefined)
    {
      const filePath = path.join(this.extensionDirectoryPath, `${environment.name}.txt`);
      expect(fs.existsSync(filePath)).toEqual(true);
      const value = fs.readFileSync(filePath, { encoding: "utf8" });
      expect(value).toEqual(environment.value);
    }

    // We make sure that we can invoke the web services via the dedicated API key
    const webServiceRoute = `extension/${this.extensionId}/getSettings`;
    const response = await fetch(`${parameters.webServicesBaseUrl}/${webServiceRoute}`, { headers: { [apiKeyHeaderName]: apiKey } });
    if (response.status !== OK)
    {
      throw new Error(`The '${webServiceRoute}' web service response status is equal to '${response.status}'`);
    }
  }

  async checkExtensionOver(): Promise<void>
  {
    this.deleteStartedFile();
    await this.base.wait();
    this.checkStartedFileNotFound();
  }

  deleteStartedFile(): void
  {
    fs.rmSync(this.startedFilePath);
  }

  checkStartedFileNotFound(): void
  {
    expect(fs.existsSync(this.startedFilePath)).toEqual(false);
  }

  async checkExtensionState(expectedState: ExtensionState): Promise<void>
  {
    await this.checker.checkExtensionState(expectedState);
    expect(fs.existsSync(path.join(this.extensionDirectoryPath, ".paused"))).toEqual(expectedState === ExtensionState.Paused);
  }

  async checkExtensionNotExisting(): Promise<void>
  {
    await this.checker.checkExtensionNotExisting();
  }

  async assessUnpackedExtension(checkStartedFile: boolean): Promise<void>
  {
    // We make sure that it properly started
    await waitForExpect(async () =>
    {
      await this.checkExtensionRunning(checkStartedFile, false);
    });

    await this.checkExtensionState(ExtensionState.Enabled);
    if (checkStartedFile === true)
    {
      this.deleteStartedFile();
      this.checkStartedFileNotFound();
    }
    // We touch the extension manifest file
    const now = new Date();
    const extensionDirectoryPath = path.join(paths.unpackedExtensionsDirectoryPath!, this.extensionId);
    fs.utimesSync(path.join(extensionDirectoryPath, ExtensionRegistry.manifestFileName), now, now);
    // And we make sure that the extension process has been restarted
    await waitForExpect(async () =>
    {
      await this.checkExtensionRunning(checkStartedFile, false);
    });

    await this.checkExtensionState(ExtensionState.Enabled);
    if (checkStartedFile === true)
    {
      this.deleteStartedFile();
      this.checkStartedFileNotFound();
    }
    // We uninstall the extension
    await this.base.getExtensionController().uninstall(this.extensionId);
    // And we make sure that the extension process does not restart
    await this.checkExtensionNotExisting();
    if (checkStartedFile === true)
    {
      await this.base.wait();
      this.checkStartedFileNotFound();
    }
    expect(fs.existsSync(this.extensionDirectoryPath)).toBe(false);
  }

}

// We increase the unit test default time-out duration
jest.setTimeout(Base.defaultTimeoutInMilliseconds);
