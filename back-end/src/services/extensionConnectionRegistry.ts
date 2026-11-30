import { Injectable, OnModuleDestroy } from "@nestjs/common";

import { logger } from "../logger";
import { parametersChecker } from "./utils/parametersChecker";


export type ExtensionConnectionRunnable = () => Promise<void>;

@Injectable()
export class ExtensionConnectionRegistry implements OnModuleDestroy
{

  private readonly perExtensionIdConnections: Map<string, boolean> = new Map<string, boolean>();

  private readonly perExtensionIdRunnables: Map<string, ExtensionConnectionRunnable[]> = new Map<string, ExtensionConnectionRunnable[]>();

  constructor()
  {
    logger.debug("Instantiating an ExtensionConnectionRegistry");
  }

  onModuleDestroy(): void
  {
    logger.debug("Destroying an ExtensionConnectionRegistry");
    this.perExtensionIdConnections.clear();
    this.perExtensionIdRunnables.clear();
    logger.debug("Destroyed an ExtensionConnectionRegistry");
  }

  isConnected(id: string): boolean
  {
    return this.perExtensionIdConnections.get(id) === true;
  }

  checkConnected(id: string, parameterName: string = "id"): void
  {
    if (this.isConnected(id) === false)
    {
      parametersChecker.throwBadParameter(parameterName, id, "the extension is not connected");
    }
  }

  onConnection(id: string, isConnected: boolean): void
  {
    logger.debug(`The extension with id '${id}' is now ${isConnected === true ? "connected" : "disconnected"}`);
    this.perExtensionIdConnections.set(id, isConnected);
    if (isConnected === true)
    {
      const runnables = this.perExtensionIdRunnables.get(id);
      if (runnables !== undefined)
      {
        while (runnables.length > 0)
        {
          const [ runnable ] = runnables.splice(0, 1);
          // We do not make the call synchronous, as we do not want to block the main thread
          // noinspection JSIgnoredPromiseFromCall
          runnable();
        }
      }
    }
  }

  runWhenConnected(id: string, runnable: ExtensionConnectionRunnable): void
  {
    let runnables = this.perExtensionIdRunnables.get(id);
    if (runnables === undefined)
    {
      runnables = [];
      this.perExtensionIdRunnables.set(id, runnables);
    }
    runnables.push(runnable);
  }

  clear(id: string): void
  {
    this.perExtensionIdConnections.delete(id);
    this.perExtensionIdRunnables.delete(id);
  }

}
