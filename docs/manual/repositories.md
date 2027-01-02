# Repositories

> A **repository** is a registered image storage source that Picteus indexes, monitors, and exposes for search,
> enrichment, and generation workflows. Rather than importing copies of existing image libraries into a proprietary store,
> Picteus records each repository's storage location and indexes the image files in place.

---

## The role of repositories

Repositories form the storage boundary between image files and the Picteus metadata, search, and extension subsystems:

- **local-first, non-destructive indexing**: Picteus reads and indexes files directly from their existing directories
  without moving or duplicating user-owned image files into the application folder — see
  [Files](../setup/files.md#your-images-files) for folder locations and backup separation;
- **independent lifecycle control**: each repository can be enabled, watched for file changes, synchronized on demand,
  disabled, or removed independently of other repositories;
- **extension-managed storage**: extensions can provision a dedicated repository to store generated, transformed, or
  captured images without altering user-managed directories;
- **search and discovery scoping**: repositories serve as an origin boundary for image searches and
  [collections](collections.md), and disabled repositories are automatically excluded from search, capability runs, and
  repository-wide discovery of tags, feature names, and embedding names.

---

## Anatomy of a repository

Every repository is persisted as a `Repository` record in the relational SQLite database — see
[Databases](databases.md) — with the following properties:

| Property | Type | Constraints & description |
|:---|:---|:---|
| `id` | `string` | Unique UUID identifying the repository. |
| `extensionId` | `string` | Optional identifier — 1 to 32 characters — binding the repository to one installed extension. Unique across repositories. |
| `type` | `RepositoryLocationType` | Storage location type. Currently `file`. |
| `url` | `string` | Normalized `file://` URI — up to 4,096 characters — pointing to the storage directory. Unique across repositories. |
| `name` | `string` | Human-readable display name — 1 to 128 characters. |
| `comment` | `string` | Optional free-text description — 1 to 1,024 characters. |
| `mode` | `RepositoryMode` | Configured operating mode: `disabled`, `enabled`, or `watching`. |
| `available` | `boolean` | Runtime flag indicating whether the underlying back-end storage directory is accessible. |
| `state` | `RepositoryState` | Synchronization state: `unindexed`, `indexing`, or `ready`. |
| `creationDate` | `integer` | Creation timestamp. |
| `modificationDate` | `integer` | Last modification timestamp. |

### Path validation and non-overlapping locations

When a `file` repository is created, the back-end resolves the directory path and enforces the following constraints:

- the target path must exist and resolve to a directory — symbolic links pointing to a directory are accepted, while
  broken links or non-directory targets are rejected;
- trailing slashes are normalized so duplicate `url` values are rejected;
- nested repositories are rejected: a new repository cannot point to a subdirectory inside an already registered
  repository.

---

## Operating modes, availability, and state

Picteus distinguishes a repository's configured operating mode from its runtime availability and synchronization state:

### Operating modes

| Mode | Behavior |
|:---|:---|
| `disabled` | Stops repository operations and excludes the repository's images from searches, capability processing, and repository-wide tag, feature, and embedding discovery. |
| `enabled` | Makes the repository active and synchronizes it when activated or when synchronization is explicitly requested, without continuous filesystem monitoring. |
| `watching` | Makes the repository active, synchronizes it if not yet indexed, and monitors its directory continuously for filesystem changes. Supported for `file` repositories. |

### Runtime status

| Property | Values | Meaning |
|:---|:---|:---|
| `available` | `true`, `false` | Whether the underlying storage directory is currently accessible on disk. |
| `state` | `unindexed`, `indexing`, `ready` | Synchronization progress: `unindexed` when never indexed yet, `indexing` while scanning, or `ready` once synchronized. |
| activity kind | `none`, `synchronizing`, `watching` | Live runtime activity of the repository. |

A repository created in `disabled` mode starts in state `unindexed`; a repository created in `enabled` or `watching`
mode starts in state `indexing` and immediately launches synchronization.

Write and mutation operations on a repository's images — storing an image, renaming an image, or writing
[application metadata](application-metadata.md) — require the repository to be **operable**: its mode must not be
`disabled`, `available` must be `true`, and it must not currently be `indexing`.

---

## Synchronization and file watching

### Synchronization

Synchronizing a repository scans its directory recursively for supported image formats and reconciles the database with
the files on disk:

- newly discovered image files are indexed with their technical properties, built-in metadata, and any embedded
  [application metadata](application-metadata.md);
- modified image files are re-indexed;
- database records whose physical files are no longer present on disk are deleted together with their Chroma DB vector
  embeddings.

If a repository is being watched when manual synchronization starts, its watcher is paused for the duration of the scan
and restarted once synchronization completes.

### File watching

In `watching` mode, the back-end attaches a filesystem watcher to the repository directory for supported image file
extensions. File changes are debounced so partially written files settle before indexing. When Picteus itself writes or
renames a file inside a repository, the watcher temporarily ignores those paths to prevent redundant re-indexing.

### Startup and shutdown lifecycle

On back-end startup, Picteus checks disk availability for every registered `file` repository. Active repositories whose
`state` is not `ready` automatically resume synchronization; `watching` repositories start their filesystem watchers
once `ready`. On shutdown, all active watchers are stopped cleanly.

---

## Extension-attached repositories

An installed extension can own at most one dedicated repository, identified by its unique `extensionId`:

- extensions ensure their dedicated repository exists before storing assets;
- when created, the back-end provisions a directory under the application's internal `repositories/<extensionId>` folder
  with `type: "file"` and initial `mode: "watching"`;
- the initial `name` and optional `comment` are applied only on creation and do not overwrite an existing repository's
  name or comment;
- the operating mode can be changed afterward independently of creation.

---

## Image storage, renaming, and repository deletion

### Storing images

Storing an image writes a binary file into an operable repository and indexes it immediately:

- validates that the payload is a supported image format within the maximum allowed binary size;
- accepts an optional relative subdirectory path via `relativeDirectoryPath` and base file name via
  `nameWithoutExtension` — defaulting to `image-<uuid>` —, with file name collisions controlled by `collisionStrategy`
  — `rename` by default to append a unique suffix, or `fail` to reject collisions with an existing file;
- supports optional provenance attributes: `parentId` — referencing an existing image in a non-disabled repository —,
  `sourceUrl`, `inceptionDate`, and `applicationMetadata` — validated against installed extensions and merged with any
  application metadata already embedded in the binary.

### Renaming and moving images

Renaming or moving an image within the same operable repository preserves its file extension and updates the persisted
image record without triggering redundant watcher churn. File name collisions in the target directory are controlled by
`collisionStrategy` — `fail` by default to reject collisions, or `rename` to append a unique suffix automatically.

### Deleting a repository

Deleting a repository unregisters it from Picteus without deleting any physical image files on disk:

- rejected if the repository is currently synchronizing;
- stops any active filesystem watcher;
- removes the repository identifier from any [collections](collections.md) referencing it in a `repositories` origin;
- deletes all Chroma DB vector embeddings for images in the repository and deletes the `Repository` record — cascading
  to its `Image`, `ImageMetadata`, `ImageTag`, `ImageFeature`, and `ImageAttachment` records in SQLite.

---

## Related documentation

- [Web services API — Repositories](webservicesapi/repositories.md) — HTTP endpoints, query parameters, and permissions;
- [Collections](collections.md) — virtual image groupings scoped across repositories;
- [Databases](databases.md) — SQLite schema and backup procedures;
- [Files](../setup/files.md) — application folder layout and separation from user image directories.
