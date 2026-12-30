import Timers from "node:timers";

import { ForbiddenException, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ClassConstructor, ClassTransformOptions, instanceToPlain } from "class-transformer";
import { GenerationJob as PersistedGenerationJob, Prisma } from ".prisma/client";
import HttpCodes from "http-codes";

import { logger } from "../logger";
import { deepCopy, plainToInstanceViaJSON } from "../utils";
import { ServiceError } from "../app.exceptions";
import {
  AiModel,
  AiModelGenerationImageInputAsset,
  AiModelImageGenerationSpecification,
  AiModelModality,
  AssetKind,
  CreateGenerationJob,
  ExtensionAiModel,
  GenerationAssetReference,
  GenerationErrorCode,
  GenerationExecutionMode,
  GenerationJob,
  GenerationJobAiModelCount,
  GenerationJobCompletedReport,
  GenerationJobCountsParameters,
  GenerationJobCountsResult,
  GenerationJobError,
  GenerationJobExtensionCount,
  GenerationJobFailedReport,
  GenerationJobFilter,
  type GenerationJobIdType,
  GenerationJobInputSlot,
  GenerationJobModalityCount,
  GenerationJobProgress,
  GenerationJobProgressReport,
  type GenerationJobReport,
  GenerationJobReportKind,
  GenerationJobSearchParameters,
  GenerationJobSearchResult,
  GenerationJobSortingProperty,
  GenerationJobStatus,
  GenerationJobStatusCount,
  GenerationJobSubmit,
  GenerationJobUsage,
  ImageFormat,
  type Json,
  Manifest,
  ManifestCapabilityId,
  ManifestEvent,
  SearchRange
} from "../dtos/app.dtos";
import {
  type ImageGenerateCancelPayload,
  type ImageGenerateDispatchMode,
  type ImageGeneratePayload,
  type ImageGeneratePollPayload,
  type ImageGenerationRequest
} from "../generated/extensionWireModels";
import { ExtensionConnectionRegistry } from "./extensionConnectionRegistry";
import { ExtensionAiModelService, GENERATION_MODALITIES } from "./extensionAiModelService";
import { ExtensionRegistry } from "./extensionRegistry";
import { ExtensionTaskExecutor } from "./extensionTaskExecutor";
import {
  ActionState,
  EventEntity,
  ExtensionEventAction,
  GenerationEventAction,
  ImageEventAction,
  NotifierService,
  OffListener
} from "./notifierService";
import { RegularDatabaseService } from "./regularDatabaseService";
import {
  addJsonSchemaAdditionalProperties,
  computeAjv,
  stripAndExtractParametersSemanticsProperties,
  stripAndExtractParametersUiProperties,
  validateSchema
} from "./utils/ajvWrapper";
import { ErrorCodes, parametersChecker } from "./utils/parametersChecker";


const { CONFLICT, NOT_FOUND } = HttpCodes;

export interface GenerationServiceTimings
{

  readonly pollTickIntervalMilliseconds: number;

  readonly cancellationGraceTimeoutMilliseconds: number;

  readonly maximumPollingDurationMilliseconds: number;

}

enum GenerationJobFacetDimension
{
  Status = "status",
  Extension = "extension",
  Model = "model",
  Modality = "modality"
}

interface SortableGenerationJobProjection
{

  readonly id: string;

  readonly status: string;

  readonly usage: Prisma.JsonValue;

  readonly creationDate: Date;

}

@Injectable()
export class GenerationService implements OnModuleInit, OnModuleDestroy
{

  private static readonly tableIdentifier = Prisma.raw(`"${Prisma.ModelName.GenerationJob}"`);

  private static readonly idColumnIdentifier = Prisma.raw(`"${Prisma.GenerationJobScalarFieldEnum.id}"`);

  private static readonly assetIdJsonPath = `$.${"id" satisfies keyof GenerationAssetReference}`;

  private static readonly terminalJobStatuses: ReadonlySet<GenerationJobStatus> = new Set<GenerationJobStatus>([ GenerationJobStatus.Completed, GenerationJobStatus.Failed, GenerationJobStatus.Cancelled ]);

  private static readonly finalizableJobStatuses: ReadonlySet<GenerationJobStatus> = new Set<GenerationJobStatus>([ GenerationJobStatus.Running, GenerationJobStatus.Polling, GenerationJobStatus.Cancelling ]);

  private static readonly statusSortOrder: Readonly<Record<GenerationJobStatus, number>> =
    {
      [GenerationJobStatus.Running]: 0,
      [GenerationJobStatus.Polling]: 1,
      [GenerationJobStatus.Queued]: 2,
      [GenerationJobStatus.Cancelling]: 3,
      [GenerationJobStatus.Completed]: 4,
      [GenerationJobStatus.Failed]: 5,
      [GenerationJobStatus.Cancelled]: 6
    };

  private static readonly toPlainOptions: ClassTransformOptions = { exposeUnsetFields: false };

  private static readonly maximumProviderStateSizeInBytes = 16 * 1_024;

  private static readonly defaultPollIntervalMilliseconds = 2_000;

  private static readonly maximumDefaultPollIntervalMilliseconds = 10_000;

  private static readonly pollInFlightSafetyWindowMilliseconds = 30_000;

  private static readonly maximumJobsPerPollTick = 25;

  private static readonly defaultTimings: GenerationServiceTimings =
    {
      pollTickIntervalMilliseconds: 1_500,
      cancellationGraceTimeoutMilliseconds: 15_000,
      maximumPollingDurationMilliseconds: 30 * 60 * 1_000
    };

  private static timings: GenerationServiceTimings = { ...GenerationService.defaultTimings };

  static setTimings(timings: Partial<GenerationServiceTimings>): void
  {
    GenerationService.timings = { ...GenerationService.timings, ...timings };
  }

  static resetTimings(): void
  {
    GenerationService.timings = { ...GenerationService.defaultTimings };
  }

  private readonly queuedJobIds: Set<string> = new Set<string>();

  private readonly activeSlotResolvers: Map<string, () => void> = new Map<string, () => void>();

  private readonly inFlightPollJobIds: Set<string> = new Set<string>();

  private readonly cancellationGraceTimers: Map<string, NodeJS.Timeout> = new Map<string, NodeJS.Timeout>();

  private readonly offListeners: OffListener[] = [];

  private readonly pendingLifecyclePromises: Set<Promise<void>> = new Set<Promise<void>>();

  private isActive: boolean = false;

  private pollerTimer?: NodeJS.Timeout;

  private activePollPromise?: Promise<void>;

  constructor(private readonly regularDatabaseService: RegularDatabaseService, private readonly extensionRegistry: ExtensionRegistry, private readonly extensionConnectionRegistry: ExtensionConnectionRegistry, private readonly extensionAiModelService: ExtensionAiModelService, private readonly extensionTaskExecutor: ExtensionTaskExecutor, private readonly notifierService: NotifierService)
  {
    logger.debug("Instantiating a GenerationService");
  }

  async onModuleInit(): Promise<void>
  {
    this.isActive = true;
    await this.recoverJobsOnStartup();
    this.registerLifecycleListeners();
    await this.startPollerIfNeeded();
    logger.debug("The initializing of a GenerationService is over");
  }

  async onModuleDestroy(): Promise<void>
  {
    logger.debug("Destroying a GenerationService");
    this.isActive = false;
    this.stopPoller();
    while (this.offListeners.length > 0)
    {
      const offListener = this.offListeners.pop();
      offListener?.off();
    }
    for (const timer of this.cancellationGraceTimers.values())
    {
      Timers.clearTimeout(timer);
    }
    this.cancellationGraceTimers.clear();
    for (const releaseSlot of this.activeSlotResolvers.values())
    {
      releaseSlot();
    }
    this.activeSlotResolvers.clear();
    this.queuedJobIds.clear();
    this.inFlightPollJobIds.clear();
    if (this.activePollPromise !== undefined)
    {
      await this.activePollPromise;
    }
    if (this.pendingLifecyclePromises.size > 0)
    {
      await Promise.allSettled(this.pendingLifecyclePromises);
      this.pendingLifecyclePromises.clear();
    }
    logger.debug("Destroyed a GenerationService");
  }

  async create(createJob: CreateGenerationJob): Promise<GenerationJob>
  {
    logger.info(`Creating a generation job for extension '${createJob.extensionId}' and AI model '${createJob.aiModelTechnicalId}' with modality '${createJob.modality}'`);
    if (GENERATION_MODALITIES.has(createJob.modality) === false)
    {
      parametersChecker.throwBadParameter("modality", createJob.modality, "it is not a generation modality");
    }

    const manifest = await this.extensionRegistry.getOrThrow(createJob.extensionId);
    this.extensionRegistry.checkNotPaused(createJob.extensionId);
    if (Manifest.hasAiModelCapabilities(manifest, ManifestCapabilityId.ImageGeneration) === false)
    {
      parametersChecker.throwBadParameter("extensionId", createJob.extensionId, `the extension does not declare the '${ManifestCapabilityId.ImageGeneration}' capability`);
    }

    const extensionAiModel = await this.findDeclaredAiModelOrThrow(createJob.extensionId, createJob.aiModelTechnicalId);
    if (extensionAiModel.modalities.includes(createJob.modality) === false)
    {
      parametersChecker.throwBadParameter("modality", createJob.modality, `the AI model '${createJob.aiModelTechnicalId}' does not declare that modality`);
    }
    const specification = extensionAiModel.specifications?.imageGeneration;
    if (specification === undefined)
    {
      parametersChecker.throwBadParameter("aiModelTechnicalId", createJob.aiModelTechnicalId, "the AI model does not declare an imageGeneration specification");
    }

    this.validatePrompt(createJob.prompt, specification);
    this.validateOutputFormat(createJob.outputFormat, specification);
    const outputCount = createJob.outputCount ?? 1;
    const maximumOutputCount = specification.output?.maximumCount ?? 1;
    parametersChecker.checkNumber("outputCount", outputCount, 1, maximumOutputCount);

    if (createJob.targetRepositoryId !== undefined)
    {
      const repository = await this.regularDatabaseService.repositories.findUnique({
        where: { id: createJob.targetRepositoryId },
        select: { id: true }
      });
      if (repository === null)
      {
        parametersChecker.throwBadParameter("targetRepositoryId", createJob.targetRepositoryId, "no repository exists with that identifier");
      }
    }

    const inputSlots = createJob.inputSlots ?? [];
    await this.validateInputSlots(inputSlots, specification);
    const validatedParameters = this.validateParameters(createJob.parameters, specification);

    const persistedJob = await this.regularDatabaseService.generationJob.create({
      data: {
        extensionId: createJob.extensionId,
        aiModelTechnicalId: extensionAiModel.technicalId,
        aiModelName: extensionAiModel.name,
        modality: createJob.modality,
        executionMode: specification.executionMode,
        status: GenerationJobStatus.Queued,
        prompt: createJob.prompt,
        outputFormat: createJob.outputFormat,
        outputCount,
        inputSlots: instanceToPlain(inputSlots, GenerationService.toPlainOptions),
        targetRepositoryId: createJob.targetRepositoryId,
        parameters: validatedParameters,
        outputAssets: []
      }
    });

    const job = this.toDto(persistedJob);
    this.emitJobEvent(GenerationEventAction.Created, persistedJob);

    if (this.extensionConnectionRegistry.isConnected(job.extensionId) === true)
    {
      void this.scheduleQueuedJob(job.id, job.extensionId);
    }

    return job;
  }

  async search(parameters: GenerationJobSearchParameters): Promise<GenerationJobSearchResult>
  {
    const filter = parameters.filter;
    const skip = parameters.range?.skip ?? 0;
    const take = parameters.range?.take ?? SearchRange.defaultTake;
    const sortingProperty = parameters.sorting?.property ?? GenerationJobSortingProperty.CreationDate;
    const isAscending = parameters.sorting?.isAscending ?? (sortingProperty === GenerationJobSortingProperty.Model || sortingProperty === GenerationJobSortingProperty.Status);

    logger.info(`Searching generation jobs with sorting '${sortingProperty}' (${isAscending === true ? "asc" : "desc"}) and range [${skip}, ${take}]`);

    const constrainedJobIds = await this.resolveAssetFilteredJobIds(filter?.inputAssetId, filter?.outputAssetId, filter?.outputAssetKind);
    if (constrainedJobIds !== undefined && constrainedJobIds.length === 0)
    {
      return new GenerationJobSearchResult([], 0);
    }

    const where = this.buildWhereInput(filter, constrainedJobIds);

    if (sortingProperty === GenerationJobSortingProperty.Status || sortingProperty === GenerationJobSortingProperty.Duration)
    {
      return await this.searchWithProjectedSorting(where, sortingProperty, isAscending, skip, take);
    }

    const direction: Prisma.SortOrder = isAscending === true ? "asc" : "desc";
    const orderBy: Prisma.GenerationJobOrderByWithRelationInput[] = sortingProperty === GenerationJobSortingProperty.Model
      ? [ { aiModelName: direction }, { creationDate: "desc" } ]
      : [ { creationDate: direction } ];

    const [ totalCount, jobs ] = await Promise.all([
      this.regularDatabaseService.generationJob.count({ where }),
      this.regularDatabaseService.generationJob.findMany({
        where,
        orderBy,
        skip,
        take
      })
    ]);

    return new GenerationJobSearchResult(jobs.map(job => this.toDto(job)), totalCount);
  }

  async counts(parameters: GenerationJobCountsParameters): Promise<GenerationJobCountsResult>
  {
    const filter = parameters.filter;
    logger.info("Counting generation jobs per facet value");

    const constrainedJobIds = await this.resolveAssetFilteredJobIds(filter?.inputAssetId, filter?.outputAssetId, filter?.outputAssetKind);
    if (constrainedJobIds !== undefined && constrainedJobIds.length === 0)
    {
      return new GenerationJobCountsResult([], [], [], []);
    }

    const [ statusGroups, extensionGroups, aiModelGroups, modalityGroups ] = await Promise.all([
      this.regularDatabaseService.generationJob.groupBy({
        by: [ "status" ],
        where: this.buildWhereInput(filter, constrainedJobIds, GenerationJobFacetDimension.Status),
        _count: { _all: true }
      }),
      this.regularDatabaseService.generationJob.groupBy({
        by: [ "extensionId" ],
        where: this.buildWhereInput(filter, constrainedJobIds, GenerationJobFacetDimension.Extension),
        _count: { _all: true }
      }),
      this.regularDatabaseService.generationJob.groupBy({
        by: [ "extensionId", "aiModelTechnicalId", "aiModelName" ],
        where: this.buildWhereInput(filter, constrainedJobIds, GenerationJobFacetDimension.Model),
        _count: { _all: true }
      }),
      this.regularDatabaseService.generationJob.groupBy({
        by: [ "modality" ],
        where: this.buildWhereInput(filter, constrainedJobIds, GenerationJobFacetDimension.Modality),
        _count: { _all: true }
      })
    ]);

    return new GenerationJobCountsResult(
      statusGroups.map(group => new GenerationJobStatusCount(group.status as GenerationJobStatus, group._count._all)),
      extensionGroups.map(group => new GenerationJobExtensionCount(group.extensionId, group._count._all)),
      aiModelGroups.map(group => new GenerationJobAiModelCount(group.extensionId, group.aiModelTechnicalId, group.aiModelName, group._count._all)),
      modalityGroups.map(group => new GenerationJobModalityCount(group.modality as AiModelModality, group._count._all))
    );
  }

  private buildWhereInput(filter: GenerationJobFilter | undefined, constrainedJobIds: string[] | undefined, excludedDimension?: GenerationJobFacetDimension): Prisma.GenerationJobWhereInput
  {
    const where: Prisma.GenerationJobWhereInput = {};
    if (excludedDimension !== GenerationJobFacetDimension.Status && filter?.statuses !== undefined && filter.statuses.length > 0)
    {
      where.status = { in: filter.statuses };
    }
    if (excludedDimension !== GenerationJobFacetDimension.Extension && filter?.extensionIds !== undefined && filter.extensionIds.length > 0)
    {
      where.extensionId = { in: filter.extensionIds };
    }
    if (excludedDimension !== GenerationJobFacetDimension.Model && filter?.aiModelTechnicalIds !== undefined && filter.aiModelTechnicalIds.length > 0)
    {
      where.aiModelTechnicalId = { in: filter.aiModelTechnicalIds };
    }
    if (excludedDimension !== GenerationJobFacetDimension.Modality && filter?.modalities !== undefined && filter.modalities.length > 0)
    {
      where.modality = { in: filter.modalities };
    }
    if (constrainedJobIds !== undefined)
    {
      where.id = { in: constrainedJobIds };
    }
    const trimmedSearch = filter?.search?.trim();
    if (trimmedSearch !== undefined && trimmedSearch.length > 0)
    {
      where.OR =
        [
          { prompt: { contains: trimmedSearch } },
          { aiModelName: { contains: trimmedSearch } },
          { aiModelTechnicalId: { contains: trimmedSearch } },
          { extensionId: { contains: trimmedSearch } }
        ];
    }
    return where;
  }

  private async searchWithProjectedSorting(where: Prisma.GenerationJobWhereInput, sortingProperty: GenerationJobSortingProperty.Status | GenerationJobSortingProperty.Duration, isAscending: boolean, skip: number, take: number): Promise<GenerationJobSearchResult>
  {
    const projections: SortableGenerationJobProjection[] = await this.regularDatabaseService.generationJob.findMany({
      where,
      select: { id: true, status: true, usage: true, creationDate: true }
    });

    function extractDurationMilliseconds(usage: Prisma.JsonValue): number | undefined
    {
      if (usage !== null && typeof usage === "object" && Array.isArray(usage) === false)
      {
        const rawDuration = (usage as Record<string, unknown>)["durationMilliseconds"];
        if (typeof rawDuration === "number" && Number.isFinite(rawDuration) === true)
        {
          return rawDuration;
        }
      }
      return undefined;
    }

    const direction = isAscending === true ? 1 : -1;
    projections.sort((firstJob, secondJob) =>
    {
      if (sortingProperty === GenerationJobSortingProperty.Status)
      {
        const firstRank = GenerationService.statusSortOrder[firstJob.status as GenerationJobStatus] ?? Number.MAX_SAFE_INTEGER;
        const secondRank = GenerationService.statusSortOrder[secondJob.status as GenerationJobStatus] ?? Number.MAX_SAFE_INTEGER;
        if (firstRank !== secondRank)
        {
          return direction * (firstRank - secondRank);
        }
      }
      else
      {
        const firstDuration = extractDurationMilliseconds(firstJob.usage);
        const secondDuration = extractDurationMilliseconds(secondJob.usage);
        if (firstDuration !== secondDuration)
        {
          if (firstDuration === undefined)
          {
            return 1;
          }
          if (secondDuration === undefined)
          {
            return -1;
          }
          return direction * (firstDuration - secondDuration);
        }
      }
      return secondJob.creationDate.getTime() - firstJob.creationDate.getTime();
    });

    const totalCount = projections.length;
    const pageIds = projections.slice(skip, skip + take).map(projection => projection.id);
    if (pageIds.length === 0)
    {
      return new GenerationJobSearchResult([], totalCount);
    }

    const jobs = await this.regularDatabaseService.generationJob.findMany({
      where: { id: { in: pageIds } }
    });
    const jobsById = new Map<string, PersistedGenerationJob>(jobs.map(job => [ job.id, job ]));
    const orderedDtos = pageIds
      .map(id => jobsById.get(id))
      .filter((job): job is PersistedGenerationJob => job !== undefined)
      .map(job => this.toDto(job));

    return new GenerationJobSearchResult(orderedDtos, totalCount);
  }

  async get(id: string): Promise<GenerationJob>
  {
    logger.info(`Getting the generation job with id '${id}'`);
    const job = await this.findJobOrThrow(id);
    return this.toDto(job);
  }

  async cancel(id: string): Promise<GenerationJob>
  {
    logger.info(`Cancelling the generation job with id '${id}'`);
    const job = await this.findJobOrThrow(id);
    const currentStatus = job.status as GenerationJobStatus;
    if (GenerationService.terminalJobStatuses.has(currentStatus) === true)
    {
      this.throwConflict(`Cannot cancel generation job '${id}' because it is already in terminal state '${currentStatus}'`);
    }
    if (currentStatus === GenerationJobStatus.Cancelling)
    {
      return this.toDto(job);
    }

    if (currentStatus === GenerationJobStatus.Queued || this.extensionConnectionRegistry.isConnected(job.extensionId) === false || await this.doesModelSupportCancel(job.extensionId, job.aiModelTechnicalId) === false)
    {
      const updatedJob = await this.transitionJobToTerminalError(
        id,
        GenerationJobStatus.Cancelled,
        new GenerationJobError(GenerationErrorCode.Cancelled, "Cancelled by user")
      );
      return this.toDto(updatedJob);
    }

    const updatedJob = await this.regularDatabaseService.generationJob.update({
      where: { id },
      data: {
        status: GenerationJobStatus.Cancelling,
        nextPollDate: null
      }
    });
    this.emitJobEvent(GenerationEventAction.Updated, updatedJob);
    this.emitCancelChannel(updatedJob);
    this.startCancellationGraceTimer(id);
    if (currentStatus === GenerationJobStatus.Polling)
    {
      await this.stopPollerIfIdle();
    }

    return this.toDto(updatedJob);
  }

  async retry(id: string): Promise<GenerationJob>
  {
    logger.info(`Retrying the generation job with id '${id}'`);
    const persistedJob = await this.findJobOrThrow(id);
    const currentStatus = persistedJob.status as GenerationJobStatus;
    if (currentStatus !== GenerationJobStatus.Failed && currentStatus !== GenerationJobStatus.Cancelled)
    {
      this.throwConflict(`Cannot retry generation job '${id}' because its status is '${currentStatus}'`);
    }

    const job = this.toDto(persistedJob);
    const createJob = new CreateGenerationJob(
      job.extensionId,
      job.aiModelTechnicalId,
      job.modality,
      job.prompt,
      job.outputFormat,
      job.outputCount,
      job.inputSlots.length > 0 ? job.inputSlots : undefined,
      job.targetRepositoryId,
      job.parameters
    );
    return await this.create(createJob);
  }

  async delete(id: string): Promise<void>
  {
    logger.info(`Deleting the generation job with id '${id}'`);
    const job = await this.findJobOrThrow(id);
    const currentStatus = job.status as GenerationJobStatus;
    if (GenerationService.terminalJobStatuses.has(currentStatus) === false)
    {
      this.throwConflict(`Cannot delete generation job '${id}' while its status is '${currentStatus}'`);
    }

    await this.regularDatabaseService.generationJob.delete({ where: { id } });
    this.emitJobEvent(GenerationEventAction.Deleted, job);
  }

  async submit(id: string, callerExtensionId: string | undefined, submit: GenerationJobSubmit): Promise<void>
  {
    logger.info(`Submitting the generation job with id '${id}'${callerExtensionId === undefined ? "" : ` for the extension with id '${callerExtensionId}'`} with provider job id '${submit.providerJobId}'`);
    const job = await this.findJobOrThrow(id);
    this.checkJobOwnership(callerExtensionId, job.extensionId);
    if (job.executionMode !== GenerationExecutionMode.Asynchronous)
    {
      parametersChecker.throwBadParameter("id", id, `submit is only valid for '${GenerationExecutionMode.Asynchronous}' generation jobs`);
    }
    this.checkProviderStateSize(submit.providerState);

    const currentStatus = job.status as GenerationJobStatus;
    if (currentStatus === GenerationJobStatus.Polling)
    {
      if (job.providerJobId === submit.providerJobId)
      {
        // We treat an identical providerJobId resubmission as idempotent
        return;
      }
      this.throwConflict(`Generation job '${id}' is already polling with a different providerJobId`);
    }
    if (currentStatus === GenerationJobStatus.Cancelling)
    {
      const updatedJob = await this.regularDatabaseService.generationJob.update({
        where: { id },
        data: {
          providerJobId: submit.providerJobId,
          providerState: submit.providerState
        }
      });
      this.releaseSlot(id);
      if (await this.doesModelSupportCancel(job.extensionId, job.aiModelTechnicalId) === true && this.extensionConnectionRegistry.isConnected(job.extensionId) === true)
      {
        this.emitCancelChannel(updatedJob);
      }
      return;
    }
    if (currentStatus !== GenerationJobStatus.Running)
    {
      this.throwConflict(`Cannot submit generation job '${id}' from status '${currentStatus}'`);
    }

    const pollIntervalMilliseconds = submit.pollIntervalMilliseconds ?? GenerationService.defaultPollIntervalMilliseconds;
    const updatedJob = await this.regularDatabaseService.generationJob.update({
      where: { id },
      data: {
        status: GenerationJobStatus.Polling,
        providerJobId: submit.providerJobId,
        providerState: submit.providerState,
        progress: submit.progress === undefined ? undefined : instanceToPlain(submit.progress, GenerationService.toPlainOptions),
        pollAttempts: 0,
        nextPollDate: new Date(Date.now() + pollIntervalMilliseconds)
      }
    });
    this.releaseSlot(id);
    this.emitJobEvent(GenerationEventAction.Updated, updatedJob);
    this.startPoller();
  }

  async report(id: string, callerExtensionId: string | undefined, report: GenerationJobReport): Promise<void>
  {
    logger.info(`Reporting '${report.kind}' for the generation job with id '${id}'${callerExtensionId === undefined ? "" : ` for the extension with id '${callerExtensionId}'`}`);
    const job = await this.findJobOrThrow(id);
    this.checkJobOwnership(callerExtensionId, job.extensionId);

    switch (report.kind)
    {
      case GenerationJobReportKind.Progress:
        await this.handleProgressReport(job, report);
        break;
      case GenerationJobReportKind.Completed:
        await this.handleCompletedReport(job, report);
        break;
      case GenerationJobReportKind.Failed:
        await this.handleFailedReport(job, report);
        break;
    }
  }

  async findByAssetId(assetId: string): Promise<GenerationJobIdType[]>
  {
    const [ inputJobIds, outputJobIds ] = await Promise.all(
      [
        this.findByInputAssetId(assetId),
        this.findJobIdsMatchingOutputAsset(assetId)
      ]
    );
    return Array.from(new Set<GenerationJobIdType>([ ...inputJobIds, ...outputJobIds ]));
  }

  private async handleProgressReport(job: PersistedGenerationJob, report: GenerationJobProgressReport): Promise<void>
  {
    const currentStatus = job.status as GenerationJobStatus;
    if (currentStatus === GenerationJobStatus.Cancelling)
    {
      this.inFlightPollJobIds.delete(job.id);
      return;
    }
    if (currentStatus !== GenerationJobStatus.Running && currentStatus !== GenerationJobStatus.Polling)
    {
      this.throwConflict(`Cannot report progress for generation job '${job.id}' in status '${currentStatus}'`);
    }
    this.checkProviderStateSize(report.providerState);

    this.inFlightPollJobIds.delete(job.id);
    const updateData: Prisma.GenerationJobUpdateInput = {};
    if (report.progress !== undefined)
    {
      updateData.progress = instanceToPlain(report.progress, GenerationService.toPlainOptions);
    }
    if (report.providerState !== undefined)
    {
      updateData.providerState = report.providerState;
    }
    if (currentStatus === GenerationJobStatus.Polling)
    {
      const nextAttempts = job.pollAttempts + 1;
      const delayMilliseconds = this.computeNextPollIntervalMilliseconds(nextAttempts, report.pollIntervalMilliseconds);
      updateData.pollAttempts = nextAttempts;
      updateData.nextPollDate = new Date(Date.now() + delayMilliseconds);
    }

    const updatedJob = await this.regularDatabaseService.generationJob.update({
      where: { id: job.id },
      data: updateData
    });
    this.emitJobEvent(GenerationEventAction.Updated, updatedJob);
  }

  private async handleCompletedReport(job: PersistedGenerationJob, report: GenerationJobCompletedReport): Promise<void>
  {
    this.assertCanFinalize(job, "complete");

    await this.verifyAssetReferencesExist(report.outputAssets, "outputAssets");
    this.cleanupJobRuntimeState(job.id);

    const updatedJob = await this.regularDatabaseService.generationJob.update({
      where: { id: job.id },
      data: {
        status: GenerationJobStatus.Completed,
        outputAssets: instanceToPlain(report.outputAssets, GenerationService.toPlainOptions),
        usage: report.usage === undefined ? undefined : instanceToPlain(report.usage, GenerationService.toPlainOptions),
        nextPollDate: null,
        completionDate: new Date()
      }
    });
    this.emitJobEvent(GenerationEventAction.Updated, updatedJob, report.outputAssets);
    if ((job.status as GenerationJobStatus) === GenerationJobStatus.Polling)
    {
      await this.stopPollerIfIdle();
    }
  }

  private async handleFailedReport(job: PersistedGenerationJob, report: GenerationJobFailedReport): Promise<void>
  {
    this.assertCanFinalize(job, "fail");

    const terminalStatus = report.error.code === GenerationErrorCode.Cancelled
      ? GenerationJobStatus.Cancelled
      : GenerationJobStatus.Failed;
    await this.transitionJobToTerminalError(job.id, terminalStatus, report.error);
  }

  private assertCanFinalize(job: PersistedGenerationJob, verb: string): void
  {
    const currentStatus = job.status as GenerationJobStatus;
    if (GenerationService.finalizableJobStatuses.has(currentStatus) === false)
    {
      this.throwConflict(`Cannot ${verb} generation job '${job.id}' from status '${currentStatus}'`);
    }
  }

  private async recoverJobsOnStartup(): Promise<void>
  {
    const now = new Date();
    await this.recoverStaleJobs(
      GenerationJobStatus.Running,
      GenerationJobStatus.Failed,
      new GenerationJobError(GenerationErrorCode.ExtensionDisconnected, "The back-end restarted while the generation job was running"),
      now
    );
    await this.recoverStaleJobs(
      GenerationJobStatus.Cancelling,
      GenerationJobStatus.Cancelled,
      new GenerationJobError(GenerationErrorCode.Cancelled, "Cancelled before back-end restart"),
      now
    );
  }

  private async recoverStaleJobs(
    fromStatus: GenerationJobStatus,
    toStatus: GenerationJobStatus.Failed | GenerationJobStatus.Cancelled,
    error: GenerationJobError,
    completionDate: Date
  ): Promise<void>
  {
    const { count } = await this.regularDatabaseService.generationJob.updateMany({
      where: { status: fromStatus },
      data: {
        status: toStatus,
        error: instanceToPlain(error, GenerationService.toPlainOptions),
        nextPollDate: null,
        completionDate
      }
    });
    if (count > 0)
    {
      logger.warn(`Marked ${count} stale ${fromStatus} generation job(s) as ${toStatus} on startup`);
    }
  }

  private registerLifecycleListeners(): void
  {
    this.registerExtensionLifecycleListener(ExtensionEventAction.Connection, ActionState.Started, (extensionId: string) => this.onExtensionConnected(extensionId));
    this.registerExtensionLifecycleListener(ExtensionEventAction.Connection, ActionState.Stopped, (extensionId: string) => this.onExtensionDisconnected(extensionId));
    this.registerExtensionLifecycleListener(ExtensionEventAction.State, ActionState.Stopped, (extensionId: string) => this.onExtensionDisconnected(extensionId));
  }

  private registerExtensionLifecycleListener(
    action: ExtensionEventAction,
    state: ActionState | undefined,
    handler: (extensionId: string) => Promise<void>
  ): void
  {
    this.offListeners.push(
      this.notifierService.on(EventEntity.Extension, action, state, async (_event: string, value: object) =>
      {
        if (this.isActive === false)
        {
          return;
        }
        const { id } = value as { id: string };
        const lifecyclePromise = (async () =>
        {
          try
          {
            await handler(id);
          }
          catch (error: unknown)
          {
            if (this.isActive === true)
            {
              logger.warn(`Failed to handle extension lifecycle event '${action}' for extension '${id}'. Reason: '${error instanceof Error ? error.message : String(error)}'`);
            }
          }
        })();
        this.pendingLifecyclePromises.add(lifecyclePromise);
        try
        {
          await lifecyclePromise;
        }
        finally
        {
          this.pendingLifecyclePromises.delete(lifecyclePromise);
        }
      })
    );
  }

  private async onExtensionConnected(extensionId: string): Promise<void>
  {
    const queuedJobs = await this.regularDatabaseService.generationJob.findMany({
      where: { extensionId, status: GenerationJobStatus.Queued },
      orderBy: { creationDate: "asc" },
      select: { id: true }
    });
    for (const job of queuedJobs)
    {
      void this.scheduleQueuedJob(job.id, extensionId);
    }

    // We reset nextPollDate on any polling jobs for this extension so polling resumes promptly after reconnect
    const pollingJobs = await this.regularDatabaseService.generationJob.findMany({
      where: { extensionId, status: GenerationJobStatus.Polling, providerJobId: { not: null } },
      select: { id: true }
    });
    if (pollingJobs.length > 0)
    {
      for (const job of pollingJobs)
      {
        this.inFlightPollJobIds.delete(job.id);
      }
      await this.regularDatabaseService.generationJob.updateMany({
        where: { id: { in: pollingJobs.map(job => job.id) } },
        data: { nextPollDate: new Date() }
      });
      this.startPoller();
      void this.pollDueJobs();
    }
  }

  private async onExtensionDisconnected(extensionId: string): Promise<void>
  {
    const affectedJobs = await this.regularDatabaseService.generationJob.findMany({
      where: {
        extensionId,
        status: { in: [ GenerationJobStatus.Running, GenerationJobStatus.Polling ] }
      },
      select: { id: true, status: true }
    });
    const now = new Date();
    const disconnectError = new GenerationJobError(GenerationErrorCode.ExtensionDisconnected, `The extension '${extensionId}' disconnected while the generation job was running`);
    for (const job of affectedJobs)
    {
      if (job.status === GenerationJobStatus.Running)
      {
        await this.transitionJobToTerminalError(job.id, GenerationJobStatus.Failed, disconnectError, now);
      }
      else
      {
        // We clear in-flight poll guards for disconnected extensions so polling can resume cleanly upon reconnect
        this.inFlightPollJobIds.delete(job.id);
      }
    }
  }

  async onExtensionUninstalled(extensionId: string): Promise<void>
  {
    const activeJobs = await this.regularDatabaseService.generationJob.findMany({
      where: {
        extensionId,
        status: { notIn: [ ...GenerationService.terminalJobStatuses ] }
      },
      select: { id: true }
    });
    const now = new Date();
    const uninstallError = new GenerationJobError(GenerationErrorCode.ExtensionDisconnected, `The extension '${extensionId}' was uninstalled`);
    for (const job of activeJobs)
    {
      await this.transitionJobToTerminalError(job.id, GenerationJobStatus.Failed, uninstallError, now);
    }
  }

  private async scheduleQueuedJob(jobId: string, extensionId: string): Promise<void>
  {
    if (this.isActive === false || this.queuedJobIds.has(jobId) === true)
    {
      return;
    }
    this.queuedJobIds.add(jobId);

    const dispatchCallback = async (signal: AbortSignal): Promise<void> =>
    {
      this.queuedJobIds.delete(jobId);
      if (signal.aborted === true)
      {
        return;
      }

      const job = await this.regularDatabaseService.generationJob.findUnique({ where: { id: jobId } });
      if (job === null || job.status !== GenerationJobStatus.Queued)
      {
        return;
      }
      if (this.extensionConnectionRegistry.isConnected(extensionId) === false)
      {
        return;
      }

      const aiModel = await this.findDeclaredAiModel(extensionId, job.aiModelTechnicalId);
      if (aiModel === undefined)
      {
        await this.failJobForMissingAiModel(job);
        return;
      }

      const runningJob = await this.regularDatabaseService.generationJob.update({
        where: { id: jobId },
        data: {
          status: GenerationJobStatus.Running,
          startDate: new Date()
        }
      });
      this.emitJobEvent(GenerationEventAction.Updated, runningJob);

      const mode: ImageGenerateDispatchMode = runningJob.executionMode === GenerationExecutionMode.Asynchronous ? "submit" : "execute";
      const request = this.buildDispatchRequest(runningJob, aiModel);
      const payload: ImageGeneratePayload = { mode, request };

      // We hold the ExtensionTaskExecutor concurrency slot until the job leaves the running state
      await new Promise<void>((resolve) =>
      {
        const onAbort = () =>
        {
          this.activeSlotResolvers.delete(jobId);
          resolve();
        };
        signal.addEventListener("abort", onAbort, { once: true });
        this.activeSlotResolvers.set(jobId, () =>
        {
          signal.removeEventListener("abort", onAbort);
          this.activeSlotResolvers.delete(jobId);
          resolve();
        });
        this.notifierService.emit(EventEntity.Image, ImageEventAction.Generate, undefined, payload, extensionId);
      });
    };

    try
    {
      await this.extensionTaskExecutor.run(extensionId, ManifestEvent.ImageGenerate, dispatchCallback);
    }
    catch (error: unknown)
    {
      this.queuedJobIds.delete(jobId);
      if (this.isActive === true)
      {
        logger.warn(`Could not schedule generation job '${jobId}' for extension '${extensionId}'. Reason: '${error instanceof Error ? error.message : String(error)}'`);
      }
    }
  }

  private startPoller(): void
  {
    if (this.isActive === false || this.pollerTimer !== undefined)
    {
      return;
    }
    logger.debug("Starting the generation job poller");
    this.pollerTimer = Timers.setInterval(() =>
    {
      void this.pollDueJobs();
    }, GenerationService.timings.pollTickIntervalMilliseconds);
  }

  private stopPoller(): void
  {
    if (this.pollerTimer !== undefined)
    {
      logger.debug("Stopping the generation job poller");
      Timers.clearInterval(this.pollerTimer);
      this.pollerTimer = undefined;
    }
  }

  private async startPollerIfNeeded(): Promise<void>
  {
    if (this.isActive === false || this.pollerTimer !== undefined)
    {
      return;
    }
    const pollingCount = await this.regularDatabaseService.generationJob.count({
      where: { status: GenerationJobStatus.Polling }
    });
    if (pollingCount > 0)
    {
      this.startPoller();
    }
  }

  private async stopPollerIfIdle(): Promise<void>
  {
    if (this.pollerTimer === undefined)
    {
      return;
    }
    const pollingCount = await this.regularDatabaseService.generationJob.count({
      where: { status: GenerationJobStatus.Polling }
    });
    if (pollingCount === 0)
    {
      this.stopPoller();
    }
  }

  private async pollDueJobs(): Promise<void>
  {
    if (this.isActive === false || this.activePollPromise !== undefined)
    {
      return;
    }
    const pollPromise = this.runPollDueJobs();
    this.activePollPromise = pollPromise;
    try
    {
      await pollPromise;
    }
    finally
    {
      if (this.activePollPromise === pollPromise)
      {
        this.activePollPromise = undefined;
      }
    }
  }

  private async runPollDueJobs(): Promise<void>
  {
    const now = new Date();
    let dueJobs: PersistedGenerationJob[];
    try
    {
      dueJobs = await this.regularDatabaseService.generationJob.findMany({
        where: {
          status: GenerationJobStatus.Polling,
          nextPollDate: { lte: now }
        },
        orderBy: { nextPollDate: "asc" },
        take: GenerationService.maximumJobsPerPollTick
      });
    }
    catch (error: unknown)
    {
      if (this.isActive === true)
      {
        logger.error(`Could not query due polling generation jobs. Reason: '${error instanceof Error ? error.message : String(error)}'`);
      }
      return;
    }

    if (dueJobs.length === 0)
    {
      await this.stopPollerIfIdle();
      return;
    }

    for (const job of dueJobs)
    {
      if (this.isActive === false)
      {
        return;
      }
      const referenceStartTime = (job.startDate ?? job.creationDate).getTime();
      if (now.getTime() - referenceStartTime > GenerationService.timings.maximumPollingDurationMilliseconds)
      {
        await this.transitionJobToTerminalError(
          job.id,
          GenerationJobStatus.Failed,
          new GenerationJobError(GenerationErrorCode.Timeout, "The asynchronous generation job exceeded the maximum polling duration"),
          now
        );
        continue;
      }

      if (this.inFlightPollJobIds.has(job.id) === true)
      {
        continue;
      }
      if (job.providerJobId === null || this.extensionConnectionRegistry.isConnected(job.extensionId) === false)
      {
        continue;
      }

      const aiModel = await this.findDeclaredAiModel(job.extensionId, job.aiModelTechnicalId);
      if (aiModel === undefined)
      {
        await this.failJobForMissingAiModel(job, now);
        continue;
      }

      // We push nextPollDate forward by a safety window before marking in-flight so a failed DB update never leaks the guard
      await this.regularDatabaseService.generationJob.update({
        where: { id: job.id },
        data: {
          nextPollDate: new Date(now.getTime() + GenerationService.pollInFlightSafetyWindowMilliseconds)
        }
      });
      this.inFlightPollJobIds.add(job.id);

      const request = this.buildDispatchRequest(job, aiModel);
      const pollPayload: ImageGeneratePollPayload =
        {
          providerJobId: job.providerJobId,
          providerState: job.providerState === null ? undefined : (job.providerState as Json),
          request
        };
      this.notifierService.emit(EventEntity.Image, ImageEventAction.GeneratePoll, undefined, pollPayload, job.extensionId);
    }
  }

  private async failJobForMissingAiModel(job: PersistedGenerationJob, completionDate: Date = new Date()): Promise<void>
  {
    await this.transitionJobToTerminalError(
      job.id,
      GenerationJobStatus.Failed,
      new GenerationJobError(GenerationErrorCode.InvalidParameters, `The AI model '${job.aiModelTechnicalId}' is no longer declared by extension '${job.extensionId}'`),
      completionDate
    );
  }

  private async transitionJobToTerminalError(
    jobId: string,
    status: GenerationJobStatus.Failed | GenerationJobStatus.Cancelled,
    error: GenerationJobError,
    completionDate: Date = new Date()
  ): Promise<PersistedGenerationJob>
  {
    this.cleanupJobRuntimeState(jobId);
    const updatedJob = await this.regularDatabaseService.generationJob.update({
      where: { id: jobId },
      data: {
        status,
        error: instanceToPlain(error, GenerationService.toPlainOptions),
        nextPollDate: null,
        completionDate
      }
    });
    this.emitJobEvent(GenerationEventAction.Updated, updatedJob);
    await this.stopPollerIfIdle();
    return updatedJob;
  }

  private cleanupJobRuntimeState(jobId: string): void
  {
    this.queuedJobIds.delete(jobId);
    this.inFlightPollJobIds.delete(jobId);
    this.clearCancellationGraceTimer(jobId);
    this.releaseSlot(jobId);
  }

  private buildDispatchRequest(job: PersistedGenerationJob, extensionAiModel: ExtensionAiModel): ImageGenerationRequest
  {
    const aiModel = new AiModel(
      extensionAiModel.technicalId,
      extensionAiModel.name,
      extensionAiModel.comment,
      extensionAiModel.modalities,
      extensionAiModel.specifications
    );
    return {
      jobId: job.id,
      aiModel,
      modality: job.modality as AiModelModality,
      prompt: job.prompt === null ? undefined : job.prompt,
      outputFormat: job.outputFormat === null ? undefined : (job.outputFormat as ImageFormat),
      outputCount: job.outputCount,
      inputSlots: this.hydrateJsonArray(job.inputSlots, GenerationJobInputSlot),
      targetRepositoryId: job.targetRepositoryId === null ? undefined : job.targetRepositoryId,
      parameters: job.parameters === null ? {} : (job.parameters as Json)
    };
  }

  private emitCancelChannel(job: PersistedGenerationJob): void
  {
    const cancelPayload: ImageGenerateCancelPayload =
      {
        jobId: job.id,
        providerJobId: job.providerJobId === null ? undefined : job.providerJobId,
        providerState: job.providerState === null ? undefined : (job.providerState as Json)
      };
    this.notifierService.emit(EventEntity.Image, ImageEventAction.GenerateCancel, undefined, cancelPayload, job.extensionId);
  }

  private startCancellationGraceTimer(jobId: string): void
  {
    this.clearCancellationGraceTimer(jobId);
    const timer = Timers.setTimeout(() =>
    {
      this.cancellationGraceTimers.delete(jobId);
      void this.forceCancelAfterGraceTimeout(jobId);
    }, GenerationService.timings.cancellationGraceTimeoutMilliseconds);
    this.cancellationGraceTimers.set(jobId, timer);
  }

  private clearCancellationGraceTimer(jobId: string): void
  {
    const timer = this.cancellationGraceTimers.get(jobId);
    if (timer !== undefined)
    {
      Timers.clearTimeout(timer);
      this.cancellationGraceTimers.delete(jobId);
    }
  }

  private async forceCancelAfterGraceTimeout(jobId: string): Promise<void>
  {
    const job = await this.regularDatabaseService.generationJob.findUnique({ where: { id: jobId } });
    if (job === null || job.status !== GenerationJobStatus.Cancelling)
    {
      return;
    }
    await this.transitionJobToTerminalError(
      jobId,
      GenerationJobStatus.Cancelled,
      new GenerationJobError(GenerationErrorCode.Cancelled, "Cancelled after extension cancellation grace timeout")
    );
  }

  private releaseSlot(jobId: string): void
  {
    const resolver = this.activeSlotResolvers.get(jobId);
    if (resolver !== undefined)
    {
      resolver();
    }
  }

  private emitJobEvent(action: GenerationEventAction, job: PersistedGenerationJob, outputAssets?: GenerationAssetReference[]): void
  {
    const eventValue: Record<string, unknown> = {
      id: job.id,
      extensionId: job.extensionId,
      status: job.status
    };
    if (outputAssets !== undefined)
    {
      eventValue.outputAssets = outputAssets;
    }
    this.notifierService.emit(EventEntity.Generation, action, undefined, eventValue);
  }

  private async resolveAssetFilteredJobIds(inputAssetId?: string, outputAssetId?: string, outputAssetKind?: AssetKind): Promise<string[] | undefined>
  {
    let constrainedJobIds: string[] | undefined = undefined;
    if (inputAssetId !== undefined)
    {
      constrainedJobIds = await this.findByInputAssetId(inputAssetId);
      if (constrainedJobIds.length === 0)
      {
        return [];
      }
    }

    if (outputAssetId !== undefined || outputAssetKind !== undefined)
    {
      const outputMatchingJobIds = await this.findJobIdsMatchingOutputAsset(outputAssetId, outputAssetKind);
      if (constrainedJobIds === undefined)
      {
        constrainedJobIds = outputMatchingJobIds;
      }
      else
      {
        const outputJobIdSet = new Set<string>(outputMatchingJobIds);
        constrainedJobIds = constrainedJobIds.filter(jobId => outputJobIdSet.has(jobId) === true);
      }
    }

    return constrainedJobIds;
  }

  private async findByInputAssetId(inputAssetId: string): Promise<GenerationJobIdType[]>
  {
    const inputSlotsColumnIdentifier = Prisma.raw(`"${Prisma.GenerationJobScalarFieldEnum.inputSlots}"`);
    const assetsJsonPath = `$.${"assets" satisfies keyof GenerationJobInputSlot}`;
    const matchingJobs = await this.regularDatabaseService.prisma.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT ${GenerationService.idColumnIdentifier}
                 FROM ${GenerationService.tableIdentifier}
                 WHERE EXISTS (SELECT 1
                               FROM json_each(${GenerationService.tableIdentifier}.${inputSlotsColumnIdentifier}) AS slot,
                                    json_each(slot.value, ${assetsJsonPath}) AS asset
                               WHERE json_extract(asset.value, ${GenerationService.assetIdJsonPath}) = ${inputAssetId})`
    );
    return matchingJobs.map(job => job.id);
  }

  private async findJobIdsMatchingOutputAsset(outputAssetId?: string, outputAssetKind?: AssetKind): Promise<string[]>
  {
    const conditions: Prisma.Sql[] = [];
    if (outputAssetId !== undefined)
    {
      conditions.push(Prisma.sql`json_extract(value, ${GenerationService.assetIdJsonPath}) = ${outputAssetId}`);
    }
    if (outputAssetKind !== undefined)
    {
      const assetKindJsonPath = `$.${"kind" satisfies keyof GenerationAssetReference}`;
      conditions.push(Prisma.sql`json_extract(value, ${assetKindJsonPath}) = ${outputAssetKind}`);
    }
    const whereClause = Prisma.join(conditions, " AND ");
    const outputAssetsColumnIdentifier = Prisma.raw(`"${Prisma.GenerationJobScalarFieldEnum.outputAssets}"`);
    const matchingJobs = await this.regularDatabaseService.prisma.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT ${GenerationService.idColumnIdentifier}
                 FROM ${GenerationService.tableIdentifier}
                 WHERE EXISTS (SELECT 1
                               FROM json_each(${GenerationService.tableIdentifier}.${outputAssetsColumnIdentifier})
                               WHERE ${whereClause})`
    );
    return matchingJobs.map(job => job.id);
  }

  private async findDeclaredAiModel(extensionId: string, technicalId: string): Promise<ExtensionAiModel | undefined>
  {
    const models = await this.extensionAiModelService.findAiModels(extensionId);
    return models.find(model => model.technicalId === technicalId);
  }

  private async findDeclaredAiModelOrThrow(extensionId: string, technicalId: string): Promise<ExtensionAiModel>
  {
    const model = await this.findDeclaredAiModel(extensionId, technicalId);
    if (model === undefined)
    {
      parametersChecker.throwBadParameter("aiModelTechnicalId", technicalId, `no AI model with that technical identifier is declared by extension '${extensionId}'`);
    }
    return model;
  }

  private async doesModelSupportCancel(extensionId: string, technicalId: string): Promise<boolean>
  {
    const model = await this.findDeclaredAiModel(extensionId, technicalId);
    return model?.specifications?.imageGeneration?.supportsCancel === true;
  }

  private validatePrompt(prompt: string | undefined, specification: AiModelImageGenerationSpecification): void
  {
    const promptSpecification = specification.prompt;
    if (promptSpecification === undefined)
    {
      if (prompt !== undefined)
      {
        parametersChecker.throwBadParameter("prompt", undefined, "the selected AI model does not accept a textual prompt");
      }
      return;
    }
    if (promptSpecification.required === true && (prompt === undefined || prompt.length === 0))
    {
      parametersChecker.throwMissingParameter("prompt");
    }
    if (prompt !== undefined && promptSpecification.maximumLength !== undefined && prompt.length > promptSpecification.maximumLength)
    {
      parametersChecker.throwBadParameter("prompt", undefined, `it exceeds the model maximum prompt length of ${promptSpecification.maximumLength} characters`);
    }
  }

  private validateOutputFormat(outputFormat: string | undefined, specification: AiModelImageGenerationSpecification): void
  {
    if (outputFormat === undefined)
    {
      return;
    }
    parametersChecker.checkEnum("outputFormat", outputFormat, ImageFormat, true);
    const supportedFormats = specification.output?.formats;
    if (supportedFormats !== undefined && supportedFormats.includes(outputFormat as ImageFormat) === false)
    {
      parametersChecker.throwBadParameter("outputFormat", outputFormat, `the model only supports output formats ${parametersChecker.stringify(supportedFormats)}`);
    }
  }

  private async validateInputSlots(inputSlots: GenerationJobInputSlot[], specification: AiModelImageGenerationSpecification): Promise<void>
  {
    const declaredSlots = specification.inputSlots ?? [];
    const perSlotIdAcceptedAssetsMap = new Map(declaredSlots.map(slot => [ slot.id, slot ]));
    const suppliedSlotsById = new Map<string, GenerationJobInputSlot>();

    for (let index = 0; index < inputSlots.length; index++)
    {
      const suppliedSlot = inputSlots[index];
      if (suppliedSlotsById.has(suppliedSlot.slotId) === true)
      {
        parametersChecker.throwBadParameter(`inputSlots[${index}].slotId`, suppliedSlot.slotId, "duplicate input slot assignment");
      }
      const declaredSlot = perSlotIdAcceptedAssetsMap.get(suppliedSlot.slotId);
      if (declaredSlot === undefined)
      {
        parametersChecker.throwBadParameter(`inputSlots[${index}].slotId`, suppliedSlot.slotId, "the AI model does not declare an input slot with that identifier");
      }
      const acceptedAssets = declaredSlot.acceptedAssets ?? [ new AiModelGenerationImageInputAsset() ];
      const acceptedKinds = acceptedAssets.map(entry => entry.kind);
      for (let assetIndex = 0; assetIndex < suppliedSlot.assets.length; assetIndex++)
      {
        const asset = suppliedSlot.assets[assetIndex];
        if (acceptedKinds.includes(asset.kind) === false)
        {
          parametersChecker.throwBadParameter(`inputSlots[${index}].assets[${assetIndex}].kind`, asset.kind, `the slot '${suppliedSlot.slotId}' only accepts asset kinds ${parametersChecker.stringify(acceptedKinds)}`);
        }
      }
      suppliedSlotsById.set(suppliedSlot.slotId, suppliedSlot);
    }

    const allAssetReferences: GenerationAssetReference[] = [];
    for (const declaredSlot of declaredSlots)
    {
      const suppliedSlot = suppliedSlotsById.get(declaredSlot.id);
      const count = suppliedSlot === undefined ? 0 : suppliedSlot.assets.length;
      if (count < declaredSlot.minimumCount)
      {
        parametersChecker.throwBadParameter("inputSlots", declaredSlot.id, `slot '${declaredSlot.id}' requires at least ${declaredSlot.minimumCount} asset(s)`);
      }
      if (count > declaredSlot.maximumCount)
      {
        parametersChecker.throwBadParameter("inputSlots", declaredSlot.id, `slot '${declaredSlot.id}' accepts at most ${declaredSlot.maximumCount} asset(s)`);
      }
      if (suppliedSlot !== undefined)
      {
        allAssetReferences.push(...suppliedSlot.assets);
      }
    }

    if (allAssetReferences.length > 0)
    {
      const perIdImageFormatMap = await this.verifyAssetReferencesExist(allAssetReferences, "inputSlots");
      this.validateSuppliedImageFormats(inputSlots, perSlotIdAcceptedAssetsMap, perIdImageFormatMap);
    }
  }

  private validateSuppliedImageFormats(inputSlots: GenerationJobInputSlot[], perSlotIdAcceptedAssetsMap: Map<string, {
    readonly acceptedAssets?: AiModelGenerationImageInputAsset[]
  }>, perIdImageFormatMap: Map<string, ImageFormat>): void
  {
    for (let slotIndex = 0; slotIndex < inputSlots.length; slotIndex++)
    {
      const suppliedSlot = inputSlots[slotIndex];
      const declaredSlot = perSlotIdAcceptedAssetsMap.get(suppliedSlot.slotId);
      const imageConstraint = declaredSlot?.acceptedAssets?.find(entry => entry.kind === AssetKind.Image);
      if (imageConstraint?.formats === undefined)
      {
        continue;
      }
      for (let assetIndex = 0; assetIndex < suppliedSlot.assets.length; assetIndex++)
      {
        const asset = suppliedSlot.assets[assetIndex];
        if (asset.kind !== AssetKind.Image)
        {
          continue;
        }
        const imageFormat = perIdImageFormatMap.get(asset.id);
        if (imageFormat !== undefined && imageConstraint.formats.includes(imageFormat) === false)
        {
          parametersChecker.throwBadParameter(`inputSlots[${slotIndex}].assets[${assetIndex}].id`, asset.id, `the slot '${suppliedSlot.slotId}' only accepts image formats ${parametersChecker.stringify(imageConstraint.formats)}, got '${imageFormat}'`);
        }
      }
    }
  }

  private async verifyAssetReferencesExist(assets: GenerationAssetReference[], parameterName: string): Promise<Map<string, ImageFormat>>
  {
    const imageIds = Array.from(new Set(assets.filter(asset => asset.kind === AssetKind.Image).map(asset => asset.id)));
    if (imageIds.length === 0)
    {
      return new Map<string, ImageFormat>();
    }
    const existingImages = await this.regularDatabaseService.images.findMany({
      where: { id: { in: imageIds } },
      select: { id: true, format: true }
    });
    const formatsById = new Map<string, ImageFormat>(existingImages.map(image => [ image.id, image.format as ImageFormat ]));
    const missingIds = imageIds.filter(imageId => formatsById.has(imageId) === false);
    if (missingIds.length > 0)
    {
      parametersChecker.throwBadParameter(parameterName, missingIds, "one or more referenced images do not exist");
    }
    return formatsById;
  }

  private validateParameters(parameters: Json | undefined, specification: AiModelImageGenerationSpecification): Json | undefined
  {
    if (specification.parameters === undefined)
    {
      if (parameters !== undefined && Object.keys(parameters).length > 0)
      {
        parametersChecker.throwBadParameter("parameters", undefined, "the selected AI model does not declare a parameters schema");
      }
      return undefined;
    }

    const schemaCopy = deepCopy<Json>(specification.parameters);
    stripAndExtractParametersUiProperties(schemaCopy);
    stripAndExtractParametersSemanticsProperties(schemaCopy);
    addJsonSchemaAdditionalProperties(schemaCopy);
    const parametersCopy = parameters === undefined ? {} : deepCopy<Json>(parameters);
    try
    {
      validateSchema(computeAjv(true), schemaCopy, parametersCopy);
    }
    catch (error: unknown)
    {
      parametersChecker.throwBadParameter("parameters", undefined, error instanceof Error ? error.message : String(error));
    }
    return parametersCopy;
  }

  private checkProviderStateSize(providerState: Json | undefined): void
  {
    if (providerState === undefined)
    {
      return;
    }
    const serializedSizeInBytes = Buffer.byteLength(JSON.stringify(providerState), "utf8");
    if (serializedSizeInBytes > GenerationService.maximumProviderStateSizeInBytes)
    {
      parametersChecker.throwBadParameter("providerState", undefined, `its serialized size (${serializedSizeInBytes} bytes) exceeds the ${GenerationService.maximumProviderStateSizeInBytes}-byte limit`);
    }
  }

  private computeNextPollIntervalMilliseconds(pollAttempts: number, overrideMilliseconds?: number): number
  {
    if (overrideMilliseconds !== undefined)
    {
      return overrideMilliseconds;
    }
    return Math.min(GenerationService.maximumDefaultPollIntervalMilliseconds, GenerationService.defaultPollIntervalMilliseconds + pollAttempts * 1_000);
  }

  private async findJobOrThrow(id: string): Promise<PersistedGenerationJob>
  {
    const job = await this.regularDatabaseService.generationJob.findUnique({ where: { id } });
    if (job === null)
    {
      throw new ServiceError(`There is no generation job with id '${id}'`, NOT_FOUND, ErrorCodes.NOT_FOUND);
    }
    return job;
  }

  private checkJobOwnership(callerExtensionId: string | undefined, jobExtensionId: string): void
  {
    if (callerExtensionId !== undefined && callerExtensionId !== jobExtensionId)
    {
      throw new ForbiddenException("Mismatching API secret and generation job extension identifiers");
    }
  }

  private throwConflict(message: string): never
  {
    throw new ServiceError(message, CONFLICT, ErrorCodes.BAD_PARAMETER);
  }

  private hydrateJsonArray<T extends object>(rawValue: Prisma.JsonValue, itemClass: ClassConstructor<T>): T[]
  {
    if (Array.isArray(rawValue) === false)
    {
      return [];
    }
    return rawValue.map(item => plainToInstanceViaJSON(itemClass, item as Json));
  }

  private toDto(job: PersistedGenerationJob): GenerationJob
  {
    return new GenerationJob(
      job.id,
      job.extensionId,
      job.aiModelTechnicalId,
      job.aiModelName,
      job.modality as AiModelModality,
      job.executionMode as GenerationExecutionMode,
      job.status as GenerationJobStatus,
      job.outputCount,
      this.hydrateJsonArray(job.inputSlots, GenerationJobInputSlot),
      this.hydrateJsonArray(job.outputAssets, GenerationAssetReference),
      job.creationDate.getTime(),
      job.updateDate.getTime(),
      job.progress === null ? undefined : plainToInstanceViaJSON(GenerationJobProgress, job.progress as Json),
      job.prompt === null ? undefined : job.prompt,
      job.outputFormat === null ? undefined : job.outputFormat,
      job.targetRepositoryId === null ? undefined : job.targetRepositoryId,
      job.parameters === null ? undefined : (job.parameters as Json),
      job.providerJobId === null ? undefined : job.providerJobId,
      job.usage === null ? undefined : plainToInstanceViaJSON(GenerationJobUsage, job.usage as Json),
      job.error === null ? undefined : plainToInstanceViaJSON(GenerationJobError, job.error as Json),
      job.startDate === null ? undefined : job.startDate.getTime(),
      job.completionDate === null ? undefined : job.completionDate.getTime()
    );
  }

}
