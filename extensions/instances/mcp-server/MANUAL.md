# Summary

This extension runs a [Model Context Protocol (MCP)](https://modelcontextprotocol.io/introduction) server alongside
[Picteus](https://github.com/picteus/Picteus). It exposes tools generated from the Picteus back-end API over the
Streamable HTTP transport. An MCP-compatible AI agent can connect to the server, discover the available tools, and use
them to work with Picteus data — for example, to find images, inspect image or collection information, or make changes
through API operations available to the agent.

The extension provides a connection endpoint ; it does not include an AI model or agent. The agent runs in a separate
MCP-compatible client, and the operations it can perform depend on the API tools exposed by the running server.

# Prerequisites

- Use an AI agent or client that supports MCP over Streamable HTTP.
- The agent must be able to reach the machine and port running the extension. If the agent runs in a container or on
  another machine, `localhost` refers to that agent environment, not the Picteus host ; configure a reachable address
  and network route.

# Settings

- **Port number** (`portNumber`): port used by the MCP server, from `1` to `65535`. The default is `3004`. The MCP
  endpoint is `http://localhost:<portNumber>/mcp`.
- **API Key** (`apiKey`): Picteus API key used for API requests when the Picteus back end requires API-key
  authentication. If API-key authentication is enabled, configure a valid key here.

# Using an AI agent

1. Configure the extension settings and confirm that the server is running. The extension's information displays the
   MCP endpoint and a health-check URL.
2. Add the endpoint to an MCP-compatible client's server configuration. The following is a generic configuration
   example ; use the format required by your client:

   ```json
   {
     "mcpServers": {
       "picteus": {
         "url": "http://localhost:3004/mcp"
       }
     }
   }
   ```

3. If you changed the port, replace `3004` with the configured port. For an agent running outside the Picteus host,
   replace `localhost` with an address the agent can reach.
4. Restart or reload the MCP client if required, then ask the agent to list the Picteus tools or perform a task using
   them.

An agent could, for example, search for images matching a request, retrieve details for an image or collection, or
update Picteus data through the relevant available API tools. The generated tool list follows the Picteus back-end API ;
it is not limited to read-only operations. Review proposed actions before allowing the agent to make changes.<

The Picteus API key is used by the server for calls to the back end. It is not a separate credential for each MCP
client. Connect only trusted clients, and do not expose the MCP endpoint to untrusted networks.
