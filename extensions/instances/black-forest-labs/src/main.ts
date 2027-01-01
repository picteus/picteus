import {
  Communicator,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  GenerationError,
  GenerationErrorCode,
  type GenerationProviderState,
  type GenerationRecipe,
  ImageFeatureFormat,
  ImageFeatureType,
  type ImageGenerationPollResult,
  type ImageGenerationRequest,
  type ImageGenerationSubmitResult,
  type Information,
  type InstructionsPrompt,
  PicteusError,
  PicteusExtension,
  PromptKind,
  type SettingsValue,
  SetupReason
} from "@picteus/extension-sdk";

import { BFL_PROVIDER_NAME, BflClient, BflEndpointRegion, BflError, resolveBflEndpointRegion } from "./bflClient.js";
import { BflImageGenerator } from "./bflImageGenerator.js";


class BlackForestLabsExtension extends PicteusExtension
{

  private static readonly apiKeySettingName = "apiKey";

  private static readonly endpointSettingName = "endpoint";

  private static readonly generationDiagnosticKey = "generation";

  private readonly providerImageGenerator: BflImageGenerator = new BflImageGenerator(this.getApiHelper());

  private providerApiKey?: string;

  private providerEndpointRegion: BflEndpointRegion = BflEndpointRegion.GLOBAL;

  private providerClient?: BflClient;

  protected async onSetup(_communicator: Communicator, value: SettingsValue, reason: SetupReason): Promise<void>
  {
    this.providerApiKey = this.extractApiKey(value);
    this.providerEndpointRegion = resolveBflEndpointRegion(value[BlackForestLabsExtension.endpointSettingName]);
    this.providerClient = this.providerApiKey === undefined
      ? undefined
      : new BflClient(this.providerApiKey, this.providerEndpointRegion);

    if (reason === SetupReason.Start)
    {
      await this.getApiHelper().repositories.ensureExtensionRepository();
    }
  }

  protected async onAssess(_communicator: Communicator, value: SettingsValue): Promise<void>
  {
    const apiKey = this.extractApiKey(value);
    const endpointRegion = resolveBflEndpointRegion(value[BlackForestLabsExtension.endpointSettingName]);
    const diagnostics: Diagnostic[] = [];
    let information: Information | undefined = undefined;

    if (apiKey === undefined)
    {
      diagnostics.push(
        {
          severity: DiagnosticSeverity.Warning,
          concern: DiagnosticConcern.Configuration,
          title: `${BFL_PROVIDER_NAME} extension is not configured`,
          explanation: `The ${BFL_PROVIDER_NAME} API key is missing.`,
          action: "Configure the extension settings."
        }
      );
    }
    else
    {
      const assessmentClient = new BflClient(apiKey, endpointRegion);
      try
      {
        const credits = await assessmentClient.getCredits();
        information =
          {
            content: `Connected to **${BFL_PROVIDER_NAME}** (\`${assessmentClient.getBaseUrl()}\`). Available balance: **${credits} credits**.`
          };
      }
      catch (error: unknown)
      {
        const isAuthenticationError = error instanceof BflError && error.code === GenerationErrorCode.Authentication;
        diagnostics.push(
          {
            severity: DiagnosticSeverity.Error,
            concern: isAuthenticationError === true ? DiagnosticConcern.Authentication : DiagnosticConcern.Connectivity,
            title: isAuthenticationError === true
              ? `${BFL_PROVIDER_NAME} authentication failed`
              : `${BFL_PROVIDER_NAME} API is unreachable`,
            explanation: `Could not verify the ${BFL_PROVIDER_NAME} API key. Reason: ${PicteusError.extractMessage(error)}`,
            action: isAuthenticationError === true
              ? "Verify the API key in the extension settings."
              : "Check network connectivity and endpoint region settings."
          }
        );
      }
    }

    await this.getApiHelper().extension.setReport(diagnostics, information);
  }

  protected async onDeclareAiModels(_communicator: Communicator, _value: SettingsValue): Promise<void>
  {
    const client = this.providerClient;
    if (client === undefined)
    {
      return;
    }

    const models = client.getAvailableModels();
    await this.getApiHelper().extension.setAiModels(
      models.map(model => ({
        ...model,
        specifications: { imageGeneration: this.providerImageGenerator.computeSpecification(model.technicalId) }
      }))
    );
  }

  protected async onSubmitImageGeneration(
    _communicator: Communicator,
    request: ImageGenerationRequest
  ): Promise<ImageGenerationSubmitResult>
  {
    try
    {
      return await this.providerImageGenerator.submitImageGeneration(this.getProviderClientOrThrow(), request);
    }
    catch (error: unknown)
    {
      await this.reportAccountDiagnosticIfApplicable(error);
      throw error;
    }
  }

  protected async onPollImageGeneration(
    _communicator: Communicator,
    request: ImageGenerationRequest,
    providerJobId: string,
    providerState?: GenerationProviderState
  ): Promise<ImageGenerationPollResult>
  {
    try
    {
      const result = await this.providerImageGenerator.pollImageGeneration(
        this.getProviderClientOrThrow(),
        request,
        providerJobId,
        providerState
      );
      if (result.status === "completed")
      {
        await this.getApiHelper().extension.deleteDiagnostics(BlackForestLabsExtension.generationDiagnosticKey);
      }
      return result;
    }
    catch (error: unknown)
    {
      await this.reportAccountDiagnosticIfApplicable(error);
      throw error;
    }
  }

  protected async onComputeImageTags(_communicator: Communicator, imageId: string): Promise<void>
  {
    const recipe = await this.extractApplicationMetadataRecipe(imageId);
    if (recipe === undefined)
    {
      return;
    }
    await this.getApiHelper().images.setSelfTag(imageId, recipe.prompt.kind === PromptKind.Instructions);
  }

  protected async onComputeImageFeatures(_communicator: Communicator, imageId: string): Promise<void>
  {
    const recipe = await this.extractApplicationMetadataRecipe(imageId);
    if (recipe === undefined || recipe.prompt.kind !== PromptKind.Instructions)
    {
      return;
    }
    const prompt: InstructionsPrompt = recipe.prompt as InstructionsPrompt;
    const recipeUi = this.providerImageGenerator.buildRecipeUi(prompt.value);
    await this.getApiHelper().images.ensureFeatures(imageId, [
      {
        type: ImageFeatureType.Recipe,
        format: ImageFeatureFormat.Ui,
        value: recipeUi.toString()
      }
    ]);
  }

  private extractApiKey(value: SettingsValue): string | undefined
  {
    const rawApiKey = value[BlackForestLabsExtension.apiKeySettingName];
    return typeof rawApiKey === "string" && rawApiKey.trim().length > 0 ? rawApiKey.trim() : undefined;
  }

  private getProviderClientOrThrow(): BflClient
  {
    if (this.providerClient === undefined)
    {
      throw new GenerationError(GenerationErrorCode.Authentication, `The ${BFL_PROVIDER_NAME} API key is not configured.`);
    }
    return this.providerClient;
  }

  private async reportAccountDiagnosticIfApplicable(error: unknown): Promise<void>
  {
    if (error instanceof GenerationError === false)
    {
      return;
    }
    if (error.code !== GenerationErrorCode.Authentication && error.code !== GenerationErrorCode.Quota)
    {
      return;
    }

    const isAuthentication = error.code === GenerationErrorCode.Authentication;
    await this.getApiHelper().extension.addDiagnostic({
      key: BlackForestLabsExtension.generationDiagnosticKey,
      severity: DiagnosticSeverity.Error,
      concern: isAuthentication === true ? DiagnosticConcern.Authentication : DiagnosticConcern.Quota,
      title: isAuthentication === true
        ? `${BFL_PROVIDER_NAME} authentication error`
        : `${BFL_PROVIDER_NAME} quota or credit limit reached`,
      explanation: error.message,
      action: isAuthentication === true
        ? "Verify your API key in the extension settings."
        : "Check your credit balance or rate limits in the Black Forest Labs dashboard."
    });
  }

  private async extractApplicationMetadataRecipe(imageId: string): Promise<GenerationRecipe | undefined>
  {
    const applicationMetadata = await this.getApiHelper().images.getApplicationMetadata(imageId);
    const extensionMetadataItem = applicationMetadata.items.find(item => item.extensionId === this.extensionId);
    if (extensionMetadataItem === undefined)
    {
      return undefined;
    }
    return extensionMetadataItem.value as GenerationRecipe;
  }

}

new BlackForestLabsExtension().run().catch((error: unknown) =>
{
  console.error(error);
  throw error;
});
