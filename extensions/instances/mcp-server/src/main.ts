import path from "node:path";
import fs from "node:fs";
import net from "node:net";
import process from "node:process";

import {
  Communicator,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  type Information,
  PicteusExtension,
  type SettingsValue,
  SetupReason
} from "@picteus/extension-sdk";


interface StartupFailure
{

  readonly portNumber: number;

  readonly diagnostic: Diagnostic;

}


class McpServerExtension extends PicteusExtension
{

  private currentPortNumber?: number;

  private expectedServerName?: string;

  private lastStartupFailure?: StartupFailure;

  private stopMcpServer?: () => void;

  protected async onSetup(communicator: Communicator, value: SettingsValue, _reason: SetupReason): Promise<void>
  {
    if (this.validateConfiguration(value) === undefined)
    {
      const portNumber: number = value["portNumber"];
      const apiKey: string | undefined = value["apiKey"];
      this.applyEnvironmentConfiguration(portNumber, apiKey);

      if (this.currentPortNumber !== portNumber)
      {
        await this.startMcpServer(communicator, portNumber);
      }
    }

    await this.onAssess(communicator, value);
  }

  protected async onAssess(_communicator: Communicator, value: SettingsValue): Promise<void>
  {
    const configurationDiagnostic = this.validateConfiguration(value);
    if (configurationDiagnostic !== undefined)
    {
      await this.publishReport(this.currentPortNumber, [ configurationDiagnostic ]);
      return;
    }

    const portNumber = value["portNumber"] as number;
    const baseUrl = `http://localhost:${portNumber}`;

    if (this.currentPortNumber === portNumber)
    {
      const isHealthy = await this.probeServerHealth(baseUrl, this.expectedServerName);
      if (isHealthy === true)
      {
        await this.publishReport(portNumber, []);
      }
      else
      {
        const unreachableDiagnostic: Diagnostic =
          {
            severity: DiagnosticSeverity.Error,
            concern: DiagnosticConcern.Connectivity,
            title: "MCP server is unreachable",
            explanation: `The MCP server did not respond with a healthy status at '${baseUrl}/health'.`,
            action: "Check the port configuration or restart the extension."
          };
        await this.publishReport(undefined, [ unreachableDiagnostic ]);
      }
      return;
    }

    const notRunningDiagnostic = await this.diagnoseNotRunning(portNumber);
    await this.publishReport(this.currentPortNumber, [ notRunningDiagnostic ]);
  }

  private applyEnvironmentConfiguration(portNumber: number, apiKey: string | undefined): void
  {
    process.env["PORT"] = String(portNumber);
    process.env["API_BASE_URL"] = this.parameters.webServicesBaseUrl;
    const apiKeyEnvironmentVariable = "API_KEY_API_KEY";
    if (apiKey !== undefined)
    {
      process.env[apiKeyEnvironmentVariable] = apiKey;
    }
    else
    {
      delete process.env[apiKeyEnvironmentVariable];
    }
    fs.writeFileSync(path.join(process.cwd(), ".env"), `PORT=${portNumber}\nAPI_BASE_URL=${this.parameters.webServicesBaseUrl}\n${apiKeyEnvironmentVariable}=${apiKey ?? ""}\n`);
  }

  private async startMcpServer(communicator: Communicator, portNumber: number): Promise<void>
  {
    this.lastStartupFailure = undefined;

    // We verify port availability before disrupting any running server or launching main()
    const portError = await this.checkPortAvailability(portNumber);
    if (portError !== undefined)
    {
      return;
    }

    if (this.stopMcpServer !== undefined)
    {
      this.stopMcpServer();
      this.stopMcpServer = undefined;
    }

    const baseUrl = `http://localhost:${portNumber}`;
    let isReady: boolean;
    let serverName: string;
    try
    {
      const { main, SERVER_NAME } = await import("../generated/src/index.js");
      serverName = SERVER_NAME;
      communicator.sendLog(`Starting the MCP server on port number ${portNumber}`, "info");
      await main();
      isReady = await this.waitForServerReady(baseUrl, serverName);
    }
    catch (error)
    {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.lastStartupFailure =
        {
          portNumber,
          diagnostic:
            {
              severity: DiagnosticSeverity.Error,
              concern: DiagnosticConcern.Runtime,
              title: "MCP server failed to start",
              explanation: `An error occurred while starting the MCP server on port ${portNumber}: ${errorMessage}`,
              action: "Check the extension settings."
            }
        };
      return;
    }

    if (isReady === false)
    {
      this.lastStartupFailure =
        {
          portNumber,
          diagnostic:
            {
              severity: DiagnosticSeverity.Error,
              concern: DiagnosticConcern.Runtime,
              title: "MCP server failed health check",
              explanation: `The MCP server did not respond as ready at '${baseUrl}/health' within the startup timeout.`,
              action: "Check the port configuration in the extension settings."
            }
        };
      return;
    }

    this.currentPortNumber = portNumber;
    this.expectedServerName = serverName;
    this.stopMcpServer = () =>
    {
      communicator.sendLog("Stopping the MCP server", "info");
    };
  }

  private async diagnoseNotRunning(portNumber: number): Promise<Diagnostic>
  {
    if (this.lastStartupFailure !== undefined && this.lastStartupFailure.portNumber === portNumber)
    {
      return this.lastStartupFailure.diagnostic;
    }

    const portError = await this.checkPortAvailability(portNumber);
    if (portError !== undefined)
    {
      if (portError.code === "EADDRINUSE")
      {
        return {
          severity: DiagnosticSeverity.Error,
          concern: DiagnosticConcern.Configuration,
          title: `Port ${portNumber} is already in use`,
          explanation: `The MCP server could not start on port ${portNumber} because another process is already listening on this port.`,
          action: "Choose a different port number in the extension settings."
        };
      }
      else
      {
        return {
          severity: DiagnosticSeverity.Error,
          concern: DiagnosticConcern.Connectivity,
          title: `Failed to bind MCP server to port ${portNumber}`,
          explanation: `The MCP server could not bind to port ${portNumber}: ${portError.message}`,
          action: "Choose another port number or check permissions."
        };
      }
    }

    return {
      severity: DiagnosticSeverity.Error,
      concern: DiagnosticConcern.Runtime,
      title: `MCP server is not running on port ${portNumber}`,
      explanation: `Port ${portNumber} is available, but the MCP server is not currently started on it.`,
      action: "Restart the extension or save the extension settings to start the MCP server."
    };
  }

  private async publishReport(runningPortNumber: number | undefined, diagnostics: Diagnostic[]): Promise<void>
  {
    const report =
      {
        information: runningPortNumber !== undefined ? this.buildRunningInformation(runningPortNumber) : undefined,
        diagnostics
      };
    await this.getExtensionApi().extensionSetReport(
      {
        id: this.extensionId,
        report
      }
    );
  }

  private validateConfiguration(settings: SettingsValue): Diagnostic | undefined
  {
    const portNumber: number | undefined = settings["portNumber"];
    const apiKey: string | undefined = settings["apiKey"];
    const isPortMissing = portNumber === undefined;
    const isApiKeyMissing = (apiKey === undefined || apiKey.length === 0) && this.parameters.apiKey !== undefined;
    if (isPortMissing === false && isApiKeyMissing === false)
    {
      return undefined;
    }
    const explanation = isPortMissing === true && isApiKeyMissing === true
      ? "The MCP server cannot start until both the port number and Picteus API key are configured."
      : isPortMissing === true
        ? "The MCP server cannot start until its port number is configured."
        : "Picteus requires an API key, but none is configured in the extension settings. The MCP server cannot start without an API key.";
    return {
      severity: DiagnosticSeverity.Warning,
      concern: DiagnosticConcern.Configuration,
      title: "MCP server is not configured",
      explanation,
      action: "Configure the extension settings."
    };
  }

  private buildRunningInformation(portNumber: number): Information
  {
    const baseUrl = `http://localhost:${portNumber}`;
    const mcpEndpointUrl = `${baseUrl}/mcp`;
    const lines: string[] =
      [
        "The Picteus MCP server is running using the **Streamable HTTP** transport.",
        "",
        `- **MCP endpoint**: \`${mcpEndpointUrl}\``,
        `- **Browser playground**: [${baseUrl}/](${baseUrl}/)`,
        `- **Health check**: [${baseUrl}/health](${baseUrl}/health)`,
        "",
        "### Client configuration",
        "```json",
        "{",
        "  \"mcpServers\": {",
        "    \"picteus\": {",
        `      "url": "${mcpEndpointUrl}"`,
        "    }",
        "  }",
        "}",
        "```"
      ];
    return { content: lines.join("\n") };
  }

  private async checkPortAvailability(portNumber: number): Promise<NodeJS.ErrnoException | undefined>
  {
    return await new Promise<NodeJS.ErrnoException | undefined>(resolve =>
    {
      const probeServer = net.createServer();
      probeServer.once("error", (error: NodeJS.ErrnoException) =>
      {
        resolve(error);
      });
      probeServer.once("listening", () =>
      {
        probeServer.close(() =>
        {
          resolve(undefined);
        });
      });
      probeServer.listen(portNumber);
    });
  }

  private async probeServerHealth(baseUrl: string, expectedServerName?: string): Promise<boolean>
  {
    try
    {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok === true)
      {
        const body = await response.json() as { status?: string; server?: string };
        if (body.status === "OK" && (expectedServerName === undefined || body.server === expectedServerName))
        {
          return true;
        }
      }
    }
    catch
    {
      // We treat any network or parsing error as an unreachable server
    }
    return false;
  }

  private async waitForServerReady(baseUrl: string, expectedServerName: string): Promise<boolean>
  {
    const maximumAttemptsCount = 20;
    const delayInMilliseconds = 250;
    for (let index = 0; index < maximumAttemptsCount; index++)
    {
      if (await this.probeServerHealth(baseUrl, expectedServerName) === true)
      {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, delayInMilliseconds));
    }
    return false;
  }

}

new McpServerExtension().run().catch(error =>
{
  console.error(error);
  throw error;
});
