import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import {
  type AiModel,
  type AiModelImageGenerationSpecification,
  AiModelModality,
  type ApiHelper,
  AssetKind,
  GenerationApiHelper,
  GenerationError,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationInputSlotRole,
  GenerationParameterRole,
  type GenerationRecipe,
  ImageFormat,
  type ImageGenerationRequest,
  PromptKind
} from "@picteus/extension-sdk";

import { BflClient, BflEndpointRegion, BflModelTechnicalId } from "./bflClient.js";
import { PARAMETER_KEYS } from "./bflDescriptorHelpers.js";
import { BflImageGenerator } from "./bflImageGenerator.js";


interface RecordedStoreCall
{

  readonly repositoryId: string;

  readonly bytes: Buffer;

  readonly nameWithoutExtension?: string;

  readonly relativeDirectoryPath?: string;

  readonly parentId?: string;

  readonly sourceUrl?: string;

  readonly generationRequest?: ImageGenerationRequest;

  readonly providerJobId?: string;

  readonly recipe?: GenerationRecipe;

  readonly withSelfTag?: boolean;

}

const SAMPLE_IMAGE_BYTES = Buffer.from([ 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a ]);
const SAMPLE_MASK_BYTES = Buffer.from([ 0xff, 0xd8, 0xff, 0xe0 ]);
const OUTPUT_IMAGE_BYTES = Buffer.from([ 0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02, 0x03 ]);
const JSON_HEADERS = { "content-type": "application/json" };

function createMockApiHelper(
  slotImagesByRole: Partial<Record<GenerationInputSlotRole, readonly { readonly imageId: string; readonly bytes: Buffer }[]>> = {},
  sourceLocation?: { readonly repositoryId: string; readonly relativeDirectoryPath?: string }
): { readonly apiHelper: ApiHelper; readonly storedCalls: RecordedStoreCall[] }
{
  const storedCalls: RecordedStoreCall[] = [];
  const apiHelper =
    {
      generation:
        {
          downloadSlotImages: async (_request: ImageGenerationRequest, role: GenerationInputSlotRole) =>
            [ ...(slotImagesByRole[role] ?? []) ],
          resolveTargetRepositoryId: async (request: ImageGenerationRequest) =>
            request.targetRepositoryId ?? sourceLocation?.repositoryId ?? "repo-extension",
          getPrimarySourceImageId: () => slotImagesByRole[GenerationInputSlotRole.Source]?.[0]?.imageId,
          buildRecipe: (request: ImageGenerationRequest, options: { readonly modelTags?: string[]; readonly url?: string; readonly extraInstructions?: Record<string, unknown> }): GenerationRecipe =>
            ({
              schemaVersion: "2.0",
              software: "Picteus",
              modelTags: options.modelTags ?? [],
              inputAssets: [],
              prompt:
                {
                  kind: PromptKind.Instructions,
                  value:
                    {
                      ...(request.parameters ?? {}),
                      ...(options.extraInstructions ?? {})
                    }
                }
            } as unknown as GenerationRecipe),
          buildRecipeUi: GenerationApiHelper.prototype.buildRecipeUi
        },
      repositories:
        {
          resolveSourceImageLocation: async () => sourceLocation,
          storeImage: async (options: RecordedStoreCall) =>
          {
            storedCalls.push(options);
            return { id: `stored-${storedCalls.length}` };
          }
        }
    } as unknown as ApiHelper;

  return { apiHelper, storedCalls };
}

interface ParametersSchema
{

  readonly properties?: Record<string, Record<string, unknown>>;

  readonly required?: readonly string[];

}

function getParametersSchema(specification: AiModelImageGenerationSpecification): ParametersSchema | undefined
{
  return specification.parameters as ParametersSchema | undefined;
}

function isInvalidParametersError(error: unknown): boolean
{
  return error instanceof GenerationError && error.code === GenerationErrorCode.InvalidParameters;
}

function createRequest(
  technicalId: BflModelTechnicalId,
  overrides: Partial<ImageGenerationRequest> = {}
): ImageGenerationRequest
{
  const aiModel: AiModel =
    {
      technicalId,
      name: technicalId,
      modalities: [ AiModelModality.ImageGeneration ]
    };
  const { parameters: overrideParameters, ...restOverrides } = overrides;
  return {
    jobId: "job-123",
    aiModel,
    modality: AiModelModality.ImageGeneration,
    outputCount: 1,
    inputSlots: [],
    parameters:
      {
        prompt: "Editorial portrait in soft daylight",
        ...(overrideParameters ?? {})
      },
    ...restOverrides
  };
}

test("Computes valid asynchronous specifications under 64 KB for every declared BFL model", () =>
{
  const { apiHelper } = createMockApiHelper();
  const generator = new BflImageGenerator(apiHelper);
  const client = new BflClient("test-key");
  const models = client.getAvailableModels();

  assert.equal(models.length, Object.values(BflModelTechnicalId).length);

  for (const model of models)
  {
    const specification = generator.computeSpecification(model.technicalId);
    assert.equal(specification.executionMode, GenerationExecutionMode.Asynchronous);
    assert.equal(specification.supportsCancel, false);
    assert.equal(specification.output?.maximumCount, 1);

    const serializedSize = Buffer.byteLength(JSON.stringify(specification), "utf8");
    assert.ok(serializedSize < 64 * 1024, `Specification for ${model.technicalId} exceeds 64 KB`);

    for (const slot of specification.inputSlots ?? [])
    {
      assert.deepEqual(slot.acceptedAssets, [ { kind: AssetKind.Image } ]);
    }

    const parametersSchema = getParametersSchema(specification);
    const properties = parametersSchema?.properties;
    const required = parametersSchema?.required ?? [];
    if (properties !== undefined)
    {
      const propertyKeys = Object.keys(properties);
      const requiredSet = new Set<string>(required);
      let hasSeenOptionalProperty = false;
      for (const propertyKey of propertyKeys)
      {
        if (requiredSet.has(propertyKey) === true)
        {
          assert.equal(
            hasSeenOptionalProperty,
            false,
            `Model '${model.technicalId}' declares required parameter '${propertyKey}' after an optional parameter`
          );
        }
        else
        {
          hasSeenOptionalProperty = true;
        }
      }

      const mandatoryPromptKey = propertyKeys.find(propertyKey =>
      {
        const semantics = properties[propertyKey]["semantics"] as { readonly role?: string } | undefined;
        return requiredSet.has(propertyKey) === true && semantics?.role === GenerationParameterRole.Prompt;
      });
      if (mandatoryPromptKey !== undefined)
      {
        assert.equal(propertyKeys[0], mandatoryPromptKey, `Model '${model.technicalId}' must declare mandatory prompt '${mandatoryPromptKey}' first`);
        assert.equal(required[0], mandatoryPromptKey, `Model '${model.technicalId}' must list mandatory prompt '${mandatoryPromptKey}' first in required`);
      }
    }
    const seedProperty = properties?.[PARAMETER_KEYS.seed];
    if (seedProperty !== undefined)
    {
      assert.deepEqual(seedProperty["semantics"], { role: GenerationParameterRole.Seed });
    }
  }
});

test("Submits FLUX.2 multi-reference request and persists pollingUrl and cost telemetry in providerState", async () =>
{
  let capturedBody: Record<string, unknown> | undefined;
  const fetchFunction: typeof fetch = async (_input, requestInit) =>
  {
    capturedBody = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        id: "bfl-task-42",
        polling_url: "https://api.eu2.bfl.ai/v1/get_result?id=bfl-task-42",
        cost: 3,
        input_mp: 1.0,
        output_mp: 2.0
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  };

  const { apiHelper } = createMockApiHelper({
    [GenerationInputSlotRole.Reference]:
      [
        { imageId: "img-1", bytes: SAMPLE_IMAGE_BYTES },
        { imageId: "img-2", bytes: SAMPLE_MASK_BYTES }
      ]
  });
  const generator = new BflImageGenerator(apiHelper);
  const client = new BflClient("test-key", BflEndpointRegion.EU, { fetchFunction });

  const request = createRequest(BflModelTechnicalId.FLUX_2_PRO, {
    outputFormat: ImageFormat.Png,
    parameters: { width: 1024, height: 1024, seed: 7, disablePup: true, safetyTolerance: 3 }
  });
  const submitResult = await generator.submitImageGeneration(client, request);

  assert.equal(submitResult.status, "submitted");
  assert.equal(submitResult.providerJobId, "bfl-task-42");
  assert.equal(submitResult.providerState?.["pollingUrl"], "https://api.eu2.bfl.ai/v1/get_result?id=bfl-task-42");
  assert.equal(submitResult.providerState?.["costCredits"], 3);
  assert.equal(capturedBody?.["input_image"], SAMPLE_IMAGE_BYTES.toString("base64"));
  assert.equal(capturedBody?.["input_image_2"], SAMPLE_MASK_BYTES.toString("base64"));
  assert.equal(capturedBody?.["output_format"], "png");
  assert.equal(capturedBody?.["disable_pup"], true);
  assert.equal(capturedBody?.["seed"], 7);
});

test("Submits FLUX.1 Fill inpainting and FLUX Tools Virtual Try-On slot payloads accurately", async () =>
{
  const recordedPayloads: Record<string, Record<string, unknown>> = {};
  const fetchFunction: typeof fetch = async (input, requestInit) =>
  {
    const urlPath = new URL(String(input)).pathname;
    recordedPayloads[urlPath] = JSON.parse(String(requestInit?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({ id: "task-fill", polling_url: "https://api.bfl.ai/v1/get_result?id=task-fill" }),
      { status: 200, headers: JSON_HEADERS }
    );
  };

  const client = new BflClient("test-key", BflEndpointRegion.GLOBAL, { fetchFunction });

  const fillHelper = createMockApiHelper({
    [GenerationInputSlotRole.Source]: [ { imageId: "src-1", bytes: SAMPLE_IMAGE_BYTES } ],
    [GenerationInputSlotRole.Mask]: [ { imageId: "mask-1", bytes: SAMPLE_MASK_BYTES } ]
  });
  await new BflImageGenerator(fillHelper.apiHelper).submitImageGeneration(
    client,
    createRequest(BflModelTechnicalId.FLUX_PRO_1_0_FILL, {
      modality: AiModelModality.ImageInpainting,
      parameters: { steps: 30, guidance: 50 }
    })
  );
  assert.equal(recordedPayloads["/v1/flux-pro-1.0-fill"]["image"], SAMPLE_IMAGE_BYTES.toString("base64"));
  assert.equal(recordedPayloads["/v1/flux-pro-1.0-fill"]["mask"], SAMPLE_MASK_BYTES.toString("base64"));
  assert.equal(recordedPayloads["/v1/flux-pro-1.0-fill"]["steps"], 30);

  const vtoHelper = createMockApiHelper({
    [GenerationInputSlotRole.Character]: [ { imageId: "person-1", bytes: SAMPLE_IMAGE_BYTES } ],
    [GenerationInputSlotRole.Reference]: [ { imageId: "garment-1", bytes: SAMPLE_MASK_BYTES } ]
  });
  await new BflImageGenerator(vtoHelper.apiHelper).submitImageGeneration(
    client,
    createRequest(BflModelTechnicalId.FLUX_TOOLS_VTO_V2, {
      modality: AiModelModality.ImageEditing,
      parameters: { prompt: "Person wearing the jacket" }
    })
  );
  assert.equal(recordedPayloads["/v1/flux-tools/vto-v2"]["person"], SAMPLE_IMAGE_BYTES.toString("base64"));
  assert.equal(recordedPayloads["/v1/flux-tools/vto-v2"]["garment"], SAMPLE_MASK_BYTES.toString("base64"));
});

test("Polls pending, SafetyFilter moderated, and completed jobs with storage provenance and usage telemetry", async () =>
{
  let pollStep = 0;
  const fetchFunction: typeof fetch = async input =>
  {
    const url = String(input);
    if (url.startsWith("https://delivery.bfl.ai/"))
    {
      return new Response(OUTPUT_IMAGE_BYTES, { status: 200 });
    }
    pollStep += 1;
    if (pollStep === 1)
    {
      return new Response(JSON.stringify({ id: "bfl-task-99", status: "Processing", progress: 0.6 }), { status: 200, headers: JSON_HEADERS });
    }
    if (pollStep === 2)
    {
      return new Response(JSON.stringify({ id: "bfl-task-99", status: "Content Moderated" }), { status: 200, headers: JSON_HEADERS });
    }
    return new Response(
      JSON.stringify({
        id: "bfl-task-99",
        status: "Ready",
        cost: 5,
        result: { sample: "https://delivery.bfl.ai/signed/result.png", upsampled_prompt: "Detailed upsampled prompt" }
      }),
      { status: 200, headers: JSON_HEADERS }
    );
  };

  const { apiHelper, storedCalls } = createMockApiHelper(
    { [GenerationInputSlotRole.Source]: [ { imageId: "src-image", bytes: SAMPLE_IMAGE_BYTES } ] },
    { repositoryId: "repo-source", relativeDirectoryPath: "portraits" }
  );
  const generator = new BflImageGenerator(apiHelper);
  const client = new BflClient("test-key", BflEndpointRegion.GLOBAL, { fetchFunction });
  const request = createRequest(BflModelTechnicalId.FLUX_PRO_1_0_EXPAND, {
    modality: AiModelModality.ImageOutpainting,
    parameters: { left: 128, right: 128 }
  });
  const providerState =
    {
      pollingUrl: "https://api.bfl.ai/v1/get_result?id=bfl-task-99",
      submittedAt: Date.now() - 1_500,
      costCredits: 4,
      inputMegapixels: 1.2,
      outputMegapixels: 2.4
    };

  const pendingResult = await generator.pollImageGeneration(client, request, "bfl-task-99", providerState);
  assert.equal(pendingResult.status, "pending");
  assert.equal(pendingResult.progress?.percentage, 60);

  const moderatedResult = await generator.pollImageGeneration(client, request, "bfl-task-99", providerState);
  assert.equal(moderatedResult.status, "failed");
  assert.equal(moderatedResult.error.code, GenerationErrorCode.SafetyFilter);

  const completedResult = await generator.pollImageGeneration(client, request, "bfl-task-99", providerState);
  assert.equal(completedResult.status, "completed");
  assert.deepEqual(completedResult.outputImageIds, [ "stored-1" ]);
  assert.equal(completedResult.usage?.credits, 5);
  assert.equal(completedResult.usage?.cost, 0.05);
  assert.equal(completedResult.usage?.currency, "USD");
  assert.deepEqual(completedResult.usage?.details, { inputMegapixels: 1.2, outputMegapixels: 2.4 });

  assert.equal(storedCalls.length, 1);
  assert.equal(storedCalls[0].repositoryId, "repo-source");
  assert.equal(storedCalls[0].relativeDirectoryPath, "portraits");
  assert.equal(storedCalls[0].parentId, "src-image");
  assert.equal(storedCalls[0].generationRequest, request);
  assert.equal(storedCalls[0].providerJobId, "bfl-task-99");
  assert.equal(storedCalls[0].withSelfTag, true);
  assert.deepEqual(storedCalls[0].bytes, OUTPUT_IMAGE_BYTES);
});

test("Enforces BFL schema defaults and cross-field dimension and mask constraints", async () =>
{
  const { apiHelper } = createMockApiHelper();
  const generator = new BflImageGenerator(apiHelper);
  const fetchFunction: typeof fetch = async () =>
  {
    throw new Error("Expected local validation error before contacting the API");
  };
  const client = new BflClient("test-key", BflEndpointRegion.GLOBAL, { fetchFunction });

  // We verify updated OpenAPI defaults and bounds on FLUX 3.1 Image, FLUX 3 Image Klein, and FLUX.2 Flex.
  {
    const flux31Parameters = getParametersSchema(generator.computeSpecification(BflModelTechnicalId.FLUX_3_1_IMAGE));
    assert.equal(flux31Parameters?.properties?.[PARAMETER_KEYS.grounding]["default"], "off");
    assert.equal(flux31Parameters?.properties?.[PARAMETER_KEYS.width]["minimum"], 177);
    assert.equal(flux31Parameters?.properties?.[PARAMETER_KEYS.width]["maximum"], 11_600);

    const flux3KleinParameters = getParametersSchema(generator.computeSpecification(BflModelTechnicalId.FLUX_3_IMAGE_KLEIN));
    assert.equal(flux3KleinParameters?.properties?.[PARAMETER_KEYS.resolution]["default"], undefined);
    assert.equal(flux3KleinParameters?.required?.includes(PARAMETER_KEYS.resolution), false);

    const flux2FlexParameters = getParametersSchema(generator.computeSpecification(BflModelTechnicalId.FLUX_2_FLEX));
    assert.equal(flux2FlexParameters?.properties?.[PARAMETER_KEYS.guidance]["default"], 5);
    assert.equal(flux2FlexParameters?.properties?.[PARAMETER_KEYS.width]["maximum"], 4_096);
  }

  // We verify paired-dimension, area, aspect ratio, and mask-reference validation errors before submission.
  {
    await assert.rejects(
      () => generator.submitImageGeneration(client, createRequest(BflModelTechnicalId.FLUX_2_PRO, {
        parameters: { width: 1024 }
      })),
      isInvalidParametersError
    );

    await assert.rejects(
      () => generator.submitImageGeneration(client, createRequest(BflModelTechnicalId.FLUX_2_PRO, {
        parameters: { width: 4096, height: 2048 }
      })),
      isInvalidParametersError
    );

    await assert.rejects(
      () => generator.submitImageGeneration(client, createRequest(BflModelTechnicalId.FLUX_3_1_IMAGE, {
        parameters: { width: 200, height: 200 }
      })),
      isInvalidParametersError
    );

    await assert.rejects(
      () => generator.submitImageGeneration(client, createRequest(BflModelTechnicalId.FLUX_3_1_IMAGE, {
        parameters: { width: 4000, height: 400 }
      })),
      isInvalidParametersError
    );

    const maskOnlyHelper = createMockApiHelper({
      [GenerationInputSlotRole.Mask]: [ { imageId: "mask-1", bytes: SAMPLE_MASK_BYTES } ]
    });
    await assert.rejects(
      () => new BflImageGenerator(maskOnlyHelper.apiHelper).submitImageGeneration(
        client,
        createRequest(BflModelTechnicalId.FLUX_3_1_IMAGE, { modality: AiModelModality.ImageInpainting })
      ),
      isInvalidParametersError
    );

    const flux3ReferenceHelper = createMockApiHelper({
      [GenerationInputSlotRole.Reference]: [ { imageId: "ref-1", bytes: SAMPLE_IMAGE_BYTES } ]
    });
    await assert.rejects(
      () => new BflImageGenerator(flux3ReferenceHelper.apiHelper).submitImageGeneration(
        client,
        createRequest(BflModelTechnicalId.FLUX_3_IMAGE, {
          modality: AiModelModality.ImageEditing,
          parameters: { width: 3000, height: 3000 }
        })
      ),
      isInvalidParametersError
    );

    const outpaintingHelper = createMockApiHelper({
      [GenerationInputSlotRole.Source]: [ { imageId: "src-1", bytes: SAMPLE_IMAGE_BYTES } ]
    });
    await assert.rejects(
      () => new BflImageGenerator(outpaintingHelper.apiHelper).submitImageGeneration(
        client,
        createRequest(BflModelTechnicalId.FLUX_TOOLS_OUTPAINTING_V1, {
          modality: AiModelModality.ImageOutpainting,
          parameters: { width: 3000, height: 3000 }
        })
      ),
      isInvalidParametersError
    );
  }
});
