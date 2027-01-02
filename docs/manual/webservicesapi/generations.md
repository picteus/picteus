# Generations

> Generation endpoints create, inspect, cancel, retry, delete, and report status for AI image generation jobs. All schemas
> and security requirements are defined in [`back-end/openapi.json`](https://github.com/picteus/picteus/blob/main/back-end/openapi.json).

## Endpoint summary

| Method | Endpoint | Permission | Purpose |
|:---|:---|:---|:---|
| `POST` | `/generation` | `generation:write` | Validates the request against the declared AI model specification, persists a queued job, and schedules dispatch. |
| `POST` | `/generation/search` | `generation:read` | Searches generation jobs with multi-value filters, free-text search, sorting, and range pagination. |
| `POST` | `/generation/counts` | `generation:read` | Returns disjunctive facet counts grouped by status, extension, AI model, and modality. |
| `GET` | `/generation/{id}` | `generation:read` | Gets a single generation job by identifier. |
| `PUT` | `/generation/{id}/cancel` | `generation:write` | Cancels a `queued`, `running`, or `polling` generation job. |
| `POST` | `/generation/{id}/retry` | `generation:write` | Clones a `failed` or `cancelled` generation job into a new `queued` job. |
| `DELETE` | `/generation/{id}` | `generation:write` | Deletes a terminal generation job record — `completed`, `failed`, or `cancelled` — without removing stored assets. |
| `PUT` | `/generation/{id}/submit` | `generation:report` | Hands off an asynchronous provider task identifier and optional opaque state to the back-end poller. |
| `PUT` | `/generation/{id}/report` | `generation:report` | Reports progress, completion with output assets, or failure for a generation job. |

## Searching and counting jobs

`POST /generation/search` accepts a `GenerationJobSearchParameters` JSON body containing:

- `filter` — optional multi-value `statuses`, `extensionIds`, `aiModelTechnicalIds`, and `modalities`, along with `inputAssetId`, `outputAssetId`, `outputAssetKind`, and free-text `search`;
- `sorting` — optional sort property among `creationDate`, `model`, `duration`, and `status`, plus an `isAscending` direction flag;
- `range` — optional `skip` and `take`, defaulting to 20 items with a maximum of 1,000.

`POST /generation/counts` accepts a `GenerationJobCountsParameters` JSON body containing the same optional `filter` object — without sorting or paging — and returns disjunctive counts per facet value across `statuses`, `extensions`, `aiModels`, and `modalities`, where each dimension applies all active filters except its own.

## Extension submission and status reporting

Extension API keys automatically receive `generation:read` and `generation:report` scopes. Both `PUT /generation/{id}/submit`
and `PUT /generation/{id}/report` enforce extension ownership so an extension can only update its own jobs:

- **`PUT /generation/{id}/submit`**: valid only for `asynchronous` jobs. Persists `providerJobId`, optional
  `providerState` — up to 16 KB serialized —, optional `pollIntervalMilliseconds`, and optional `progress`, transitions
  the job to `polling`, and releases the extension's execution slot. Resubmitting the same `providerJobId` while already
  `polling` is idempotent;
- **`PUT /generation/{id}/report`**: accepts a discriminated payload keyed by `kind`:
  - `progress`: updates `progress`, optional `providerState`, and optional `pollIntervalMilliseconds`, rescheduling the
    next poll when the job is `polling`;
  - `completed`: verifies that every asset referenced in `outputAssets` exists, records optional `usage` metrics, and
    transitions the job to `completed`;
  - `failed`: records a normalized `GenerationJobError` and transitions the job to `failed` — or to `cancelled` when the
    error code is `cancelled`.

Extensions using the official SDKs do not need to call `submit` or `report` directly; the SDK's generation handler wraps
those endpoints behind high-level lifecycle hooks.

For conceptual details on modalities, model specifications, and job lifecycle guarantees, see
[Image generation](../generation.md). Complete request and response schemas are available in the
[generated API reference](reference/picteus).
