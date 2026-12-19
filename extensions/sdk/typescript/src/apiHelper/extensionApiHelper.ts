import {
  type AiModel,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  type ExtensionAiModel,
  ExtensionApi,
  type Information,
  type KeyedDiagnostic
} from "../picteus-ws-client";
import { ExtensionDiagnosticKey } from "../generated/sdkModels";
import { PicteusError } from "../errors";


export interface SetAiModelsOptions
{

  readonly shouldClearDiagnostic?: boolean;

  readonly diagnosticKey?: string;

}

export interface DeclareAiModelsOptions
{

  readonly diagnosticKey?: string;

  readonly errorTitle?: string;

  readonly formatErrorExplanation?: (error: unknown) => string;

  readonly classifyConcern?: (error: unknown) => DiagnosticConcern;

  readonly action?: string;

}

export class ExtensionApiHelper
{

  static readonly defaultAiModelsDeclarationErrorTitle = "AI models declaration failure";

  private readonly extensionId: string;

  private readonly extensionApi: ExtensionApi;

  constructor(extensionId: string, extensionApi: ExtensionApi)
  {
    this.extensionId = extensionId;
    this.extensionApi = extensionApi;
  }

  async setReport(diagnostics: Diagnostic[], information?: string | Information): Promise<void>
  {
    const resolvedInformation: Information | undefined = typeof information === "string" ? { content: information } : information;
    const report = resolvedInformation !== undefined ? {
      information: resolvedInformation,
      diagnostics
    } : { diagnostics };
    await this.extensionApi.extensionSetReport({
      id: this.extensionId,
      report
    });
  }

  async addDiagnostics(diagnostics: KeyedDiagnostic[]): Promise<void>
  {
    if (diagnostics.length === 0)
    {
      return;
    }
    await this.extensionApi.extensionAddDiagnostics({
      id: this.extensionId,
      keyedDiagnostic: diagnostics
    });
  }

  async addDiagnostic(diagnostic: KeyedDiagnostic): Promise<void>
  {
    await this.addDiagnostics([ diagnostic ]);
  }

  async deleteDiagnostics(key?: string): Promise<void>
  {
    await this.extensionApi.extensionDeleteDiagnostics({
      id: this.extensionId,
      key
    });
  }

  async setAiModels(models: AiModel[], options?: SetAiModelsOptions): Promise<ExtensionAiModel[]>
  {
    const storedModels = await this.extensionApi.extensionSetAiModels({
      id: this.extensionId,
      aiModel: models
    });
    if (options?.shouldClearDiagnostic !== false)
    {
      await this.deleteDiagnostics(options?.diagnosticKey ?? ExtensionDiagnosticKey.AiModels);
    }
    return storedModels;
  }

  async declareAiModels(loader: () => Promise<AiModel[]>, options?: DeclareAiModelsOptions): Promise<ExtensionAiModel[] | undefined>
  {
    const diagnosticKey = options?.diagnosticKey ?? ExtensionDiagnosticKey.AiModels;
    try
    {
      const models = await loader();
      return await this.setAiModels(models, { diagnosticKey, shouldClearDiagnostic: true });
    }
    catch (error: unknown)
    {
      const explanation = options?.formatErrorExplanation !== undefined ? options.formatErrorExplanation(error) : `Failed to retrieve available AI models. Reason: ${PicteusError.extractMessage(error)}`;
      const concern = options?.classifyConcern !== undefined ? options.classifyConcern(error) : DiagnosticConcern.Connectivity;
      await this.addDiagnostic({
        key: diagnosticKey,
        severity: DiagnosticSeverity.Error,
        concern,
        title: options?.errorTitle ?? ExtensionApiHelper.defaultAiModelsDeclarationErrorTitle,
        explanation,
        action: options?.action
      });
      return undefined;
    }
  }

}
