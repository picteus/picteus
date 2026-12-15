import "../../dist/emitter/sdk/decorators.js";

using TypeSpec.Reflection;

@summary("Extension SDK shared data structures, enums, and Socket.IO wire-protocol envelopes.")
@doc("Defines the shared types used by the TypeScript and Python extension SDKs.")
@openApiSource("../picteus-ws-client", "picteus_ws_client")
namespace Picteus.Sdk;

@summary("Declares the OpenAPI client import locations for TypeScript and Python.")
extern dec openApiSource(target: Namespace, tsImportPath: valueof string, pyImportModule: valueof string);

@summary("Marks a model stub as an externally generated OpenAPI model.")
extern dec openApiModel(target: Model);

@summary("Selects the Python representation emitted for a model.")
extern dec pythonKind(target: Model, kind: valueof "typedDict" | "dataclass");

@summary("Marks a declaration as internal to the SDK wire protocol and excluded from public barrel exports.")
extern dec internalOnly(target: Model | Enum | Union);

@openApiModel
model AiModel {}

@openApiModel
model ImageFormat {}

@openApiModel
model ImageResizeRender {}

@openApiModel
model Repository {}

@summary("Reason why the extension setup callback was invoked.")
enum SetupReason {
  Start: "start",
  Settings: "settings",
}

@summary("Cause of an InstructionReturnedError raised by Communicator.launchIntent.")
enum InstructionReturnedErrorCause {
  Cancel: "cancel",
  Error: "error",
}

@summary("Event channel names dispatched from the back-end to extensions.")
enum EventName {
  ProcessRunCommand: "process.runCommand",
  ImageCreated: "image.created",
  ImageUpdated: "image.updated",
  ImageTagsUpdated: "image.tags.updated",
  ImageFeaturesUpdated: "image.features.updated",
  ImageEmbeddingsUpdated: "image.embeddings.updated",
  ImageDeleted: "image.deleted",
  ImageComputeFeatures: "image.computeFeatures",
  ImageComputeEmbeddings: "image.computeEmbeddings",
  ImageComputeTags: "image.computeTags",
  ImageRunCommand: "image.runCommand",
  TextComputeEmbeddings: "text.computeEmbeddings",
}

@summary("Well-known keyed diagnostic identifiers shared across extensions.")
enum ExtensionDiagnosticKey {
  @summary("Diagnostic key used when declaring AI models fails.")
  AiModels: "aiModels",
}

@summary("Log severity levels accepted by Communicator log helpers.")
union LogLevel {
  "debug",
  "info",
  "warn",
  "error",
}

@summary("Entity categories referenced by extension logs and events.")
union EntityType {
  "image",
  "repository",
  "collection",
}

@summary("Reference to an entity associated with a log or event.")
@pythonKind("typedDict")
model Entity {
  @summary("Category of the referenced entity.")
  type: EntityType;

  @summary("Unique identifier of the referenced entity.")
  id: string | int64;
}

@summary("Extension version transition metadata supplied during upgrade checks.")
@pythonKind("dataclass")
model Versions {
  @summary("Current installed extension version.")
  current: string;

  @summary("Previously installed extension version, if any.")
  previous?: string;
}

@summary("Image caption computation request sent to an extension.")
@pythonKind("typedDict")
model ComputeImageCaption {
  @summary("AI model descriptor selected for caption generation.")
  aiModel: AiModel;

  @summary("Prompt or question guiding the caption generation.")
  question: string;
}

@summary("Image eligible tags computation request sent to an extension.")
@pythonKind("typedDict")
model ComputeImageEligibleTags {
  @summary("AI model descriptor selected for tag evaluation.")
  aiModel: AiModel;

  @summary("Prompt or question guiding the tag selection.")
  question: string;

  @summary("Candidate tag names to evaluate against the image.")
  tags: string[];
}

@summary("Image embedding computation request sent to an extension.")
@pythonKind("typedDict")
model ComputeImageEmbedding {
  @summary("AI model descriptor selected for embedding generation.")
  aiModel: AiModel;
}

@summary("Structured HTTP error details captured by ApiCallError.")
@pythonKind("typedDict")
model ApiCallErrorDetails {
  @summary("HTTP response status code.")
  status: int32;

  @summary("Application-specific error code returned by the back-end, or -1 if unavailable.")
  code: int32;

  @summary("Human-readable error message returned by the back-end.")
  message: string;
}

@summary("Options for downloading an image.")
@pythonKind("typedDict")
model DownloadImageOptions {
  @summary("Optional target image format for conversion.")
  format?: ImageFormat;

  @summary("Optional target width in pixels.")
  width?: int32;

  @summary("Optional target height in pixels.")
  height?: int32;

  @summary("Optional maximum edge length in pixels applied to both width and height.")
  edge?: int32;

  @summary("Optional resize rendering mode when resizing.")
  resizeRender?: ImageResizeRender;

  @summary("Whether to strip metadata from the downloaded image.")
  stripMetadata?: boolean;
}

@summary("Base64-encoded image payload.")
@pythonKind("dataclass")
model DownloadedImageBase64 {
  @summary("Base64-encoded image bytes.")
  base64: string;

  @summary("Resolved MIME type of the downloaded image.")
  mimeType: string;
}

@summary("Caption feature entry.")
@pythonKind("typedDict")
model CaptionFeatureInput {
  @summary("Technical identifier of the AI model that produced the caption.")
  modelTechnicalId: string;

  @summary("Caption text produced by the AI model.")
  value: string;
}

@summary("Options for ensuring the extension's attached repository.")
@pythonKind("typedDict")
model EnsureExtensionRepositoryOptions {
  @summary("Optional repository display name, defaulting to the extension manifest name.")
  name?: string;

  @summary("Optional repository comment, defaulting to a generated description from the name.")
  comment?: string;

  @summary("Whether to bypass the cached repository instance and query the back-end again.")
  shouldForceRefresh?: boolean;
}

@summary("Resolved repository and relative path information for an existing source image.")
@pythonKind("dataclass")
model SourceImageLocation {
  @summary("Repository owning the source image.")
  repository: Repository;

  @summary("Identifier of the repository owning the source image.")
  repositoryId: string;

  @summary("Directory path of the source image relative to its repository root, if nested.")
  relativeDirectoryPath?: string;

  @summary("Base file name of the source image without its extension.")
  nameWithoutExtension: string;
}

@internalOnly
@summary("Internal lifecycle Socket.IO channels exchanged with the back-end.")
enum ExtensionChannel {
  Versions: "extension.versions",
  Ready: "extension.ready",
  Settings: "extension.settings",
  Assess: "extension.assess",
  DeclareAiModels: "extension.declareAiModels",
}

@internalOnly
@summary("Socket.IO event names exchanged between extensions and the back-end.")
enum SocketEvent {
  Connection: "connection",
  Events: "events",
  Instructions: "instructions",
}

@internalOnly
@summary("Runtime environment identifiers reported by an extension on Socket.IO handshake.")
enum RuntimeEnvironment {
  Node: "node",
  Python: "python",
}

@internalOnly
@summary("Extension startup parameters loaded from parameters.json.")
@pythonKind("typedDict")
model ExtensionParameters {
  @summary("Unique identifier of the running extension.")
  extensionId: string;

  @summary("Base URL of the back-end web services.")
  webServicesBaseUrl: string;

  @summary("Optional API key used to authenticate against the back-end.")
  apiKey?: string;
}

@internalOnly
@summary("Handshake payload emitted by an extension on Socket.IO connection.")
@pythonKind("typedDict")
model ConnectionPayload {
  @summary("Whether the extension connection is open.")
  isOpen: boolean;

  @summary("Version of the extension SDK.")
  sdkVersion: string;

  @summary("Runtime environment of the extension process.")
  environment: RuntimeEnvironment;
}

@internalOnly
@summary("Handshake acknowledgment returned by the back-end on Socket.IO connection.")
@pythonKind("typedDict")
model ConnectionResult {
  @summary("Maximum Socket.IO message payload size in bytes.")
  maximumPayloadSizeInBytes: int32;
}

@internalOnly
@summary("Inbound Socket.IO event envelope dispatched by the back-end.")
@pythonKind("typedDict")
model EventCommand {
  @summary("Target channel or EventName for the command.")
  channel: string;

  @summary("Correlation context identifier for outbound instructions.")
  contextId: string;

  @summary("Event emission timestamp in Unix epoch milliseconds.")
  milliseconds: int64;

  @summary("Channel-specific event payload object.")
  value: Record<unknown>;
}

@internalOnly
@summary("Inbound extension.versions payload extending Versions with an upgrade flag.")
@pythonKind("typedDict")
model VersionsWithUpgrade extends Versions {
  @summary("Whether the extension should execute its upgrade callback.")
  upgrade: boolean;
}

@internalOnly
@summary("Outbound log instruction payload sent over the instructions Socket.IO event.")
@pythonKind("typedDict")
model LogInstruction {
  @summary("Log message text.")
  message: string;

  @summary("Log severity level.")
  level: LogLevel;

  @summary("Optional entity associated with the log entry.")
  entity?: Entity;
}

@internalOnly
@summary("Outbound event acknowledgment payload sent over the instructions Socket.IO event.")
@pythonKind("typedDict")
model AcknowledgmentInstruction {
  @summary("Whether the event handler completed without error.")
  success: boolean;
}

@internalOnly
@summary("Callback response returned by the back-end after executing an intent.")
@pythonKind("typedDict")
model IntentCallbackResult {
  @summary("Result value returned by the intent, if successful.")
  value?: unknown;

  @summary("Cancellation reason when the user or host canceled the intent.")
  cancel?: string;

  @summary("Error message when intent execution failed.")
  error?: string;
}

@internalOnly
@summary("Base payload for image-scoped events carrying an image identifier.")
@pythonKind("typedDict")
model ImageEventPayload {
  @summary("Identifier of the target image.")
  id: string;
}

@internalOnly
@summary("Payload for the image.computeTags event.")
@pythonKind("typedDict")
model ComputeImageTagsPayload extends ImageEventPayload {
  @summary("Optional list of eligible tag evaluation requests.")
  eligibleTags?: ComputeImageEligibleTags[];
}

@internalOnly
@summary("Payload for the image.computeFeatures event.")
@pythonKind("typedDict")
model ComputeImageFeaturesPayload extends ImageEventPayload {
  @summary("Optional list of caption generation requests.")
  captions?: ComputeImageCaption[];
}

@internalOnly
@summary("Payload for the image.computeEmbeddings event.")
@pythonKind("typedDict")
model ComputeImageEmbeddingsPayload extends ImageEventPayload {
  @summary("Optional list of image embedding computation requests.")
  embeddings?: ComputeImageEmbedding[];
}

@internalOnly
@summary("Payload for the image.runCommand event.")
@pythonKind("typedDict")
model ImagesCommandPayload {
  @summary("Identifier of the command declared in manifest.json.")
  commandId: string;

  @summary("Identifiers of the images targeted by the command.")
  imageIds: string[];

  @summary("Optional command parameters supplied by the caller.")
  parameters?: Record<unknown>;
}

@internalOnly
@summary("Payload for the process.runCommand event.")
@pythonKind("typedDict")
model ProcessCommandPayload {
  @summary("Identifier of the command declared in manifest.json.")
  commandId: string;

  @summary("Optional command parameters supplied by the caller.")
  parameters?: Record<unknown>;
}

@internalOnly
@summary("Payload for the text.computeEmbeddings event.")
@pythonKind("typedDict")
model TextComputeEmbeddingsPayload {
  @summary("Input text to embed.")
  text: string;

  @summary("Optional AI model descriptor selected for text embedding.")
  aiModel?: AiModel;
}
