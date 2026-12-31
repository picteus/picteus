import { ExtensionApi, ImageApi, RepositoryApi } from "../picteus-ws-client";
import { ExtensionApiHelper } from "./extensionApiHelper";
import { GenerationApiHelper } from "./generationApiHelper";
import { ImagesApiHelper } from "./imagesApiHelper";
import { RepositoriesApiHelper } from "./repositoriesApiHelper";


export {
  ExtensionApiHelper
} from "./extensionApiHelper";
export {
  type BuildGenerationRecipeOptions,
  type BuildGenerationRecipeUiOptions,
  type DownloadedSlotImage,
  GenerationApiHelper,
  type GenerationPromptParameterOptions,
  type OrderedGenerationParameterProperties,
  type PollCheckResult,
  type PollUntilOptions,
  type RecipeUiExtraField,
  type ResolveTargetRepositoryOptions
} from "./generationApiHelper";
export {
  ImagesApiHelper,
  type RecipeFeatureOptions
} from "./imagesApiHelper";
export {
  RepositoriesApiHelper,
  type StoreImageOptions
} from "./repositoriesApiHelper";

export class ApiHelper
{

  readonly images: ImagesApiHelper;

  readonly repositories: RepositoriesApiHelper;

  readonly extension: ExtensionApiHelper;

  readonly generation: GenerationApiHelper;

  constructor(
    extensionId: string,
    defaultRepositoryNameProvider: () => string,
    imageApi: ImageApi,
    repositoryApi: RepositoryApi,
    extensionApi: ExtensionApi
  )
  {
    this.images = new ImagesApiHelper(extensionId, imageApi);
    this.repositories = new RepositoriesApiHelper(extensionId, defaultRepositoryNameProvider, repositoryApi, this.images);
    this.extension = new ExtensionApiHelper(extensionId, extensionApi);
    this.generation = new GenerationApiHelper(this.images, this.repositories);
  }

}
