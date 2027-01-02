# Repositories

> Repository endpoints manage image storage locations, synchronization, monitoring, and repository-wide facet discovery. The complete schemas and security requirements are defined in [`back-end/openapi.json`](https://github.com/picteus/picteus/blob/main/back-end/openapi.json).

| Method | Endpoint | Purpose |
|:---|:---|:---|
| `GET` | `/repository/list` | Lists repositories. |
| `POST` | `/repository/create` | Creates a repository. |
| `PUT` | `/repository/ensure` | Creates an extension-attached repository if it does not exist. |
| `GET` | `/repository/{id}/get` | Gets a repository. |
| `PUT` | `/repository/{id}/update` | Updates repository configuration. |
| `PUT` | `/repository/{id}/renameImage` | Renames an image file. |
| `POST` | `/repository/{id}/storeImage` | Stores an image in a repository. |
| `PUT` | `/repository/{id}/synchronize` | Synchronizes a repository. |
| `PUT` | `/repository/{id}/setMode` | Changes a repository's operating mode. |
| `PUT` | `/repository/startOrStop` | Starts or stops repositories. |
| `GET` | `/repository/activities` | Reports repository activities. |
| `DELETE` | `/repository/{id}/delete` | Deletes a repository. |
| `GET` | `/repository/getImageByUrl` | Resolves an image from its URL. |
| `GET` | `/repository/tags` | Lists repository tags. |
| `GET` | `/repository/featureNames` | Lists repository feature names. |
| `GET` | `/repository/embeddingsNames` | Lists repository embedding names. |

## Managing modes and synchronization

Use `PUT /repository/{id}/setMode` to switch between `disabled`, `enabled`, and `watching`, `PUT /repository/{id}/synchronize`
to trigger an on-demand scan, and `PUT /repository/startOrStop` to start or stop repository operations. See
[Operating modes, availability, and state](../repositories.md#operating-modes-availability-and-state) and
[Synchronization and file watching](../repositories.md#synchronization-and-file-watching) for mode semantics, runtime
states, and operability rules.

## Extension-attached repositories

Extensions create or retrieve their dedicated repository idempotently with `PUT /repository/ensure` using `extensionId`,
`name`, and optional `comment` — the `name` and `comment` parameters apply only when the repository is created. See
[Extension-attached repositories](../repositories.md#extension-attached-repositories) for directory provisioning and
ownership rules.

The OpenAPI specification is authoritative for parameters, payloads, permissions, and response schemas — see the
[generated API reference](reference/picteus). For conceptual behavior, storage rules, and lifecycle details, see
[Repositories](../repositories.md); see [Images](images.md) for image-level enrichment endpoints.
