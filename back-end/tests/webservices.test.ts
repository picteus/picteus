import path from "node:path";
import fs from "node:fs";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { HttpStatus } from "@nestjs/common";

import {
  AiModelModality,
  ApiSecretApi,
  ApiSecretType,
  CollectionApi,
  Configuration,
  DefaultConfig,
  DiagnosticConcern,
  DiagnosticOrigin,
  DiagnosticSeverity,
  ExtensionAiModel,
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
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegWithJpegExtensionImageFileName);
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
    const { image } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegWithJpegExtensionImageFileName, "initial");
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

    const createFetchError = (status: HttpStatus, code: number, message: string): FetchError =>
      new FetchError(new ApiCallError({
        status,
        code,
        message
      }), "The request failed and the interceptors did not return an alternative response");

    const forbiddenError = createFetchError(HttpStatus.FORBIDDEN, 2, "Forbidden resource");

    type OperationGroup = "reportRead" | "reportWrite" | "aiModelsRead" | "aiModelsWrite" | "manage";

    const operationsByGroup: Record<OperationGroup, (api: ExtensionApi) => (() => Promise<unknown>)[]> =
      {
        reportRead: (api: ExtensionApi) =>
          [
            () => api.extensionListReports()
          ],
        reportWrite: (api: ExtensionApi) =>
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
          ],
        aiModelsRead: (api: ExtensionApi) =>
          [
            () => api.extensionListAiModels()
          ],
        aiModelsWrite: (api: ExtensionApi) =>
          [
            () => api.extensionSetAiModels({
              id: extensionId,
              aiModel: [
                {
                  technicalId: "forbidden-model",
                  name: "Forbidden Model",
                  modalities: [ AiModelModality.ImageCaptions ]
                }
              ]
            })
          ],
        manage: (api: ExtensionApi) =>
          [
            () => api.extensionAssess({ id: extensionId }),
            () => api.extensionDeclareAiModels({ id: extensionId })
          ]
      };

    const allOperationGroups: OperationGroup[] = [ "reportRead", "reportWrite", "aiModelsRead", "aiModelsWrite", "manage" ];

    const expectForbiddenExcept = async (api: ExtensionApi, allowedGroups: OperationGroup[]): Promise<void> =>
    {
      const forbiddenOperations = allOperationGroups
        .filter((group: OperationGroup) => allowedGroups.includes(group) === false)
        .flatMap((group: OperationGroup) => operationsByGroup[group](api));
      await base.expectAllToReject(forbiddenOperations, forbiddenError);
    };

    const expectSingleAiModel = (aiModels: ExtensionAiModel[], name: string): void =>
    {
      expect(aiModels).toHaveLength(1);
      const aiModel = aiModels[0];
      expect(aiModel.extensionId).toEqual(extensionId);
      expect(aiModel.technicalId).toEqual("model-1");
      expect(aiModel.name).toEqual(name);
    };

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

    const verifyAiModelsWrite = async (api: ExtensionApi, name: string): Promise<void> =>
    {
      const storedAiModels = await api.extensionSetAiModels({
        id: extensionId,
        aiModel: [
          {
            technicalId: "model-1",
            name,
            modalities: [ AiModelModality.ImageCaptions ]
          }
        ]
      });
      expectSingleAiModel(storedAiModels, name);
    };

    // An extension API key receives ExtensionReportWrite and ExtensionAiModelsWrite, but not read or manage scopes
    const extensionApi = await webServicesWrapper.computeController<ExtensionApi>(ExtensionApi);
    await verifyReportWrite(extensionApi, "Extension runtime info");
    await extensionApi.extensionDeleteDiagnostics({ id: extensionId, key: "worker-failure" });
    await extensionApi.extensionSetReport({ id: extensionId, report: { diagnostics: [] } });
    await verifyAiModelsWrite(extensionApi, "Extension AI model");
    await extensionApi.extensionSetAiModels({ id: extensionId, aiModel: [] });
    await expectForbiddenExcept(extensionApi, [ "reportWrite", "aiModelsWrite" ]);

    // Dedicated API secrets enforce report, AI models, and manage scopes independently
    const apiSecretApi = new ApiSecretApi();
    const createScopedExtensionApi = async (name: string, scope: ApiScope): Promise<ExtensionApi> =>
    {
      const secret = await apiSecretApi.apisecretCreate({ name, type: ApiSecretType.Key, scope });
      return await new WebServicesWrapper(secret.value).computeController<ExtensionApi>(ExtensionApi);
    };

    const reportReadExtensionApi = await createScopedExtensionApi("report-read", ApiScope.ExtensionReportRead);
    const reportWriteExtensionApi = await createScopedExtensionApi("report-write", ApiScope.ExtensionReportWrite);
    const aiModelsReadExtensionApi = await createScopedExtensionApi("aimodels-read", ApiScope.ExtensionAiModelsRead);
    const aiModelsWriteExtensionApi = await createScopedExtensionApi("aimodels-write", ApiScope.ExtensionAiModelsWrite);
    const manageExtensionApi = await createScopedExtensionApi("extension-manage", ApiScope.ExtensionManage);
    const unrelatedExtensionApi = await createScopedExtensionApi("unrelated", ApiScope.ImageRead);

    // A secret with ExtensionReportWrite can mutate reports and diagnostics only
    await verifyReportWrite(reportWriteExtensionApi, "Report write check");
    await expectForbiddenExcept(reportWriteExtensionApi, [ "reportWrite" ]);

    // A secret with ExtensionReportRead can list reports only
    const reports = await reportReadExtensionApi.extensionListReports();
    expect(reports).toHaveLength(1);
    const report = reports[0];
    expect(report.extensionId).toEqual(extensionId);
    expect(report.information?.content).toEqual("Report write check");
    expect(report.diagnostics).toHaveLength(2);
    expect(report.diagnostics[0].origin).toEqual(DiagnosticOrigin.Report);
    expect(report.diagnostics[1].origin).toEqual(DiagnosticOrigin.Execution);
    await expectForbiddenExcept(reportReadExtensionApi, [ "reportRead" ]);

    // A secret with ExtensionAiModelsWrite can mutate AI models only
    await verifyAiModelsWrite(aiModelsWriteExtensionApi, "AI models write check");
    await expectForbiddenExcept(aiModelsWriteExtensionApi, [ "aiModelsWrite" ]);

    // A secret with ExtensionAiModelsRead can list AI models only
    expectSingleAiModel(await aiModelsReadExtensionApi.extensionListAiModels(), "AI models write check");
    await expectForbiddenExcept(aiModelsReadExtensionApi, [ "aiModelsRead" ]);

    // A secret with ExtensionManage passes authentication on assess and declareAiModels — rejected as 400 by service guards — and is refused on report and AI model read/write
    const createInvalidIdFetchError = (reason: string): FetchError =>
      createFetchError(HttpStatus.BAD_REQUEST, base.badParameterCode, `The parameter 'id' with value '${extensionId}' is invalid because ${reason}`);

    await base.expectAllToReject([ () => manageExtensionApi.extensionAssess({ id: extensionId }) ], createInvalidIdFetchError("the extension is not connected"));
    await base.expectAllToReject([ () => manageExtensionApi.extensionDeclareAiModels({ id: extensionId }) ], createInvalidIdFetchError("the extension does not declare any AI model capability"));
    await expectForbiddenExcept(manageExtensionApi, [ "manage" ]);

    // We clean up via the write secrets
    await reportWriteExtensionApi.extensionDeleteDiagnostics({ id: extensionId });
    await reportWriteExtensionApi.extensionSetReport({ id: extensionId, report: { diagnostics: [] } });
    expect(await reportReadExtensionApi.extensionListReports()).toEqual([]);
    await aiModelsWriteExtensionApi.extensionSetAiModels({ id: extensionId, aiModel: [] });
    expect(await aiModelsReadExtensionApi.extensionListAiModels()).toEqual([]);

    // A secret lacking these extension scopes is refused on all endpoints
    await expectForbiddenExcept(unrelatedExtensionApi, []);
  });

});
