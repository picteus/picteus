import fs from "node:fs";
import { randomUUID } from "node:crypto";

import { Server, Socket } from "socket.io";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer
} from "@nestjs/websockets";
import { GatewayMetadata } from "@nestjs/websockets/interfaces";
import { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { z } from "zod";
import { format } from "fecha";

import {
  ActionIntent,
  DialogIntent,
  FormIntent,
  ImagesIntent,
  isActionIntent,
  isDialogIntent,
  isFormIntent,
  isImagesIntent,
  isNotificationIntent,
  isOpenBrowserIntent,
  isShowIntent,
  isToastIntent,
  isUiIntent,
  NotificationIntent,
  OpenBrowserIntent,
  ShowIntent,
  ToastIntent,
  UiIntent
} from "@picteus/shared-core";
import { HostCommandType } from "@picteus/shared-back-end";

import { logger } from "../logger";
import { paths } from "../paths";
import { networkSecurity } from "./utils/networkSecurity";
import { Manifest, ManifestEvent, ManifestRuntimeEnvironment } from "../dtos/app.dtos";
import {
  fromExtensionEventActionToManifestEvent,
  fromImageEventActionToManifestEvent,
  fromProcessEventActionToManifestEvent,
  fromTextEventActionToManifestEvent,
  Json
} from "../bos";
import { stringify } from "../utils";
import {
  ActionState,
  EventAction,
  EventEntity,
  ExtensionEventAction,
  ImageEventAction,
  NotifierService,
  ProcessEventAction,
  TextEventAction
} from "./notifierService";
import { AuthenticationGuard } from "../app.guards";
import {
  addJsonSchemaAdditionalProperties,
  computeAjv,
  prepareAndValidateJsonSchema,
  validateSchema
} from "./utils/ajvWrapper";
import { ExtensionsUiServer } from "./extensionServices";
import { ExtensionRegistry } from "./extensionRegistry";
import { ExtensionConnectionRegistry } from "./extensionConnectionRegistry";
import { ExtensionSettingsService, ExtensionSettingsVersions } from "./extensionSettingsService";
import { ExtensionAiModelService } from "./extensionAiModelService";
import { ExtensionTaskExecutor, ExtensionTaskExecutorError } from "./extensionTaskExecutor";
import {
  Intent,
  isReadFileIntent,
  isServeBundleIntent,
  isWriteFileIntent,
  ReadFileIntent,
  ServeBundleIntent,
  WriteFileIntent,
  zodActionIntent,
  zodIntentDialog,
  zodIntentFormContent,
  zodIntentImages,
  zodIntentOpenBrowser,
  zodIntentServeBundle,
  zodIntentShow,
  zodIntentUi,
  zodNotificationIntent,
  zodReadFileIntent,
  zodToastIntent,
  zodWriteFileIntent
} from "./intents";
import { HostService } from "./hostService";


const contextIdPropertyName = "contextId";
type WithContextId = { [contextIdPropertyName]: string; };
type SocketAdditionalMessage = WithContextId & { isActivity?: boolean };
type SocketMessageValue = { apiKey?: string, extensionId?: string, [contextIdPropertyName]?: string }
type ConnectionValue = SocketMessageValue & {
  isOpen?: boolean,
  sdkVersion?: string,
  environment?: ManifestRuntimeEnvironment
};
type InstructionsLog =
  {
    message: string,
    level: string,
    entity?: { type: "image" | "repository" | "collection", id: string | number }
  }
type InstructionsAcknowledgment = WithContextId & { success: boolean }
type InstructionsNotification = Record<string, any>

type InstructionValue = SocketMessageValue & {
  log?: InstructionsLog,
  notification?: InstructionsNotification,
  acknowledgment?: InstructionsAcknowledgment,
  intent?: Intent
}
export type InstructionReturnedValue = { value?: any, cancel?: string, error?: string }


@WebSocketGateway<GatewayMetadata>({
  transports: [ "websocket" ],
  httpCompression: true,
  maxHttpBufferSize: NotificationsGateway.maximumPayloadSizeInBytes
})
export class NotificationsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{

  private static readonly maximumPayloadSizeInBytes = 16 * 1_024 * 1_024;

  @WebSocketServer()
  private io?: Server;

  private readonly activeSocketIds: Set<string> = new Set();

  private readonly perSocketIdExtensionId: Map<string, string> = new Map();

  private readonly perExtensionIdSocketIds: Map<string, string[]> = new Map();

  private readonly perExtensionsSocketSupportedEvents: Map<string, string []> = new Map();

  private readonly activitiesContextIds: Set<string> = new Set();

  constructor(private readonly notifierService: NotifierService, private readonly extensionRegistry: ExtensionRegistry, private readonly extensionConnectionRegistry: ExtensionConnectionRegistry, private readonly extensionSettingsService: ExtensionSettingsService, private readonly extensionAiModelService: ExtensionAiModelService, private readonly extensionTaskExecutor: ExtensionTaskExecutor, private readonly uiServer: ExtensionsUiServer, private readonly hostService: HostService)
  {
    logger.debug("Instantiating a NotificationsGateway");
  }

  afterInit(): void
  {
  }

  handleConnection(socket: Socket): void
  {
    const origin = socket.handshake.headers.origin;
    if (networkSecurity.isAllowedOrigin(origin) === false)
    {
      logger.warn(`Rejecting socket connection from unauthorized origin '${origin}'`);
      socket.disconnect(true);
      return;
    }
    const sockets = this.sockets;
    logger.info(`A new socket client with id '${socket.id}' has connected${sockets === undefined ? "" : ` (the number of connected client is now ${sockets.size})`}`);
  }

  handleDisconnect(socket: Socket): void
  {
    const socketId = socket.id;
    logger.info(`The socket client with id '${socketId}' has disconnected`);

    const extensionId = this.perSocketIdExtensionId.get(socketId);
    if (extensionId !== undefined)
    {
      this.extensionConnectionRegistry.onConnection(extensionId, false);
      this.perSocketIdExtensionId.delete(socketId);
      {
        const socketIds = this.perExtensionIdSocketIds.get(extensionId);
        socketIds?.splice(socketIds.indexOf(socketId), 1);
        if (socketIds?.length === 0)
        {
          this.perExtensionIdSocketIds.delete(extensionId);
        }
      }
      this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Connection, ActionState.Stopped, { id: extensionId });
    }
    this.activeSocketIds.delete(socketId);
    this.perExtensionsSocketSupportedEvents.delete(socketId);
  }

  async onModuleInit(): Promise<void>
  {
    this.notifierService.onAll(this.onNotifierEvent.bind(this));
    logger.debug("The initializing of a NotificationsGateway is over");
  }

  async onModuleDestroy(): Promise<void>
  {
    logger.debug("Destroying a NotificationsGateway");
    const sockets = this.sockets;
    if (sockets !== undefined)
    {
      for (const socket of sockets.values())
      {
        socket.disconnect(true);
      }
    }
    this.io = undefined;
    this.activeSocketIds.clear();
    this.perExtensionsSocketSupportedEvents.clear();
    this.activitiesContextIds.clear();
    logger.debug("Destroyed a NotificationsGateway");
  }

  private async onNotifierEvent(rawEvent: string, value: object, marker?: string, onResult?: (value: object) => void): Promise<void>
  {
    // We need to reparse the event, because it was serialized for internal use
    const parsedEvent = NotifierService.parseEvent(rawEvent);
    const event = NotifierService.buildEvent(parsedEvent.eventEntity, parsedEvent.action, parsedEvent.state, true);
    logger.debug(`The '${event}' event occurred${marker === undefined ? "" : (` with the marker '${marker}'`)}${onResult === undefined ? "" : " with a callback"}`);
    const sockets = this.sockets;
    if (sockets !== undefined)
    {
      const milliseconds = Date.now();
      for (const socketEntry of sockets)
      {
        const [ socketId, socket ] = socketEntry;
        if (this.activeSocketIds.has(socketId) === true)
        {
          const supportedEvents = this.perExtensionsSocketSupportedEvents.get(socketId);
          // All non-extensions sockets will be notified, but we ignore the unsupported events in case of an extension and the ones that are not directed to a specific extension
          const isExtensionSocket = supportedEvents !== undefined;
          const extensionId = isExtensionSocket === false ? undefined : this.perSocketIdExtensionId.get(socketId);
          if ((isExtensionSocket === false && marker === undefined) || (isExtensionSocket === true && supportedEvents.indexOf(event) !== -1 && (marker === undefined || marker === extensionId)))
          {
            const contextId = randomUUID();
            if (event === NotifierService.buildEvent(EventEntity.Process, ProcessEventAction.RunCommand) || event === NotifierService.buildEvent(EventEntity.Image, ImageEventAction.RunCommand))
            {
              this.activitiesContextIds.add(contextId);
            }
            // Non-extension clients — such as the front-end — without a result callback are fire-and-forget: emit immediately without going through the extension task executor
            if (isExtensionSocket === false && onResult === undefined)
            {
              this.emitEventToSocket(socket, event, { contextId }, milliseconds, value);
              continue;
            }
            // GenerationService already manages the ExtensionTaskExecutor concurrency slot for image.generate, and implicit poll/cancel channels must never block behind a busy generation slot
            const isGenerationChannel = event === NotifierService.buildEvent(EventEntity.Image, ImageEventAction.Generate) || event === NotifierService.buildEvent(EventEntity.Image, ImageEventAction.GeneratePoll) || event === NotifierService.buildEvent(EventEntity.Image, ImageEventAction.GenerateCancel);
            if (isExtensionSocket === true && isGenerationChannel === true)
            {
              this.emitEventToSocket(socket, event, { contextId }, milliseconds, value, extensionId === undefined ? "" : ` related to the extension with id '${extensionId}'`, undefined);
              continue;
            }
            // We do not await per-socket task execution inside the fan-out loop: otherwise a slow or unthrottled extension waiting on a Socket.IO acknowledgment blocks delivery to subsequent sockets, including the front-end
            void this.extensionTaskExecutor.run(extensionId, event, async (signal: AbortSignal) =>
            {
              if (signal.aborted === true)
              {
                throw new ExtensionTaskExecutorError("The job has been aborted via the signal");
              }
              if (socket.disconnected === true)
              {
                throw new ExtensionTaskExecutorError(`The socket with id '${socketId}' has disconnected before the '${event}' event could be sent`);
              }
              const logSuffix = extensionId === undefined ? "" : ` related to the extension with id '${extensionId}'`;
              // In case of an extension, we always want to wait for a socket acknowledgment, which is supposed to be issued by the extension SDK, once the processing is completed, because we want the throttling to be effective
              const shouldWaitForAcknowledgment = extensionId !== undefined || onResult !== undefined;
              if (shouldWaitForAcknowledgment === false)
              {
                this.emitEventToSocket(socket, event, { contextId }, milliseconds, value, logSuffix, undefined);
                return;
              }
              await new Promise<void>((resolve, reject) =>
              {
                let isSettled = false;
                const cleanup = () =>
                {
                  signal.removeEventListener("abort", onAbort);
                  socket.off("disconnect", onDisconnect);
                };
                const onAbort = () =>
                {
                  if (isSettled === true)
                  {
                    return;
                  }
                  isSettled = true;
                  cleanup();
                  reject(new ExtensionTaskExecutorError("The job has been aborted via the signal"));
                };
                const onDisconnect = () =>
                {
                  if (isSettled === true)
                  {
                    return;
                  }
                  isSettled = true;
                  cleanup();
                  reject(new ExtensionTaskExecutorError(`The socket with id '${socketId}' disconnected while waiting for acknowledgment of the '${event}' event`));
                };
                signal.addEventListener("abort", onAbort, { once: true });
                socket.once("disconnect", onDisconnect);
                try
                {
                  this.emitEventToSocket(socket, event, { contextId }, milliseconds, value, logSuffix, (result) =>
                  {
                    if (isSettled === true)
                    {
                      return;
                    }
                    isSettled = true;
                    cleanup();
                    try
                    {
                      logger.debug(`The socket with id '${socketId}' responded following the '${event}' event occurred${marker === undefined ? "" : (` with the marker '${marker}'`)}`);
                      if (onResult !== undefined)
                      {
                        onResult({ value: result });
                      }
                    }
                    catch (error)
                    {
                      return reject(error);
                    }
                    resolve();
                  });
                }
                catch (error)
                {
                  if (isSettled === false)
                  {
                    isSettled = true;
                    cleanup();
                    reject(error);
                  }
                }
              });
            }).catch((error: unknown) =>
            {
              logger.error(`An unexpected error occurred while dispatching the '${event}' event to socket with id '${socketId}'${extensionId === undefined ? "" : ` for extension '${extensionId}'`}${error instanceof Error ? `. Reason: '${error.message}'` : ""}`);
            });
          }
        }
      }
    }
    return Promise.resolve();
  }

  @SubscribeMessage(paths.connection)
  async handleConnectionMessage(@MessageBody() connectionValue: ConnectionValue, @ConnectedSocket() socket: Socket): Promise<void | {
    maximumPayloadSizeInBytes: number
  }>
  {
    const { apiKey, isOpen, sdkVersion, environment, extensionId } = connectionValue;
    const socketId = socket.id;
    logger.debug(`Received a message coming from channel '${paths.connection}' through the socket client with id '${socketId}'${sdkVersion === undefined ? "" : ` relying on SDK version '${sdkVersion}'`}${environment === undefined ? "" : `, running in environment '${environment}'`}${isOpen === undefined ? "" : ` for ${isOpen === true ? "starting" : "stopping"} the notifications`}` + (extensionId === undefined ? "" : ` related to the extension with id '${extensionId}'`));
    if (this.checkPermission(socketId, paths.connection, apiKey, extensionId, false) === false)
    {
      return;
    }
    if (isOpen === undefined)
    {
      logger.warn(`The message from the socket client with id '${socketId}' will not be taken into account, because it does not contain the 'isOpen' property`);
      return;
    }
    if (isOpen === true)
    {
      if (extensionId !== undefined)
      {
        // We need to check the manifest to know which events the extension is interested in
        const manifest = (await this.extensionRegistry.get(extensionId))!;
        this.perSocketIdExtensionId.set(socketId, extensionId);
        {
          let socketIds = this.perExtensionIdSocketIds.get(extensionId);
          if (socketIds === undefined)
          {
            socketIds = [];
            this.perExtensionIdSocketIds.set(extensionId, socketIds);
          }
          socketIds.push(socketId);
        }
        this.perExtensionsSocketSupportedEvents.set(socketId, this.computeManifestEvents(manifest, true, false));
        void this.initializeExtensionConnection(socketId, extensionId, manifest);
      }
      this.activeSocketIds.add(socketId);
      return { maximumPayloadSizeInBytes: NotificationsGateway.maximumPayloadSizeInBytes };
    }
    else
    {
      if (extensionId !== undefined)
      {
        this.perSocketIdExtensionId.delete(socketId);
        {
          const socketIds = this.perExtensionIdSocketIds.get(extensionId);
          socketIds?.splice(socketIds.indexOf(socketId), 1);
          if (socketIds?.length === 0)
          {
            this.perExtensionIdSocketIds.delete(extensionId);
          }
        }
        this.perExtensionsSocketSupportedEvents.delete(extensionId);
        this.extensionConnectionRegistry.onConnection(extensionId, false);
      }
      this.activeSocketIds.delete(socketId);
    }
  }

  @SubscribeMessage(paths.instructions)
  async handleInstructionsMessage(@MessageBody() instructionValue: InstructionValue, @ConnectedSocket() socket: Socket): Promise<InstructionReturnedValue | undefined>
  {
    const { apiKey, extensionId, contextId } = instructionValue;
    const socketId = socket.id;
    if (this.checkPermission(socketId, paths.instructions, apiKey, extensionId, true) === false)
    {
      return;
    }

    const masterSocket: Socket | undefined = this.getMasterSocket();
    if (instructionValue.acknowledgment !== undefined)
    {
      // This is an acknowledgment regarding a previously sent event
      const theContextId = contextId!;
      const success = instructionValue.acknowledgment.success;
      logger.debug(`Received a ${success === true ? "successful" : "failure"} acknowledgment regarding a previously sent event to the extension with id '${extensionId}' related to the context with id '${theContextId}'`);
      if (this.activitiesContextIds.delete(theContextId) === true && masterSocket !== undefined)
      {
        // We notify the master socket of the command achievement
        this.emitEventToSocket(masterSocket, NotifierService.buildEvent(EventEntity.Extension, ExtensionEventAction.Acknowledgment), {
          contextId: theContextId,
          isActivity: true
        }, Date.now(), {
          id: extensionId,
          contextId: theContextId,
          success
        });
      }
      return;
    }

    if (masterSocket === undefined)
    {
      logger.debug(`Received a message coming from channel '${paths.instructions}' through the socket client with id '${socketId}' related to the extension with id '${extensionId}'${contextId === undefined ? "" : ` attached to the context with id '${contextId}'`}`);
    }
    else
    {
      // It is possible that the server is running headless
      // There is no rejection case, the master's socket error response is handled as a response
      return this.handleInstruction(socketId, masterSocket, instructionValue, extensionId!, contextId);
    }
  }

  private computeManifestEvents(manifest: Manifest, withVersions: boolean, withReady: boolean): string[]
  {
    const extensionManifestEvents: ManifestEvent[] = [];
    if (withVersions === false && withReady === false)
    {
      for (const instruction of manifest.instructions)
      {
        extensionManifestEvents.push(...instruction.events);
      }
    }
    {
      // We add the "extension.settings" event because it is implicitly always supported
      if ((withVersions === false && withReady === false) && extensionManifestEvents.indexOf(ManifestEvent.ExtensionSettings) === -1)
      {
        extensionManifestEvents.push(ManifestEvent.ExtensionSettings);
      }
    }
    // We only want the extensions to be able to receive the events related to their manifest
    const manifestEvents: ManifestEvent[] = Object.values(ManifestEvent) as ManifestEvent [];
    const computeEvents = <T extends EventAction>(action: T[], eventEntity: EventEntity, fromEventActionToManifestEvent: (action: T) => ManifestEvent | null | undefined): string[] =>
    {
      const actions: T[] = Object.values(action) as T [];
      return actions.filter((action: T) =>
      {
        // We only consider the events that may be handled by an extension
        const event: ManifestEvent | null | undefined = fromEventActionToManifestEvent(action);
        if (event === undefined)
        {
          logger.error(`The event action '${action}' on entity '${eventEntity}' does not have a corresponding manifest event`);
          return false;
        }
        else if (event === null)
        {
          // This event action does not have a corresponding manifest event, but is known, so we ignore it
          return false;
        }
        else
        {
          return manifestEvents.indexOf(event) !== -1 && extensionManifestEvents.indexOf(event) !== -1;
        }
      }).map((action: T) =>
      {
        return NotifierService.buildEvent(eventEntity, action);
      });
    };
    const processEvents = computeEvents<ProcessEventAction>(Object.values(ProcessEventAction), EventEntity.Process, (action: ProcessEventAction) =>
    {
      return fromProcessEventActionToManifestEvent(action);
    });
    const extensionPrefix = `extension.`;
    const builtInExtensionEvents = [ `${extensionPrefix}${ExtensionEventAction.Versions}`, `${extensionPrefix}${ExtensionEventAction.Ready}` ];
    if (withVersions === false && withReady === false)
    {
      builtInExtensionEvents.push(`${extensionPrefix}${ExtensionEventAction.Assess}`, `${extensionPrefix}${ExtensionEventAction.DeclareAiModels}`);
    }
    const extensionEvents = [ ...computeEvents<ExtensionEventAction>(Object.values(ExtensionEventAction), EventEntity.Extension, (action: ExtensionEventAction) =>
    {
      return fromExtensionEventActionToManifestEvent(action);
    }), ...builtInExtensionEvents ];
    const imageEvents = computeEvents<ImageEventAction>(Object.values(ImageEventAction), EventEntity.Image, (action: ImageEventAction) =>
    {
      return fromImageEventActionToManifestEvent(action);
    });
    // We append implicit image.generate.poll and image.generate.cancel channels for any extension subscribing to image.generate
    if (withVersions === false && withReady === false && extensionManifestEvents.indexOf(ManifestEvent.ImageGenerate) !== -1)
    {
      imageEvents.push(NotifierService.buildEvent(EventEntity.Image, ImageEventAction.GeneratePoll), NotifierService.buildEvent(EventEntity.Image, ImageEventAction.GenerateCancel));
    }
    const textEvents = computeEvents<TextEventAction>(Object.values(TextEventAction), EventEntity.Text, (action: TextEventAction) =>
    {
      return fromTextEventActionToManifestEvent(action);
    });
    return [ ...processEvents, ...extensionEvents, ...imageEvents, ...textEvents ];
  }

  private async initializeExtensionConnection(socketId: string, extensionId: string, manifest: Manifest): Promise<void>
  {
    if (await this.sendExtensionVersionsEvent(extensionId) === false)
    {
      return;
    }
    this.perExtensionsSocketSupportedEvents.set(socketId, this.computeManifestEvents(manifest, false, true));
    if (await this.sendExtensionReadyEvent(extensionId) === false)
    {
      return;
    }
    const events = this.computeManifestEvents(manifest, false, false);
    this.perExtensionsSocketSupportedEvents.set(socketId, events);
    logger.debug(`The extension with id '${extensionId}' is interested in the [${events.join(", ")}] event(s)`);
    this.extensionConnectionRegistry.onConnection(extensionId, true);
    this.notifierService.emit(EventEntity.Extension, ExtensionEventAction.Connection, ActionState.Started, { id: extensionId });
    void this.extensionAiModelService.triggerAiModelsDeclaration(extensionId);
  }

  private async sendExtensionVersionsEvent(extensionId: string): Promise<boolean>
  {
    const extensionSettings = await this.extensionSettingsService.getPersistedSettings(extensionId);
    if (extensionSettings === null || extensionSettings.versions === null)
    {
      logger.error(`The settings for the extension with id '${extensionId}' are missing`);
      return false;
    }

    const versions: ExtensionSettingsVersions = JSON.parse(extensionSettings.versions);
    const upgrade = versions.upgraded === false;
    const isSuccess = await this.sendExtensionHandshakeEvent(extensionId, ExtensionEventAction.Versions, {
      previous: versions.previous,
      current: versions.current,
      upgrade
    });
    if (isSuccess === true && upgrade === true)
    {
      logger.debug(`The extension with id '${extensionId}' has been properly upgraded to v${versions.current}`);
      versions.upgraded = true;
      await this.extensionSettingsService.updatePersistedSettings(extensionId, versions);
    }
    return isSuccess;
  }

  private async sendExtensionReadyEvent(extensionId: string): Promise<boolean>
  {
    const entity = await this.extensionSettingsService.getPersistedSettings(extensionId);
    const value = entity?.value == null ? {} : entity.value;
    return await this.sendExtensionHandshakeEvent(extensionId, ExtensionEventAction.Ready, { id: extensionId, value });
  }

  private async sendExtensionHandshakeEvent(extensionId: string, action: ExtensionEventAction, value: object): Promise<boolean>
  {
    const isSuccess = await this.notifierService.emitAndWait<boolean>(
      EventEntity.Extension,
      action,
      undefined,
      value,
      extensionId,
      `the extension with id '${extensionId}' to process the '${action}' event`,
      60_000
    );
    if (isSuccess === true)
    {
      return true;
    }
    logger.error(`An error occurred in the extension with id '${extensionId}' during the processing of the '${action}' event`);
    return false;
  }

  private get sockets(): Map<string, Socket> | undefined
  {
    return this.io?.sockets?.sockets;
  }

  private getMasterSocket(): Socket | undefined
  {
    for (const activeSocketId of this.activeSocketIds)
    {
      if (this.perExtensionsSocketSupportedEvents.has(activeSocketId) === false)
      {
        const sockets = this.sockets!;
        for (const [ socketId, socket ] of sockets)
        {
          if (socketId === activeSocketId)
          {
            return socket;
          }
        }
      }
    }
    return undefined;
  }

  private checkPermission(socketId: string, channel: string, apiKey: string | undefined, extensionId: string | undefined, isOnlyExtension: boolean): boolean
  {
    if (paths.requiresApiKey === false)
    {
      return true;
    }
    if (apiKey === undefined)
    {
      logger.warn(`The message${extensionId === undefined ? "" : ` emitted from the extension with '${extensionId}'`} coming from channel '${channel}' through the socket client with id '${socketId}' will not be taken into account, because it does not contain the 'apiKey' property`);
      return false;
    }
    else
    {
      if (extensionId === undefined)
      {
        if (isOnlyExtension === true)
        {
          logger.warn(`The message coming from channel '${channel}' through the socket client with id '${socketId}' will not be taken into account, because it should be emitted from an extension`);
          return false;
        }
        else if (AuthenticationGuard.isMasterApiKey(apiKey) === false)
        {
          logger.warn(`The message coming from channel '${channel}' through the socket client with id '${socketId}' will not be taken into account, because its API key is not the master one`);
          return false;
        }
      }
      else
      {
        if (AuthenticationGuard.isExtensionApiKey(apiKey, extensionId) === false)
        {
          logger.warn(`The message coming from channel '${channel}' through the socket client with id '${socketId}' related to the extension with id '${extensionId}' will not be taken into account, because its API key is not the expected one`);
          return false;
        }
      }
    }
    return true;
  }

  private handleInstruction(socketId: string, masterSocket: Socket, instructionValue: InstructionValue, extensionId: string, contextId: string | undefined): Promise<InstructionReturnedValue | undefined>
  {
    return new Promise<InstructionReturnedValue | undefined>(async (resolve) =>
    {
      const { log, notification, intent }:
        {
          log?: InstructionsLog,
          notification?: InstructionsNotification,
          intent?: Intent
        } = instructionValue;
      const value: Json = { id: extensionId };
      let isOk = true;
      let messageLogChunk: string;
      let action: ExtensionEventAction | undefined;
      let onAcknowledged: ((result: any) => void) | null | undefined;
      if (log !== undefined)
      {
        messageLogChunk = "log";
        value.message = log;
        action = ExtensionEventAction.Log;
      }
      else if (notification !== undefined)
      {
        messageLogChunk = "notification";
        value.message = notification;
        action = ExtensionEventAction.Notification;
      }
      else if (intent !== undefined)
      {
        let result;
        try
        {
          result = await this.handleIntent(extensionId, intent, resolve);
        }
        catch (error)
        {
          const reasonMessage = (error as Error).message;
          logger.error(`An unexpected error occurred during the handling of the intent from message from extension with id '${extensionId}'. Reason: '${reasonMessage}'`);
          resolve({ error: `Could not handle properly the intent. Reason: '${reasonMessage}'` });
          return;
        }
        if (result === undefined)
        {
          isOk = false;
        }
        else
        {
          isOk = true;
          messageLogChunk = `'${result.intentName}' intent`;
          action = ExtensionEventAction.Intent;
          onAcknowledged = result.onAcknowledged;
          value.intent = intent;
        }
      }
      else
      {
        isOk = false;
      }
      if (isOk === false || action === undefined)
      {
        logger.error(`Cannot handle the message from extension with id '${extensionId}' with value ${stringify(instructionValue)}`);
        return;
      }
      logger.debug(`Received a ${messageLogChunk!} message coming from channel '${paths.instructions}' through the socket client with id '${socketId}' related to the extension with id '${extensionId}'${contextId === undefined ? "" : ` attached to the context with id '${contextId}'`}`);
      if (onAcknowledged === null)
      {
        return;
      }
      this.emitEventToSocket(masterSocket, NotifierService.buildEvent(EventEntity.Extension, action), {
        contextId: contextId ?? randomUUID(),
        isActivity: contextId !== undefined && this.activitiesContextIds.has(contextId) === true
      }, Date.now(), value, undefined, onAcknowledged);
      if (onAcknowledged === undefined)
      {
        resolve(undefined);
      }
    });
  }

  private async handleIntent(extensionId: string, intent: Intent, resolve: (value: InstructionReturnedValue) => void): Promise<{
    intentName: string;
    onAcknowledged: ((result: any) => void) | null
  } | undefined>
  {
    let intentName: string;
    let onAcknowledged: ((result: any) => void) | null;

    const onAcknowledgedFromMasterSocketFactory = (onValidate?: (value: InstructionReturnedValue) => boolean): (value: InstructionReturnedValue) => void =>
    {
      return (value: InstructionReturnedValue) =>
      {
        logger.debug(`Received the intent returned value '${stringify(value)}' from the master socket`);
        if (onValidate !== undefined)
        {
          if (onValidate(value) === false)
          {
            return;
          }
        }
        resolve(value);
      };
    };

    const resolveWithError = (message: string): undefined =>
    {
      resolve({ error: message });
    };
    const resolveWithInvalidIntentSchema = (type: string): undefined =>
    {
      return resolveWithError(`Invalid '${type}' intent because it does not conform to the expected schema`);
    };
    const checkSchema = async (schema: z.ZodSchema<any>, value: any): Promise<boolean> =>
    {
      const returnType = await schema.safeParseAsync(value);
      if (returnType.success === false)
      {
        resolveWithError(`The intent object is not well-formed. Reason: '${returnType.error.issues[0].message}'`);
        return false;
      }
      else
      {
        return true;
      }
    };

    const noFileResourceSelected = "No file resource selected";
    if (isFormIntent(intent) === true)
    {
      intentName = "parameters";
      const specificIntent: FormIntent = intent;
      if (await checkSchema(zodIntentFormContent, specificIntent.form) === false)
      {
        return resolveWithInvalidIntentSchema("FormIntent");
      }
      const specificParameters = specificIntent.form.parameters;
      let withStrippedUiPropertiesParameters: Record<string, any>;
      try
      {
        withStrippedUiPropertiesParameters = prepareAndValidateJsonSchema(specificParameters);
        addJsonSchemaAdditionalProperties(specificParameters);
      }
      catch (error)
      {
        return resolveWithError(`The intent is not compliant with the JSON schema. Reason: '${(error as Error).message}'`);
      }
      onAcknowledged = onAcknowledgedFromMasterSocketFactory((value: InstructionReturnedValue): boolean =>
      {
        if (value.value !== undefined)
        {
          try
          {
            validateSchema(computeAjv(), withStrippedUiPropertiesParameters, value.value);
          }
          catch (error)
          {
            resolveWithError(`The intent returned value is not compliant with the JSON schema. Reason: '${(error as Error).message}'`);
            return false;
          }
        }
        else if (value.cancel === undefined && value.error === undefined)
        {
          resolveWithError("The intent should have been returned an object with either a 'value', 'cancel' or 'error' property");
          return false;
        }
        return true;
      });
    }
    else if (isUiIntent(intent) === true)
    {
      intentName = "UI";
      const specificIntent: UiIntent = intent;
      if (await checkSchema(zodIntentUi, specificIntent.ui) === false)
      {
        return resolveWithInvalidIntentSchema("UiIntent");
      }
      onAcknowledged = onAcknowledgedFromMasterSocketFactory();
    }
    else if (isOpenBrowserIntent(intent) === true)
    {
      intentName = "openBrowser";
      const specificIntent: OpenBrowserIntent = intent;
      if (await checkSchema(zodIntentOpenBrowser, specificIntent.openBrowser) === false)
      {
        return resolveWithInvalidIntentSchema("OpenBrowserIntent");
      }
      onAcknowledged = onAcknowledgedFromMasterSocketFactory();
    }
    else if (isDialogIntent(intent) === true)
    {
      intentName = "dialog";
      const specificIntent: DialogIntent = intent;
      if (await checkSchema(zodIntentDialog, specificIntent.dialog) === false)
      {
        return resolveWithInvalidIntentSchema("DialogIntent");
      }
      onAcknowledged = onAcknowledgedFromMasterSocketFactory();
    }
    else if (isImagesIntent(intent) === true)
    {
      intentName = "images";
      const specificIntent: ImagesIntent = intent;
      if (await checkSchema(zodIntentImages, specificIntent.images) === false)
      {
        return resolveWithInvalidIntentSchema("ImagesIntent");
      }
      onAcknowledged = onAcknowledgedFromMasterSocketFactory();
    }
    else if (isShowIntent(intent) === true)
    {
      intentName = "show";
      const specificIntent: ShowIntent = intent;
      if (await checkSchema(zodIntentShow, specificIntent.show) === false)
      {
        return resolveWithInvalidIntentSchema("ShowIntent");
      }
      onAcknowledged = onAcknowledgedFromMasterSocketFactory();
    }
    else if (isToastIntent(intent) === true)
    {
      intentName = "toast";
      const specificIntent: ToastIntent = intent;
      if (await checkSchema(zodToastIntent, specificIntent) === false)
      {
        return resolveWithInvalidIntentSchema("ToastIntent");
      }
      onAcknowledged = onAcknowledgedFromMasterSocketFactory();
    }
    else if (isNotificationIntent(intent) === true)
    {
      intentName = "notification";
      const specificIntent: NotificationIntent = intent;
      if (await checkSchema(zodNotificationIntent, specificIntent) === false)
      {
        return resolveWithInvalidIntentSchema("NotificationIntent");
      }
      const notification = specificIntent.notification;
      if (notification.isNative === true)
      {
        onAcknowledged = null;
        await this.hostService.send<void>({
          type: HostCommandType.Notification,
          title: notification.title,
          subtitle: notification.subtitle,
          body: notification.body,
          silent: notification.silent,
          icon: notification.icon
        });
        resolve({ value: undefined });
      }
      else
      {
        onAcknowledged = onAcknowledgedFromMasterSocketFactory();
      }
    }
    else if (isActionIntent(intent) === true)
    {
      intentName = "action";
      const specificIntent: ActionIntent = intent;
      if (await checkSchema(zodActionIntent, specificIntent) === false)
      {
        return resolveWithInvalidIntentSchema("ActionIntent");
      }
      // TODO: in case of a process command, check that the extension and the command exist
      onAcknowledged = onAcknowledgedFromMasterSocketFactory();
    }
    else if (isServeBundleIntent(intent) === true)
    {
      intentName = "serveBundle";
      const specificIntent: ServeBundleIntent = intent;
      if (await checkSchema(zodIntentServeBundle, specificIntent.serveBundle) === false)
      {
        return resolveWithInvalidIntentSchema("ServeBundleIntent");
      }
      onAcknowledged = null;
      const extensionApiKey = AuthenticationGuard.registerExtensionApiKey(extensionId);
      try
      {
        resolve({ value: await this.uiServer.serveBundle(extensionApiKey, specificIntent.serveBundle.settings, specificIntent.serveBundle.content) });
      }
      catch (error)
      {
        resolveWithError(`Could not inflate the provided bundle archive. Reason:'${(error as Error).message}'`);
      }
    }
    else if (isReadFileIntent(intent) === true)
    {
      intentName = "readFile";
      const specificIntent: ReadFileIntent = intent;
      if (await checkSchema(zodReadFileIntent, specificIntent) === false)
      {
        return resolveWithInvalidIntentSchema("ReadFileIntent");
      }
      const readFile = specificIntent.readFile;
      onAcknowledged = null;
      const nodePath: string | null = await this.hostService.send<string | null>({
        type: HostCommandType.PickFileResource,
        kind: "file",
        nature: "open",
        extensions: readFile.extensions,
        message: readFile.message
      });
      if (nodePath === null)
      {
        resolve({ cancel: noFileResourceSelected });
      }
      else
      {
        resolve({ value: await fs.promises.readFile(nodePath) });
      }
    }
    else if (isWriteFileIntent(intent) === true)
    {
      intentName = "writeFile";
      const specificIntent: WriteFileIntent = intent;
      if (await checkSchema(zodWriteFileIntent, specificIntent) === false)
      {
        return resolveWithInvalidIntentSchema("WriteFileIntent");
      }
      const writeFile = specificIntent.writeFile;
      onAcknowledged = null;
      const nodePath: string | null = await this.hostService.send<string | null>({
        type: HostCommandType.PickFileResource,
        kind: "file",
        nature: "save",
        extensions: [ writeFile.extension ],
        defaultPath: writeFile.name,
        message: writeFile.message
      });
      if (nodePath === null)
      {
        resolve({ cancel: noFileResourceSelected });
      }
      else
      {
        fs.writeFileSync(nodePath, specificIntent.writeFile.content);
        resolve({ value: undefined });
      }
    }
    else
    {
      return resolveWithError("The intent type is unknown");
    }
    return { intentName, onAcknowledged };
  }

  private emitEventToSocket(socket: Socket, event: string, additionalMessage: SocketAdditionalMessage, milliseconds: number, value: object, logSuffix?: string, onAcknowledged?: (result: any) => void): void
  {
    const message = { ...additionalMessage, channel: event, milliseconds, value };
    logger.debug(`Sending at ${format(new Date(milliseconds), "HH:mm:ss.SSS")} the '${event}' event to the socket with id '${socket.id}'${logSuffix === undefined ? "" : logSuffix}, with ${onAcknowledged === undefined ? "no" : "an"} acknowledgement callback, attached to the context with id '${message.contextId}'`);
    // We need to split the 2 use cases, because invoking the 'emit' method with an "undefined" value for the callback parameter causes a runtime error with the Python socket.io client
    if (onAcknowledged === undefined)
    {
      socket.emit(paths.events, message);
    }
    else
    {
      socket.emit(paths.events, message, (result: any) =>
      {
        onAcknowledged(result);
      });
    }
  }

}
