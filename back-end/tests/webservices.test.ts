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
  DiagnosticOrigin,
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
        () => api.extensionListReports()
      ];

    const computeWriteOperations = (api: ExtensionApi): (() => Promise<unknown>)[] =>
      [
        () => api.extensionSetReport({
          id: extensionId,
          report: {
            information: { content: "Forbidden" },
            diagnostics: []
          }
        }),
        () => api.extensionAddDiagnostics({
          id: extensionId,
          keyedDiagnostic: [
            {
              key: "forbidden",
              severity: DiagnosticSeverity.Warning,
              concern: DiagnosticConcern.Other,
              title: "Forbidden"
            }
          ]
        }),
        () => api.extensionDeleteDiagnostics({ id: extensionId })
      ];

    const computeManageOperations = (api: ExtensionApi): (() => Promise<unknown>)[] =>
      [
        () => api.extensionAssess({ id: extensionId })
      ];

    const verifyReportWrite = async (api: ExtensionApi, content: string): Promise<void> =>
    {
      const storedReport = await api.extensionSetReport({
        id: extensionId,
        report: {
          information: { content },
          diagnostics: [
            {
              severity: DiagnosticSeverity.Warning,
              concern: DiagnosticConcern.Connectivity,
              title: "Upstream timeout"
            }
          ]
        }
      });
      expect(storedReport.extensionId).toEqual(extensionId);
      expect(storedReport.information?.content).toEqual(content);
      expect(storedReport.diagnostics).toHaveLength(1);
      expect(storedReport.diagnostics[0].origin).toEqual(DiagnosticOrigin.Report);

      const executionDiagnostics = await api.extensionAddDiagnostics({
        id: extensionId,
        keyedDiagnostic: [
          {
            key: "worker-failure",
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Runtime,
            title: "Worker failure"
          }
        ]
      });
      expect(executionDiagnostics).toHaveLength(1);
      expect(executionDiagnostics[0].origin).toEqual(DiagnosticOrigin.Execution);
      expect(executionDiagnostics[0].key).toEqual("worker-failure");
    };

    // An extension API key receives ExtensionReportWrite but not ExtensionReportRead or ExtensionManage
    const extensionApi = await webServicesWrapper.computeController<ExtensionApi>(ExtensionApi);
    await verifyReportWrite(extensionApi, "Extension runtime info");
    await extensionApi.extensionDeleteDiagnostics({ id: extensionId, key: "worker-failure" });
    await extensionApi.extensionSetReport({ id: extensionId, report: { diagnostics: [] } });
    await base.expectAllToReject(
      [
        ...computeReadOperations(extensionApi),
        ...computeManageOperations(extensionApi)
      ],
      forbiddenError
    );

    // Dedicated API secrets enforce ExtensionReportRead, ExtensionReportWrite, and ExtensionManage independently
    const apiSecretApi = new ApiSecretApi();
    const readSecret = await apiSecretApi.apisecretCreate({
      name: "report-read",
      type: ApiSecretType.Key,
      scope: ApiScope.ExtensionReportRead
    });
    const writeSecret = await apiSecretApi.apisecretCreate({
      name: "report-write",
      type: ApiSecretType.Key,
      scope: ApiScope.ExtensionReportWrite
    });
    const manageSecret = await apiSecretApi.apisecretCreate({
      name: "extension-manage",
      type: ApiSecretType.Key,
      scope: ApiScope.ExtensionManage
    });
    const unrelatedSecret = await apiSecretApi.apisecretCreate({
      name: "unrelated",
      type: ApiSecretType.Key,
      scope: ApiScope.ImageRead
    });

    const readExtensionApi = await new WebServicesWrapper(readSecret.value).computeController<ExtensionApi>(ExtensionApi);
    const writeExtensionApi = await new WebServicesWrapper(writeSecret.value).computeController<ExtensionApi>(ExtensionApi);
    const manageExtensionApi = await new WebServicesWrapper(manageSecret.value).computeController<ExtensionApi>(ExtensionApi);
    const unrelatedExtensionApi = await new WebServicesWrapper(unrelatedSecret.value).computeController<ExtensionApi>(ExtensionApi);

    // A secret with ExtensionReportWrite can mutate reports and diagnostics but cannot list reports or trigger assessments
    await verifyReportWrite(writeExtensionApi, "Report write check");
    await base.expectAllToReject(
      [
        ...computeReadOperations(writeExtensionApi),
        ...computeManageOperations(writeExtensionApi)
      ],
      forbiddenError
    );

    // A secret with ExtensionReportRead can list reports but cannot mutate them or trigger assessments
    const listedReports = await readExtensionApi.extensionListReports();
    expect(listedReports).toHaveLength(1);
    expect(listedReports[0].extensionId).toEqual(extensionId);
    expect(listedReports[0].information?.content).toEqual("Report write check");
    expect(listedReports[0].diagnostics).toHaveLength(2);
    expect(listedReports[0].diagnostics[0].origin).toEqual(DiagnosticOrigin.Report);
    expect(listedReports[0].diagnostics[1].origin).toEqual(DiagnosticOrigin.Execution);

    await base.expectAllToReject(
      [
        ...computeWriteOperations(readExtensionApi),
        ...computeManageOperations(readExtensionApi)
      ],
      forbiddenError
    );

    // A secret with ExtensionManage passes authentication on assess — rejected as 400 because the extension is not connected — and is refused on report read/write
    const notConnectedError = new FetchError(new ApiCallError({
      status: HttpStatus.BAD_REQUEST,
      code: base.badParameterCode,
      message: `The parameter 'id' with value '${extensionId}' is invalid because the extension is not connected`
    }), "The request failed and the interceptors did not return an alternative response");
    await base.expectAllToReject(computeManageOperations(manageExtensionApi), notConnectedError);
    await base.expectAllToReject(
      [
        ...computeReadOperations(manageExtensionApi),
        ...computeWriteOperations(manageExtensionApi)
      ],
      forbiddenError
    );

    // We clean up via the write secret
    await writeExtensionApi.extensionDeleteDiagnostics({ id: extensionId });
    await writeExtensionApi.extensionSetReport({ id: extensionId, report: { diagnostics: [] } });
    expect(await readExtensionApi.extensionListReports()).toEqual([]);

    // A secret lacking ExtensionReportRead, ExtensionReportWrite, and ExtensionManage is refused on all endpoints
    await base.expectAllToReject(
      [
        ...computeReadOperations(unrelatedExtensionApi),
        ...computeWriteOperations(unrelatedExtensionApi),
        ...computeManageOperations(unrelatedExtensionApi)
      ],
      forbiddenError
    );
  });

});
