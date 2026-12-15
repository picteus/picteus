import { ExtensionApi, ImageApi, RepositoryApi } from "../picteus-ws-client";
import { ExtensionApiHelper } from "./extensionApiHelper";
import { ImagesApiHelper } from "./imagesApiHelper";
import { RepositoriesApiHelper } from "./repositoriesApiHelper";


export {
  type DeclareAiModelsOptions,
  ExtensionApiHelper,
  type SetAiModelsOptions
} from "./extensionApiHelper";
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
  }

}
