import {
  type ApiHelper,
  type CaptionFeatureInput,
  Communicator,
  type ComputeImageCaption,
  type ComputeImageEligibleTags,
  ImageFormat,
  PicteusError
} from "@picteus/extension-sdk";

import { GeminiClient } from "./geminiClient.js";


export class GeminiVisionEnricher
{

  private static readonly visionImageDownloadOptions =
    {
      format: ImageFormat.Jpeg,
      edge: 1_024
    } as const;

  constructor(private readonly apiHelper: ApiHelper)
  {
  }

  public async computeEligibleTags(
    geminiClient: GeminiClient,
    communicator: Communicator,
    imageId: string,
    eligibleTags: ComputeImageEligibleTags[],
    maximumTokens?: number
  ): Promise<void>
  {
    const imagesHelper = this.apiHelper.images;
    const { base64: imageBase64 } = await imagesHelper.downloadBase64(imageId, GeminiVisionEnricher.visionImageDownloadOptions);
    const collectedTags: string[] = [];
    let hasComputedSuccessfully: boolean = false;

    for (const eligibleTag of eligibleTags)
    {
      const model: string = eligibleTag.aiModel.technicalId;
      communicator.sendLog(`Evaluating image against ${eligibleTag.tags.length} candidate tag(s) using model '${model}'…`, "info");

      try
      {
        const result = await geminiClient.extractTags(
          {
            model,
            imageBase64,
            tags: eligibleTag.tags,
            promptTemplate: eligibleTag.question,
            maximumTokens
          }
        );
        hasComputedSuccessfully = true;

        if (result.tags.length > 0)
        {
          communicator.sendLog(`Auto-tagging completed in ${result.durationInMilliseconds} ms. Selected ${result.tags.length} tag(s): [${result.tags.join(", ")}]`, "info");
          collectedTags.push(...result.tags);
        }
        else
        {
          communicator.sendLog(`Auto-tagging completed in ${result.durationInMilliseconds} ms. No candidate tags matched the image content.`, "info");
        }
      }
      catch (error: unknown)
      {
        communicator.sendLog(`Failed to compute tags for the image with model '${model}'. Reason: ${PicteusError.extractMessage(error)}`, "error");
      }
    }

    if (hasComputedSuccessfully === true)
    {
      await imagesHelper.setTags(imageId, collectedTags);
      communicator.sendLog(`Updated tags for image '${imageId}'`, "info");
    }
  }

  public async computeCaptions(
    geminiClient: GeminiClient,
    communicator: Communicator,
    imageId: string,
    captions: ComputeImageCaption[],
    maximumTokens?: number
  ): Promise<void>
  {
    const imagesHelper = this.apiHelper.images;
    const { base64: imageBase64 } = await imagesHelper.downloadBase64(imageId, GeminiVisionEnricher.visionImageDownloadOptions);
    const generatedCaptions: CaptionFeatureInput[] = [];

    for (const caption of captions)
    {
      const model: string = caption.aiModel.technicalId;
      communicator.sendLog(`Generating caption for image '${imageId}' using model '${model}'…`, "info");

      try
      {
        const result = await geminiClient.generateChatCompletion(
          {
            model,
            prompt: caption.question,
            imageBase64,
            maximumTokens
          }
        );

        communicator.sendLog(`The generated caption took ${result.durationInMilliseconds} ms and returned the response '${result.content}'`, "debug");

        if (result.content.length > 0)
        {
          generatedCaptions.push(
            {
              modelTechnicalId: model,
              value: result.content
            }
          );
        }
      }
      catch (error: unknown)
      {
        communicator.sendLog(`Failed to compute caption for the image with model '${model}'. Reason: ${PicteusError.extractMessage(error)}`, "error");
      }
    }

    if (generatedCaptions.length > 0)
    {
      await imagesHelper.ensureCaptions(imageId, generatedCaptions);
      communicator.sendLog(`Updated ${generatedCaptions.length} caption feature(s) for image '${imageId}'`, "info");
    }
  }

}
