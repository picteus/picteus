import {
  type AiModel,
  type Diagnostic,
  type ExtensionAiModel,
  ExtensionApi,
  type Information,
  type KeyedDiagnostic
} from "../picteus-ws-client";


export class ExtensionApiHelper
{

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

  async setAiModels(models: AiModel[]): Promise<ExtensionAiModel[]>
  {
    return await this.extensionApi.extensionSetAiModels({
      id: this.extensionId,
      aiModel: models
    });
  }

}
