import * as fs from "node:fs";
import * as path from "node:path";

import {
  type CommandParameters,
  Communicator,
  DiagnosticConcern,
  DiagnosticSeverity,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFormat,
  ImageResizeRender,
  InstructionReturnedError,
  IntentDialogType,
  IntentDocumentNature,
  type IntentImage,
  IntentShowType,
  IntentUiAnchor,
  type OpenBrowserIntent,
  PicteusExtension,
  type ProcessCommandIntent,
  type SettingsValue,
  SetupReason,
  type ShowIntent,
  UiContainer,
  type UiIntent,
  type Versions
} from "@picteus/extension-sdk";


class TypeScriptExtension extends PicteusExtension
{

  protected async onInitialize(): Promise<boolean>
  {
    this.logger.debug(`The ${this.toString()} with name '${PicteusExtension.getManifest().name}' is initializing`);
    return await super.onInitialize();
  }

  protected async onTerminate(): Promise<void>
  {
    this.logger.debug(`The ${this.toString()} is terminating`);
  }

  protected async onUpgrade(communicator: Communicator, versions: Versions): Promise<void>
  {
    communicator.sendLog(`The ${this.toString()} ${versions.previous === undefined ? `has been installed with v${versions.current}` : `is upgrading from v${versions.previous} to v${versions.current}`}`, "info");
  }

  protected async onSetup(communicator: Communicator, settings: SettingsValue, reason: SetupReason): Promise<void>
  {
    if (reason === SetupReason.Start)
    {
      communicator.sendLog(`The ${this.toString()} is starting`, "debug");
      communicator.sendNotification({ key: "value" });
    }
    else
    {
      communicator.sendLog(`The extension with id '${this.extensionId}' was notified that the settings have been set`, "debug");
      await this.getExtensionApi().extensionDeleteDiagnostics({ id: this.extensionId });
    }
    await this.onAssess(communicator, settings);
  }

  protected async onAssess(communicator: Communicator, settings: SettingsValue): Promise<void>
  {
    communicator.sendLog(`Assessing the ${this.toString()} with settings: ${JSON.stringify(settings)}`, "debug");
    const manifest = PicteusExtension.getManifest();
    await this.getExtensionApi().extensionSetReport({
      id: this.extensionId,
      report: {
        information: {
          content: `The **${manifest.name}** extension (v${manifest.version}) is up and running.`
        },
        diagnostics: []
      }
    });
  }

  protected async onImageCreated(communicator: Communicator, imageId: string): Promise<void>
  {
    this.onImageTouched(communicator, imageId);
    await this.computeImageTags(imageId);
    await this.computeImageFeatures(imageId);
  }

  protected async onImageUpdated(communicator: Communicator, imageId: string): Promise<void>
  {
    this.onImageTouched(communicator, imageId);
    await this.computeImageTags(imageId);
    await this.computeImageFeatures(imageId);
  }

  protected async onImageDeleted(communicator: Communicator, imageId: string): Promise<void>
  {
    this.onImageTouched(communicator, imageId);
  }

  protected async onImageTagsUpdated(communicator: Communicator, imageId: string): Promise<void>
  {
    this.onTagsOrFeaturesOrEmbeddingsUpdated(communicator, imageId);
  }

  protected async onImageFeaturesUpdated(communicator: Communicator, imageId: string): Promise<void>
  {
    this.onTagsOrFeaturesOrEmbeddingsUpdated(communicator, imageId);
  }

  protected async onImageEmbeddingsUpdated(communicator: Communicator, imageId: string): Promise<void>
  {
    this.onTagsOrFeaturesOrEmbeddingsUpdated(communicator, imageId);
  }

  protected async onComputeImageTags(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeImageTags(imageId);
  }

  protected async onComputeImageFeatures(_communicator: Communicator, imageId: string): Promise<void>
  {
    await this.computeImageFeatures(imageId);
  }

  protected async onImagesCommand(communicator: Communicator, commandId: string, imageIds: string[], parameters: CommandParameters): Promise<void>
  {
    communicator.sendLog(`Received an image command with id '${commandId}' for the image with ids '${imageIds}'`, "debug");
    const newImages: IntentImage[] = [];
    for (const imageId of imageIds)
    {
      const image = await this.getImageApi().imageGet({ id: imageId });
      if (commandId === "logDimensions")
      {
        communicator.sendLog(`The image with URL '${image.url}' has dimensions ${image.dimensions.width}x${image.dimensions.height}`, "info", {
          type: "image",
          id: image.id
        });
      }
      else if (commandId === "convert")
      {
        const rawFormat: string = parameters["format"];
        const format: ImageFormat = rawFormat.toUpperCase() as ImageFormat;
        const stripMetadata: boolean = parameters["stripMetadata"];
        const width: number | undefined = parameters["width"];
        const height: number | undefined = parameters["height"];
        const resizeRender: ImageResizeRender | undefined = parameters["resizeRender"];
        if ((width !== undefined || height !== undefined) && stripMetadata === false)
        {
          await communicator.launchIntent<boolean>({
            dialog:
              {
                type: IntentDialogType.Error,
                title: "Image Conversion",
                description: "When a dimension is specified, the metadata must be stripped.",
                buttons: { yes: "OK" }
              }
          });
          return;
        }
        communicator.sendLog(`Converting the image with URL '${image.url}'`, "debug", { type: "image", id: image.id });
        const blob: Blob = await this.getImageApi().imageDownload({
          id: imageId,
          format,
          width,
          height,
          resizeRender,
          stripMetadata
        });
        const newImage = await this.getRepositoryApi().repositoryStoreImage({
          id: image.repositoryId,
          parentId: image.id,
          body: blob
        });
        newImages.push({ imageId: newImage.id });
      }
    }
    if (commandId === "convert")
    {
      await communicator.launchIntent({
        images: {
          images: newImages,
          content:
            {
              title: "Converted images",
              subtitle: `${newImages} image${newImages.length >= 2 ? "s" : ""} converted`,
              description: "These are the converted images"
            }
        }
      });
    }
  }

  protected async onProcessCommand(communicator: Communicator, commandId: string, parameters: CommandParameters): Promise<void>
  {
    communicator.sendLog(`Received a process command with id '${commandId}' with parameters '${JSON.stringify(parameters)}'`, "debug");
    if (commandId === "form")
    {
      await this.handleForm(communicator, parameters);
    }
    else if (commandId === "dialog")
    {
      await this.handleDialog(communicator, parameters);
    }
    else if (commandId === "ui")
    {
      await this.handleUi(communicator, parameters);
    }
    else if (commandId === "openBrowser")
    {
      await this.handleOpenBrowser(communicator, parameters);
    }
    else if (commandId === "show")
    {
      await this.handleShow(communicator, parameters);
    }
    else if (commandId === "readFile")
    {
      await this.handleReadFile(communicator);
    }
    else if (commandId === "writeFile")
    {
      await this.handleWriteFile(communicator);
    }
    else if (commandId === "toast")
    {
      await this.handleToast(communicator, parameters);
    }
    else if (commandId === "notification")
    {
      await this.handleNotification(communicator, parameters);
    }
    else if (commandId === "action")
    {
      await this.handleAction(communicator, parameters);
    }
    else if (commandId === "application")
    {
      await this.handleApplication(communicator);
    }
    else if (commandId === "status")
    {
      await this.handleStatus(parameters);
    }
  }

  private onImageTouched(communicator: Communicator, _imageId: string): void
  {
    communicator.sendLog(`The image was touched`, "info");
  }

  private onTagsOrFeaturesOrEmbeddingsUpdated(communicator: Communicator, _imageId: string): void
  {
    communicator.sendLog(`The tags, features or embeddings of the image were updated`, "info");
  }

  private async computeImageTags(imageId: string): Promise<void>
  {
    this.logger.debug(`Setting the tags for the image`);
    await this.getImageApi().imageSetTags({
      extensionId: this.extensionId,
      id: imageId,
      requestBody: [ this.extensionId ]
    });
  }

  private async computeImageFeatures(imageId: string): Promise<void>
  {
    this.logger.debug(`Setting the features for the image`);
    await this.getImageApi().imageSetFeatures({
      extensionId: this.extensionId,
      id: imageId,
      imageFeature: [
        {
          type: ImageFeatureType.Other,
          format: ImageFeatureFormat.String,
          name: "example-string",
          value: "This is a string"
        },
        {
          type: ImageFeatureType.Other,
          format: ImageFeatureFormat.Ui,
          name: "example-ui",
          value: UiContainer.builder().addString("This is a string").toString()
        }
      ]
    });
  }

  private async handleForm(communicator: Communicator, parameters: Record<string, any>): Promise<void>
  {
    interface RoleTheme
    {
      readonly themeColor: string;
      readonly equipment: string[];
      readonly defaultEquipment: string[];
      readonly missionTitle: string;
      readonly tag: string;
    }

    const roleThemes: Record<string, RoleTheme> =
      {
        "Cyberpunk Artist":
          {
            themeColor: "#00ffcc",
            equipment: [ "Neural Link", "Holo Deck", "Cybernetic Lens", "Neon Shifter" ],
            defaultEquipment: [ "Neural Link", "Cybernetic Lens" ],
            missionTitle: "Neo-Tokyo Skyline Overhaul",
            tag: "cyberpunk"
          },
        "Space Explorer":
          {
            themeColor: "#8b5cf6",
            equipment: [ "Warp Drive", "Star Chart", "Quantum Sensor", "Gravity Anchor" ],
            defaultEquipment: [ "Star Chart", "Quantum Sensor" ],
            missionTitle: "Orion Nebula Deep Survey",
            tag: "deep-space"
          },
        "Fantasy Alchemist":
          {
            themeColor: "#f59e0b",
            equipment: [ "Philosopher Crucible", "Astral Mortar", "Rune Slate", "Elixir Flask" ],
            defaultEquipment: [ "Philosopher Crucible", "Rune Slate" ],
            missionTitle: "Transmutation of Golden Light",
            tag: "alchemy"
          }
      };

    const creatorName = (parameters.creatorName as string) || "Ada Lovelace";
    const creativeRole = (parameters.creativeRole as string) || "Cyberpunk Artist";
    const experienceLevel = typeof parameters.experienceLevel === "number" ? parameters.experienceLevel : 42;
    const startDate = (parameters.startDate as string) || "2023-05-04";
    const heroImageId = parameters.heroImageId as string | undefined;
    const referenceImageIds = (parameters.referenceImageIds as string[]) || [];
    const sourceCollectionId = parameters.sourceCollectionId as string | undefined;
    const targetRepositoryId = parameters.targetRepositoryId as string | undefined;

    const theme = roleThemes[creativeRole] ?? roleThemes["Cyberpunk Artist"];

    const entitySummaries: string[] = [];
    if (sourceCollectionId !== undefined)
    {
      entitySummaries.push(`collection '${sourceCollectionId}'`);
    }
    if (targetRepositoryId !== undefined)
    {
      entitySummaries.push(`repository '${targetRepositoryId}'`);
    }
    if (heroImageId !== undefined)
    {
      entitySummaries.push(`hero image '${heroImageId}'`);
    }
    if (referenceImageIds.length > 0)
    {
      entitySummaries.push(`${referenceImageIds.length} reference image(s)`);
    }
    const entitySummaryText = entitySummaries.length > 0
      ? ` Selected assets: ${entitySummaries.join(", ")}.`
      : "";

    const intentParameters =
      {
        type: "object",
        properties:
          {
            missionTitle:
              {
                type: "string",
                title: "Project title",
                description: "Name of the creative mission.",
                default: theme.missionTitle
              },
            themeColor:
              {
                type: "string",
                title: "Theme color",
                description: "Primary accent color for the session.",
                default: theme.themeColor,
                ui:
                  {
                    widget: "color"
                  }
              },
            equipment:
              {
                type: "array",
                title: "Equipped tools",
                description: "Select the tools to bring into the studio.",
                items:
                  {
                    type: "string",
                    enum: theme.equipment
                  },
                default: theme.defaultEquipment,
                uniqueItems: true,
                ui:
                  {
                    widget: "checkboxes"
                  }
              },
            batchCount:
              {
                type: "integer",
                title: "Batch count",
                description: "Number of assets to process (adapted from your experience level).",
                minimum: 1,
                maximum: 20,
                default: experienceLevel > 50 ? 8 : 3,
                ui:
                  {
                    widget: "updown"
                  }
              },
            projectTags:
              {
                type: "array",
                title: "Project tags",
                description: "Tags associated with the generated assets.",
                items:
                  {
                    type: "string"
                  },
                uniqueItems: true,
                ui:
                  {
                    widget: "tag"
                  }
              },
            exportDirectory:
              {
                type: "string",
                title: "Export directory",
                description: "Directory on disk to save exports.",
                default: "",
                ui:
                  {
                    widget: "directory"
                  }
              },
            missionNotes:
              {
                type: "string",
                title: "Mission briefing notes",
                description: "Notes recorded for this session.",
                default: `Initiated by ${creatorName} for the ${creativeRole} expedition (journey started on ${startDate}).${entitySummaryText}`,
                ui:
                  {
                    widget: "textarea"
                  }
              },
            publishToGallery:
              {
                type: "boolean",
                title: "Publish to showcase gallery?",
                description: "Make the resulting images publicly visible.",
                default: true
              },
            preferences:
              {
                type: "object",
                title: "Communication preferences",
                description: "Contact channels for session logs.",
                properties:
                  {
                    contactEmail:
                      {
                        type: "string",
                        title: "Notification email",
                        format: "email",
                        default: "creator@example.com"
                      },
                    portfolioUrl:
                      {
                        type: "string",
                        title: "Portfolio website",
                        format: "uri",
                        default: "https://picteus.io"
                      }
                  },
                required: [ "contactEmail" ]
              }
          },
        required: [ "missionTitle", "themeColor" ]
      };
    try
    {
      let imageIds: string[] = [];
      if (heroImageId !== undefined)
      {
        imageIds.push(heroImageId);
      }
      for (const imageId of referenceImageIds)
      {
        if (imageIds.indexOf(imageId) === -1)
        {
          imageIds.push(imageId);
        }
      }
      if (imageIds.length === 0)
      {
        imageIds = (await this.getImageApi().imageSearchSummaries({ searchParameters: { range: { take: 3 } } })).items.map(summary => summary.id);
      }
      const userParameters: Record<string, any> = await communicator.launchIntent<Record<string, any>>({
        context: { imageIds },
        form:
          {
            parameters: intentParameters,
            dialogContent:
              {
                title: `${creativeRole} Studio: ${creatorName}`,
                description: `Configuring studio session for Level ${experienceLevel} ${creativeRole}.${entitySummaryText}`,
                details: `Customized dynamically based on your Form 1 inputs (Journey started: ${startDate}).`,
                icon:
                  {
                    content: Buffer.from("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", "base64")
                  },
                size: "m"
              }
          }
      });
      communicator.sendLog(`Studio session '${userParameters.missionTitle}' configured for ${creatorName} (${creativeRole}, Level ${experienceLevel}) with theme color ${userParameters.themeColor}, ${userParameters.equipment?.length ?? 0} tool(s) equipped, and ${imageIds.length} image reference(s) attached!`, "info");
    }
    catch (error)
    {
      if (error instanceof InstructionReturnedError)
      {
        communicator.sendLog(`Received the intent error '${error.message}' with reason '${error.reason}'`, "error");
      }
      else
      {
        communicator.sendLog(`Received the unexpected intent error '${error}'`, "error");
      }
    }
  }

  private async handleDialog(communicator: Communicator, parameters: Record<string, any>): Promise<void>
  {
    const imageIds = (await this.getImageApi().imageSearchSummaries({
      searchParameters:
        {
          filter:
            {
              sorting: { property: "importDate", isAscending: false }
            },
          range: { take: 3 }
        }
    })).items.map(summary => summary.id);
    const result = await communicator.launchIntent<boolean>({
      context: { imageIds },
      dialog:
        {
          type: IntentDialogType.Question,
          size: "m",
          title: "Dialog",
          description: "This is a dialog question",
          details: "Please, click the right button.",
          document: parameters["type"] !== "With HTML" ? undefined : {
            inline: `<html lang="en"><body>This is an <b>HTML</b> content within a dialog box.</body></html>`
          },
          buttons: { yes: "Yes", no: "No" }
        }
    });
    communicator.sendLog(`The user clicked the '${result === true ? "Yes" : "No"}' button`, "info");
  }

  private async handleUi(communicator: Communicator, parameters: Record<string, any>): Promise<void>
  {
    const anchor: string = parameters["anchor"];
    const nature: string = parameters["nature"];
    const isUrl = nature === "URL";
    const title = `${anchor} UI`;
    const content = isUrl === true ? { url: `${this.webServicesBaseUrl}/swaggerui` } : { inline: `<html lang="en"><head><title>${title}</title></head><body style="border: 0; margin: 0; width: 100vw; height: 100vh; background: beige; display: flex; justify-content: center; align-items: center;"><div style="font-size: x-large;">This is an <b>HTML</b> content with a "${anchor}" UI element.</div></body></html>` };
    let integration: UiIntent["ui"]["integration"];
    switch (anchor)
    {
      case "Modal":
        integration = {
          anchor: IntentUiAnchor.Modal,
          nature: IntentDocumentNature.Html,
          content
        };
        break;
      case "Sidebar":
      case "SidebarExternal":
        integration = {
          anchor: IntentUiAnchor.Sidebar,
          isExternal: anchor === "SidebarExternal",
          content
        };
        break;
      case "Tab":
        integration = {
          anchor: IntentUiAnchor.Tab,
          nature: IntentDocumentNature.Html,
          content
        };
        break;
      case "Window":
      default:
        integration = {
          anchor: IntentUiAnchor.Window,
          content
        };
        break;
    }
    await communicator.launchIntent<boolean>({
      ui:
        {
          id: `ui-${anchor}-${nature}`,
          integration,
          headerContent:
            {
              title,
              description: "Demonstrates how to open a dedicated UI.",
              icon: { content: fs.readFileSync(path.join(PicteusExtension.getExtensionHomeDirectoryPath(), isUrl === true ? "swaggerui.png" : "icon.svg")) }
            }
        }
    });
  }

  private async handleOpenBrowser(communicator: Communicator, parameters: Record<string, any>): Promise<void>
  {
    const url: string = parameters["url"];
    await communicator.launchIntent({ openBrowser: { url } });
  }

  private async handleShow(communicator: Communicator, parameters: Record<string, any>): Promise<void>
  {
    const rawType = parameters["type"];
    let showType: IntentShowType;
    let showId: string;
    switch (rawType)
    {
      case "sidebar":
        showType = IntentShowType.Sidebar;
        showId = `${this.extensionId}-main`;
        break;
      case "extensionSettings":
        showType = IntentShowType.ExtensionSettings;
        showId = this.extensionId;
        break;
      case "image":
        showType = IntentShowType.Image;
        showId = (await this.getImageApi().imageSearchSummaries({
          searchParameters: {
            filter: {
              sorting: {
                property: "importDate",
                isAscending: false
              }
            }, range: { take: 1 }
          }
        })).items[0].id;
        break;
      case "repository":
        showType = IntentShowType.Repository;
        showId = (await this.getRepositoryApi().repositoryList())[0].id;
        break;
      default:
        communicator.sendLog(`Unhandled type '${rawType}'`, "error");
        return;
    }
    await communicator.launchIntent({ show: { type: showType, id: showId } });
  }

  private async handleReadFile(communicator: Communicator): Promise<void>
  {
    const content: Buffer = await communicator.launchIntent({
      readFile: {
        extensions: [ "txt", "json" ],
        message: "Please, pick a .txt or a .json file"
      }
    });
    await communicator.launchIntent({
      dialog: {
        type: IntentDialogType.Info,
        title: "File content",
        description: "The content of the file has been accessed and it is displayed below.",
        details: content.toString("utf8"),
        size: "m",
        buttons: { "yes": "OK" }
      }
    });
  }

  private async handleWriteFile(communicator: Communicator): Promise<void>
  {
    await communicator.launchIntent({
      writeFile: {
        name: "file",
        extension: "txt",
        content: Buffer.from("Hello World!"),
        message: "Please, indicate the file into which some content will be saved"
      }
    });
    communicator.sendLog("The content of the file has been written", "info");
  }

  private async handleToast(communicator: Communicator, parameters: Record<string, any>): Promise<void>
  {
    await communicator.launchIntent({
      toast: {
        type: parameters["type"],
        title: parameters["title"],
        subtitle: parameters["subtitle"]
      }
    });
  }

  private async handleNotification(communicator: Communicator, parameters: Record<string, any>): Promise<void>
  {
    await communicator.launchIntent({
      notification: {
        title: parameters["title"],
        subtitle: parameters["subtitle"],
        body: parameters["body"],
        silent: false,
        icon: fs.readFileSync(path.join(PicteusExtension.getExtensionHomeDirectoryPath(), "icon.svg")),
        isNative: parameters["isNative"]
      }
    });
  }

  private async handleAction(communicator: Communicator, parameters: Record<string, any>): Promise<void>
  {
    let description: string;
    let intent: ShowIntent | UiIntent | OpenBrowserIntent | ProcessCommandIntent;
    switch (parameters["intent"])
    {
      case "show":
        intent = { show: { type: IntentShowType.ExtensionSettings, id: this.extensionId } };
        description = "This is an action which opens the settings of the extension";
        break;
      case "ui":
        intent = {
          ui: {
            id: `${this.extensionId}-action-ui`,
            integration: {
              anchor: IntentUiAnchor.Modal,
              nature: IntentDocumentNature.Html,
              content: { inline: `<html lang="en"><body style="width: 100vw; height: 100vh; display: flex; justify-content: center; align-items: center;"><div style="font-size: x-large;">This is the content of the modal.</div></body></html>` }
            }
          }
        };
        description = "This is an action which opens a modal";
        break;
      case "openBrowser":
        intent = { openBrowser: { url: "https://www.picteus.com" } };
        description = "This is an action which opens the browser";
        break;
      case "command":
        intent = {
          processCommand: {
            extensionId: this.extensionId,
            commandId: "form"
          }
        };
        description = "This is an action which runs a command";
        break;
      default:
        return await communicator.launchIntent({
          dialog: {
            type: IntentDialogType.Error,
            title: "Unsupported intent",
            description: "Cannot handle the action",
            buttons: { yes: "OK" }
          }
        });
    }
    await communicator.launchIntent({
      action: {
        intent,
        dialogContent: {
          title: "Action",
          description,
          details: "The action will be executed when the notification is consumed.",
          icon: { content: fs.readFileSync(path.join(PicteusExtension.getExtensionHomeDirectoryPath(), "icon.svg")) }
        },
        label: "Run"
      }
    });
  }

  private async handleApplication(communicator: Communicator): Promise<void>
  {
    const summaries = (await this.getImageApi().imageSearchSummaries({
      searchParameters:
        {
          filter:
            {
              sorting: { property: "importDate", isAscending: false }
            },
          range: { take: 20 }
        }
    })).items;
    const result = await communicator.launchIntent<string>({
      serveBundle:
        {
          content: fs.readFileSync(path.join(PicteusExtension.getExtensionHomeDirectoryPath(), "application.zip")),
          settings: { imageIds: summaries.map(summary => summary.id) }
        }
    });
    await communicator.launchIntent({
      dialog:
        {
          type: IntentDialogType.Info,
          title: "Application",
          description: "This dialog box integrates an iframe application.",
          size: "l",
          document: { url: result + "/index.html" },
          buttons: { yes: "Close" }
        }
    });
  }

  private async handleStatus(parameters: CommandParameters): Promise<void>
  {
    const status = parameters["status"] as Record<string, unknown> | undefined;
    if (status["content"] !== undefined)
    {
      await this.getExtensionApi().extensionSetReport({
        id: this.extensionId,
        report: {
          information: { content: status["content"] as string },
          diagnostics: []
        }
      });
    }
    else
    {
      await this.getExtensionApi().extensionAddDiagnostics({
        id: this.extensionId,
        keyedDiagnostic: [ {
          key: (status["key"] as string | undefined) ?? "status-command",
          severity: status["severity"] as DiagnosticSeverity,
          concern: status["concern"] as DiagnosticConcern,
          title: status["title"] as string,
          explanation: status["explanation"] as string,
          action: status["action"] as string
        } ]
      });
    }
  }

}

new TypeScriptExtension().run().catch((error) =>
{
  console.error(error);
  throw error;
});
