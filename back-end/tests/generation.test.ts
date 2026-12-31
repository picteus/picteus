import { randomUUID } from "node:crypto";

import { ForbiddenException } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import waitForExpect from "wait-for-expect";
import HttpCodes from "http-codes";

import { paths } from "../src/paths";
import { ServiceError } from "../src/app.exceptions";
import { ApiScope, PolicyContext } from "../src/app.guards";
import { DiscriminatedUnionValidationPipe } from "../src/controllers/app.pipes";
import {
  AiModel,
  AiModelGenerationImageInputAsset,
  AiModelGenerationInputSlot,
  AiModelImageGenerationOutputSpecification,
  AiModelImageGenerationSpecification,
  AiModelModality,
  AiModelSpecifications,
  AssetKind,
  CreateGenerationJob,
  ExtensionState,
  GenerationAssetReference,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  GenerationJob,
  GenerationJobAiModelCount,
  GenerationJobCompletedReport,
  GenerationJobCountsParameters,
  GenerationJobCountsResult,
  GenerationJobError,
  GenerationJobExtensionCount,
  GenerationJobFailedReport,
  GenerationJobFilter,
  GenerationJobInputSlot,
  GenerationJobModalityCount,
  GenerationJobProgress,
  GenerationJobProgressReport,
  GenerationJobReport,
  GenerationJobReportKind,
  GenerationJobSearchParameters,
  GenerationJobSearchResult,
  GenerationJobSorting,
  GenerationJobSortingProperty,
  GenerationJobStatus,
  GenerationJobStatusCount,
  GenerationJobSubmit,
  GenerationJobUsage,
  ImageFormat,
  ManifestEvent,
  ManifestImageGenerationCapability,
  RepositoryMode,
  SearchRange
} from "../src/dtos/app.dtos";
import { ManifestThrottlingPolicy } from "../src/dtos/extension.dtos";
import { GenerationParameterRole } from "../src/generated/generationParameterRoles";
import { GenerationService } from "../src/services/app.service";
import {
  EventEntity,
  ExtensionEventAction,
  GenerationEventAction,
  ImageEventAction,
  NotifierService
} from "../src/services/notifierService";
import { Base, Core, ExtensionBuilder } from "./base";


const { BAD_REQUEST, CONFLICT, NOT_FOUND } = HttpCodes;

const generateChannel = NotifierService.buildEvent(EventEntity.Image, ImageEventAction.Generate);
const generatePollChannel = NotifierService.buildEvent(EventEntity.Image, ImageEventAction.GeneratePoll);
const generateCancelChannel = NotifierService.buildEvent(EventEntity.Image, ImageEventAction.GenerateCancel);
const sourceSlotId = "source";

async function installGenerationExtension(
  base: Base,
  extensionId: string,
  hasGenerationCapability: boolean,
  throttlingPolicies?: ManifestThrottlingPolicy[]
): Promise<{ extensionId: string; apiKey: string }>
{
  const builder = new ExtensionBuilder(base, false, undefined, extensionId, extensionId);
  const manifest = builder.computeWithInstructionsManifest(
    [
      {
        events: hasGenerationCapability === true ? [ ManifestEvent.ProcessStarted, ManifestEvent.ImageGenerate ] : [ ManifestEvent.ProcessStarted ],
        capabilities: hasGenerationCapability === true ? [ new ManifestImageGenerationCapability() ] : undefined,
        throttlingPolicies,
        execution: ExtensionBuilder.dummyExecution
      }
    ]
  );
  await base.installManifestExtension(manifest);
  return { extensionId, apiKey: base.readExtensionParameters(extensionId).apiKey };
}

function createExtensionPolicyContext(extensionId: string): PolicyContext
{
  return Base.createExtensionPolicyContext(extensionId, [ ApiScope.GenerationReport ]);
}

function createPromptParametersSchema(options?: {
  readonly propertyName?: string;
  readonly isRequired?: boolean;
  readonly maximumLength?: number;
  readonly extraProperties?: Record<string, unknown>;
}): Record<string, unknown>
{
  const propertyName = options?.propertyName ?? "prompt";
  const isRequired = options?.isRequired ?? true;
  return {
    type: "object",
    properties:
      {
        [propertyName]:
          {
            type: "string",
            ...(isRequired === true ? { minLength: 1 } : {}),
            ...(options?.maximumLength !== undefined ? { maxLength: options.maximumLength } : {}),
            semantics: { role: GenerationParameterRole.Prompt }
          },
        ...(options?.extraProperties ?? {})
      },
    ...(isRequired === true ? { required: [ propertyName ] } : {})
  };
}

function createSynchronousImageModel(
  technicalId: string,
  overrides?: Partial<AiModelImageGenerationSpecification>
): AiModel
{
  const specification = new AiModelImageGenerationSpecification(
    overrides?.executionMode ?? GenerationExecutionMode.Synchronous,
    overrides?.supportsCancel,
    overrides?.inputSlots,
    overrides !== undefined && "output" in overrides ? overrides.output : new AiModelImageGenerationOutputSpecification([ ImageFormat.PNG, ImageFormat.WEBP ], 4),
    overrides !== undefined && "parameters" in overrides ? overrides.parameters : createPromptParametersSchema({ maximumLength: 200 })
  );
  return new AiModel(
    technicalId,
    "Synchronous Image Model",
    "A synchronous test generation model",
    [ AiModelModality.ImageGeneration ],
    new AiModelSpecifications(specification)
  );
}

function createAsynchronousImageModel(
  technicalId: string,
  supportsCancel: boolean
): AiModel
{
  const specification = new AiModelImageGenerationSpecification(
    GenerationExecutionMode.Asynchronous,
    supportsCancel,
    undefined,
    new AiModelImageGenerationOutputSpecification([ ImageFormat.PNG ], 2),
    createPromptParametersSchema({
      maximumLength: 500,
      extraProperties:
        {
          aspectRatio:
            {
              type: "string",
              enum: [ "1:1", "16:9" ],
              default: "1:1",
              semantics: { role: GenerationParameterRole.AspectRatio }
            },
          seed:
            {
              type: "integer",
              minimum: 0,
              semantics: { role: GenerationParameterRole.Seed }
            }
        }
    })
  );
  return new AiModel(
    technicalId,
    "Asynchronous Image Model",
    undefined,
    [ AiModelModality.ImageGeneration ],
    new AiModelSpecifications(specification)
  );
}

async function createImageJob(base: Base, extensionId: string, aiModelTechnicalId: string, prompt: string): Promise<GenerationJob>
{
  return await base.getGenerationController().create(
    new CreateGenerationJob(extensionId, aiModelTechnicalId, AiModelModality.ImageGeneration, ImageFormat.PNG, 1, undefined, undefined, { prompt })
  );
}

async function expectJobStatus(base: Base, jobId: string, expectedStatus: GenerationJobStatus): Promise<GenerationJob>
{
  const persistedJob = await base.getGenerationController().get(jobId);
  expect(persistedJob.status).toEqual(expectedStatus);
  return persistedJob;
}

async function waitForJobStatus(base: Base, jobId: string, expectedStatus: GenerationJobStatus): Promise<GenerationJob>
{
  let persistedJob: GenerationJob | undefined;
  await waitForExpect(async () =>
  {
    persistedJob = await expectJobStatus(base, jobId, expectedStatus);
  });
  return persistedJob!;
}

async function createRunningImageJob(base: Base, extensionId: string, aiModelTechnicalId: string, prompt: string): Promise<GenerationJob>
{
  const job = await createImageJob(base, extensionId, aiModelTechnicalId, prompt);
  return await waitForJobStatus(base, job.id, GenerationJobStatus.Running);
}

async function reportJobCompleted(
  base: Base,
  policyContext: PolicyContext,
  jobId: string,
  imageId: string,
  usage?: GenerationJobUsage
): Promise<void>
{
  await base.getGenerationController().report(
    policyContext,
    jobId,
    new GenerationJobCompletedReport([ new GenerationAssetReference(AssetKind.Image, imageId) ], usage)
  );
}

async function expectToRejectWithHttpStatus(operation: () => Promise<unknown>, expectedHttpStatus: number): Promise<void>
{
  let thrownError: unknown;
  try
  {
    await operation();
  }
  catch (error: unknown)
  {
    thrownError = error;
  }
  expect(thrownError).toBeInstanceOf(ServiceError);
  expect((thrownError as ServiceError).httpStatus).toEqual(expectedHttpStatus);
}


describe("Generation bare", () =>
{

  test("DiscriminatedUnionValidationPipe", () =>
  {
    const validationPipe = new DiscriminatedUnionValidationPipe<GenerationJobReport>(
      "kind",
      {
        [GenerationJobReportKind.Progress]: GenerationJobProgressReport,
        [GenerationJobReportKind.Completed]: GenerationJobCompletedReport,
        [GenerationJobReportKind.Failed]: GenerationJobFailedReport
      },
      "generation job report"
    );

    const validProgress = validationPipe.transform(
      {
        kind: GenerationJobReportKind.Progress,
        progress: { percentage: 50, message: "Halfway" }
      },
      { type: "body" }
    );
    expect(validProgress).toBeInstanceOf(GenerationJobProgressReport);

    const invalidReports: unknown[] =
      [
        null,
        {},
        { kind: "unknown" },
        {
          kind: GenerationJobReportKind.Progress,
          progress: { percentage: 150 }
        },
        {
          kind: GenerationJobReportKind.Completed,
          outputAssets: []
        },
        {
          kind: GenerationJobReportKind.Failed
        }
      ];
    for (const invalidReport of invalidReports)
    {
      let thrownError: unknown;
      try
      {
        validationPipe.transform(invalidReport, { type: "body" });
      }
      catch (error: unknown)
      {
        thrownError = error;
      }
      expect(thrownError).toBeInstanceOf(ServiceError);
      expect((thrownError as ServiceError).httpStatus).toEqual(BAD_REQUEST);
    }
  });

});

describe("Generation with module", () =>
{

  const base = new Base(false);

  beforeAll(async () =>
  {
    await Base.beforeAll();
  });

  beforeEach(async () =>
  {
    await base.beforeEach(async () =>
    {
      paths.unpackedExtensionsDirectoryPath = base.prepareEmptyDirectory("unpackedExtensions");
    });
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    await base.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Base.afterAll();
  });

  test("AI model specifications validation, hydration, and change detection", async () =>
  {
    const { extensionId: generationExtensionId } = await installGenerationExtension(base, "generation-specifications", true);
    const { extensionId: plainExtensionId } = await installGenerationExtension(base, "plain-extension", false);
    const extensionController = base.getExtensionController();

    const oversizedParameters: Record<string, unknown> =
      {
        type: "object",
        properties:
          {
            huge:
              {
                type: "string",
                description: "x".repeat(70 * 1_024)
              }
          }
      };
    const invalidInputSlotCases: AiModelGenerationInputSlot[][] =
      [
        [ new AiModelGenerationInputSlot("invalid slot!", "Invalid", GenerationInputSlotRole.Source, 1, 1, [ new AiModelGenerationImageInputAsset() ]) ],
        [
          new AiModelGenerationInputSlot(sourceSlotId, "Source A", GenerationInputSlotRole.Source, 1, 1, [ new AiModelGenerationImageInputAsset() ]),
          new AiModelGenerationInputSlot(sourceSlotId, "Source B", GenerationInputSlotRole.Source, 1, 1, [ new AiModelGenerationImageInputAsset() ])
        ],
        [ new AiModelGenerationInputSlot(sourceSlotId, "Negative minimum", GenerationInputSlotRole.Source, -1, 1, [ new AiModelGenerationImageInputAsset() ]) ],
        [ new AiModelGenerationInputSlot(sourceSlotId, "Zero maximum", GenerationInputSlotRole.Source, 0, 0, [ new AiModelGenerationImageInputAsset() ]) ],
        [ new AiModelGenerationInputSlot(sourceSlotId, "Minimum exceeds maximum", GenerationInputSlotRole.Source, 3, 2, [ new AiModelGenerationImageInputAsset() ]) ],
        [ new AiModelGenerationInputSlot(sourceSlotId, "Duplicate asset kind", GenerationInputSlotRole.Source, 1, 1, [ new AiModelGenerationImageInputAsset(), new AiModelGenerationImageInputAsset([ ImageFormat.PNG ]) ]) ],
        [ new AiModelGenerationInputSlot(sourceSlotId, "Empty accepted formats", GenerationInputSlotRole.Source, 1, 1, [ new AiModelGenerationImageInputAsset([]) ]) ]
      ];
    const invalidParameterSchemas: Record<string, unknown>[] =
      [
        { type: "array", items: { type: "string" } },
        {
          type: "object",
          properties:
            {
              field: { type: "string", semantics: { role: "unsupportedRole" } }
            }
        },
        {
          type: "object",
          properties:
            {
              aspect: { type: "integer", ui: { widget: "aspectRatio" } }
            }
        },
        {
          type: "object",
          properties:
            {
              seed: { type: "integer", ui: { widget: "seed" } }
            }
        },
        {
          type: "object",
          properties:
            {
              seed: { type: "string", semantics: { role: "seed" } }
            }
        },
        {
          type: "object",
          properties:
            {
              seed: { type: "number", semantics: { role: "seed" } }
            }
        },
        {
          type: "object",
          properties:
            {
              seed: { semantics: { role: "seed" } }
            }
        },
        {
          type: "object",
          properties:
            {
              prompt: { type: "string", semantics: { role: GenerationParameterRole.Prompt } }
            },
          required: [ "prompt" ]
        },
        {
          type: "object",
          properties:
            {
              prompt: { type: "string", minLength: 0, semantics: { role: GenerationParameterRole.Prompt } }
            },
          required: [ "prompt" ]
        }
      ];

    // We verify all invalid AI model declarations are rejected with ServiceError
    const invalidDeclarations: (() => Promise<unknown>)[] =
      [
        // A non-generation extension cannot declare a generation modality
        () => extensionController.setAiModels(Base.allPolicyContext, plainExtensionId, [ createSynchronousImageModel("synchronous-model") ]),
        // A generation modality requires specifications.imageGeneration
        () => extensionController.setAiModels(
          Base.allPolicyContext,
          generationExtensionId,
          [ new AiModel("missing-specification", "Missing Specification", undefined, [ AiModelModality.ImageGeneration ]) ]
        ),
        // A non-generation modality forbids specifications.imageGeneration
        () => extensionController.setAiModels(
          Base.allPolicyContext,
          generationExtensionId,
          [
            new AiModel(
              "caption-with-specification",
              "Caption Model",
              undefined,
              [ AiModelModality.ImageCaptions ],
              new AiModelSpecifications(new AiModelImageGenerationSpecification(GenerationExecutionMode.Synchronous))
            )
          ]
        ),
        // Specifications exceeding 64 KB are rejected
        () => extensionController.setAiModels(
          Base.allPolicyContext,
          generationExtensionId,
          [ createSynchronousImageModel("oversized", { parameters: oversizedParameters }) ]
        ),
        // Invalid output.maximumCount is rejected
        () => extensionController.setAiModels(
          Base.allPolicyContext,
          generationExtensionId,
          [ createSynchronousImageModel("bad-output-count", { output: new AiModelImageGenerationOutputSpecification([ ImageFormat.PNG ], 0) }) ]
        ),
        // Invalid inputSlots (bad id, duplicates, invalid counts) are rejected
        ...invalidInputSlotCases.map(invalidSlots => () => extensionController.setAiModels(
          Base.allPolicyContext,
          generationExtensionId,
          [ createSynchronousImageModel("bad-slots", { inputSlots: invalidSlots }) ]
        )),
        // Invalid parameters JSON Schema (non-object root, unsupported ui.role, mismatched ui.widget type) are rejected
        ...invalidParameterSchemas.map(invalidSchema => () => extensionController.setAiModels(
          Base.allPolicyContext,
          generationExtensionId,
          [ createSynchronousImageModel("bad-schema", { parameters: invalidSchema }) ]
        ))
      ];
    await base.expectAllToReject(invalidDeclarations, ServiceError);

    // We verify valid specifications with ui.role, ui.widget, and inputSlots are stored and hydrated
    const validParameters: Record<string, unknown> =
      {
        type: "object",
        properties:
          {
            negativePrompt:
              {
                type: "string",
                title: "Negative prompt",
                ui: { widget: "textarea" },
                semantics: { role: "negativePrompt" }
              },
            aspectRatio:
              {
                type: "string",
                enum: [ "1:1", "4:3", "16:9" ],
                default: "4:3",
                semantics: { role: "aspectRatio" }
              },
            seed:
              {
                type: "integer",
                minimum: 0,
                semantics: { role: "seed" }
              },
            quality:
              {
                type: "string",
                enum: [ "standard", "high" ],
                default: "standard",
                semantics: { role: "quality" }
              }
          }
      };
    const editModelTechnicalId = "edit-version-1";
    const validInputSlots: AiModelGenerationInputSlot[] =
      [
        new AiModelGenerationInputSlot(sourceSlotId, "Source image", GenerationInputSlotRole.Source, 1, 2, [ new AiModelGenerationImageInputAsset([ ImageFormat.PNG, ImageFormat.JPEG ]) ], "Base image to edit")
      ];
    const createEditModel = (parameters: Record<string, unknown>): AiModel => new AiModel(
      editModelTechnicalId,
      "Edit Version 1",
      "Image editing model",
      [ AiModelModality.ImageEditing ],
      new AiModelSpecifications(
        new AiModelImageGenerationSpecification(
          GenerationExecutionMode.Synchronous,
          true,
          validInputSlots,
          new AiModelImageGenerationOutputSpecification([ ImageFormat.PNG ], 2),
          parameters
        )
      )
    );
    const aiModelsListener = base.registerEventListener(EventEntity.Extension, ExtensionEventAction.AiModels);

    const storedModels = await extensionController.setAiModels(Base.allPolicyContext, generationExtensionId, [ createEditModel(validParameters) ]);
    expect(storedModels).toHaveLength(1);
    expect(storedModels[0].specifications?.imageGeneration?.executionMode).toEqual(GenerationExecutionMode.Synchronous);
    expect(storedModels[0].specifications?.imageGeneration?.supportsCancel).toEqual(true);
    expect(storedModels[0].specifications?.imageGeneration?.inputSlots).toHaveLength(1);
    expect(storedModels[0].specifications?.imageGeneration?.inputSlots?.[0].id).toEqual(sourceSlotId);
    base.expectEvent(aiModelsListener, EventEntity.Extension, ExtensionEventAction.AiModels, { id: generationExtensionId });

    const listedModels = await extensionController.listAiModels();
    const listedModel = listedModels.find(model => model.extensionId === generationExtensionId && model.technicalId === editModelTechnicalId);
    expect(listedModel).toBeDefined();
    expect(listedModel?.specifications?.imageGeneration?.parameters).toEqual(validParameters);

    // Re-declaring the same model with reordered schema metadata keys (preserving "properties" parameter order) does not trigger a change event
    const reorderedMetadataParameters: Record<string, unknown> =
      {
        properties:
          {
            negativePrompt:
              {
                semantics: { role: "negativePrompt" },
                ui: { widget: "textarea" },
                title: "Negative prompt",
                type: "string"
              },
            aspectRatio:
              {
                semantics: { role: "aspectRatio" },
                default: "4:3",
                enum: [ "1:1", "4:3", "16:9" ],
                type: "string"
              },
            seed:
              {
                semantics: { role: "seed" },
                minimum: 0,
                type: "integer"
              },
            quality:
              {
                semantics: { role: "quality" },
                default: "standard",
                enum: [ "standard", "high" ],
                type: "string"
              }
          },
        type: "object"
      };
    await extensionController.setAiModels(Base.allPolicyContext, generationExtensionId, [ createEditModel(reorderedMetadataParameters) ]);
    base.expectEvent(aiModelsListener, EventEntity.Extension, ExtensionEventAction.AiModels, { id: generationExtensionId }, undefined, 1);

    // Re-declaring the same model with reordered "properties" parameter keys persists the new order and triggers a change event
    const reorderedParameterKeysOrder = [ "quality", "seed", "aspectRatio", "negativePrompt" ];
    const reorderedPropertiesParameters: Record<string, unknown> =
      {
        type: "object",
        properties:
          {
            quality: (validParameters.properties as Record<string, unknown>).quality,
            seed: (validParameters.properties as Record<string, unknown>).seed,
            aspectRatio: (validParameters.properties as Record<string, unknown>).aspectRatio,
            negativePrompt: (validParameters.properties as Record<string, unknown>).negativePrompt
          }
      };
    const updatedModels = await extensionController.setAiModels(Base.allPolicyContext, generationExtensionId, [ createEditModel(reorderedPropertiesParameters) ]);
    base.expectEvent(aiModelsListener, EventEntity.Extension, ExtensionEventAction.AiModels, { id: generationExtensionId }, undefined, 2);
    expect(Object.keys((updatedModels[0].specifications?.imageGeneration?.parameters?.properties ?? {}) as Record<string, unknown>)).toEqual(reorderedParameterKeysOrder);

    const updatedListedModels = await extensionController.listAiModels();
    const updatedListedModel = updatedListedModels.find(model => model.extensionId === generationExtensionId && model.technicalId === editModelTechnicalId);
    expect(Object.keys((updatedListedModel?.specifications?.imageGeneration?.parameters?.properties ?? {}) as Record<string, unknown>)).toEqual(reorderedParameterKeysOrder);
  });

  test("Job creation validation and parameter defaults", async () =>
  {
    const { extensionId } = await installGenerationExtension(base, "generation-validation", true);
    const { extensionId: plainExtensionId } = await installGenerationExtension(base, "plain-validation", false);
    const {
      repository,
      image
    } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, "source-repository", RepositoryMode.Watching);
    const extensionController = base.getExtensionController();
    const generationController = base.getGenerationController();

    const requiredPromptModelId = "required-prompt-model";
    const customPromptKeyModelId = "custom-prompt-key-model";
    const upscaleModelId = "upscale-model";
    const defaultQuality = "high";
    const validPrompt = "sunset";
    const greetingPrompt = "hello";
    const customPromptKey = "textPrompt";

    await extensionController.setAiModels(
      Base.allPolicyContext,
      extensionId,
      [
        new AiModel(
          requiredPromptModelId,
          "Required Prompt",
          undefined,
          [ AiModelModality.ImageGeneration ],
          new AiModelSpecifications(
            new AiModelImageGenerationSpecification(
              GenerationExecutionMode.Synchronous,
              false,
              undefined,
              new AiModelImageGenerationOutputSpecification([ ImageFormat.PNG ], 2),
              createPromptParametersSchema({
                maximumLength: 20,
                extraProperties:
                  {
                    quality: { type: "string", enum: [ "standard", defaultQuality ], default: defaultQuality },
                    steps: { type: "integer", minimum: 1, maximum: 50, default: 20 }
                  }
              })
            )
          )
        ),
        new AiModel(
          customPromptKeyModelId,
          "Custom Prompt Key",
          undefined,
          [ AiModelModality.ImageGeneration ],
          new AiModelSpecifications(
            new AiModelImageGenerationSpecification(
              GenerationExecutionMode.Synchronous,
              false,
              undefined,
              new AiModelImageGenerationOutputSpecification([ ImageFormat.PNG ], 1),
              createPromptParametersSchema({ propertyName: customPromptKey })
            )
          )
        ),
        new AiModel(
          upscaleModelId,
          "Upscale Model",
          undefined,
          [ AiModelModality.ImageUpscaling ],
          new AiModelSpecifications(
            new AiModelImageGenerationSpecification(
              GenerationExecutionMode.Synchronous,
              false,
              [
                new AiModelGenerationInputSlot(sourceSlotId, "Source", GenerationInputSlotRole.Source, 1, 1, [ new AiModelGenerationImageInputAsset([ ImageFormat.PNG ]) ]),
                new AiModelGenerationInputSlot("mask", "Mask", GenerationInputSlotRole.Mask, 0, 1, [ new AiModelGenerationImageInputAsset([ ImageFormat.WEBP ]) ])
              ],
              new AiModelImageGenerationOutputSpecification([ ImageFormat.PNG ], 1)
            )
          )
        )
      ]
    );

    const createUpscaleRequest = (inputSlots?: GenerationJobInputSlot[], parameters?: Record<string, unknown>): CreateGenerationJob =>
      new CreateGenerationJob(extensionId, upscaleModelId, AiModelModality.ImageUpscaling, undefined, 1, inputSlots, undefined, parameters);
    const sourceImageSlot = new GenerationJobInputSlot(sourceSlotId, [ new GenerationAssetReference(AssetKind.Image, image.id) ]);

    const invalidJobRequests: CreateGenerationJob[] =
      [
        // Rejects non-generation modality, non-generation extension, undeclared model, wrong modality
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageCaptions, undefined, undefined, undefined, undefined, { prompt: greetingPrompt }),
        new CreateGenerationJob(plainExtensionId, requiredPromptModelId, AiModelModality.ImageGeneration, undefined, undefined, undefined, undefined, { prompt: greetingPrompt }),
        new CreateGenerationJob(extensionId, "unknown-model", AiModelModality.ImageGeneration, undefined, undefined, undefined, undefined, { prompt: greetingPrompt }),
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageEditing, undefined, undefined, undefined, undefined, { prompt: greetingPrompt }),
        // Rejects missing, empty, too-long, or unexpected prompt parameters
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration),
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, undefined, undefined, undefined, undefined, { prompt: "" }),
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, undefined, undefined, undefined, undefined, { prompt: "This prompt is definitely longer than 20 characters" }),
        createUpscaleRequest([ sourceImageSlot ], { prompt: "Forbidden prompt" }),
        // Rejects unsupported output format, excess output count, and unknown targetRepositoryId
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, ImageFormat.JPEG, undefined, undefined, undefined, { prompt: validPrompt }),
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, ImageFormat.PNG, 3, undefined, undefined, { prompt: validPrompt }),
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, ImageFormat.PNG, 1, undefined, randomUUID(), { prompt: validPrompt }),
        // Rejects missing required slot, unknown slot, duplicate slot, too many assets, unsupported image format, and unknown image id
        createUpscaleRequest(),
        createUpscaleRequest([ new GenerationJobInputSlot("unknownSlot", [ new GenerationAssetReference(AssetKind.Image, image.id) ]) ]),
        createUpscaleRequest([ sourceImageSlot, sourceImageSlot ]),
        createUpscaleRequest([ new GenerationJobInputSlot(sourceSlotId, [ new GenerationAssetReference(AssetKind.Image, image.id), new GenerationAssetReference(AssetKind.Image, image.id) ]) ]),
        createUpscaleRequest([ sourceImageSlot, new GenerationJobInputSlot("mask", [ new GenerationAssetReference(AssetKind.Image, image.id) ]) ]),
        createUpscaleRequest([ new GenerationJobInputSlot(sourceSlotId, [ new GenerationAssetReference(AssetKind.Image, randomUUID()) ]) ]),
        // Rejects invalid enum values and unknown extra properties
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, ImageFormat.PNG, 1, undefined, repository.id, { prompt: validPrompt, quality: "ultra" }),
        new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, ImageFormat.PNG, 1, undefined, repository.id, { prompt: validPrompt, unexpectedField: true })
      ];
    await base.expectAllToReject(invalidJobRequests.map(createJob => () => generationController.create(createJob)), ServiceError);

    // Valid creation applies AJV defaults, derives "prompt" from the "Prompt"-role parameter, and stays queued while disconnected
    const createdJob = await generationController.create(
      new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, ImageFormat.PNG, 1, undefined, repository.id, { prompt: validPrompt, steps: 30 })
    );
    expect(createdJob.status).toEqual(GenerationJobStatus.Queued);
    expect(createdJob.executionMode).toEqual(GenerationExecutionMode.Synchronous);
    expect(createdJob.prompt).toEqual(validPrompt);
    expect(createdJob.parameters).toEqual({ prompt: validPrompt, quality: defaultQuality, steps: 30 });
    expect(typeof createdJob.updateDate).toEqual("number");
    expect(createdJob.updateDate).toBeGreaterThanOrEqual(createdJob.creationDate);

    // Derives "prompt" from a custom-named "Prompt"-role property without trimming, and omits "prompt" for promptless models
    const verbatimPrompt = "  padded prompt  ";
    const customPromptJob = await generationController.create(
      new CreateGenerationJob(extensionId, customPromptKeyModelId, AiModelModality.ImageGeneration, ImageFormat.PNG, 1, undefined, repository.id, { [customPromptKey]: verbatimPrompt })
    );
    expect(customPromptJob.prompt).toEqual(verbatimPrompt);
    const upscaleJob = await generationController.create(createUpscaleRequest([ sourceImageSlot ]));
    expect(upscaleJob.prompt).toBeUndefined();

    // A paused extension rejects new generation jobs
    await extensionController.changeState(extensionId, ExtensionState.Paused);
    await expect(generationController.create(new CreateGenerationJob(extensionId, requiredPromptModelId, AiModelModality.ImageGeneration, undefined, undefined, undefined, undefined, { prompt: validPrompt }))).rejects.toThrow(ServiceError);
  });

  test("Cross-extension ownership enforcement", async () =>
  {
    const { extensionId: ownerExtensionId } = await installGenerationExtension(base, "generation-owner", true);
    const { extensionId: otherExtensionId } = await installGenerationExtension(base, "generation-other", true);
    const extensionController = base.getExtensionController();
    const generationController = base.getGenerationController();

    const ownedModelId = "asynchronous-owned-model";
    await extensionController.setAiModels(Base.allPolicyContext, ownerExtensionId, [ createAsynchronousImageModel(ownedModelId, true) ]);
    const job = await createImageJob(base, ownerExtensionId, ownedModelId, "Owned job");

    // Another extension cannot call submit or report on ownerExtensionId's job
    const otherPolicyContext = createExtensionPolicyContext(otherExtensionId);
    await base.expectAllToReject(
      [
        () => generationController.submit(otherPolicyContext, job.id, new GenerationJobSubmit("hijack")),
        () => generationController.report(otherPolicyContext, job.id, new GenerationJobProgressReport(new GenerationJobProgress(50)))
      ],
      ForbiddenException
    );
  });

  test("search and counts", async () =>
  {
    const extensionController = base.getExtensionController();
    const generationController = base.getGenerationController();
    const imageController = base.getImageController();
    const generationJobTable = base.getRegularDatabaseProvider().generationJob;

    function createFilter(options: Partial<GenerationJobFilter> = {}): GenerationJobFilter
    {
      return new GenerationJobFilter(
        options.statuses,
        options.extensionIds,
        options.aiModelTechnicalIds,
        options.modalities,
        options.inputAssetId,
        options.outputAssetId,
        options.outputAssetKind,
        options.search
      );
    }

    async function searchJobs(parameters: GenerationJobSearchParameters = new GenerationJobSearchParameters()): Promise<GenerationJobSearchResult>
    {
      return await generationController.search(parameters);
    }

    function verifySearchResult(result: GenerationJobSearchResult, expectedJobIds: string[], expectedTotalCount: number = expectedJobIds.length): void
    {
      expect(result.totalCount).toEqual(expectedTotalCount);
      expect(result.items.map(job => job.id)).toEqual(expectedJobIds);
    }

    function verifyFacetCounts(
      result: GenerationJobCountsResult,
      expected: {
        readonly statuses: readonly GenerationJobStatusCount[];
        readonly extensions: readonly GenerationJobExtensionCount[];
        readonly aiModels: readonly GenerationJobAiModelCount[];
        readonly modalities: readonly GenerationJobModalityCount[];
      }
    ): void
    {
      expect(result.statuses).toHaveLength(expected.statuses.length);
      expect(result.statuses).toEqual(expect.arrayContaining([ ...expected.statuses ]));
      expect(result.extensions).toHaveLength(expected.extensions.length);
      expect(result.extensions).toEqual(expect.arrayContaining([ ...expected.extensions ]));
      expect(result.aiModels).toHaveLength(expected.aiModels.length);
      expect(result.aiModels).toEqual(expect.arrayContaining([ ...expected.aiModels ]));
      expect(result.modalities).toHaveLength(expected.modalities.length);
      expect(result.modalities).toEqual(expect.arrayContaining([ ...expected.modalities ]));
    }

    async function verifyGenerationJobReferences(imageId: string, expectedJobIds: string[]): Promise<void>
    {
      const references = await imageController.getReferences(imageId);
      expect(references.childImageIds).toEqual([]);
      expect(references.recipeReferencingImageIds).toEqual([]);
      expect(references.generationJobIds).toHaveLength(expectedJobIds.length);
      expect(new Set(references.generationJobIds)).toEqual(new Set(expectedJobIds));
    }

    const { extensionId: primaryExtensionId } = await installGenerationExtension(base, "generation-list-primary", true);
    const { extensionId: secondaryExtensionId } = await installGenerationExtension(base, "generation-list-secondary", true);
    const primaryPolicyContext = createExtensionPolicyContext(primaryExtensionId);
    const { images: [ sourceImage, unrelatedImage, outputImage, unusedImage ] } = await base.prepareRepositoryWithImages(
      [
        base.imageFeeder.pngImageFileName,
        base.imageFeeder.gifImageFileName,
        base.imageFeeder.webpWithoutMetadataImageFileName,
        base.imageFeeder.jpegWithJpegExtensionImageFileName
      ]
    );

    const editModelId = "edit-list-model";
    const secondaryModelId = "generate-list-model";
    const sourceSlot = new AiModelGenerationInputSlot(
      sourceSlotId,
      "Source",
      GenerationInputSlotRole.Source,
      1,
      2,
      [ new AiModelGenerationImageInputAsset() ]
    );
    const editModel = new AiModel(
      editModelId,
      "Alpha Edit Model",
      undefined,
      [ AiModelModality.ImageEditing ],
      new AiModelSpecifications(
        new AiModelImageGenerationSpecification(
          GenerationExecutionMode.Synchronous,
          false,
          [ sourceSlot ],
          undefined,
          createPromptParametersSchema({ isRequired: false })
        )
      )
    );
    await extensionController.setAiModels(Base.allPolicyContext, primaryExtensionId, [ editModel ]);
    await extensionController.setAiModels(Base.allPolicyContext, secondaryExtensionId, [ createSynchronousImageModel(secondaryModelId) ]);

    async function createEditJob(prompt: string, inputImageId: string): Promise<GenerationJob>
    {
      const inputSlot = new GenerationJobInputSlot(sourceSlotId, [ new GenerationAssetReference(AssetKind.Image, inputImageId) ]);
      return await generationController.create(
        new CreateGenerationJob(primaryExtensionId, editModelId, AiModelModality.ImageEditing, undefined, 1, [ inputSlot ], undefined, { prompt })
      );
    }

    // We create four jobs spanning distinct extensions, models, modalities, statuses, durations, input assets, and output assets
    const queuedEditJob = await createEditJob("Queued edit", sourceImage.id);
    const completedEditJob = await createEditJob("Completed neon edit", sourceImage.id);
    const failedEditJob = await createEditJob("Failed edit", unrelatedImage.id);
    const secondaryGenerationJob = await createImageJob(base, secondaryExtensionId, secondaryModelId, "Secondary generation");

    await generationJobTable.updateMany(
      {
        where: { id: { in: [ completedEditJob.id, failedEditJob.id ] } },
        data: { status: GenerationJobStatus.Running }
      }
    );
    await reportJobCompleted(base, primaryPolicyContext, completedEditJob.id, outputImage.id, new GenerationJobUsage(2_500));
    await generationController.report(
      primaryPolicyContext,
      failedEditJob.id,
      new GenerationJobFailedReport(new GenerationJobError(GenerationErrorCode.Quota, "Quota exceeded"))
    );
    await generationJobTable.update(
      {
        where: { id: failedEditJob.id },
        data: { usage: { durationMilliseconds: 500 } }
      }
    );

    // We assign strictly increasing creation dates so ordering and pagination are deterministic
    const chronologicalJobs = [ queuedEditJob, completedEditJob, failedEditJob, secondaryGenerationJob ];
    const baseTimestamp = 1_700_000_000_000;
    for (let jobIndex = 0; jobIndex < chronologicalJobs.length; jobIndex++)
    {
      await generationJobTable.update(
        {
          where: { id: chronologicalJobs[jobIndex].id },
          data: { creationDate: new Date(baseTimestamp + jobIndex * 1_000) }
        }
      );
    }

    const primaryExtensionJobIds = [ failedEditJob.id, completedEditJob.id, queuedEditJob.id ];
    const expectedDescendingJobIds = [ secondaryGenerationJob.id, ...primaryExtensionJobIds ];
    const pageSize = 2;

    {
      // We verify unfiltered descending ordering and pagination
      verifySearchResult(await searchJobs(), expectedDescendingJobIds);
      verifySearchResult(
        await searchJobs(new GenerationJobSearchParameters(undefined, undefined, new SearchRange(pageSize, 0))),
        expectedDescendingJobIds.slice(0, pageSize),
        expectedDescendingJobIds.length
      );
      verifySearchResult(
        await searchJobs(new GenerationJobSearchParameters(undefined, undefined, new SearchRange(pageSize, pageSize))),
        expectedDescendingJobIds.slice(pageSize, pageSize * 2),
        expectedDescendingJobIds.length
      );
    }

    {
      // We verify single and multi-value filters across statuses, extensions, models, modalities, and search text
      const filterCases: Array<{
        readonly parameters: GenerationJobSearchParameters;
        readonly expectedJobIds: string[];
        readonly expectedTotalCount?: number;
      }> =
        [
          {
            parameters: new GenerationJobSearchParameters(createFilter({ statuses: [ GenerationJobStatus.Queued ] })),
            expectedJobIds: [ secondaryGenerationJob.id, queuedEditJob.id ]
          },
          {
            parameters: new GenerationJobSearchParameters(createFilter({ statuses: [ GenerationJobStatus.Completed, GenerationJobStatus.Failed ] })),
            expectedJobIds: [ failedEditJob.id, completedEditJob.id ]
          },
          {
            parameters: new GenerationJobSearchParameters(createFilter({ extensionIds: [ primaryExtensionId ] }), undefined, new SearchRange(pageSize, 0)),
            expectedJobIds: primaryExtensionJobIds.slice(0, pageSize),
            expectedTotalCount: primaryExtensionJobIds.length
          },
          {
            parameters: new GenerationJobSearchParameters(createFilter({ extensionIds: [ primaryExtensionId, secondaryExtensionId ] })),
            expectedJobIds: expectedDescendingJobIds
          },
          {
            parameters: new GenerationJobSearchParameters(createFilter({ aiModelTechnicalIds: [ editModelId ] })),
            expectedJobIds: primaryExtensionJobIds
          },
          {
            parameters: new GenerationJobSearchParameters(createFilter({ aiModelTechnicalIds: [ editModelId, secondaryModelId ] })),
            expectedJobIds: expectedDescendingJobIds
          },
          {
            parameters: new GenerationJobSearchParameters(createFilter({ modalities: [ AiModelModality.ImageGeneration ] })),
            expectedJobIds: [ secondaryGenerationJob.id ]
          },
          {
            parameters: new GenerationJobSearchParameters(createFilter({ modalities: [ AiModelModality.ImageEditing, AiModelModality.ImageGeneration ] })),
            expectedJobIds: expectedDescendingJobIds
          },
          {
            parameters: new GenerationJobSearchParameters(createFilter({ search: "neon" })),
            expectedJobIds: [ completedEditJob.id ]
          }
        ];

      for (const filterCase of filterCases)
      {
        verifySearchResult(await searchJobs(filterCase.parameters), filterCase.expectedJobIds, filterCase.expectedTotalCount);
      }
    }

    {
      // We verify sorting across "creationDate", "model", "status", and "duration" in ascending and descending order
      const sortingCases: Array<{ readonly sorting: GenerationJobSorting; readonly expectedJobIds: string[] }> =
        [
          {
            sorting: new GenerationJobSorting(GenerationJobSortingProperty.CreationDate, true),
            expectedJobIds: [ ...expectedDescendingJobIds ].reverse()
          },
          {
            sorting: new GenerationJobSorting(GenerationJobSortingProperty.Model, true),
            expectedJobIds: [ ...primaryExtensionJobIds, secondaryGenerationJob.id ]
          },
          {
            sorting: new GenerationJobSorting(GenerationJobSortingProperty.Model, false),
            expectedJobIds: [ secondaryGenerationJob.id, ...primaryExtensionJobIds ]
          },
          {
            sorting: new GenerationJobSorting(GenerationJobSortingProperty.Status, true),
            expectedJobIds: [ secondaryGenerationJob.id, queuedEditJob.id, completedEditJob.id, failedEditJob.id ]
          },
          {
            sorting: new GenerationJobSorting(GenerationJobSortingProperty.Status, false),
            expectedJobIds: [ failedEditJob.id, completedEditJob.id, secondaryGenerationJob.id, queuedEditJob.id ]
          },
          {
            sorting: new GenerationJobSorting(GenerationJobSortingProperty.Duration, false),
            expectedJobIds: [ completedEditJob.id, failedEditJob.id, secondaryGenerationJob.id, queuedEditJob.id ]
          },
          {
            sorting: new GenerationJobSorting(GenerationJobSortingProperty.Duration, true),
            expectedJobIds: [ failedEditJob.id, completedEditJob.id, secondaryGenerationJob.id, queuedEditJob.id ]
          }
        ];

      for (const sortingCase of sortingCases)
      {
        verifySearchResult(await searchJobs(new GenerationJobSearchParameters(undefined, sortingCase.sorting)), sortingCase.expectedJobIds);
      }
    }

    {
      // We verify filtering by "inputAssetId", "outputAssetId", "outputAssetKind", and their intersections
      const assetFilterCases: Array<{ readonly filter: GenerationJobFilter; readonly expectedJobIds: string[] }> =
        [
          {
            filter: createFilter({ inputAssetId: sourceImage.id }),
            expectedJobIds: [ completedEditJob.id, queuedEditJob.id ]
          },
          {
            filter: createFilter({ outputAssetId: outputImage.id, outputAssetKind: AssetKind.Image }),
            expectedJobIds: [ completedEditJob.id ]
          },
          {
            filter: createFilter({ outputAssetKind: AssetKind.Image }),
            expectedJobIds: [ completedEditJob.id ]
          },
          {
            filter: createFilter({ outputAssetId: randomUUID(), outputAssetKind: AssetKind.Image }),
            expectedJobIds: []
          },
          {
            filter: createFilter({ inputAssetId: sourceImage.id, outputAssetId: outputImage.id }),
            expectedJobIds: [ completedEditJob.id ]
          },
          {
            filter: createFilter({ inputAssetId: sourceImage.id, outputAssetId: unrelatedImage.id }),
            expectedJobIds: []
          },
          {
            filter: createFilter({ inputAssetId: randomUUID() }),
            expectedJobIds: []
          }
        ];

      for (const assetFilterCase of assetFilterCases)
      {
        verifySearchResult(await searchJobs(new GenerationJobSearchParameters(assetFilterCase.filter)), assetFilterCase.expectedJobIds);
      }
    }

    {
      // We verify that the "generation.counts" web service returns accurate unfiltered and disjunctive facet counts
      const expectedUnfilteredStatuses =
        [
          new GenerationJobStatusCount(GenerationJobStatus.Queued, 2),
          new GenerationJobStatusCount(GenerationJobStatus.Completed, 1),
          new GenerationJobStatusCount(GenerationJobStatus.Failed, 1)
        ];

      verifyFacetCounts(await generationController.counts(new GenerationJobCountsParameters()), {
        statuses: expectedUnfilteredStatuses,
        extensions:
          [
            new GenerationJobExtensionCount(primaryExtensionId, 3),
            new GenerationJobExtensionCount(secondaryExtensionId, 1)
          ],
        aiModels:
          [
            new GenerationJobAiModelCount(primaryExtensionId, editModelId, editModel.name, 3),
            new GenerationJobAiModelCount(secondaryExtensionId, secondaryModelId, secondaryGenerationJob.aiModelName, 1)
          ],
        modalities:
          [
            new GenerationJobModalityCount(AiModelModality.ImageEditing, 3),
            new GenerationJobModalityCount(AiModelModality.ImageGeneration, 1)
          ]
      });

      // We verify disjunctive counting: filtering by "Completed" keeps sibling statuses while narrowing the other dimensions
      verifyFacetCounts(
        await generationController.counts(new GenerationJobCountsParameters(createFilter({ statuses: [ GenerationJobStatus.Completed ] }))),
        {
          statuses: expectedUnfilteredStatuses,
          extensions: [ new GenerationJobExtensionCount(primaryExtensionId, 1) ],
          aiModels: [ new GenerationJobAiModelCount(primaryExtensionId, editModelId, editModel.name, 1) ],
          modalities: [ new GenerationJobModalityCount(AiModelModality.ImageEditing, 1) ]
        }
      );

      // We verify that a non-matching asset filter short-circuits all facet counts to empty arrays
      verifyFacetCounts(
        await generationController.counts(new GenerationJobCountsParameters(createFilter({ inputAssetId: randomUUID() }))),
        {
          statuses: [],
          extensions: [],
          aiModels: [],
          modalities: []
        }
      );
    }

    {
      // We verify that the "image.references" web service reports "generationJobIds" for both input and output images, and empty for unused images
      await verifyGenerationJobReferences(sourceImage.id, [ queuedEditJob.id, completedEditJob.id ]);
      await verifyGenerationJobReferences(unrelatedImage.id, [ failedEditJob.id ]);
      await verifyGenerationJobReferences(outputImage.id, [ completedEditJob.id ]);
      await verifyGenerationJobReferences(unusedImage.id, []);
    }
  });

});

describe("Generation with application", () =>
{

  const base = new Base(true);

  beforeAll(async () =>
  {
    await Base.beforeAll();
    paths.requiresApiKey = true;
  });

  beforeEach(async () =>
  {
    GenerationService.setTimings({ pollTickIntervalMilliseconds: 50, cancellationGraceTimeoutMilliseconds: 250 });
    await base.beforeEach(async () =>
    {
      paths.unpackedExtensionsDirectoryPath = base.prepareEmptyDirectory("unpackedExtensions");
    });
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    GenerationService.resetTimings();
    await base.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Base.afterAll();
  });

  test("Synchronous execution, reporting, retry, and delete", async () =>
  {
    const { extensionId, apiKey } = await installGenerationExtension(base, "generation-synchronous", true);
    const { image: outputImage } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, "output-repository", RepositoryMode.Watching);
    const extensionController = base.getExtensionController();
    const generationController = base.getGenerationController();
    const policyContext = createExtensionPolicyContext(extensionId);

    const synchronousModelId = "synchronous-model-1";
    const firstPrompt = "A mountain landscape";
    const secondPrompt = "A stormy sea";
    const progressMessage = "Denoising step 9/20";
    const usageCurrency = "USD";
    const rateLimitMessage = "Provider rate limit reached";

    await extensionController.setAiModels(Base.allPolicyContext, extensionId, [ createSynchronousImageModel(synchronousModelId) ]);

    const connection = await base.connectExtensionSocket(extensionId, apiKey);
    const updatedListener = base.registerEventListener(EventEntity.Generation, GenerationEventAction.Updated);
    const deletedListener = base.registerEventListener(EventEntity.Generation, GenerationEventAction.Deleted);

    const createdJob = await createImageJob(base, extensionId, synchronousModelId, firstPrompt);

    // We wait for dispatch over Socket.IO with mode: "execute"
    await waitForExpect(() =>
    {
      const generateEvents = connection.getChannelEvents(generateChannel);
      expect(generateEvents).toHaveLength(1);
      const eventValue = generateEvents[0].value as { mode: string; request: { jobId: string; parameters?: Record<string, unknown> } };
      expect(eventValue.mode).toEqual("execute");
      expect(eventValue.request.jobId).toEqual(createdJob.id);
      expect(eventValue.request.parameters).toEqual({ prompt: firstPrompt });
      expect("prompt" in eventValue.request).toEqual(false);
    });

    const runningJob = await expectJobStatus(base, createdJob.id, GenerationJobStatus.Running);
    expect(runningJob.startDate).toBeDefined();

    // A synchronous job rejects submit
    await expect(generationController.submit(policyContext, createdJob.id, new GenerationJobSubmit("provider-1"))).rejects.toThrow(ServiceError);

    // We report intermediate progress
    await generationController.report(
      policyContext,
      createdJob.id,
      new GenerationJobProgressReport(new GenerationJobProgress(45, progressMessage))
    );
    const progressingJob = await generationController.get(createdJob.id);
    expect(progressingJob.progress).toEqual({ percentage: 45, message: progressMessage });

    // Completing with a non-existent image id is rejected
    await expect(reportJobCompleted(base, policyContext, createdJob.id, randomUUID())).rejects.toThrow(ServiceError);

    // We complete the job with the stored output image and usage metadata
    const usage = new GenerationJobUsage(2_350, 0.04, usageCurrency, undefined, 120, 480);
    await reportJobCompleted(base, policyContext, createdJob.id, outputImage.id, usage);

    const completedJob = await expectJobStatus(base, createdJob.id, GenerationJobStatus.Completed);
    expect(completedJob.outputAssets).toHaveLength(1);
    expect(completedJob.outputAssets[0]).toEqual({ kind: AssetKind.Image, id: outputImage.id });
    expect(completedJob.usage).toEqual(
      {
        durationMilliseconds: 2_350,
        cost: 0.04,
        currency: usageCurrency,
        inputTokens: 120,
        outputTokens: 480
      }
    );
    expect(completedJob.completionDate).toBeDefined();

    // We verify the generation updated event was emitted with outputAssets
    expect(updatedListener).toHaveBeenCalledWith(
      NotifierService.buildEvent(EventEntity.Generation, GenerationEventAction.Updated),
      expect.objectContaining(
        {
          id: createdJob.id,
          status: GenerationJobStatus.Completed,
          outputAssets: [ expect.objectContaining({ kind: AssetKind.Image, id: outputImage.id }) ]
        }
      )
    );

    // Verifies that a completed job cannot be retried
    await expectToRejectWithHttpStatus(() => generationController.retry(createdJob.id), CONFLICT);

    // We create a second job and fail it to exercise retry and delete
    const secondJob = await createRunningImageJob(base, extensionId, synchronousModelId, secondPrompt);

    // Verifies that an active running job cannot be deleted
    await expectToRejectWithHttpStatus(() => generationController.delete(secondJob.id), CONFLICT);

    // We report failure
    await generationController.report(
      policyContext,
      secondJob.id,
      new GenerationJobFailedReport(new GenerationJobError(GenerationErrorCode.Quota, rateLimitMessage))
    );
    const failedJob = await expectJobStatus(base, secondJob.id, GenerationJobStatus.Failed);
    expect(failedJob.error).toEqual({ code: GenerationErrorCode.Quota, message: rateLimitMessage });

    // Retrying creates a fresh job with identical parameters
    const retriedJob = await generationController.retry(secondJob.id);
    expect(retriedJob.id).not.toEqual(secondJob.id);
    expect(retriedJob.prompt).toEqual(secondPrompt);
    await waitForJobStatus(base, retriedJob.id, GenerationJobStatus.Running);
    await reportJobCompleted(base, policyContext, retriedJob.id, outputImage.id);

    // Deleting a completed job does not delete the stored output image
    await generationController.delete(createdJob.id);
    base.expectEvent(deletedListener, EventEntity.Generation, GenerationEventAction.Deleted, expect.objectContaining({ id: createdJob.id }));
    await expectToRejectWithHttpStatus(() => generationController.get(createdJob.id), NOT_FOUND);
    const stillExistingImage = await base.getImageController().get(outputImage.id);
    expect(stillExistingImage.id).toEqual(outputImage.id);

    await connection.disconnect();
  });

  test("Asynchronous submission, implicit polling, progress, completion, and timeout", async () =>
  {
    const { extensionId, apiKey } = await installGenerationExtension(base, "generation-asynchronous", true);
    const { image: outputImage } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, "asynchronous-output-repository", RepositoryMode.Watching);
    const extensionController = base.getExtensionController();
    const generationController = base.getGenerationController();
    const policyContext = createExtensionPolicyContext(extensionId);

    const asynchronousModelId = "asynchronous-model-1";
    const providerJobId = "remote-job-42";
    const providerEndpoint = "https://provider.test/jobs/42";
    const submittedMessage = "Submitted";
    const renderingMessage = "Rendering";

    await extensionController.setAiModels(Base.allPolicyContext, extensionId, [ createAsynchronousImageModel(asynchronousModelId, true) ]);

    const connection = await base.connectExtensionSocket(extensionId, apiKey);
    const job = await createImageJob(base, extensionId, asynchronousModelId, "A futuristic skyline");

    // We verify dispatch over Socket.IO with mode: "submit"
    await waitForExpect(() =>
    {
      const generateEvents = connection.getChannelEvents(generateChannel);
      expect(generateEvents).toHaveLength(1);
      const eventValue = generateEvents[0].value as { mode: string; request: { jobId: string } };
      expect(eventValue.mode).toEqual("submit");
      expect(eventValue.request.jobId).toEqual(job.id);
    });

    // Submitting hands the job off to polling
    await generationController.submit(
      policyContext,
      job.id,
      new GenerationJobSubmit(providerJobId, { endpoint: providerEndpoint }, 60, new GenerationJobProgress(10, submittedMessage))
    );
    const pollingJob = await expectJobStatus(base, job.id, GenerationJobStatus.Polling);
    expect(pollingJob.providerJobId).toEqual(providerJobId);
    expect(pollingJob.progress).toEqual({ percentage: 10, message: submittedMessage });

    // An idempotent retry with an identical providerJobId succeeds while a different providerJobId conflicts
    await generationController.submit(policyContext, job.id, new GenerationJobSubmit(providerJobId));
    await expectToRejectWithHttpStatus(() => generationController.submit(policyContext, job.id, new GenerationJobSubmit("remote-job-99")), CONFLICT);

    // The back-end poller dispatches the implicit image.generate.poll event without requiring manifest declaration
    await waitForExpect(() =>
    {
      const pollEvents = connection.getChannelEvents(generatePollChannel);
      expect(pollEvents.length).toBeGreaterThanOrEqual(1);
      const pollEventValue = pollEvents[0].value as {
        providerJobId: string;
        providerState: Record<string, unknown>;
        request: { jobId: string };
      };
      expect(pollEventValue.providerJobId).toEqual(providerJobId);
      expect(pollEventValue.providerState).toEqual({ endpoint: providerEndpoint });
      expect(pollEventValue.request.jobId).toEqual(job.id);
    });

    // The extension reports intermediate progress with updated providerState and a short pollIntervalMilliseconds
    await generationController.report(
      policyContext,
      job.id,
      new GenerationJobProgressReport(new GenerationJobProgress(70, renderingMessage), { step: 2 }, 60)
    );
    const updatedPollingJob = await generationController.get(job.id);
    expect(updatedPollingJob.progress).toEqual({ percentage: 70, message: renderingMessage });
    const persistedPollingJob = await base.getRegularDatabaseProvider().generationJob.findUnique({ where: { id: job.id } });
    expect(persistedPollingJob?.pollAttempts).toEqual(1);
    expect(persistedPollingJob?.providerState).toEqual({ step: 2 });

    // We wait for the second poll and complete the job
    await waitForExpect(() =>
    {
      const pollEvents = connection.getChannelEvents(generatePollChannel);
      expect(pollEvents.length).toBeGreaterThanOrEqual(2);
      const pollEventValue = pollEvents[1].value as { providerState: Record<string, unknown> };
      expect(pollEventValue.providerState).toEqual({ step: 2 });
    });
    await reportJobCompleted(base, policyContext, job.id, outputImage.id);
    await expectJobStatus(base, job.id, GenerationJobStatus.Completed);

    // Polling timeout fails a stale polling job with GenerationErrorCode.Timeout
    GenerationService.setTimings({ maximumPollingDurationMilliseconds: 80 });
    const timeoutJob = await createRunningImageJob(base, extensionId, asynchronousModelId, "A slow cloud job");
    // We use a poll interval greater than maximumPollingDurationMilliseconds so the first due poll deterministically hits the timeout branch
    await generationController.submit(policyContext, timeoutJob.id, new GenerationJobSubmit("remote-timeout-1", undefined, 120));

    const timedOutJob = await waitForJobStatus(base, timeoutJob.id, GenerationJobStatus.Failed);
    expect(timedOutJob.error?.code).toEqual(GenerationErrorCode.Timeout);

    await connection.disconnect();
  });

  test("Cancellation flows, grace timeout, and submit-cancellation race", async () =>
  {
    const { extensionId, apiKey } = await installGenerationExtension(base, "generation-cancellation", true);
    const extensionController = base.getExtensionController();
    const generationController = base.getGenerationController();
    const policyContext = createExtensionPolicyContext(extensionId);

    const nonCancellableModelId = "non-cancellable-model";
    const cancellableAsynchronousModelId = "cancellable-asynchronous-model";
    const cancelProviderJobId = "cancel-provider-1";
    const lateProviderJobId = "late-provider-identifier";

    await extensionController.setAiModels(
      Base.allPolicyContext,
      extensionId,
      [
        createSynchronousImageModel(nonCancellableModelId, { supportsCancel: false }),
        createAsynchronousImageModel(cancellableAsynchronousModelId, true)
      ]
    );

    // 1. A queued job cancels immediately when the extension is disconnected
    const queuedJob = await createImageJob(base, extensionId, cancellableAsynchronousModelId, "Queued cancel test");
    const cancelledQueued = await generationController.cancel(queuedJob.id);
    expect(cancelledQueued.status).toEqual(GenerationJobStatus.Cancelled);
    expect(cancelledQueued.error?.code).toEqual(GenerationErrorCode.Cancelled);
    await expectToRejectWithHttpStatus(() => generationController.cancel(queuedJob.id), CONFLICT);

    const connection = await base.connectExtensionSocket(extensionId, apiKey);

    // 2. A running job with supportsCancel=false cancels immediately without emitting image.generate.cancel
    const nonCancellableJob = await createRunningImageJob(base, extensionId, nonCancellableModelId, "Immediate cancel");
    const cancelledImmediate = await generationController.cancel(nonCancellableJob.id);
    expect(cancelledImmediate.status).toEqual(GenerationJobStatus.Cancelled);
    expect(connection.getChannelEvents(generateCancelChannel)).toHaveLength(0);

    // 3. A running job with supportsCancel=true transitions to cancelling, emits image.generate.cancel, and confirms via report
    const confirmedCancelJob = await createRunningImageJob(base, extensionId, cancellableAsynchronousModelId, "Graceful cancel");
    await generationController.submit(policyContext, confirmedCancelJob.id, new GenerationJobSubmit(cancelProviderJobId, undefined, 10_000));
    const cancellingJob = await generationController.cancel(confirmedCancelJob.id);
    expect(cancellingJob.status).toEqual(GenerationJobStatus.Cancelling);

    await waitForExpect(() =>
    {
      const cancelEvents = connection.getChannelEvents(generateCancelChannel);
      expect(cancelEvents).toHaveLength(1);
      const cancelEventValue = cancelEvents[0].value as { jobId: string; providerJobId?: string };
      expect(cancelEventValue.jobId).toEqual(confirmedCancelJob.id);
      expect(cancelEventValue.providerJobId).toEqual(cancelProviderJobId);
    });

    await generationController.report(
      policyContext,
      confirmedCancelJob.id,
      new GenerationJobFailedReport(new GenerationJobError(GenerationErrorCode.Cancelled, "Provider confirmed cancellation"))
    );
    await expectJobStatus(base, confirmedCancelJob.id, GenerationJobStatus.Cancelled);

    // 4. A cancelling job that never reports back is forced to cancel after the grace timeout
    const graceTimeoutJob = await createRunningImageJob(base, extensionId, cancellableAsynchronousModelId, "Grace timeout cancel");
    await generationController.cancel(graceTimeoutJob.id);
    await expectJobStatus(base, graceTimeoutJob.id, GenerationJobStatus.Cancelling);
    await waitForJobStatus(base, graceTimeoutJob.id, GenerationJobStatus.Cancelled);

    // 5. Submit-cancellation race persists providerJobId and re-emits cancel when cancel arrives before submit
    GenerationService.setTimings({ cancellationGraceTimeoutMilliseconds: 5_000 });
    const raceJob = await createRunningImageJob(base, extensionId, cancellableAsynchronousModelId, "Submit race cancel");
    const cancelCountBeforeRace = connection.getChannelEvents(generateCancelChannel).length;
    await generationController.cancel(raceJob.id);
    await waitForExpect(() =>
    {
      expect(connection.getChannelEvents(generateCancelChannel)).toHaveLength(cancelCountBeforeRace + 1);
    });
    await generationController.submit(policyContext, raceJob.id, new GenerationJobSubmit(lateProviderJobId, { token: "abc" }));
    await waitForExpect(() =>
    {
      const cancelEvents = connection.getChannelEvents(generateCancelChannel);
      expect(cancelEvents).toHaveLength(cancelCountBeforeRace + 2);
      const secondCancelEventValue = cancelEvents[cancelEvents.length - 1].value as {
        jobId: string;
        providerJobId?: string;
      };
      expect(secondCancelEventValue.jobId).toEqual(raceJob.id);
      expect(secondCancelEventValue.providerJobId).toEqual(lateProviderJobId);
    });

    await connection.disconnect();
  });

  test("Concurrency throttling, extension disconnect/reconnect, uninstall, and restart recovery", async () =>
  {
    const { extensionId, apiKey } = await installGenerationExtension(
      base,
      "generation-lifecycle",
      true,
      [
        {
          events: [ ManifestEvent.ImageGenerate ],
          maximumCount: 1,
          durationInMilliseconds: 50
        }
      ]
    );
    const { image: outputImage } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, "lifecycle-repository", RepositoryMode.Watching);
    const extensionController = base.getExtensionController();
    const generationController = base.getGenerationController();
    const policyContext = createExtensionPolicyContext(extensionId);

    const throttledSynchronousModelId = "synchronous-throttled-model";
    const asynchronousLifecycleModelId = "asynchronous-lifecycle-model";

    await extensionController.setAiModels(
      Base.allPolicyContext,
      extensionId,
      [
        createSynchronousImageModel(throttledSynchronousModelId),
        createAsynchronousImageModel(asynchronousLifecycleModelId, true)
      ]
    );

    let connection = await base.connectExtensionSocket(extensionId, apiKey);

    // 1. Throttling keeps the second job queued with maximumCount=1 until the first job completes
    const firstJob = await createRunningImageJob(base, extensionId, throttledSynchronousModelId, "Job 1");
    const secondJob = await createImageJob(base, extensionId, throttledSynchronousModelId, "Job 2");
    await base.wait(120);
    await expectJobStatus(base, secondJob.id, GenerationJobStatus.Queued);

    // Completing job 1 releases the concurrency slot and dispatches job 2
    await reportJobCompleted(base, policyContext, firstJob.id, outputImage.id);
    await waitForJobStatus(base, secondJob.id, GenerationJobStatus.Running);

    // 2. Disconnecting fails running jobs while preserving polling and queued jobs, and reconnecting resumes both
    const pollingJob = await createImageJob(base, extensionId, asynchronousLifecycleModelId, "Polling job");
    // We complete job 2 so pollingJob can run and submit
    await reportJobCompleted(base, policyContext, secondJob.id, outputImage.id);
    await waitForJobStatus(base, pollingJob.id, GenerationJobStatus.Running);
    await generationController.submit(policyContext, pollingJob.id, new GenerationJobSubmit("poll-survives-disconnect", undefined, 10_000));

    // We create a running job and a queued job, then disconnect
    const runningOnDisconnect = await createRunningImageJob(base, extensionId, throttledSynchronousModelId, "Running on disconnect");
    const queuedOnDisconnect = await createImageJob(base, extensionId, throttledSynchronousModelId, "Queued on disconnect");

    await connection.disconnect();

    const failedAfterDisconnect = await waitForJobStatus(base, runningOnDisconnect.id, GenerationJobStatus.Failed);
    expect(failedAfterDisconnect.error?.code).toEqual(GenerationErrorCode.ExtensionDisconnected);
    await expectJobStatus(base, pollingJob.id, GenerationJobStatus.Polling);
    await expectJobStatus(base, queuedOnDisconnect.id, GenerationJobStatus.Queued);

    // Reconnecting resumes the queued job and triggers a prompt poll for pollingJob
    connection = await base.connectExtensionSocket(extensionId, apiKey);
    await waitForExpect(async () =>
    {
      await expectJobStatus(base, queuedOnDisconnect.id, GenerationJobStatus.Running);
      expect(connection.getChannelEvents(generatePollChannel).length).toBeGreaterThanOrEqual(1);
    });

    // 3. Startup recovery marks stale running as failed, stale cancelling as canceled, and preserves queued and polling jobs
    GenerationService.setTimings({ cancellationGraceTimeoutMilliseconds: 30_000 });
    const cancellingBeforeRestart = await createImageJob(base, extensionId, asynchronousLifecycleModelId, "Cancelling before restart");
    await reportJobCompleted(base, policyContext, queuedOnDisconnect.id, outputImage.id);
    await waitForJobStatus(base, cancellingBeforeRestart.id, GenerationJobStatus.Running);
    await generationController.cancel(cancellingBeforeRestart.id);
    await expectJobStatus(base, cancellingBeforeRestart.id, GenerationJobStatus.Cancelling);

    // We disconnect before setting up stale running state directly in SQLite so restart recovery (not disconnect) transitions it
    await connection.disconnect();
    const database = base.getRegularDatabaseProvider();
    const staleRunningJob = await createImageJob(base, extensionId, throttledSynchronousModelId, "Stale running");
    const queuedBeforeRestart = await createImageJob(base, extensionId, throttledSynchronousModelId, "Queued before restart");
    await database.generationJob.update(
      {
        where: { id: staleRunningJob.id },
        data: { status: GenerationJobStatus.Running }
      }
    );

    await base.restart();

    const recoveredStaleRunningJob = await expectJobStatus(base, staleRunningJob.id, GenerationJobStatus.Failed);
    expect(recoveredStaleRunningJob.error?.code).toEqual(GenerationErrorCode.ExtensionDisconnected);
    await expectJobStatus(base, cancellingBeforeRestart.id, GenerationJobStatus.Cancelled);
    await expectJobStatus(base, pollingJob.id, GenerationJobStatus.Polling);
    await expectJobStatus(base, queuedBeforeRestart.id, GenerationJobStatus.Queued);

    // 4. Uninstalling deterministically fails all active jobs for that extension before returning
    await base.getExtensionController().uninstall(extensionId);
    await expectJobStatus(base, pollingJob.id, GenerationJobStatus.Failed);
    await expectJobStatus(base, queuedBeforeRestart.id, GenerationJobStatus.Failed);
  });

});
