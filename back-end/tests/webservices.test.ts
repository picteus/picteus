import path from "node:path";
import fs from "node:fs";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { HttpStatus } from "@nestjs/common";

import {
  ApiSecretApi,
  ApiSecretType,
  CollectionApi,
  Configuration,
  DefaultConfig,
  DiagnosticConcern,
  DiagnosticSeverity,
  ExtensionApi,
  FetchError,
  ImageApi,
  ImageFeatureFormat,
  ImageFeatureType,
  MiscellaneousApi,
  RepositoryApi,
  SearchOriginNature
} from "@picteus/ws-client";
import { ApiCallError } from "@picteus/internal-extension-sdk";
import { paths } from "../src/paths";
import { Resizer } from "../src/resizer";
import { Base, Core, Defaults } from "./base";
import { ApiScope, AuthenticationGuard } from "../src/app.guards";
import { WebServicesWrapper } from "./webServicesWrapper";
import { randomUUID } from "node:crypto";


describe("WebServices", () =>
{

  const base = new Base(true);

  const unpackedExtensionsDirectoryPath = path.join(Core.temporaryDirectoryPath, `extensions-${randomUUID()}`);

  function computeWrapper(): WebServicesWrapper
  {
    const apiKey = AuthenticationGuard.generateApiKey();
    AuthenticationGuard.masterApiKey = apiKey;
    return new WebServicesWrapper(apiKey);
  }

  beforeAll(async () =>
  {
    await Base.beforeAll();
    paths.requiresApiKey = true;
    paths.unpackedExtensionsDirectoryPath = unpackedExtensionsDirectoryPath;
  });

  beforeEach(async () =>
  {
    await base.beforeEach();
    const apiKey = AuthenticationGuard.generateApiKey();
    AuthenticationGuard.masterApiKey = apiKey;
    DefaultConfig.config = new Configuration({ basePath: paths.webServicesBaseUrl, apiKey });
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    await base.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Base.afterAll();
  });

  test("API secret", async () =>
  {
    const scope = "image:read";
    const apiSecret = await new ApiSecretApi().apisecretCreate({
      name: "main",
      type: ApiSecretType.Key,
      scope
    });
    const additionalMessage = "The request failed and the interceptors did not return an alternative response";

    await expect(async () =>
    {
      await new ApiSecretApi(new WebServicesWrapper(undefined).configuration).apisecretCreate({
        name: "second",
        type: ApiSecretType.Key,
        scope
      });
    }).rejects.toThrow(new FetchError(new ApiCallError({
      status: HttpStatus.UNAUTHORIZED,
      code: 1,
      message: "Missing authentication via the HTTP request header 'X-API-KEY'"
    }), additionalMessage));
    await expect(async () =>
    {
      await new ApiSecretApi(new WebServicesWrapper(apiSecret.value).configuration).apisecretCreate({
        name: "second",
        type: ApiSecretType.Key,
        scope
      });
    }).rejects.toThrow(new FetchError(new ApiCallError({
      status: HttpStatus.FORBIDDEN,
      code: 2,
      message: "Forbidden resource"
    }), additionalMessage));
  });

  test("Miscellaneous.configuration", async () =>
  {
    const miscellaneousApi = await computeWrapper().computeController<MiscellaneousApi>(MiscellaneousApi);
    const configuration = await miscellaneousApi.miscellaneousGetConfiguration({});
    expect(configuration.unpackedExtensionsDirectoryPath).toEqual(unpackedExtensionsDirectoryPath);
  });

  test("Collections", async () =>
  {
    const collectionApi = await computeWrapper().computeController<CollectionApi>(CollectionApi);
    const name = "name";
    const collection = await collectionApi.collectionCreate({
      name,
      comment: "comment",
      searchFilter: { criteria: {} }
    });
    expect(collection.name).toEqual(name);
  });

  test("searchMediaUrls", async () =>
  {
    const imageApi = await computeWrapper().computeController<ImageApi>(ImageApi);
    paths.repositoriesDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName);
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegImageFileName);
    const width = 111;
    const height = 113;
    const resizeRender = "outbox";
    const format = "PNG";
    const result = await imageApi.imageSearchMediaUrl({
      searchParameters: {
        filter: {
          origin: {
            kind: SearchOriginNature.Images,
            ids: [ image.id ]
          }
        }
      },
      format,
      width,
      height,
      resizeRender
    });
    expect(result.totalCount).toEqual(1);
    expect(result.items.length).toEqual(1);
    const imageMediaUrl = result.items[0];
    expect(imageMediaUrl.id).toEqual(image.id);
    expect(imageMediaUrl.url).toEqual(`${paths.webServicesBaseUrl}/${Resizer.webServerBasePath}?u=${encodeURIComponent(image.url)}&w=${width}&h=${height}&r=${resizeRender}&f=${format}`);
  });

  test("Extension permissions", async () =>
  {
    paths.repositoriesDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName);
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegImageFileName, "initial");
    const extension = await base.prepareExtension();
    const extensionId = extension.manifest.id;
    const extensionDirectoryPath = path.join(paths.installedExtensionsDirectoryPath, extensionId);
    const extensionParametersFilePath = path.join(extensionDirectoryPath, Base.extensionParametersFileName);
    const extensionParametersJson = JSON.parse(fs.readFileSync(extensionParametersFilePath, "utf-8"));
    const webServicesWrapper = new WebServicesWrapper(extensionParametersJson["apiKey"]);
    const repositoryApi = await webServicesWrapper.computeController<RepositoryApi>(RepositoryApi);
    const newRepository = await repositoryApi.repositoryEnsure({
      extensionId,
      name: "name"
    });
    await base.waitUntilRepositoryReady(newRepository.id);
    await base.waitUntilRepositoryWatching(newRepository.id);
    const imageApi = await webServicesWrapper.computeController<ImageApi>(ImageApi);
    await imageApi.imageSetTags({ id: image.id, extensionId, requestBody: [ "tag1" ] });
    await imageApi.imageSetFeatures({
      id: image.id,
      extensionId,
      imageFeature: [ {
        type: ImageFeatureType.Other,
        format: ImageFeatureFormat.String,
        name: "name",
        value: "string"
      } ]
    });
    await imageApi.imageSetEmbeddings({
      id: image.id,
      extensionId,
      imageEmbedding: [ { id: "default", values: [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 ] } ]
    });
    const blob = await imageApi.imageDownload({ id: image.id });
    await repositoryApi.repositoryStoreImage({ id: newRepository.id, body: blob });

    const forbiddenError = new FetchError(new ApiCallError({
      status: HttpStatus.FORBIDDEN,
      code: 2,
      message: "Forbidden resource"
    }), "The request failed and the interceptors did not return an alternative response");

    const computeReadOperations = (api: ExtensionApi): (() => Promise<unknown>)[] =>
      [
        () => api.extensionListInformation(),
        () => api.extensionListDiagnostics()
      ];

    const computeWriteOperations = (api: ExtensionApi): (() => Promise<unknown>)[] =>
      [
        () => api.extensionSetInformation({ id: extensionId, information: { content: "Forbidden" } }),
        () => api.extensionDeleteInformation({ id: extensionId }),
        () => api.extensionSetDiagnostics({ id: extensionId, diagnostic: [] }),
        () => api.extensionAppendDiagnostics({
          id: extensionId,
          diagnostic: [ { severity: DiagnosticSeverity.Warning, concern: DiagnosticConcern.Other, title: "Forbidden" } ]
        }),
        () => api.extensionDeleteDiagnostics({ id: extensionId })
      ];

    const verifyStatusWrite = async (api: ExtensionApi, content: string): Promise<void> =>
    {
      const storedInformation = await api.extensionSetInformation({
        id: extensionId,
        information: { content }
      });
      expect(storedInformation.extensionId).toEqual(extensionId);
      expect(storedInformation.content).toEqual(content);

      const storedDiagnostics = await api.extensionSetDiagnostics({
        id: extensionId,
        diagnostic: [
          {
            severity: DiagnosticSeverity.Warning,
            concern: DiagnosticConcern.Connectivity,
            title: "Upstream timeout",
            key: "upstream-timeout"
          }
        ]
      });
      expect(storedDiagnostics).toHaveLength(1);

      const appendedDiagnostics = await api.extensionAppendDiagnostics({
        id: extensionId,
        diagnostic: [
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Runtime,
            title: "Worker failure"
          }
        ]
      });
      expect(appendedDiagnostics).toHaveLength(2);
    };

    // An extension API key receives ExtensionStatusWrite but not ExtensionStatusRead
    const extensionApi = await webServicesWrapper.computeController<ExtensionApi>(ExtensionApi);
    await verifyStatusWrite(extensionApi, "Extension runtime info");
    await extensionApi.extensionDeleteDiagnostics({ id: extensionId, key: "upstream-timeout" });
    await extensionApi.extensionDeleteInformation({ id: extensionId });
    await base.expectAllToReject(computeReadOperations(extensionApi), forbiddenError);

    // Dedicated API secrets enforce ExtensionStatusRead and ExtensionStatusWrite independently
    const apiSecretApi = new ApiSecretApi();
    const readSecret = await apiSecretApi.apisecretCreate({
      name: "status-read",
      type: ApiSecretType.Key,
      scope: ApiScope.ExtensionStatusRead
    });
    const writeSecret = await apiSecretApi.apisecretCreate({
      name: "status-write",
      type: ApiSecretType.Key,
      scope: ApiScope.ExtensionStatusWrite
    });
    const unrelatedSecret = await apiSecretApi.apisecretCreate({
      name: "unrelated",
      type: ApiSecretType.Key,
      scope: ApiScope.ImageRead
    });

    const readExtensionApi = await new WebServicesWrapper(readSecret.value).computeController<ExtensionApi>(ExtensionApi);
    const writeExtensionApi = await new WebServicesWrapper(writeSecret.value).computeController<ExtensionApi>(ExtensionApi);
    const unrelatedExtensionApi = await new WebServicesWrapper(unrelatedSecret.value).computeController<ExtensionApi>(ExtensionApi);

    // A secret with ExtensionStatusWrite can mutate information and diagnostics but cannot list them
    await verifyStatusWrite(writeExtensionApi, "Status write check");
    await base.expectAllToReject(computeReadOperations(writeExtensionApi), forbiddenError);

    // A secret with ExtensionStatusRead can list information and diagnostics but cannot mutate them
    const listedInformation = await readExtensionApi.extensionListInformation();
    expect(listedInformation).toHaveLength(1);
    expect(listedInformation[0].extensionId).toEqual(extensionId);
    expect(listedInformation[0].content).toEqual("Status write check");

    const listedDiagnostics = await readExtensionApi.extensionListDiagnostics();
    expect(listedDiagnostics).toHaveLength(2);

    await base.expectAllToReject(computeWriteOperations(readExtensionApi), forbiddenError);

    // Clean up via the write secret
    await writeExtensionApi.extensionDeleteDiagnostics({ id: extensionId });
    await writeExtensionApi.extensionDeleteInformation({ id: extensionId });
    expect(await readExtensionApi.extensionListInformation()).toEqual([]);
    expect(await readExtensionApi.extensionListDiagnostics()).toEqual([]);

    // A secret lacking both ExtensionStatusRead and ExtensionStatusWrite is refused on all read and write endpoints
    await base.expectAllToReject(
      [
        ...computeReadOperations(unrelatedExtensionApi),
        ...computeWriteOperations(unrelatedExtensionApi)
      ],
      forbiddenError
    );
  });

});
