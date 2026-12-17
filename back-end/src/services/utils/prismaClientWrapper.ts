import fs from "node:fs";
import { isMainThread } from "node:worker_threads";

import { Prisma, PrismaClient } from ".prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { type IsolationLevel, type SqlDriverAdapter, type Transaction } from "@prisma/driver-adapter-utils";

import { logger } from "../../logger";
import { paths } from "../../paths";
import { type ApplicationSettings } from "../../dtos/app.dtos";


const defaultSettingsType = "default";
const migrationSettingsType = "migration";
const versionSettingsType = "version";

// This has been introduced, awaiting the https://github.com/prisma/orm/pull/30867 PR to be merged
class ConfiguredBetterSqlite3Adapter extends PrismaBetterSqlite3
{

  async connect(): Promise<SqlDriverAdapter>
  {
    return this.configureAdapter(await super.connect());
  }

  async connectToShadowDb(): Promise<SqlDriverAdapter>
  {
    return this.configureAdapter(await super.connectToShadowDb());
  }

  private configureAdapter(adapter: SqlDriverAdapter): SqlDriverAdapter
  {
    // We report SQLite 3.32+ parameter limit — i.e. 32,766 — to Prisma Client Query Engine
    const SQLITE_MAX_VARIABLE_NUMBER = 32_766;
    adapter.getConnectionInfo = () =>
      ({
        supportsRelationJoins: false,
        maxBindValues: SQLITE_MAX_VARIABLE_NUMBER
      });
    // @prisma/adapter-better-sqlite3 hardcodes a deferred `BEGIN` transaction, which acquires a shared read snapshot
    // on the first SELECT and only upgrades to a write lock on the first write. Under concurrent writers — e.g.,
    // worker threads running Prisma nested writes —, if another connection commits in between, upgrading a stale snapshot
    // fails immediately with SQLITE_BUSY_SNAPSHOT ("Operation has timed out"), bypassing PRAGMA busy_timeout.
    // We still call `originalStartTransaction()` first so the adapter acquires its internal `#mutex` and returns a
    // `Transaction` whose `rollback()` releases it (an empty deferred BEGIN + ROLLBACK is purely in-memory in SQLite
    // with zero disk I/O or file locks). We then issue `BEGIN IMMEDIATE` to acquire the write lock up front so
    // concurrent writers queue cleanly via `busy_timeout`, while ensuring `transaction.rollback()` in `catch` releases
    // `#mutex` on error — avoiding the prisma/orm#30881 mutex leak that occurs if `prepare("BEGIN")` itself is patched
    // to `BEGIN IMMEDIATE` and throws.
    const originalStartTransaction = adapter.startTransaction.bind(adapter);
    adapter.startTransaction = async (isolationLevel?: IsolationLevel): Promise<Transaction> =>
    {
      const transaction = await originalStartTransaction(isolationLevel);
      try
      {
        await transaction.executeRaw({ sql: "ROLLBACK", args: [], argTypes: [] });
        await transaction.executeRaw({ sql: "BEGIN IMMEDIATE", args: [], argTypes: [] });
        return transaction;
      }
      catch (error)
      {
        await transaction.rollback();
        throw error;
      }
    };
    return adapter;
  }

}

export class PrismaClientWrapper
{

  private prismaClient?: PrismaClient;

  public constructor()
  {
    logger.debug("Instantiating a Persistence");
  }

  async initialize(): Promise<void>
  {
    if (this.prismaClient === undefined)
    {
      const databaseCoordinates = paths.getAndFixDatabaseCoordinates();
      if (fs.existsSync(databaseCoordinates.path) === false)
      {
        // The database file does not exist yet
        if (paths.referenceDatabaseFilePath !== undefined)
        {
          logger.info(`Copying the reference database file '${paths.referenceDatabaseFilePath}' into file '${databaseCoordinates.path}'`);
          fs.copyFileSync(paths.referenceDatabaseFilePath, databaseCoordinates.path);
        }
        else
        {
          throw new Error(`The database file '${databaseCoordinates.path}' does not exist'`);
        }
      }
      logger.info(`Initializing the persistence through the database file '${databaseCoordinates.path}' with URL '${databaseCoordinates.url}'`);
      // We do not want to log debug and events in the production environment
      const commonLog: Prisma.LogDefinition[] =
        [
          {
            emit: "event",
            level: "warn"
          },
          {
            emit: "event",
            level: "error"
          }
        ];
      const log: Prisma.LogDefinition[] = paths.isProductionEnvironment === true ? [ ...commonLog ] :
        [
          {
            emit: "event",
            level: "query"
          },
          {
            emit: "event",
            level: "info"
          },
          ...commonLog
        ];
      const timeoutInMilliseconds = 10_000;
      const sqliteConfig =
        {
          url: databaseCoordinates.url,
          timeout: timeoutInMilliseconds
        };
      type PrismaBetterSqlite3Options =
        {
          shadowDatabaseUrl?: string;
          timestampFormat?: "iso8601" | "unixepoch-ms";
        };
      const sqliteOptions: PrismaBetterSqlite3Options =
        {
          // We keep a numeric representation for the epoch millisecond storage
          timestampFormat: "unixepoch-ms"
        };
      const adapter = new ConfiguredBetterSqlite3Adapter(sqliteConfig, sqliteOptions);
      // We increase the default timeout duration to 10 seconds
      const prismaOptions = { adapter, log, transactionOptions: { timeout: timeoutInMilliseconds } };
      this.prismaClient = new PrismaClient(prismaOptions);
      // @ts-ignore
      this.prismaClient.$on<Prisma.QueryEvent>("query", (event: Prisma.QueryEvent) =>
      {
        logger.debug(`Ran the SQL query '${event.query}' with parameters '${event.params}' in ${event.duration} ms`);
      });
      await this.prismaClient.$connect();
      try
      {
        if (isMainThread === true)
        {
          // WAL (Write-Ahead Logging) mode allows concurrent reads while writes are in progress, preventing database lock contention across worker threads
          await this.prismaClient.$executeRawUnsafe("PRAGMA journal_mode = WAL;");
        }
        // "busy_timeout" specifies the time in milliseconds SQLite will wait for locks to be released before failing with SQLITE_BUSY
        await this.prismaClient.$executeRawUnsafe(`PRAGMA busy_timeout = ${timeoutInMilliseconds};`);
        // "synchronous = NORMAL" is safe with WAL mode and reduces lock contention by avoiding fsync on every transaction commit
        await this.prismaClient.$executeRawUnsafe("PRAGMA synchronous = NORMAL;");
      }
      catch (error)
      {
        logger.error(`Could not set PRAGMA on database. Reason: '${(error as Error).message}'`);
      }
      if (isMainThread === true)
      {
        // We make sure that the settings are defined
        if (await this.getSettingsValue(defaultSettingsType) === null)
        {
          await this.setSettingsValue(defaultSettingsType, {});
        }
      }
    }
  }

  async terminate(): Promise<void>
  {
    if (this.prismaClient !== undefined)
    {
      logger.debug("Disconnecting from the persistence");
      await this.prismaClient.$disconnect();
      this.prismaClient = undefined;
      logger.debug("Now disconnected from the persistence");
    }
  }

  get prisma(): PrismaClient
  {
    return this.prismaClient!;
  }

  get applicationSettings(): Promise<ApplicationSettings>
  {
    return this.getSettings();
  }

  async setApplicationSettings(settings: ApplicationSettings): Promise<void>
  {
    await this.setSettingsValue(defaultSettingsType, settings);
  }

  get apiSecrets(): Prisma.ApiSecretDelegate
  {
    return this.prisma["apiSecret"];
  }

  get extensionSettings(): Prisma.ExtensionSettingsDelegate
  {
    return this.prisma["extensionSettings"];
  }

  get repositories(): Prisma.RepositoryDelegate
  {
    return this.prisma["repository"];
  }

  get collections(): Prisma.CollectionDelegate
  {
    return this.prisma["collection"];
  }

  get images(): Prisma.ImageDelegate
  {
    return this.prisma["image"];
  }

  get imageMetadata(): Prisma.ImageMetadataDelegate
  {
    return this.prisma["imageMetadata"];
  }

  get imageFeature(): Prisma.ImageFeatureDelegate
  {
    return this.prisma["imageFeature"];
  }

  get imageTag(): Prisma.ImageTagDelegate
  {
    return this.prisma["imageTag"];
  }

  get imageAttachment(): Prisma.ImageAttachmentDelegate
  {
    return this.prisma["imageAttachment"];
  }

  get aiModel(): Prisma.AiModelDelegate
  {
    return this.prisma["aiModel"];
  }

  get generationJob(): Prisma.GenerationJobDelegate
  {
    return this.prisma["generationJob"];
  }

  async getMigration(): Promise<string>
  {
    return (await this.getSettingsValue(migrationSettingsType))!;
  }

  async setMigration(migration: string): Promise<void>
  {
    logger.info(`Remembering the latest database migration '${migration}'`);
    await this.setSettingsValue(migrationSettingsType, migration);
  }

  async getVersion(): Promise<string | null>
  {
    return this.getSettingsValue(versionSettingsType);
  }

  async setVersion(version: string): Promise<void>
  {
    logger.info(`Remembering the application version '${version}'`);
    await this.setSettingsValue(versionSettingsType, version);
  }

  private async getSettings(): Promise<ApplicationSettings>
  {
    return await this.getSettingsValue<ApplicationSettings>(defaultSettingsType, (value) => JSON.parse(value)) ?? {};
  }

  private async getSettingsValue<T = string>(type: string, parser?: (value: string) => T): Promise<T | null>
  {
    const record = await this.settingsDelegate().findUnique({
      where: { type },
      select: { value: true }
    });
    if (record === null)
    {
      return null;
    }
    return parser !== undefined ? parser(record.value) : (record.value as unknown as T);
  }

  private async setSettingsValue(type: string, value: string | object): Promise<void>
  {
    const stringValue = typeof value === "string" ? value : JSON.stringify(value);
    await this.settingsDelegate().upsert({
      where: { type },
      create: { type, value: stringValue },
      update: { value: stringValue }
    });
  }

  private settingsDelegate(): Prisma.SettingsDelegate
  {
    return this.prisma["settings"];
  }

}
