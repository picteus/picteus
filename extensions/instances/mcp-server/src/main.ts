import path from "node:path";
import fs from "node:fs";
import net from "node:net";
import process from "node:process";

import {
  Communicator,
  type Diagnostic,
  DiagnosticConcern,
  DiagnosticSeverity,
  PicteusExtension,
  type SettingsValue
} from "@picteus/extension-sdk";


class McpServerExtension extends PicteusExtension
{

  private currentPortNumber?: number;

  private stopMcpServer?: () => void;

  protected async onReady(communicator?: Communicator): Promise<void>
  {
    await this.setup(communicator!, await this.getSettings());
  }

  protected async onSettings(communicator: Communicator, value: SettingsValue): Promise<void>
  {
    await this.setup(communicator, value);
  }

  private async setup(communicator: Communicator, value: SettingsValue): Promise<void>
  {
    const extensionApi = this.getExtensionApi();

    const reportSetupFailure = async (diagnostic: Diagnostic): Promise<void> =>
    {
      await extensionApi.extensionSetDiagnostics({ id: this.extensionId, diagnostic: [ diagnostic ] });
      if (this.currentPortNumber === undefined)
      {
        await extensionApi.extensionDeleteInformation({ id: this.extensionId });
      }
    };

    const reportStartupFailure = async (title: string, explanation: string, action: string, concern: DiagnosticConcern = DiagnosticConcern.Runtime): Promise<void> =>
    {
      await reportSetupFailure({
        severity: DiagnosticSeverity.Error,
        concern,
        key: "server-startup",
        title,
        explanation,
        action
      });
    };

    const portNumber: number | undefined = value["portNumber"];
    const apiKey: string | undefined = value["apiKey"];
    const isPortMissing = portNumber === undefined;
    const isApiKeyMissing = (apiKey === undefined || apiKey.length === 0) && this.parameters.apiKey !== undefined;
    if (isPortMissing === true || isApiKeyMissing === true)
    {
      const explanation = isPortMissing === true && isApiKeyMissing === true
        ? "The MCP server cannot start until both the port number and Picteus API key are configured."
        : isPortMissing === true
          ? "The MCP server cannot start until its port number is configured."
          : "Picteus requires an API key, but none is configured in the extension settings. The MCP server cannot start without an API key.";
      await reportSetupFailure({
        severity: DiagnosticSeverity.Warning,
        concern: DiagnosticConcern.Configuration,
        key: "missing-configuration",
        title: "MCP server is not configured",
        explanation,
        action: "Configure the extension settings."
      });
      return;
    }

    process.env["PORT"] = String(portNumber);
    process.env["API_BASE_URL"] = this.parameters.webServicesBaseUrl;
    if (apiKey !== undefined)
    {
      process.env["API_KEY_API_KEY"] = apiKey;
    }
    else
    {
      delete process.env["API_KEY_API_KEY"];
    }
    fs.writeFileSync(path.join(process.cwd(), ".env"), `PORT=${portNumber}\nAPI_BASE_URL=${this.parameters.webServicesBaseUrl}\nAPI_KEY_API_KEY=${apiKey ?? ""}\n`);

    if (this.currentPortNumber !== portNumber)
    {
      async function checkPortAvailability(portNumber: number): Promise<NodeJS.ErrnoException | undefined>
      {
        return await new Promise<NodeJS.ErrnoException | undefined>((resolve) =>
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

      const portError = await checkPortAvailability(portNumber);
      if (portError !== undefined)
      {
        if (portError.code === "EADDRINUSE")
        {
          await reportStartupFailure(
            `Port ${portNumber} is already in use`,
            `The MCP server could not start on port ${portNumber} because another process is already listening on this port.`,
            "Choose a different port number in the extension settings.",
            DiagnosticConcern.Configuration
          );
        }
        else
        {
          await reportStartupFailure(
            `Failed to bind MCP server to port ${portNumber}`,
            `The MCP server could not bind to port ${portNumber}: ${portError.message}`,
            "Choose another port number or check permissions."
          );
        }
        return;
      }

      if (this.stopMcpServer !== undefined)
      {
        this.stopMcpServer();
        this.stopMcpServer = undefined;
      }

      const baseUrl = `http://localhost:${portNumber}`;
      let isReady: boolean;
      try
      {
        const { main, SERVER_NAME } = await import("../generated/src/index.js");
        communicator.sendLog(`Starting the MCP server on port number ${portNumber}`, "info");
        await main();
        isReady = await this.waitForServerReady(baseUrl, SERVER_NAME);
      }
      catch (error)
      {
        const errorMessage = error instanceof Error ? error.message : String(error);
        await reportStartupFailure(
          "MCP server failed to start",
          `An error occurred while starting the MCP server on port ${portNumber}: ${errorMessage}`,
          "Check the extension settings."
        );
        return;
      }

      if (isReady === false)
      {
        await reportStartupFailure(
          "MCP server failed health check",
          `The MCP server did not respond as ready at '${baseUrl}/health' within the startup timeout.`,
          "Check the port configuration in the extension settings."
        );
        return;
      }

      this.currentPortNumber = portNumber;
      this.stopMcpServer = async () =>
      {
        communicator.sendLog(`Stopping the MCP server`, "info");
      };
    }

    await extensionApi.extensionSetDiagnostics({ id: this.extensionId, diagnostic: [] });
    const baseUrl = `http://localhost:${portNumber}`;
    const mcpEndpointUrl = `${baseUrl}/mcp`;
    await extensionApi.extensionSetInformation({
      id: this.extensionId, information: {
        content: [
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
        ].join("\n")
      }
    });
  }

  private async waitForServerReady(baseUrl: string, expectedServerName: string): Promise<boolean>
  {
    const maximumAttemptsCount = 20;
    const delayInMilliseconds = 250;
    for (let index = 0; index < maximumAttemptsCount; index++)
    {
      try
      {
        const response = await fetch(`${baseUrl}/health`);
        if (response.ok === true)
        {
          const body = await response.json() as { status?: string; server?: string };
          if (body.status === "OK" && body.server === expectedServerName)
          {
            return true;
          }
        }
      }
      catch
      {
        // Server is still binding the socket; retry shortly
      }
      await new Promise((resolve) => setTimeout(resolve, delayInMilliseconds));
    }
    return false;
  }

}

new McpServerExtension().run().catch((error) =>
{
  console.error(error);
  throw error;
});
