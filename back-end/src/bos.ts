import { MessagePort } from "node:worker_threads";

import { ImageFormat, ManifestCapability, ManifestCapabilityId, ManifestEvent } from "./dtos/app.dtos";
import {
  ExtensionEventAction,
  ImageEventAction,
  ProcessEventAction,
  TextEventAction
} from "./services/notifierService";


// Taken from https://github.com/microsoft/TypeScript/issues/1897
// export type Json = | string | number | boolean | null | Json[] | { [key: string]: Json };
export type Json = Record<string, any>;

export type ImageIdAndFormat =
  {
    id: string,
    format: ImageFormat
  };

export type RepositoryIdAndFilePath =
  {
    repositoryId: string;
    filePath: string;
    parentId?: string;
    sourceUrl?: string;
  };

export type DualPorts =
  {
    port1: MessagePort;
    port2: MessagePort;
  };

export function toImageFormat(format: string): ImageFormat
{
  return format.toUpperCase() as ImageFormat;
}

export function fromProcessEventActionToManifestEvent(action: ProcessEventAction): ManifestEvent | null | undefined
{
  switch (action)
  {
    default:
      return undefined;
    case ProcessEventAction.RunCommand:
      return ManifestEvent.ProcessRunCommand;
  }
}

export function fromExtensionEventActionToManifestEvent(action: ExtensionEventAction): ManifestEvent | null | undefined
{
  switch (action)
  {
    default:
      return undefined;
    case ExtensionEventAction.Installed:
    case ExtensionEventAction.Updated:
    case ExtensionEventAction.Uninstalled:
    case ExtensionEventAction.State:
    case ExtensionEventAction.Process:
    case ExtensionEventAction.Connection:
    case ExtensionEventAction.Versions:
    case ExtensionEventAction.Ready:
    case ExtensionEventAction.AiModels:
    case ExtensionEventAction.DeclareAiModels:
    case ExtensionEventAction.Report:
    case ExtensionEventAction.Assess:
    case ExtensionEventAction.Error:
    case ExtensionEventAction.Log:
    case ExtensionEventAction.Notification:
    case ExtensionEventAction.Intent:
    case ExtensionEventAction.Acknowledgment:
      return null;
    case ExtensionEventAction.Settings:
      return ManifestEvent.ExtensionSettings;
  }
}

export function fromImageEventActionToManifestEvent(action: ImageEventAction): ManifestEvent | null | undefined
{
  switch (action)
  {
    default:
      return undefined;
    case ImageEventAction.Created:
      return ManifestEvent.ImageCreated;
    case ImageEventAction.Updated:
      return ManifestEvent.ImageUpdated;
    case ImageEventAction.TagsUpdated:
      return ManifestEvent.ImageTagsUpdated;
    case ImageEventAction.FeaturesUpdated:
      return ManifestEvent.ImageFeaturesUpdated;
    case ImageEventAction.EmbeddingsUpdated:
      return ManifestEvent.ImageEmbeddingsUpdated;
    case ImageEventAction.Renamed:
      return null;
    case ImageEventAction.Deleted:
      return ManifestEvent.ImageDeleted;
    case ImageEventAction.ComputeFeatures:
      return ManifestEvent.ImageComputeFeatures;
    case ImageEventAction.ComputeEmbeddings:
      return ManifestEvent.ImageComputeEmbeddings;
    case ImageEventAction.ComputeTags:
      return ManifestEvent.ImageComputeTags;
    case ImageEventAction.RunCommand:
      return ManifestEvent.ImageRunCommand;
    case ImageEventAction.Generate:
      return ManifestEvent.ImageGenerate;
    case ImageEventAction.GeneratePoll:
    case ImageEventAction.GenerateCancel:
      return null;
  }
}

export function fromTextEventActionToManifestEvent(action: TextEventAction): ManifestEvent | null | undefined
{
  switch (action)
  {
    default:
      return undefined;
    case TextEventAction.ComputeEmbeddings:
      return ManifestEvent.TextComputeEmbeddings;
  }
}

export function fromCapacityToImageEventAction(capability: ManifestCapability): ImageEventAction | null | undefined
{
  switch (capability.id)
  {
    default:
      return undefined;
    case ManifestCapabilityId.TextEmbeddings:
    case ManifestCapabilityId.ImageGeneration:
      return null;
    case ManifestCapabilityId.ImageFeatures:
      return ImageEventAction.ComputeFeatures;
    case ManifestCapabilityId.ImageTags:
      return ImageEventAction.ComputeTags;
    case ManifestCapabilityId.ImageEmbeddings:
      return ImageEventAction.ComputeEmbeddings;
  }
}
