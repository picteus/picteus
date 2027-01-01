import path from "node:path";

import {
  type ApplicationMetadata,
  type ApplicationMetadataGeneration,
  type GenerationRecipe,
  type Image,
  type ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  type Repository,
  RepositoryApi,
  type RepositoryApiRepositoryStoreImageRequest
} from "../picteus-ws-client";
import {
  type EnsureExtensionRepositoryOptions,
  type ImageGenerationRequest,
  type SourceImageLocation
} from "../generated/sdkModels";
import { type UiContainer } from "../generated/viewKit";
import { ImagesApiHelper } from "./imagesApiHelper";


export interface StoreImageOptions extends Readonly<Omit<RepositoryApiRepositoryStoreImageRequest, "id" | "body" | "applicationMetadata">>
{

  readonly repositoryId: string;

  readonly bytes: Buffer | Uint8Array | Blob;

  readonly providerJobId?: string;

  readonly generationRequest?: ImageGenerationRequest;

  readonly recipe?: GenerationRecipe;

  readonly applicationMetadataValue?: Record<string, unknown>;

  readonly tags?: string[];

  readonly withSelfTag?: boolean;

  readonly uiContainer?: UiContainer;

  readonly extraFeatures?: ImageFeature[];

}

export class RepositoriesApiHelper
{

  private readonly extensionId: string;

  private readonly defaultRepositoryNameProvider: () => string;

  private readonly repositoryApi: RepositoryApi;

  private readonly imagesHelper: ImagesApiHelper;

  private cachedExtensionRepository?: Repository;

  constructor(
    extensionId: string,
    defaultRepositoryNameProvider: () => string,
    repositoryApi: RepositoryApi,
    imagesHelper: ImagesApiHelper
  )
  {
    this.extensionId = extensionId;
    this.defaultRepositoryNameProvider = defaultRepositoryNameProvider;
    this.repositoryApi = repositoryApi;
    this.imagesHelper = imagesHelper;
  }

  async get(repositoryId: string): Promise<Repository>
  {
    return await this.repositoryApi.repositoryGet({ id: repositoryId });
  }

  async ensureExtensionRepository(options?: EnsureExtensionRepositoryOptions): Promise<Repository>
  {
    if (this.cachedExtensionRepository !== undefined && options?.shouldForceRefresh !== true)
    {
      return this.cachedExtensionRepository;
    }
    const name = options?.name ?? this.defaultRepositoryNameProvider();
    const comment = options?.comment ?? `The ${name} repository`;
    const repository = await this.repositoryApi.repositoryEnsure({
      extensionId: this.extensionId,
      name,
      comment
    });
    this.cachedExtensionRepository = repository;
    return repository;
  }

  async resolveSourceImageLocation(imageIdOrImage: string | Image): Promise<SourceImageLocation>
  {
    const image = typeof imageIdOrImage === "string"
      ? await this.imagesHelper.get(imageIdOrImage)
      : imageIdOrImage;
    const repository = await this.get(image.repositoryId);
    const relativeDirectoryPath = this.extractRelativeDirectoryPath(image.url, repository.url);
    const nameWithoutExtension = path.posix.parse(image.name).name;
    return {
      repository,
      repositoryId: repository.id,
      relativeDirectoryPath,
      nameWithoutExtension
    };
  }

  async storeImage(options: StoreImageOptions): Promise<Image>
  {
    const blob = this.toBlob(options.bytes);
    const applicationMetadataPayload = options.applicationMetadataValue ?? options.recipe;
    const resolvedGeneration = options.generationRequest === undefined
      ? undefined
      : this.buildApplicationMetadataGeneration(options.generationRequest);
    const resolvedJobId = options.generationRequest?.jobId;
    let applicationMetadataJson: string | undefined = undefined;
    if (applicationMetadataPayload !== undefined)
    {
      const applicationMetadata: ApplicationMetadata =
        {
          items: [
            {
              extensionId: this.extensionId,
              ...(resolvedGeneration !== undefined ? { generation: resolvedGeneration } : {}),
              value: applicationMetadataPayload
            }
          ]
        };
      applicationMetadataJson = JSON.stringify(applicationMetadata);
    }

    const storedImage = await this.repositoryApi.repositoryStoreImage({
      id: options.repositoryId,
      body: blob,
      nameWithoutExtension: options.nameWithoutExtension,
      relativeDirectoryPath: options.relativeDirectoryPath,
      collisionStrategy: options.collisionStrategy,
      applicationMetadata: applicationMetadataJson,
      parentId: options.parentId,
      sourceUrl: options.sourceUrl,
      inceptionDate: options.inceptionDate
    });

    const tagsToWrite: string[] = [];
    if (options.withSelfTag === true)
    {
      tagsToWrite.push(this.extensionId);
    }
    if (options.tags !== undefined && options.tags.length > 0)
    {
      tagsToWrite.push(...options.tags);
    }
    if (tagsToWrite.length > 0)
    {
      await this.imagesHelper.ensureTags(storedImage.id, tagsToWrite);
    }

    const combinedExtraFeatures: ImageFeature[] = [
      ...this.buildIdentityFeatures(resolvedJobId, options.providerJobId),
      ...(options.extraFeatures ?? [])
    ];

    if (options.recipe !== undefined)
    {
      await this.imagesHelper.ensureRecipe(storedImage.id, options.recipe, {
        uiContainer: options.uiContainer,
        extraFeatures: combinedExtraFeatures.length > 0 ? combinedExtraFeatures : undefined
      });
    }
    else if (combinedExtraFeatures.length > 0)
    {
      await this.imagesHelper.ensureFeatures(storedImage.id, combinedExtraFeatures);
    }

    return storedImage;
  }

  private buildApplicationMetadataGeneration(
    request: ImageGenerationRequest
  ): ApplicationMetadataGeneration
  {
    const inputSlots = (request.inputSlots ?? []).filter(slot => slot.assets.length > 0);
    return {
      aiModelTechnicalId: request.aiModel.technicalId,
      ...(inputSlots.length > 0 ? { inputSlots } : {})
    };
  }

  private buildIdentityFeatures(jobId?: string, providerJobId?: string): ImageFeature[]
  {
    const entries: Array<readonly [ string, string | undefined ]> =
      [
        [ "jobId", jobId ],
        [ "providerJobId", providerJobId ]
      ];
    const identityFeatures: ImageFeature[] = [];
    for (const [ featureName, featureValue ] of entries)
    {
      if (featureValue !== undefined)
      {
        identityFeatures.push(
          {
            type: ImageFeatureType.Identity,
            format: ImageFeatureFormat.String,
            name: featureName,
            value: featureValue
          }
        );
      }
    }
    return identityFeatures;
  }

  private toBlob(bytes: Buffer | Uint8Array | Blob): Blob
  {
    if (bytes instanceof Blob)
    {
      return bytes;
    }
    return new Blob([ Uint8Array.from(bytes) ]);
  }

  private extractRelativeDirectoryPath(imageUrl: string, repositoryUrl: string): string | undefined
  {
    const normalizedImageUrl = imageUrl.replaceAll("\\", "/");
    const normalizedRepositoryUrl = repositoryUrl.replaceAll("\\", "/").replace(/\/+$/, "");
    const prefix = `${normalizedRepositoryUrl}/`;
    if (normalizedImageUrl.startsWith(prefix) === false)
    {
      return undefined;
    }
    const relativeFilePath = normalizedImageUrl.substring(prefix.length);
    const directoryPath = path.posix.dirname(relativeFilePath);
    if (directoryPath === "." || directoryPath.length === 0)
    {
      return undefined;
    }
    return directoryPath;
  }

}
