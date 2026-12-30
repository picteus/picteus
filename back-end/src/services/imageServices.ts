import path from "node:path";
import fs from "node:fs";
import stream from "node:stream";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { ClassConstructor } from "class-transformer";
import { ModuleRef } from "@nestjs/core";
import { forwardRef, Inject, Injectable, StreamableFile } from "@nestjs/common";
import { fdir } from "fdir";
import { SyntaxValidator } from "fast-xml-validator";
import YAML from "yaml";

import { UiContainer } from "@picteus/shared-core";

import {
  Image as PersistedImage,
  ImageFeature as PersistedImageFeature,
  ImageMetadata as PersistedImageMetadata,
  ImageTag as PersistedImageTag,
  Prisma
} from ".prisma/client";
import { ImageFeatureWhereInput } from ".prisma/models/ImageFeature";
import { logger } from "../logger";
import { paths } from "../paths";
import { deepCopy, plainToInstanceViaJSON } from "../utils";
import { computeAttachmentDisposition } from "./utils/downloader";
import { parametersChecker, StringNature } from "./utils/parametersChecker";
import { fileMetadata } from "./utils/fileMetadata";
import { Resizer } from "../resizer";
import { ServiceError } from "../app.exceptions";
import {
  AiModelModality,
  ApplicationMetadata,
  ApplicationMetadataItem,
  Collection,
  computeImageFormatsExtensions,
  ConstantsRegistry,
  Dates,
  ExtensionImageEmbeddings,
  ExtensionImageFeature,
  ExtensionImageFeaturesAttribute,
  ExtensionImageTag,
  ExtensionImageTagsAttribute,
  FieldLengths,
  fileWithProtocol,
  GenerationRecipe,
  Image,
  ImageDimensions,
  ImageDistance,
  ImageDistances,
  ImageEmbedding,
  ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFeatureValue,
  ImageFormat,
  ImageFormats,
  ImageMediaUrl,
  ImageMetadata,
  ImageReferences,
  ImageResizeRender,
  ImageSummary,
  ImageTag,
  IntegerIdType,
  ManifestCapabilityId,
  NumericRange,
  RepositoryLocation,
  RepositoryLocationType,
  RepositoryMode,
  SearchCriteria,
  SearchFeatureComparisonOperator,
  SearchFeatureCondition,
  SearchFeatureLogicalOperator,
  SearchFeatures,
  SearchFeaturesResult,
  SearchFilter,
  SearchImageIdResult,
  SearchImageResult,
  SearchImageSummaryResult,
  SearchMediaUrlResult,
  SearchOriginKind,
  SearchParameters,
  SearchRange,
  SearchSorting,
  SearchSortingProperty,
  SearchTagsResult,
  toFileExtension,
  toFilePath,
  toMimeType
} from "../dtos/app.dtos";
import { Json, toImageFormat } from "../bos";
import { toInstanceAndValidate } from "./utils/classValidatorWrapper";
import { RegularDatabaseService } from "./regularDatabaseService";
import { ImageIdAndDistance, VectorDatabaseAccessor } from "./vectorDatabaseAccessor";
import { EventEntity, ImageEventAction, NotifierService } from "./notifierService";
import { ExtendedManifest, ExtensionRegistry } from "./extensionRegistry";
import { ExtensionAiModelService } from "./extensionAiModelService";
import { ExtensionService } from "./extensionServices";
import { RepositoryService } from "./repositoryService";
import { CollectionService } from "./collectionService";
import { GenerationService } from "./generationService";
import { GenerativeAIService } from "./aiServices";
import { ImageDeclarationManager } from "../threads/managers";
import { RepositoryWatcher } from "./utils/repositoryWatcher";
import {
  computeFormat,
  FormatAndBuffer,
  ImageMiscellaneousMetadata,
  readApplicationMetadata,
  readMetadata,
  removeApplicationMetadata,
  resize,
  stripMetadata as imageStripMetadata,
  supportsApplicationMetadata,
  writeApplicationMetadata
} from "./utils/images";
import { ImageAttachmentService } from "./imageAttachmentService";


const imageWithIncludes = {
  include: {
    metadata: true,
    features: true,
    tags: true,
    repository: { select: { mode: true } }
  }
} satisfies Prisma.ImageDefaultArgs;

type ImageWithIncludes = Prisma.ImageGetPayload<typeof imageWithIncludes>

const featureFieldStringValue = "stringValue";
const featureFieldNumericValue = "numericValue";
type ImageFeatureValueField = "stringValue" | "numericValue";

export class ImageMediaUrlParameters
{

  format?: ImageFormat;

  width?: number;

  height?: number;

  resizeRender?: ImageResizeRender;

}

class ImageMediaUrlComputer
{


  constructor(private readonly parameters: ImageMediaUrlParameters)
  {
  }

  log(): string
  {
    const resizeRender = this.parameters.resizeRender ?? ImageResizeRender.Inbox;
    return `${this.parameters.format === undefined ? "" : ` in '${this.parameters.format}' format`}${this.parameters.width === undefined ? "" : ` with a width of ${this.parameters.width} pixels`}${this.parameters.height === undefined ? "" : ` with a height of ${this.parameters.height} pixels`}${resizeRender === undefined ? "" : ` with a resize render set to '${resizeRender}`}`;
  }

  computeUrl(url: string): string
  {
    const resizeRender = this.parameters.resizeRender ?? ImageResizeRender.Inbox;
    return `${paths.webServicesBaseUrl}/${Resizer.webServerBasePath}?u=${encodeURIComponent(url)}${this.parameters.width === undefined ? "" : ("&w=" + this.parameters.width)}${this.parameters.height === undefined ? "" : ("&h=" + this.parameters.height)}${resizeRender === undefined ? "" : ("&r=" + resizeRender)}${this.parameters.format === undefined ? "" : ("&f=" + this.parameters.format)}`;
  }

}


@Injectable()
export class ImageService
{

  private static readonly CAPTION_DESCRIPTION_AND_COMMENTS_FEATURES_ALLOWED_FORMATS = [ ImageFeatureFormat.STRING, ImageFeatureFormat.MARKDOWN, ImageFeatureFormat.HTML ];

  private static readonly RECIPE_FEATURES_ALLOWED_FORMATS = [ ImageFeatureFormat.JSON, ImageFeatureFormat.UI ];

  public static readonly emptyImageTag = "";

  private static readonly emptyImageFeatureValue = "";

  constructor(private readonly regularDatabaseService: RegularDatabaseService, private readonly vectorDatabaseAccessor: VectorDatabaseAccessor, private readonly notifierService: NotifierService, @Inject(forwardRef(() => ExtensionRegistry)) private readonly extensionsRegistry: ExtensionRegistry, private readonly moduleRef: ModuleRef)
  {
    logger.debug("Instantiating an ImageService");
  }

  async searchForImageIds(parameters: SearchParameters): Promise<SearchImageIdResult>
  {
    const {
      where,
      orderBy,
      take,
      skip
    } = await this.computeRequestParameters("Retrieving the image ids", parameters);
    // We run the read-only findMany and count queries outside of a Prisma $transaction so they do not acquire a SQLite BEGIN IMMEDIATE write lock and block the main thread while worker threads are indexing
    const [ entities, totalCount ] = await Promise.all([
      this.regularDatabaseService.images.findMany({ where, orderBy, take, skip, select: { id: true } }),
      this.regularDatabaseService.images.count({ where })
    ]);
    return new SearchImageIdResult(entities.map(entity => entity.id), totalCount);
  }

  async searchForImageSummaries(parameters: SearchParameters): Promise<SearchImageSummaryResult>
  {
    const {
      where,
      orderBy,
      take,
      skip
    } = await this.computeRequestParameters("Retrieving the image summaries", parameters);
    const [ entities, totalCount ] = await Promise.all([
      this.regularDatabaseService.images.findMany({ where, orderBy, take, skip }),
      this.regularDatabaseService.images.count({ where })
    ]);
    return new SearchImageSummaryResult(entities.map((entity) =>
      this.toDto(ImageSummary, entity, undefined, undefined, undefined)), totalCount);
  }

  async searchForImages(parameters: SearchParameters): Promise<SearchImageResult>
  {
    const {
      where,
      orderBy,
      take,
      skip
    } = await this.computeRequestParameters("Retrieving the images", parameters);
    const [ entities, totalCount ] = await Promise.all([
      this.regularDatabaseService.images.findMany({
        where, orderBy, take, skip,
        include: { metadata: true, features: true, tags: true }
      }),
      this.regularDatabaseService.images.count({ where })
    ]);
    return new SearchImageResult(entities.map((entity) => this.toDto(Image, entity, entity.metadata as PersistedImageMetadata, entity.features, entity.tags)), totalCount);
  }

  async searchForImageFeatures(parameters: SearchParameters, extensionIds?: string[]): Promise<SearchFeaturesResult>
  {
    const {
      where,
      orderBy,
      take,
      skip
    } = await this.computeRequestParameters("Retrieving the image features", parameters);
    extensionIds = this.checkExtensions(extensionIds, false);
    const [ entities, totalCount ] = await Promise.all([
      this.regularDatabaseService.images.findMany({
        where, orderBy, take, skip, select: { id: true, features: true }
      }),
      this.regularDatabaseService.images.count({ where })
    ]);
    return new SearchFeaturesResult(entities.map(entity => new ExtensionImageFeaturesAttribute(entity.id, entity.features.filter(feature => extensionIds === undefined || extensionIds.indexOf(feature.extensionId) !== -1).map(entity => this.extensionFeatureToDto(entity)))), totalCount);
  }

  async searchForImageTags(parameters: SearchParameters, extensionIds?: string[]): Promise<SearchTagsResult>
  {
    const {
      where,
      orderBy,
      take,
      skip
    } = await this.computeRequestParameters("Retrieving the image tags", parameters);
    extensionIds = this.checkExtensions(extensionIds, false);
    const [ entities, totalCount ] = await Promise.all([
      this.regularDatabaseService.images.findMany({
        where, orderBy, take, skip, select: { id: true, tags: true }
      }),
      this.regularDatabaseService.images.count({ where })
    ]);
    return new SearchTagsResult(entities.map(entity => new ExtensionImageTagsAttribute(entity.id, entity.tags.filter(tag => extensionIds === undefined || extensionIds.indexOf(tag.extensionId) !== -1).map(entity => this.extensionTagToDto(entity)))), totalCount);
  }

  async searchForMediaUrls(parameters: SearchParameters, imageMediaUrlParameters: ImageMediaUrlParameters): Promise<SearchMediaUrlResult>
  {
    const computer = new ImageMediaUrlComputer(imageMediaUrlParameters);
    const {
      where,
      orderBy,
      take,
      skip
    } = await this.computeRequestParameters(`Getting the media URLs of the images${computer.log()}`, parameters);
    const [ entities, totalCount ] = await Promise.all([
      this.regularDatabaseService.images.findMany({ where, orderBy, take, skip }),
      this.regularDatabaseService.images.count({ where })
    ]);
    return new SearchMediaUrlResult(entities.map(entity => new ImageMediaUrl(entity.id, computer.computeUrl(entity.url))), totalCount);
  }

  async searchForRunningCapabilities(parameters: SearchParameters, extensionIds?: string[], capabilityIds?: ManifestCapabilityId[]): Promise<void>
  {
    extensionIds = this.checkExtensions(extensionIds, true);
    const actualCapabilityIds = this.checkCapabilities(capabilityIds);
    const imageIds = await this.requestForImageIds(parameters, "Running the capabilities for the image ids of the search parameters");
    const manifests: ExtendedManifest[] = await this.listCapabilityManifests(extensionIds);
    const extensionService: ExtensionService = this.moduleRef.get(ExtensionService);
    for (const imageId of imageIds)
    {
      await this.runCapabilitiesOnImage(imageId, manifests, extensionService, actualCapabilityIds);
    }
  }

  async get(id: string): Promise<Image>
  {
    logger.info(`Getting the image with id '${id}'`);
    const entity: ImageWithIncludes = await this.getPersistedImage(id, true, true, true);
    return this.toDto(Image, entity, entity.metadata as PersistedImageMetadata, entity.features, entity.tags);
  }

  async getImageByUrl(url: string): Promise<Image>
  {
    logger.info(`Getting the image with URL '${url}'`);
    const entity = await this.regularDatabaseService.images.findFirst({
      where: { url },
      include: { metadata: true, features: true, tags: true, repository: { select: { mode: true } } }
    });
    if (entity === null)
    {
      parametersChecker.throwBadParameter("url", url, `there is no image with id '${url}'`);
    }
    RepositoryService.checkNotDisabled(entity.repositoryId, entity.repository.mode as RepositoryMode);
    return this.toDto(Image, entity as PersistedImage, entity.metadata as PersistedImageMetadata, entity.features, entity.tags);
  }

  async runCapability(id: string, extensionIds?: string[], capabilityIds?: ManifestCapabilityId[]): Promise<Image>
  {
    logger.info(`Running the capabilities on the image with id '${id}'`);
    extensionIds = this.checkExtensions(extensionIds, true);
    const actualCapabilityIds = this.checkCapabilities(capabilityIds);
    await this.getPersistedImage(id, false, false, false);
    const manifests: ExtendedManifest[] = await this.listCapabilityManifests(extensionIds);
    const extensionService: ExtensionService = this.moduleRef.get(ExtensionService);
    await this.runCapabilitiesOnImage(id, manifests, extensionService, actualCapabilityIds);
    const entity: ImageWithIncludes = await this.getPersistedImage(id, true, true, true);
    return this.toDto(Image, entity, entity.metadata as PersistedImageMetadata, entity.features, entity.tags);
  }

  async modify(id: string, buffer: Buffer): Promise<Image>
  {
    logger.info(`Modifying the image with id '${id}'"}`);
    this.checkImageBinaryWeight(buffer);
    const entity = await this.getPersistedImage(id, false, false, false);
    let updatedImageFormat;
    try
    {
      updatedImageFormat = await computeFormat(buffer);
    }
    catch (error)
    {
      parametersChecker.throwBadParameterError(`The provided file is not a supported image. Reason: '${(error as Error).message}'`);
    }
    const imageFormat = toImageFormat(entity.format);
    if (updatedImageFormat !== imageFormat)
    {
      parametersChecker.throwBadParameterError(`Cannot change the image format '${imageFormat}' into '${updatedImageFormat}'`);
    }
    const repositoryEntity = await this.moduleRef.get(RepositoryService).getRepository(entity.repositoryId);
    const filePath = toFilePath(entity.url);
    const repositoryDirectoryPath = toFilePath(repositoryEntity.url);
    return await this.replaceImageFile<Image>(entity.repositoryId, repositoryDirectoryPath, filePath, buffer, async () =>
    {
      const imageDeclarationManager = new ImageDeclarationManager(1);
      try
      {
        const imageId = (await imageDeclarationManager.updateImage({ repositoryId: repositoryEntity.id, filePath })).id;
        return await this.get(imageId);
      }
      finally
      {
        await imageDeclarationManager.destroy();
      }
    });
  }

  async delete(id: string, shouldDeleteFile: boolean): Promise<void>
  {
    logger.info(`Deleting the image with id '${id}'${shouldDeleteFile === true ? " and its back-end file" : ""}`);
    const entity = await this.getPersistedImage(id, false, false, false);
    const repositoryEntity = await this.moduleRef.get(RepositoryService).getRepository(entity.repositoryId);
    if (shouldDeleteFile === true)
    {
      if (repositoryEntity.type !== RepositoryLocationType.File)
      {
        parametersChecker.throwBadParameterError(`Cannot delete an image belonging to a repository with a type different from '${RepositoryLocationType.File}'`);
      }
      const filePath = toFilePath(entity.url);
      if (fs.existsSync(filePath) === true)
      {
        const repositoryDirectoryPath = toFilePath(repositoryEntity.url);
        return await RepositoryWatcher.ignore<void>(entity.repositoryId, [ path.relative(repositoryDirectoryPath, filePath) ], async () =>
        {
          fs.rmSync(filePath);
          await this.deletePersistedImage(id);
        });
      }
    }
    await this.deletePersistedImage(id);
  }

  async deletePersistedImage(id: string): Promise<void>
  {
    // We delete the image embeddings
    await this.vectorDatabaseAccessor.deleteImagesEmbeddings([ id ]);
    // We remove the image from collections
    await this.moduleRef.get(CollectionService).clearFromOrigin(SearchOriginKind.Images, id);
    await this.regularDatabaseService.images.delete({ where: { id } });
    this.notifierService.emit(EventEntity.Image, ImageEventAction.Deleted, undefined, { id });
  }

  async renamePersistedImage(id: string, filePath: string): Promise<void>
  {
    await this.regularDatabaseService.images.update({
      where: { id },
      data: { name: path.basename(filePath), url: fileWithProtocol + filePath }
    });
    this.notifierService.emit(EventEntity.Image, ImageEventAction.Renamed, undefined, { id });
  }

  async download(id: string, format: ImageFormat | undefined = undefined, width: number | undefined = undefined, height: number | undefined = undefined, resizeRender: ImageResizeRender | undefined = ImageResizeRender.Inbox, stripMetadata: boolean = false): Promise<StreamableFile>
  {
    logger.info(`Downloading the image with id '${id}'${format === undefined ? "" : ` in '${format}' format`}${width === undefined ? "" : ` with a width of ${width} pixels`}${height === undefined ? "" : ` with a height of ${height} pixels`}${resizeRender === undefined ? "" : ` with a resize render set to '${resizeRender}`} ${stripMetadata === true ? "without its metadata" : "with its metadata"}`);
    const requiresResize = width !== undefined || height !== undefined;
    if (requiresResize === true && stripMetadata === false)
    {
      parametersChecker.throwBadParameter("stripMetadata", stripMetadata + "", "it must be set to 'true' when the 'width' or 'height' parameter is defined");
    }
    const entity = await this.getPersistedImage(id, false, false, false);
    const originalFormat = toImageFormat(entity.format);
    const requestedFormat = format ?? originalFormat;
    if (requestedFormat !== originalFormat && stripMetadata === false)
    {
      parametersChecker.throwBadParameter("stripMetadata", stripMetadata + "", "it must be set to 'true' when the 'format' parameter is different from the original image format");
    }
    const mimeType = toMimeType(requestedFormat);
    const filePath = toFilePath(entity.url);
    const imageEntity = "file '" + filePath + "'";
    let readable: stream.Readable;
    if (requestedFormat !== originalFormat || requiresResize === true)
    {
      const formatAndBuffer = await resize(imageEntity, filePath, requestedFormat, width, height, resizeRender, undefined, undefined, false, stripMetadata === false);
      readable = stream.Readable.from(formatAndBuffer.buffer);
    }
    else if (stripMetadata === false)
    {
      readable = fs.createReadStream(filePath);
    }
    else
    {
      const buffer = await fs.promises.readFile(filePath);
      const strippedBuffer = await imageStripMetadata(buffer, requestedFormat);
      readable = stream.Readable.from(strippedBuffer);
    }

    const requestedExtension = toFileExtension(requestedFormat);
    const originalExtension = path.extname(entity.name);
    const fileName = (originalExtension === "" ? (entity.name + ".") : (entity.name.substring(0, entity.name.length - originalExtension.length + 1))) + requestedExtension;
    return new StreamableFile(readable, { type: mimeType, disposition: computeAttachmentDisposition(fileName) });
  }

  async mediaUrl(id: string, imageMediaUrlParameters: ImageMediaUrlParameters): Promise<ImageMediaUrl>
  {
    const computer = new ImageMediaUrlComputer(imageMediaUrlParameters);
    logger.info(`Getting the media URL of the image with id '${id}'${computer.log()}`);
    const entity = await this.getPersistedImage(id, false, false, false);
    return new ImageMediaUrl(entity.id, computer.computeUrl(entity.url));
  }

  async getMetadata(id: string): Promise<ImageMetadata>
  {
    logger.info(`Getting the metadata for the image with id '${id}'`);
    const entity: ImageWithIncludes = await this.getPersistedImage(id, true, false, false);
    return plainToInstanceViaJSON(ImageMetadata, this.metadataToDto(entity.metadata!));
  }

  async getApplicationMetadata(id: string): Promise<ApplicationMetadata>
  {
    logger.info(`Getting the application metadata for the image with id '${id}'`);
    const entity = await this.getPersistedImage(id, false, false, false);
    const imageFormat = toImageFormat(entity.format);
    if (supportsApplicationMetadata(imageFormat) === false)
    {
      parametersChecker.throwBadParameter("id", id, `image format '${imageFormat}' is not supported for application metadata`);
    }
    const filePath = toFilePath(entity.url);
    const rawMetadata = await readApplicationMetadata(filePath, imageFormat);
    if (rawMetadata === undefined)
    {
      return new ApplicationMetadata([]);
    }
    try
    {
      return await this.moduleRef.get(SearchService).computeApplicationMetadata(rawMetadata, false);
    }
    catch (error)
    {
      const message = `Could not parse the application metadata of the image in file '${filePath}'. Reason: '${(error as Error).message}'`;
      parametersChecker.throwInternalError(message);
    }
  }

  async setApplicationMetadata(id: string, extensionId: string, values: (GenerationRecipe | Json)[]): Promise<void>
  {
    logger.info(`${Array.isArray(values) === true && values.length === 0 ? "Removing" : "Setting"} the application metadata for the image with id '${id}' and the extension with id '${extensionId}'`);
    this.checkExtension(extensionId);
    const entity = await this.getPersistedImage(id, false, false, false);
    const repositoryEntity = await this.moduleRef.get(RepositoryService).getRepository(entity.repositoryId);
    RepositoryService.checkOperable(repositoryEntity);
    if (repositoryEntity.type !== RepositoryLocationType.File)
    {
      parametersChecker.throwBadParameterError(`Cannot modify the application metadata of an image belonging to a repository with a type different from '${RepositoryLocationType.File}'`);
    }
    const imageFormat = toImageFormat(entity.format);
    const applicationMetadataParameterName = "applicationMetadata";
    if (supportsApplicationMetadata(imageFormat) === false)
    {
      parametersChecker.throwBadParameter(applicationMetadataParameterName, undefined, `image format '${imageFormat}' is not supported for application metadata`);
    }

    if (Array.isArray(values) === false)
    {
      parametersChecker.throwBadParameter(applicationMetadataParameterName, undefined, "it does not comply with the application metadata schema");
    }

    const searchService = this.moduleRef.get(SearchService);
    let validatedItems: ApplicationMetadataItem[] = [];
    if (values.length > 0)
    {
      try
      {
        const plainItems = values.map(value => ({ extensionId, value: deepCopy<Json>(value) }));
        validatedItems = (await searchService.computeApplicationMetadata({ items: plainItems }, true)).items;
      }
      catch (_error)
      {
        parametersChecker.throwBadParameter(applicationMetadataParameterName, undefined, "it does not comply with the application metadata schema");
      }
    }

    const filePath = toFilePath(entity.url);
    const repositoryDirectoryPath = toFilePath(repositoryEntity.url);
    const currentBuffer = await fs.promises.readFile(filePath);
    const previousMetadataJson = await readApplicationMetadata(currentBuffer, imageFormat);
    let previousItems: ApplicationMetadataItem[] = [];
    if (previousMetadataJson !== undefined)
    {
      try
      {
        previousItems = (await searchService.computeApplicationMetadata(previousMetadataJson, false)).items;
      }
      catch (error)
      {
        logger.warn(`Could not parse the existing application metadata of the image in file '${filePath}'. Reason: '${(error as Error).message}'`, error);
      }
    }

    const nextItems: ApplicationMetadataItem[] = [];
    let replaced = false;
    for (const previousItem of previousItems)
    {
      if (previousItem.extensionId === extensionId)
      {
        if (replaced === false)
        {
          nextItems.push(...validatedItems);
          replaced = true;
        }
      }
      else
      {
        nextItems.push(previousItem);
      }
    }
    if (validatedItems.length > 0 && replaced === false)
    {
      nextItems.push(...validatedItems);
    }

    const previousPlainItems = deepCopy(previousItems);
    const nextPlainItems = deepCopy(nextItems);
    if (isDeepStrictEqual(previousPlainItems, nextPlainItems) === true)
    {
      return;
    }

    const updatedBuffer = nextItems.length === 0 ? await removeApplicationMetadata(currentBuffer, imageFormat) : await writeApplicationMetadata(currentBuffer, imageFormat, new ApplicationMetadata(nextItems));
    await this.replaceImageFile<void>(entity.repositoryId, repositoryDirectoryPath, filePath, updatedBuffer, async () =>
    {
      const details = await searchService.computeImageDetails(filePath, entity.sourceUrl ?? undefined);
      const metadataUpdate =
        {
          all: details.metadata.all ?? null,
          exif: details.metadata.exif ?? null,
          icc: details.metadata.icc ?? null,
          iptc: details.metadata.iptc ?? null,
          xmp: details.metadata.xmp ?? null,
          tiffTagPhotoshop: details.metadata.tiffTagPhotoshop ?? null,
          others: details.metadata.others ?? null
        };
      await this.regularDatabaseService.images.update({
        where: { id },
        data: {
          internalId: details.internalId,
          sizeInBytes: details.sizeInBytes,
          fileCreationDate: new Date(details.fileDates.creationDate),
          fileModificationDate: new Date(details.fileDates.modificationDate),
          metadata: {
            upsert: {
              create: metadataUpdate,
              update: metadataUpdate
            }
          }
        }
      });
    });
    this.notifierService.emit(EventEntity.Image, ImageEventAction.Updated, undefined, { id });
  }

  async getFeatures(id: string, extensionId: string): Promise<ImageFeature[]>
  {
    logger.info(`Getting the features for the image with id '${id}' and the extension with id '${extensionId}'`);
    this.checkExtension(extensionId);
    await this.getPersistedImage(id, false, false, false);
    const entities = await this.regularDatabaseService.imageFeature.findMany({
      where: {
        extensionId,
        imageId: id,
        NOT: { AND: { stringValue: ImageService.emptyImageFeatureValue, numericValue: null } }
      },
      orderBy: { id: "asc" }
    });
    return entities.map(this.featureToDto.bind(this));
  }

  async getAllFeatures(id: string): Promise<ExtensionImageFeature []>
  {
    logger.info(`Getting the features for the image with id '${id}' for all extensions`);
    await this.getPersistedImage(id, false, false, false);
    const entities = await this.regularDatabaseService.imageFeature.findMany({
      where: { imageId: id, NOT: { AND: { stringValue: ImageService.emptyImageFeatureValue, numericValue: null } } },
      orderBy: { id: "asc" }
    });
    return entities.map(this.extensionFeatureToDto.bind(this));
  }

  async setFeatures(id: string, extensionId: string, features: ImageFeature[], isEnsure: boolean): Promise<void>
  {
    logger.info(`${isEnsure === true ? "Ensuring" : "Setting"} the features for the image with id '${id}', the extension with id '${extensionId}'`);
    await this.getPersistedImage(id, false, false, false);
    this.checkExtension(extensionId);
    if (isEnsure === true && features.length === 0)
    {
      parametersChecker.throwBadParameterError("The features must contain at least one tag when the 'isEnsure' parameter is set to 'true'");
    }
    if (features.length > ExtensionImageTag.PER_EXTENSION_FEATURES_MAXIMUM)
    {
      parametersChecker.throwBadParameterError(`The features exceeds the maximum amount of items, which is ${ExtensionImageTag.PER_EXTENSION_FEATURES_MAXIMUM}`);
    }
    for (let index = 0; index < features.length; index++)
    {
      const imageFeature = features[index];
      parametersChecker.checkString(`[${index}].name`, imageFeature.name, FieldLengths.l128, StringNature.TechnicalRelaxed, true);
      if (typeof imageFeature.value === "string")
      {
        parametersChecker.checkString(`[${index}].value`, imageFeature.value, FieldLengths.l512k, StringNature.Free);
      }
    }

    const checkValueIsString = (index: number, feature: ImageFeature): string =>
    {
      if (typeof feature.value !== "string")
      {
        parametersChecker.throwBadParameter(`[${index}].value`, undefined, "it should be a string");
      }
      return feature.value as string;
    };

    const checkValueIsJson = (index: number, feature: ImageFeature): Json =>
    {
      const string = checkValueIsString(index, feature);
      try
      {
        // We make sure that the string is a valid JSON content
        return JSON.parse(string);
      }
      catch (error)
      {
        parametersChecker.throwBadParameter(`[${index}].value`, undefined, "it should be a well-formed JSON content");
      }
    };

    const toKeepAttachmentIds: number[] = [];
    for (let index = 0; index < features.length; index++)
    {
      const feature = features[index];
      const type = feature.type;
      const format = feature.format;

      // We first check that the feature type is compatible with the provided format
      if ((type === ImageFeatureType.CAPTION || type === ImageFeatureType.DESCRIPTION || type === ImageFeatureType.COMMENT) && ImageService.CAPTION_DESCRIPTION_AND_COMMENTS_FEATURES_ALLOWED_FORMATS.includes(format) == false)
      {
        parametersChecker.throwBadParameter(`[${index}].format`, format, `it should be one of ${parametersChecker.stringify(ImageService.CAPTION_DESCRIPTION_AND_COMMENTS_FEATURES_ALLOWED_FORMATS)} when the feature type is '${type}'`);
      }
      else if (type === ImageFeatureType.RECIPE && ImageService.RECIPE_FEATURES_ALLOWED_FORMATS.includes(format) == false)
      {
        parametersChecker.throwBadParameter(`[${index}].format`, format, `it should be one of ${parametersChecker.stringify(ImageService.RECIPE_FEATURES_ALLOWED_FORMATS)} when the feature type is '${type}'`);
      }

      // Then, we check that the feature value is compatible with the declared format
      const value = feature.value;
      const parameterName = `[${index}].value`;
      if (format === ImageFeatureFormat.INTEGER)
      {
        if (typeof value !== "number" || Number.isInteger(value) === false)
        {
          parametersChecker.throwBadParameter(parameterName, undefined, "it should be an integer");
        }
      }
      else if (format === ImageFeatureFormat.FLOAT)
      {
        if (typeof value !== "number")
        {
          parametersChecker.throwBadParameter(parameterName, undefined, "it should be a float");
        }
      }
      else if (format === ImageFeatureFormat.BOOLEAN)
      {
        if (typeof value !== "boolean")
        {
          parametersChecker.throwBadParameter(parameterName, undefined, "it should be a boolean");
        }
      }
      else if (format === ImageFeatureFormat.STRING)
      {
        if (typeof value !== "string")
        {
          parametersChecker.throwBadParameter(parameterName, undefined, "it should be a string");
        }
      }
      else if (format === ImageFeatureFormat.MARKDOWN)
      {
        checkValueIsString(index, feature);
        // TODO: find a way to validate the Markdown content
        // try
        // {
        //   await marked.parse(feature.value, { async: true, silent: false });
        // }
        // catch (error)
        // {
        //   parametersChecker.throwBadParameter(`[${index}].value`, feature.value, "it should be a well-formed Markdown content");
        // }
      }
      else if (format === ImageFeatureFormat.JSON)
      {
        const json: Json = checkValueIsJson(index, feature);
        if (type === ImageFeatureType.RECIPE)
        {
          // In the case of a recipe, we check that the value respects the expected schema
          const result = await toInstanceAndValidate(GenerationRecipe, json, true, true);
          if ("error" in result)
          {
            parametersChecker.throwBadParameter(parameterName, undefined, "it does not comply with the recipe schema");
          }
        }
      }
      else if (format === ImageFeatureFormat.YAML)
      {
        const string = checkValueIsString(index, feature);
        try
        {
          YAML.parse(string, { uniqueKeys: true, logLevel: "warn", strict: true, prettyErrors: false });
        }
        catch (error)
        {
          parametersChecker.throwBadParameter(`[${index}].value`, undefined, "it should be a well-formed YAML content");
        }
      }
      else if (format === ImageFeatureFormat.XML)
      {
        const string = checkValueIsString(index, feature);
        try
        {
          SyntaxValidator.validate(string);
        }
        catch (_error)
        {
          parametersChecker.throwBadParameter(parameterName, string, "it should be a well-formed XML content");
        }
      }
      else if (format === ImageFeatureFormat.BINARY)
      {
        const string = checkValueIsString(index, feature);
        let entity: { id: number, imageId: string, extensionId: string };
        try
        {
          entity = (await this.moduleRef.get(ImageAttachmentService).checkAttachmentUri(string, true)).entity;
        }
        catch (error)
        {
          if (error instanceof ServiceError)
          {
            throw error;
          }
          parametersChecker.throwBadParameter(parameterName, string, (error as Error).message);
        }
        if (entity.imageId !== id)
        {
          parametersChecker.throwBadParameter(parameterName, string, `the attachment with that URI is not bound to the image with id '${id}'`);
        }
        else if (entity.extensionId !== extensionId)
        {
          parametersChecker.throwBadParameter(parameterName, string, `the attachment with that URI is not bound to the extension with id '${extensionId}'`);
        }
        toKeepAttachmentIds.push(entity.id);
      }
      else if (format === ImageFeatureFormat.UI)
      {
        const json: Json = checkValueIsJson(index, feature);
        try
        {
          UiContainer.parse(json, true);
        }
        catch (error)
        {
          parametersChecker.throwBadParameter(parameterName, undefined, "it does not comply with the UI schema");
        }
      }
    }

    // We remember the existing features, before the modification
    const existingFeatures = await this.regularDatabaseService.imageFeature.findMany({
      where: {
        imageId: id,
        extensionId
      }
    });

    // We need to delete all attachments related to the extension
    const deleteAttachments = this.moduleRef.get(ImageAttachmentService).delete(id, extensionId, toKeepAttachmentIds);

    const actualFeatures = features.length === 0 ? [
      {
        type: ImageFeatureType.OTHER,
        format: ImageFeatureFormat.STRING,
        value: ImageService.emptyImageFeatureValue
      }
    ] : features;
    const createFeatures = this.regularDatabaseService.imageFeature.createMany({
      data: actualFeatures.map((feature) =>
      {
        const value: string | number = typeof feature.value !== "boolean" ? feature.value : (feature.value === true ? 1 : 0);
        let fieldName: ImageFeatureValueField = typeof feature.value === "string" ? featureFieldStringValue : featureFieldNumericValue;
        return {
          imageId: id,
          type: feature.type,
          format: feature.format,
          name: feature.name,
          extensionId: extensionId,
          [fieldName]: value
        };
      })
    });

    let deleteFeatures: Prisma.PrismaPromise<Prisma.BatchPayload> | undefined;
    if (isEnsure === true)
    {
      deleteFeatures = this.regularDatabaseService.imageFeature.deleteMany({
        where: {
          imageId: id,
          extensionId,
          id: { in: existingFeatures.filter(feature => features.find(newFeature => feature.type == newFeature.type && feature.format == newFeature.format && feature.name == newFeature.name) !== undefined).map(feature => feature.id) }
        }
      });
    }
    else
    {
      deleteFeatures = this.regularDatabaseService.imageFeature.deleteMany({ where: { imageId: id, extensionId } });
    }

    await this.regularDatabaseService.prisma.$transaction([ deleteAttachments, deleteFeatures, createFeatures ]);
    this.notifierService.emit(EventEntity.Image, ImageEventAction.FeaturesUpdated, undefined, { id });
  }

  async getTags(id: string, extensionId: string): Promise<ImageTag []>
  {
    logger.info(`Getting the tags for the image with id '${id}' and for the extension with id ${extensionId}`);
    this.checkExtension(extensionId);
    await this.getPersistedImage(id, false, false, false);
    const entities = await this.regularDatabaseService.imageTag.findMany({
      where: { AND: [ { extensionId, imageId: id }, { value: { not: ImageService.emptyImageTag } } ] },
      orderBy: { value: "asc" }
    });
    return entities.map((entity) =>
    {
      return entity.value;
    });
  }

  async getAllTags(id: string): Promise<ExtensionImageTag []>
  {
    logger.info(`Getting the tags for the image with id '${id}' for all extensions`);
    await this.getPersistedImage(id, false, false, false);
    const entities = await this.regularDatabaseService.imageTag.findMany({
      where: { AND: [ { imageId: id }, { value: { not: ImageService.emptyImageTag } } ] },
      orderBy: { value: "asc" }
    });
    return entities.map(entity => this.extensionTagToDto(entity));
  }

  async setTags(id: string, extensionId: string, tags: ImageTag[], isEnsure: boolean): Promise<void>
  {
    logger.info(`${isEnsure === true ? "Ensuring" : "Setting"} the tags for the image with id '${id}' and the extension with id '${extensionId}'`);
    await this.getPersistedImage(id, false, false, true);
    this.checkExtension(extensionId);
    if (isEnsure === true && tags.length === 0)
    {
      parametersChecker.throwBadParameterError("The tags must contain at least one tag when the 'isEnsure' parameter is set to 'true'");
    }
    if (new Set<string>(tags).size !== tags.length)
    {
      parametersChecker.throwBadParameterError("The tags contain duplicate values");
    }
    if (tags.length > ExtensionImageTag.PER_EXTENSION_TAGS_MAXIMUM)
    {
      parametersChecker.throwBadParameterError(`The tags exceeds the maximum amount of items, which is ${ExtensionImageTag.PER_EXTENSION_TAGS_MAXIMUM}`);
    }
    for (let index = 0; index < tags.length; index++)
    {
      parametersChecker.checkString(`tags[${index}]`, tags[index], FieldLengths.l64, StringNature.Tag);
    }

    // We remember the existing tags, before the modification
    const existingEntities = await this.regularDatabaseService.imageTag.findMany({
      where: { imageId: id, extensionId }
    });
    const existingTags = existingEntities.map((entity) =>
    {
      return entity.value;
    });
    const actualTags = tags.length === 0 ? [ ImageService.emptyImageTag ] : tags;
    const newTags = actualTags.filter((tag) =>
    {
      return existingTags.indexOf(tag) === -1;
    });
    await this.regularDatabaseService.imageTag.createMany({
      data: newTags.map((tag) =>
      {
        return {
          imageId: id,
          extensionId,
          value: tag
        };
      })
    });
    const extraneousEntitiesIds: number[] = [];
    if (isEnsure === true)
    {
      const index = existingTags.indexOf(ImageService.emptyImageTag);
      if (tags.length > 0 && index !== -1)
      {
        extraneousEntitiesIds.push(existingEntities[index].id);
      }
    }
    else
    {
      extraneousEntitiesIds.push(...existingEntities.filter((entity) =>
      {
        return actualTags.indexOf(entity.value) === -1;
      }).map((entity) =>
      {
        return entity.id;
      }));
    }
    if (extraneousEntitiesIds.length > 0)
    {
      // We remove the extraneous tags
      await this.regularDatabaseService.imageTag.deleteMany({ where: { id: { in: extraneousEntitiesIds } } });
    }
    this.notifierService.emit(EventEntity.Image, ImageEventAction.TagsUpdated, undefined, { id });
  }

  async getAllRecipes(id: string): Promise<GenerationRecipe []>
  {
    logger.info(`Getting the recipes for the image with id '${id}' for all extensions`);
    await this.getPersistedImage(id, false, false, false);
    const entities = await this.regularDatabaseService.imageFeature.findMany({
      where: { imageId: id, type: ImageFeatureType.RECIPE },
      orderBy: { id: "asc" }
    });
    return entities.map(feature => JSON.parse(feature.stringValue!)).map(feature => plainToInstanceViaJSON(GenerationRecipe, feature));
  }

  async getAllEmbeddings(id: string): Promise<ExtensionImageEmbeddings []>
  {
    logger.info(`Getting all the embeddings for the image with id '${id}'`);
    await this.getPersistedImage(id, false, false, false);
    const extensionIds = await this.vectorDatabaseAccessor.getExtensionIds();
    const extensionImageEmbeddingsArray: ExtensionImageEmbeddings [] = [];
    for (const extensionId of extensionIds)
    {
      const embeddingsArray = await this.vectorDatabaseAccessor.getEmbeddings(id, extensionId);
      extensionImageEmbeddingsArray.push(plainToInstanceViaJSON(ExtensionImageEmbeddings, {
        id: extensionId,
        embeddings: embeddingsArray
      }));
    }
    return extensionImageEmbeddingsArray.sort((entity1, entity2) =>
    {
      return entity1.id.localeCompare(entity2.id);
    });
  }

  async getEmbeddings(id: string, extensionId: string): Promise<ExtensionImageEmbeddings>
  {
    logger.info(`Getting the embeddings for the image with id '${id}' and the extension with id '${extensionId}'`);
    this.checkExtension(extensionId);
    await this.getPersistedImage(id, false, false, false);
    const embeddingsArray = await this.vectorDatabaseAccessor.getEmbeddings(id, extensionId);
    return plainToInstanceViaJSON(ExtensionImageEmbeddings, { id: extensionId, embeddings: embeddingsArray });
  }

  async setEmbeddings(id: string, extensionId: string, embeddings: ImageEmbedding[], isEnsure: boolean = false): Promise<void>
  {
    logger.info(`Setting the embeddings for the image with id '${id}' and the extension with id '${extensionId}'`);
    this.checkExtension(extensionId);
    const entity = await this.getPersistedImage(id, false, false, false);
    if (isEnsure === true && embeddings.length === 0)
    {
      parametersChecker.throwBadParameterError("It must contain at least one embedding when the 'isEnsure' parameter is set to 'true'");
    }
    if (new Set(embeddings.map(embedding => embedding.id)).size !== embeddings.length)
    {
      parametersChecker.throwBadParameterError("The embeddings contains duplicate identifiers");
    }
    if (embeddings.length > ImageEmbedding.PER_EXTENSION_EMBEDDINGS_MAXIMUM)
    {
      parametersChecker.throwBadParameterError(`The embeddings exceeds the maximum amount of items, which is ${ImageEmbedding.PER_EXTENSION_EMBEDDINGS_MAXIMUM}`);
    }
    const existingEmbeddingsArray = await this.vectorDatabaseAccessor.getEmbeddings(id, extensionId);
    for (const embedding of embeddings)
    {
      const embeddingIdentifier = embedding.id;
      if (embedding.values.length > ImageEmbedding.DIMENSION_MAXIMUM)
      {
        // We limit the number of dimensions to avoid performance issues with the vector database
        parametersChecker.throwBadParameterError("The embeddings vector cannot have a dimension larger than " + ImageEmbedding.DIMENSION_MAXIMUM);
      }
      const existingEmbeddings = existingEmbeddingsArray.find(nameAndValues => nameAndValues.id === embeddingIdentifier);
      if (existingEmbeddings !== undefined && embedding.values.length !== existingEmbeddings.values.length)
      {
        parametersChecker.throwBadParameterError(`The embeddings length ${embedding.values.length} is not the expected one ${existingEmbeddings.values.length}`);
      }
    }
    await this.vectorDatabaseAccessor.setEmbeddings(id, entity.repositoryId, extensionId, embeddings, isEnsure);
    this.notifierService.emit(EventEntity.Image, ImageEventAction.EmbeddingsUpdated, undefined, { id });
  }

  async closestImages(id: string, extensionId: string, aiModelTechnicalId: string, count: number): Promise<ImageDistances>
  {
    logger.info(`Getting the ${count} closest image(s) to the image with id '${id}' related to the extension with id '${extensionId}' via the AI model '${aiModelTechnicalId}'`);
    const imageEmbeddings = await this.getEmbeddings(id, extensionId);
    parametersChecker.checkNumber("count", count, 1);
    const targetEmbeddings = imageEmbeddings.embeddings.find(imageEmbedding => imageEmbedding.id === aiModelTechnicalId);
    if (targetEmbeddings === undefined)
    {
      parametersChecker.throwBadParameterError(`There are no embeddings for the image with id '${id}' and the extension with id '${extensionId}' and AI model '${aiModelTechnicalId}'`);
    }
    const imageDistances = await this.closestEmbeddingsImages(extensionId, targetEmbeddings, count + 1);
    return imageDistances.length <= 1 ? [] : imageDistances.slice(1);
  }

  async getCollectionIds(id: string): Promise<IntegerIdType []>
  {
    logger.info(`Getting the identifiers of the collections the image with id '${id}' belongs to`);
    await this.getPersistedImage(id, false, false, false);
    const entities = await this.regularDatabaseService.collections.findMany({
      where: {
        AND: [
          {
            filter: {
              path: "$.origin.kind",
              equals: SearchOriginKind.Images
            }
          }
        ]
      },
      orderBy: { name: "asc" },
      select: { id: true, filter: true }
    });
    return entities.filter((entity) =>
    {
      const filter = entity.filter as Record<string, any>;
      return filter.origin.ids.includes(id);
    }).map(entity => entity.id);
  }

  async getReferences(id: string): Promise<ImageReferences>
  {
    logger.info(`Getting the references to the image with id '${id}'`);
    await this.getPersistedImage(id, false, false, false);

    const [ generationJobIds, childImages, recipeReferencingImageIds ] = await Promise.all(
      [
        this.moduleRef.get(GenerationService).findByAssetId(id),
        this.regularDatabaseService.images.findMany(
          {
            where: { parentId: id },
            select: { id: true }
          }
        ),
        this.findReferencingInRecipeImageIds(id)
      ]
    );

    return new ImageReferences(childImages.map(image => image.id), recipeReferencingImageIds, generationJobIds);
  }

  async closestEmbeddingsImages(extensionId: string, embeddings: ImageEmbedding, count: number): Promise<ImageDistances>
  {
    logger.info(`Getting the ${count} closest image(s) to some embeddings related to the extension with id '${extensionId}'`);
    this.checkExtension(extensionId);
    parametersChecker.checkNumber("count", count, 1);
    const allRepositories = await this.regularDatabaseService.repositories.findMany({
      select: {
        id: true,
        mode: true
      }
    });
    const enabledRepositoryIds = allRepositories.filter(repository => repository.mode !== RepositoryMode.Disabled).map(repository => repository.id);
    if (enabledRepositoryIds.length === 0)
    {
      return [];
    }
    const imageIdAndDistances: ImageIdAndDistance[] = await this.vectorDatabaseAccessor.queryEmbeddings({
      id: extensionId,
      name: embeddings.id
    }, embeddings.values, count, enabledRepositoryIds.length === allRepositories.length ? undefined : enabledRepositoryIds);
    const imageIds: string[] = imageIdAndDistances.map((imageIdAndDistance) =>
    {
      return imageIdAndDistance.imageId;
    });
    const entities = await this.regularDatabaseService.images.findMany({
      where: { id: { in: imageIds }, repository: { mode: { not: RepositoryMode.Disabled } } },
      include: { metadata: false, features: false }
    });
    if (imageIds.length !== entities.length)
    {
      const entitiesIds: string[] = entities.map((entity) =>
      {
        return entity.id;
      });
      const missingImageIds = imageIds.filter((id) =>
      {
        return entitiesIds.indexOf(id) === -1;
      });
      // This should only happen when an image has been deleted while the repository was not watching and should be solved by synchronizing the repository or by synchronizing the extension
      logger.warn(`Could not find the images with ids '${missingImageIds.join("', '")}'`);
    }
    // We need to sort the entities because they are not sorted in the same way as the 'imageIds'
    return entities.sort((entity1, entity2) =>
    {
      return imageIds.indexOf(entity1.id) - imageIds.indexOf(entity2.id);
    }).map((entity) => plainToInstanceViaJSON(ImageDistance, {
      distance: imageIdAndDistances.find(item => item.imageId === entity.id)!.distance,
      image: this.toDto(ImageSummary, entity, undefined, undefined, undefined)
    }));
  }

  async textToImages(text: string, extensionId: string, aiModelTechnicalId: string, count: number): Promise<ImageDistances>
  {
    logger.info(`Getting the ${count} closest image(s) to the text '${text}' related to the extension with id '${extensionId} via the AI model ${aiModelTechnicalId}'`);
    this.checkExtension(extensionId);
    const extensionAiModelService: ExtensionAiModelService = this.moduleRef.get(ExtensionAiModelService);
    const models = await extensionAiModelService.findAiModels(extensionId);
    const aiModel = models.find((model) => model.technicalId === aiModelTechnicalId);
    if (aiModel === undefined)
    {
      parametersChecker.throwBadParameter("aiModelTechnicalId", aiModelTechnicalId, `there is no AI model with that technical identifier for the extension with id '${extensionId}'`);
    }
    if (aiModel.modalities.includes(AiModelModality.ImageEmbeddings) === false || aiModel.modalities.includes(AiModelModality.TextEmbeddings) === false)
    {
      parametersChecker.throwBadParameter("aiModelTechnicalId", aiModelTechnicalId, `the AI model with that technical identifier must declare both the '${AiModelModality.ImageEmbeddings}' and '${AiModelModality.TextEmbeddings}' modalities`);
    }
    const generativeAIService: GenerativeAIService = this.moduleRef.get(GenerativeAIService);
    const embeddings = await generativeAIService.computeTextEmbeddings(text, extensionId, aiModel);
    return await this.closestEmbeddingsImages(extensionId, new ImageEmbedding(aiModelTechnicalId, embeddings), count);
  }

  async computeFormat(buffer: Buffer): Promise<ImageFormat>
  {
    logger.info("Computing the format of an image");
    this.checkImageBinaryWeight(buffer);
    try
    {
      return await computeFormat(buffer);
    }
    catch (error)
    {
      parametersChecker.throwBadParameterError(`The provided file is not a supported image. Reason: '${(error as Error).message}'`);
    }
  }

  async convertInto(format: ImageFormat, quality: NumericRange<1, 100> | undefined, buffer: Buffer): Promise<StreamableFile>
  {
    logger.info(`Converting an image to the '${format}' format`);
    this.checkImageBinaryWeight(buffer);
    if (quality !== undefined && (quality < 1 || quality > 100))
    {
      parametersChecker.throwBadParameter("quality", quality.toString(), "it must be an integer between 1 and 100");
    }
    let formatAndBuffer: FormatAndBuffer;
    try
    {
      formatAndBuffer = await resize("image", buffer, format, undefined, undefined, undefined, quality, undefined, false, false);
    }
    catch (error)
    {
      parametersChecker.throwBadParameterError(`The provided file is not a supported image. Reason: '${(error as Error).message}'`);
    }
    return new StreamableFile(stream.Readable.from(formatAndBuffer.buffer), {
      type: toMimeType(format),
      disposition: computeAttachmentDisposition("image")
    });
  }

  async computeRequestParameters(logPrefix: string, parameters: SearchParameters): Promise<{
    where: Prisma.ImageWhereInput,
    orderBy: Prisma.ImageOrderByWithRelationInput,
    take: number | undefined,
    skip: number | undefined
  }>
  {
    let filter: SearchFilter | undefined;
    if (parameters?.filter !== undefined)
    {
      filter = parameters?.filter;
    }
    else if (parameters?.collectionId !== undefined)
    {
      const collection = await this.regularDatabaseService.collections.findUnique({ where: { id: parameters?.collectionId } });
      if (collection === null)
      {
        parametersChecker.throwBadParameter("collectionId", parameters?.collectionId.toString(), "there is no collection with that id");
      }
      filter = plainToInstanceViaJSON(Collection, collection).filter;
    }
    const origin = filter?.origin;
    const sorting: SearchSorting | undefined = filter?.sorting;
    const repositoryIds = origin?.kind === SearchOriginKind.Repositories ? (await this.moduleRef.get(RepositoryService).list(origin.ids)).map(repository => repository.id) : undefined;
    const imageIds = origin?.kind === SearchOriginKind.Images ? origin.ids : undefined;
    if (imageIds !== undefined && new Set(imageIds).size !== imageIds.length)
    {
      parametersChecker.throwBadParameter("imageIds", imageIds, "an image identifier is repeated");
    }
    const criteria: SearchCriteria | undefined = filter !== undefined ? filter?.criteria : undefined;
    const range: SearchRange | undefined = parameters?.range;
    const keyword = criteria?.keyword;
    const tags = criteria?.tags;
    const features = criteria?.features;
    const properties = criteria?.properties;
    const text = keyword?.text;
    const widthRange = properties?.width;
    const heightRange = properties?.height;
    const weightInBytesRange = properties?.weightInBytes;
    const creationDateRange = properties?.creationDate;
    const modificationDateRange = properties?.modificationDate;
    logger.info(`${logPrefix}${repositoryIds === undefined ? "" : ` with a repository id in list ${parametersChecker.stringify(repositoryIds)}`}` + `${keyword === undefined ? "" : (` containing the text '${text}' present in the ${parametersChecker.stringify([ keyword.inName === false ? "" : "file name", keyword.inFeatures === false ? "" : "features", keyword.inMetadata === false ? "" : "metadata" ].filter(string => string.length > 0))}`)}` + `${tags === undefined ? "" : (`, with the tags ${parametersChecker.stringify(tags.values)}`)}` + `${widthRange === undefined ? "" : (", with " + widthRange.toEntityString("width"))}` + `${heightRange === undefined ? "" : (", with " + heightRange.toEntityString("height"))}` + `${weightInBytesRange === undefined ? "" : (", with " + weightInBytesRange.toEntityString("binary weight"))}` + `${creationDateRange === undefined ? "" : (", with " + creationDateRange.toEntityString("creation date"))}` + `${modificationDateRange === undefined ? "" : (", with " + modificationDateRange.toEntityString("modification date"))}` + (sorting === undefined ? "" : ` sorted by '${sorting.property}' in ${sorting.isAscending === true ? "ascending" : "descending"} order`) + ((range === undefined || range.take === undefined) ? "" : ` with a range of [${range.skip}, ${range.take}]`));

    if (keyword !== undefined && (keyword.inName === false && keyword.inMetadata === false && keyword.inFeatures === false))
    {
      parametersChecker.throwBadParameter("keyword", undefined, "it contains only false properties");
    }
    let orderProperty: keyof Prisma.ImageOrderByWithRelationInput;
    if (sorting === undefined)
    {
      orderProperty = "name";
    }
    else
    {
      const sortingProperty = sorting.property;
      // noinspection FallThroughInSwitchStatementJS
      switch (sortingProperty)
      {
        default:
          parametersChecker.throwBadParameter("sorting.property", sortingProperty, "its value is not handled");
        case SearchSortingProperty.Name:
          orderProperty = "name";
          break;
        case SearchSortingProperty.CreationDate:
          orderProperty = "fileCreationDate";
          break;
        case SearchSortingProperty.ModificationDate:
          orderProperty = "fileModificationDate";
          break;
        case SearchSortingProperty.ImportDate:
          orderProperty = "creationDate";
          break;
        case SearchSortingProperty.UpdateDate:
          orderProperty = "modificationDate";
          break;
        case SearchSortingProperty.BinarySize:
          orderProperty = "sizeInBytes";
          break;
        case SearchSortingProperty.Width:
          orderProperty = "width";
          break;
        case SearchSortingProperty.Height:
          orderProperty = "height";
          break;
      }
    }
    const orderBy: Prisma.ImageOrderByWithRelationInput = { [orderProperty]: (sorting === undefined || sorting.isAscending === undefined || sorting.isAscending === true) ? Prisma.SortOrder.asc : Prisma.SortOrder.desc };
    const keyworkInput: Prisma.ImageWhereInput [] | undefined = (keyword === undefined || text === undefined || text === "") ? undefined : [];
    if (keyword !== undefined && keyworkInput !== undefined)
    {
      if (keyword.inName === true)
      {
        keyworkInput.push({ name: { contains: text } });
      }
      if (keyword.inMetadata === true)
      {
        keyworkInput.push({ metadata: { all: { contains: text } } });
      }
      if (keyword.inFeatures === true)
      {
        keyworkInput.push({ features: { some: { stringValue: { contains: text } } } });
      }
    }
    const tagsFilter: Prisma.ImageTagListRelationFilter | undefined = tags === undefined ? undefined : {};
    if (tags !== undefined && tagsFilter !== undefined)
    {
      tagsFilter.some = { value: { in: tags.values } };
    }
    const featuresFilter: Prisma.ImageFeatureListRelationFilter | undefined = features === undefined ? undefined : {};
    if (features !== undefined && featuresFilter !== undefined)
    {
      const computeLogicalOperator = (operator: SearchFeatureLogicalOperator): "OR" | "AND" | "NOT" => operator === SearchFeatureLogicalOperator.OR ? "OR" : (operator === SearchFeatureLogicalOperator.NOT ? "NOT" : "AND");

      const computeConditionInput = (condition: SearchFeatureCondition): ImageFeatureWhereInput =>
      {
        const format = condition.format;
        const operator = condition.operator;
        const whereInputs: Prisma.ImageFeatureWhereInput[] = [];
        if (condition.extensionId !== undefined)
        {
          whereInputs.push({ extensionId: { equals: condition.extensionId } });
        }
        if (condition.type !== undefined)
        {
          whereInputs.push({ type: { equals: condition.type } });
        }
        whereInputs.push({ format: { equals: format } });
        if (condition.name !== undefined)
        {
          whereInputs.push({ name: { equals: condition.name } });
        }
        let comparisonOperator;
        switch (operator)
        {
          default:
            throw parametersChecker.computeBadParameter("features.condition.operator", operator, "it is not supported");
          case SearchFeatureComparisonOperator.EQUALS:
            comparisonOperator = "equals";
            break;
          case SearchFeatureComparisonOperator.DIFFERENT:
            comparisonOperator = "not";
            break;
          case SearchFeatureComparisonOperator.CONTAINS:
            if (format !== ImageFeatureFormat.STRING && format !== ImageFeatureFormat.JSON && format !== ImageFeatureFormat.XML && format !== ImageFeatureFormat.MARKDOWN && format !== ImageFeatureFormat.HTML)
            {
              parametersChecker.throwBadParameterError(`The '${operator}' operator is not compatible with the '${format}' format`);
            }
            comparisonOperator = "contains";
            break;
          case SearchFeatureComparisonOperator.GREATER_THAN:
          case SearchFeatureComparisonOperator.GREATER_THAN_OR_EQUAL:
          case SearchFeatureComparisonOperator.LESS_THAN:
          case SearchFeatureComparisonOperator.LESS_THAN_OR_EQUAL:
            if (format !== ImageFeatureFormat.INTEGER && format !== ImageFeatureFormat.FLOAT)
            {
              parametersChecker.throwBadParameterError(`The '${operator}' operator is not compatible with the '${format}' format`);
            }
            comparisonOperator = operator === SearchFeatureComparisonOperator.GREATER_THAN ? "gt" : (operator === SearchFeatureComparisonOperator.GREATER_THAN_OR_EQUAL ? "gte" : (operator === SearchFeatureComparisonOperator.LESS_THAN ? "lt" : "lte"));
            break;
        }
        const fieldName: ImageFeatureValueField = (format !== ImageFeatureFormat.INTEGER && format !== ImageFeatureFormat.FLOAT && format !== ImageFeatureFormat.BOOLEAN) ? featureFieldStringValue : featureFieldNumericValue;
        const value: string | number = this.fromDtoToPersistentFeatureValue(condition.value);
        const withNullValue = (operator === SearchFeatureComparisonOperator.DIFFERENT && value === ConstantsRegistry.imageFeatureNullValue) ? null : value;
        whereInputs.push({ [fieldName]: { [comparisonOperator]: withNullValue } });
        return { AND: whereInputs };
      };
      const computeFeaturesInputs = (searchFeatures: SearchFeatures): Prisma.ImageFeatureWhereInput =>
      {
        const whereInputs = searchFeatures.conditions.map(condition => computeConditionInput(condition));
        const logicalOperator = computeLogicalOperator(searchFeatures.operator);
        if (searchFeatures.features !== undefined)
        {
          whereInputs.push(computeFeaturesInputs(searchFeatures.features));
        }
        return { [logicalOperator]: whereInputs };
      };

      const inputs = computeFeaturesInputs(features);
      if (inputs.NOT !== undefined)
      {
        featuresFilter.none = { AND: inputs.NOT };
      }
      else
      {
        featuresFilter.some = inputs;
      }
    }
    const [ widthFilter, heightFilter, weightInBytesFilter ] = [ widthRange, heightRange, weightInBytesRange ].map((range) =>
    {
      const filter: Prisma.IntFilter<"Image"> | undefined = range === undefined ? undefined : {};
      if (range !== undefined && filter !== undefined)
      {
        if (range.minimum !== undefined)
        {
          filter.gte = range.minimum;
        }
        if (range.maximum !== undefined)
        {
          filter.lte = range.maximum;
        }
      }
      return filter;
    });
    const [ creationDateFilter, modificationDateFilter ] = [ creationDateRange, modificationDateRange ].map((range) =>
    {
      const filter: Prisma.DateTimeFilter<"Image"> | undefined = range === undefined ? undefined : {};
      if (range !== undefined && filter !== undefined)
      {
        if (range.minimum !== undefined)
        {
          filter.gte = new Date(range.minimum);
        }
        if (range.maximum !== undefined)
        {
          filter.lte = new Date(range.maximum);
        }
      }
      return filter;
    });
    const where: Prisma.ImageWhereInput =
      {
        id: imageIds === undefined ? undefined : { in: imageIds },
        repositoryId: repositoryIds === undefined ? undefined : { in: repositoryIds },
        repository: { mode: { not: RepositoryMode.Disabled } },
        format: criteria?.formats === undefined ? undefined : { in: criteria?.formats },
        tags: tagsFilter,
        features: featuresFilter,
        width: widthFilter,
        height: heightFilter,
        sizeInBytes: weightInBytesFilter,
        creationDate: creationDateFilter,
        modificationDate: modificationDateFilter,
        AND: { OR: keyworkInput }
      };
    return { where, orderBy, take: range?.take, skip: range?.skip };
  }

  async requestForImageIds(parameters: SearchParameters, logPrefix: string): Promise<string[]>
  {
    const {
      where,
      orderBy,
      skip,
      take
    } = await this.computeRequestParameters(logPrefix, parameters);
    return (await this.regularDatabaseService.images.findMany({
      where, orderBy, skip, take, select: { id: true }
    })).map(entity => entity.id);
  }

  private async getPersistedImage(id: string, withMetadata: boolean = true, withFeatures: boolean = true, withTags: boolean = true): Promise<ImageWithIncludes>
  {
    const entity: ImageWithIncludes | null = await this.regularDatabaseService.images.findUnique({
      where: { id },
      include: {
        metadata: withMetadata,
        features: withFeatures,
        tags: withTags,
        repository: { select: { mode: true } }
      }
    });
    if (entity === null)
    {
      parametersChecker.throwBadParameter("id", id, `there is no image with that identifier`);
    }
    RepositoryService.checkNotDisabled(entity.repositoryId, entity.repository.mode as RepositoryMode);
    return entity;
  }

  private async replaceImageFile<T>(repositoryId: string, repositoryDirectoryPath: string, filePath: string, buffer: Buffer, afterWrite: () => Promise<T>): Promise<T>
  {
    const relativeFilePath = path.relative(repositoryDirectoryPath, filePath);
    const temporaryFilePath = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${randomUUID()}.tmp`);
    const relativeTemporaryFilePath = path.relative(repositoryDirectoryPath, temporaryFilePath);
    return await RepositoryWatcher.ignore<T>(repositoryId, [ relativeFilePath, relativeTemporaryFilePath ], async () =>
    {
      let fileHandle: fs.promises.FileHandle | undefined;
      try
      {
        const mode = fs.existsSync(filePath) === true ? (await fs.promises.stat(filePath)).mode : undefined;
        fileHandle = await fs.promises.open(temporaryFilePath, "w", mode);
        await fileHandle.writeFile(buffer);
        await fileHandle.sync();
        await fileHandle.close();
        fileHandle = undefined;
        await fs.promises.rename(temporaryFilePath, filePath);
      }
      catch (error)
      {
        if (fileHandle !== undefined)
        {
          await fileHandle.close().catch(() => undefined);
        }
        if (fs.existsSync(temporaryFilePath) === true)
        {
          await fs.promises.rm(temporaryFilePath, { force: true }).catch(() => undefined);
        }
        throw error;
      }
      return await afterWrite();
    });
  }

  private async runCapabilitiesOnImage(id: string, manifests: ExtendedManifest[], extensionService: ExtensionService, capabilityIds: ManifestCapabilityId[]): Promise<void>
  {
    for (const manifest of manifests)
    {
      await extensionService.synchronizeImage(manifest, id, capabilityIds);
    }
  }

  private async listCapabilityManifests(extensionIds: string[] | undefined): Promise<ExtendedManifest[]>
  {
    // We only consider the enabled extensions, and optionally restrict them to the requested identifiers
    const manifests: ExtendedManifest[] = await this.extensionsRegistry.list(false);
    return extensionIds === undefined ? manifests : manifests.filter(manifest => extensionIds.indexOf(manifest.id) !== -1);
  }

  private checkExtension(extensionId: string): void
  {
    if (this.extensionsRegistry.exists(extensionId) === false)
    {
      parametersChecker.throwBadParameter("extensionId", extensionId, "that extension is not installed");
    }
  }

  private checkExtensions(extensionIds: string[] | undefined, checkEnabled: boolean): string[] | undefined
  {
    if (extensionIds !== undefined && extensionIds.length === 0)
    {
      extensionIds = undefined;
    }
    if (extensionIds !== undefined)
    {
      for (const extensionId of extensionIds)
      {
        if (this.extensionsRegistry.exists(extensionId) === false)
        {
          parametersChecker.throwBadParameter("extensionIds", undefined, `the extension with id '${extensionId}' does not exist`);
        }
        if (checkEnabled === true)
        {
          if (this.extensionsRegistry.isPaused(extensionId) === true)
          {
            parametersChecker.throwBadParameter("extensionIds", undefined, `the extension with id '${extensionId}' is not enabled`);
          }
        }
      }
    }
    return extensionIds;
  }

  private checkCapabilities(capabilityIds: ManifestCapabilityId[] | undefined): ManifestCapabilityId[]
  {
    if (capabilityIds !== undefined)
    {
      if (capabilityIds.length === 0)
      {
        parametersChecker.throwBadParameter("capabilityIds", capabilityIds, "it cannot be empty");
      }
      return capabilityIds;
    }
    return Object.values(ManifestCapabilityId);
  }

  private checkImageBinaryWeight(buffer: Buffer<ArrayBufferLike>): void
  {
    if (buffer.length > Image.IMAGE_MAXIMUM_BINARY_WEIGHT_IN_BYTES)
    {
      parametersChecker.throwBadParameterError(`The provided image exceeds the maximum allowed binary weight of ${Image.IMAGE_MAXIMUM_BINARY_WEIGHT_IN_BYTES} bytes`);
    }
  }

  private async findReferencingInRecipeImageIds(imageId: string): Promise<string[]>
  {
    const tableIdentifier = Prisma.raw(`"${Prisma.ModelName.ImageFeature}"`);
    const imageIdColumnIdentifier = Prisma.raw(`"${Prisma.ImageFeatureScalarFieldEnum.imageId}"`);
    const typeColumnIdentifier = Prisma.raw(`"${Prisma.ImageFeatureScalarFieldEnum.type}"`);
    const formatColumnIdentifier = Prisma.raw(`"${Prisma.ImageFeatureScalarFieldEnum.format}"`);
    const stringValueColumnIdentifier = Prisma.raw(`"${Prisma.ImageFeatureScalarFieldEnum.stringValue}"`);
    const likePattern = `%${imageId}%`;
    const inputAssetsJsonPath = `$.${"inputAssets" satisfies keyof GenerationRecipe}`;
    const rows = await this.regularDatabaseService.prisma.$queryRaw<{ imageId: string }[]>(
      Prisma.sql`SELECT DISTINCT ${imageIdColumnIdentifier}
                 FROM ${tableIdentifier}
                 WHERE ${typeColumnIdentifier} = ${ImageFeatureType.RECIPE}
                   AND ${formatColumnIdentifier} = ${ImageFeatureFormat.JSON}
                   AND ${stringValueColumnIdentifier} LIKE ${likePattern}
                   AND EXISTS (SELECT 1
                               FROM json_each(${stringValueColumnIdentifier}, ${inputAssetsJsonPath}) AS asset
                               WHERE asset.value = ${imageId})`
    );
    return rows.map(row => row.imageId);
  }

  private toDto<T extends ImageSummary>(type: ClassConstructor<T>, entity: PersistedImage, metadata: PersistedImageMetadata | undefined, features: PersistedImageFeature[] | undefined, tags: PersistedImageTag[] | undefined): T
  {
    let url: string = entity.url;
    {
      // We translate the URL according to the repository mapping paths
      for (const [ key, value ] of paths.repositoryMappingPaths.entries())
      {
        if (url.startsWith(fileWithProtocol + key) === true)
        {
          url = fileWithProtocol + value + url.substring(fileWithProtocol.length + key.length);
          break;
        }
      }
    }
    Object.assign(entity, {
      dimensions: new ImageDimensions(entity.width, entity.height),
      fileDates: new Dates(entity.fileCreationDate.getTime(), entity.fileModificationDate.getTime()),
      uri: entity.url,
      url
    });
    Object.assign(entity, {
      metadata: metadata === undefined ? undefined : this.metadataToDto(metadata)
    });
    Object.assign(entity, {
      features: features === undefined ? undefined : features.filter(feature => !(feature.stringValue == ImageService.emptyImageFeatureValue && feature.numericValue === null)).map(this.extensionFeatureToDto.bind(this))
    });
    Object.assign(entity, {
      tags: tags === undefined ? undefined : tags.filter(tag => tag.value !== ImageService.emptyImageTag).map(tag => new ExtensionImageTag(tag.extensionId, tag.value))
    });
    return plainToInstanceViaJSON(type, entity);
  }

  private featureToDto(feature: PersistedImageFeature): ImageFeature
  {
    return new ImageFeature(feature.type as ImageFeatureType, feature.format as ImageFeatureFormat, feature.name === null ? undefined : feature.name, this.fromPersistentToDtoFeatureValue(feature));
  }

  private extensionFeatureToDto(feature: PersistedImageFeature): ExtensionImageFeature
  {
    return new ExtensionImageFeature(feature.extensionId, feature.type as ImageFeatureType, feature.format as ImageFeatureFormat, feature.name === null ? undefined : feature.name, this.fromPersistentToDtoFeatureValue(feature));
  }

  private extensionTagToDto(tag: PersistedImageTag): ExtensionImageTag
  {
    return new ExtensionImageTag(tag.extensionId, tag.value);
  }

  private metadataToDto(entity: PersistedImageMetadata): ImageMetadata
  {
    return new ImageMetadata(entity?.all ?? undefined, entity?.exif ?? undefined, entity?.icc ?? undefined, entity?.iptc ?? undefined, entity?.xmp ?? undefined, entity?.tiffTagPhotoshop ?? undefined, entity?.others ?? undefined);
  }

  private fromDtoToPersistentFeatureValue(value: ImageFeatureValue): string | number
  {
    return typeof value === "boolean" ? (value === true ? 1 : 0) : value;
  }

  private fromPersistentToDtoFeatureValue(feature: PersistedImageFeature): ImageFeatureValue
  {
    switch (feature.format as ImageFeatureFormat)
    {
      case ImageFeatureFormat.INTEGER:
      case ImageFeatureFormat.FLOAT:
        return feature.numericValue!;
      case ImageFeatureFormat.BOOLEAN:
        return feature.numericValue === 1;
      default:
        return feature.stringValue!;
    }
  }

}

export type SearchFileStats =
  {
    fileDates: Dates,
    internalId: string,
    sizeInBytes: number
  };

type SearchImageDetails =
  Omit<Image, "id" | "repositoryId" | "uri" | "creationDate" | "modificationDate" | "sizeInBytes" | "metadata" | "features" | "tags" | "mimeType">
  & { metadata: ImageMetadata } & SearchFileStats & { applicationMetadata: ApplicationMetadata | undefined };

@Injectable()
export class SearchService
{

  constructor()
  {
    logger.debug("Instantiating a SearchService");
  }

  async listFiles(location: RepositoryLocation): Promise<string[]>
  {
    logger.info(`Listing the files in the location of type '${location.type}' at URL ${location.url}'`);
    const patterns = computeImageFormatsExtensions(ImageFormats).map((extension) =>
    {
      return `./**/*.${extension}`;
    });
    return await new fdir().withFullPaths().glob(...patterns).crawl(location.toFilePath()).withPromise();
  }

  computeImageStats(filePath: string): SearchFileStats
  {
    logger.debug(`Computing the stats for the image in file '${filePath}'`);
    const stats = fs.statSync(filePath);
    return {
      fileDates:
        {
          creationDate: stats.birthtime.getTime(),
          modificationDate: stats.mtime.getTime()
        },
      internalId: stats.ino.toString(),
      sizeInBytes: stats.size
    };
  }

  async computeImageMetadata(filePath: string): Promise<ImageMiscellaneousMetadata>
  {
    logger.debug(`Computing the metadata for the image in file '${filePath}'`);
    return readMetadata(filePath);
  }

  async computeImageDetails(filePath: string, sourceUrl?: string): Promise<SearchImageDetails>
  {
    logger.debug(`Computing the details for the image in file '${filePath}'`);
    const others: Json = {};
    if (process.platform === "darwin")
    {
      let darwinMetadata: Record<string, any>;
      try
      {
        darwinMetadata = await fileMetadata(filePath);
      }
      catch (error)
      {
        logger.warn("Could not access to the metadata of the file '" + filePath + "'. Reason: '" + (error as Error).message + "'");
        darwinMetadata = {};
      }
      const whereFroms: string[] | undefined = darwinMetadata["whereFroms"];
      if (whereFroms !== undefined)
      {
        others.source = whereFroms[whereFroms.length - 1];
      }
    }
    const imageStats = this.computeImageStats(filePath);
    const imageMetadata = await this.computeImageMetadata(filePath);
    const imageFormat = imageMetadata.format;
    const allJsonObject = imageMetadata.all;
    const exifJsonObject = imageMetadata.exif;
    const iccJsonObject = imageMetadata.icc;
    const allValue = JSON.stringify(allJsonObject);
    const exifValue = exifJsonObject === undefined ? undefined : JSON.stringify(exifJsonObject);
    const iccValue = iccJsonObject === undefined ? undefined : JSON.stringify(iccJsonObject);

    const dimensions = { width: imageMetadata.width ?? -1, height: imageMetadata.height ?? -1 };

    const applicationMetadataJson = imageMetadata.applicationMetadata;
    let applicationMetadata;
    if (applicationMetadataJson !== undefined)
    {
      try
      {
        applicationMetadata = await this.computeApplicationMetadata(applicationMetadataJson, false);
      }
      catch (error)
      {
        logger.warn(`Could not parse the application metadata of the image in file '${filePath}'. Reason: '${(error as Error).message}'`, error);
      }
    }

    logger.debug(`The image '${filePath}' format is '${imageFormat}' and its dimensions are (${dimensions.width}x${dimensions.height})`);
    return {
      name: path.basename(filePath),
      format: imageFormat,
      url: fileWithProtocol + filePath,
      sourceUrl,
      fileDates: imageStats.fileDates,
      internalId: imageStats.internalId,
      sizeInBytes: imageStats.sizeInBytes,
      dimensions,
      metadata:
        {
          all: allValue,
          exif: exifValue,
          icc: iccValue,
          iptc: imageMetadata.iptc === undefined ? undefined : JSON.stringify(imageMetadata.iptc),
          xmp: imageMetadata.xmp === undefined ? undefined : JSON.stringify(imageMetadata.xmp),
          tiffTagPhotoshop: imageMetadata.tiffTagPhotoshop,
          others: JSON.stringify(others)
        },
      applicationMetadata
    };
  }

  public async computeApplicationMetadata(applicationMetadataJson: Json, validateMetadata: boolean): Promise<ApplicationMetadata>
  {
    if (validateMetadata === true)
    {
      if (applicationMetadataJson === undefined || applicationMetadataJson === null || Array.isArray(applicationMetadataJson.items) === false)
      {
        throw new Error("Application metadata must define an 'items' array");
      }
      for (let index = 0; index < applicationMetadataJson.items.length; index++)
      {
        const rawValue = applicationMetadataJson.items[index]?.value;
        if (rawValue === undefined || rawValue === null || typeof rawValue !== "object" || Array.isArray(rawValue) === true)
        {
          throw new Error(`Application metadata item at index ${index} must have a JSON object value`);
        }
      }
    }
    const result = await toInstanceAndValidate<ApplicationMetadata>(ApplicationMetadata, applicationMetadataJson, true, validateMetadata);
    if ("error" in result)
    {
      throw result.error.error;
    }
    const applicationMetadata: ApplicationMetadata = result.success;

    // We set back property the "ApplicationMetadataItemFreeValue" items, which have been damaged by the "plainToInstanceViaJSON()" call
    for (let index = 0; index < applicationMetadata.items.length; index++)
    {
      const item = applicationMetadata.items[index];
      if (item.value instanceof GenerationRecipe === false)
      {
        Object.assign(item, { value: applicationMetadataJson.items[index].value });
      }
    }
    return applicationMetadata;
  }

}
