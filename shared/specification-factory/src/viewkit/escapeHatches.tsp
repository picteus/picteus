import "./base.tsp";
import "./modifiers.tsp";

namespace Picteus.ViewKit;

@summary("Supported syntax highlighting languages for formatted code blocks.")
enum CodeLanguage {
  @summary("XML markup syntax")
  xml: "xml",

  @summary("JSON format syntax")
  json: "json",

  @summary("YAML format syntax")
  yaml: "yaml"
}

@summary("Monospace code block or formatted code snippet representation.")
@doc("Use for source-like or preformatted textual content (including XML, JSON, and YAML) that should be rendered in a code-oriented style. The language is a presentation hint; the content is not parsed or validated as code by this contract.")
@uiWidget("code")
@dslAlias("code")
@customRenderer
model CodeElement extends UiElement {
  @summary("Discriminator type")
  type: "code";

  ...ContentBlockElement;

  @summary("Optional syntax highlighting language identifier")
  @doc("Optional syntax hint for the renderer. Supported values describe highlighting modes and do not validate the snippet's syntax.")
  language?: CodeLanguage;
}

@summary("Full Markdown fallback block rendered with core typographic hierarchy, spacing, and styling.")
@doc("Use this custom-renderer escape hatch when the structured ViewKit elements cannot express the required rich text. Markdown rendering is a presentation fallback; prefer typed elements when consumers need to inspect individual values.")
@uiWidget("markdown")
@dslAlias("markdown")
@customRenderer
model MarkdownBlockElement extends UiElement {
  @summary("Discriminator type")
  type: "markdown";

  ...ContentBlockElement;
}

@summary("Sandboxed HTML rendering escape hatch.")
@doc("Use only when structured elements or Markdown cannot represent the required content. Rendering occurs in a sandboxed host context, but callers should still avoid embedding untrusted content and should not assume access to application privileges.")
@uiWidget("html")
@dslAlias("html")
@customRenderer
model HtmlBlockElement extends UiElement {
  @summary("Discriminator type")
  type: "html";

  ...ContentBlockElement;
}
