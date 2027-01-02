# Collections

> A **collection** is a named, persistent image grouping defined by a `SearchFilter` specification. Instead of duplicating
> files or maintaining rigid folder hierarchies, a collection stores filter criteria, an optional origin scope, and
> sorting rules in the relational database and evaluates them against the indexed library whenever queried.

---

## Two types of collections: "smart" and "manual"

Picteus supports two distinct types of collections within a single model: **"smart"** collections and **"manual"**
collections.

| Aspect | "Smart" collection | "Manual" collection |
|:---|:---|:---|
| Definition | Query-driven filter over formats, keywords, [tags](tags.md), [features](features.md), and technical properties, optionally scoped to specific [repositories](repositories.md). | Explicit list of image identifiers — `origin.kind` set to `"images"`. |
| Membership | Computed dynamically whenever the collection is evaluated. | Explicitly curated by adding or removing image identifiers. |
| Evolution over time | Automatically includes newly indexed or newly enriched images that satisfy the criteria, and drops images that no longer match. | Changes only when its image list is edited or when a referenced image is deleted. |
| Sorting | Applies the configured `SearchSorting` rules. | Applies the configured `SearchSorting` rules. |

### Why both types exist

Smart and manual collections address two complementary ways of organizing an image library:

- **why "smart" collections exist**: large or fast-growing image libraries change continuously as new images are
  indexed, generated, tagged, or analyzed. Maintaining groupings by hand does not scale when membership depends on
  objective properties — such as a tag, a feature threshold, a file format, a date range, or a set of repositories.
  Smart collections express those rules once and stay up to date automatically without manual upkeep;
- **why "manual" collections exist**: not every grouping can be expressed as a query rule. Editorial selections,
  moodboards, project shortlists, delivery sets, or hand-picked favorites rely on human judgment rather than shared
  metadata or facets. Manual collections capture an explicit set of image identifiers so those selections remain stable
  regardless of future tagging or metadata changes;
- **why both share one model**: representing both smart and manual collections through the same `SearchFilter` contract
  gives every collection uniform storage, sorting, pagination, and search evaluation — without duplicating image files
  on disk or preventing an image from belonging to multiple collections at once.

---

## The role of collections

Beyond distinguishing smart and manual groupings, collections serve two structural purposes:

- **virtual organization without file duplication**: images remain in their [repositories](repositories.md), and a
  single image can belong to any number of smart or manual collections simultaneously without copying files on disk;
- **reusable query definitions**: image searches and batch capability operations can reference a saved collection by
  identifier instead of repeating the full filter payload, making collections reusable across extensions, automation
  scripts, and external consumers.

---

## Anatomy of a collection

Every collection is persisted as a `Collection` record in the relational SQLite database — see
[Databases](databases.md) — with the following properties:

| Property | Type | Constraints & description |
|:---|:---|:---|
| `id` | `integer` | Auto-incrementing unique identifier. |
| `name` | `string` | Unique display name — 1 to 128 characters. |
| `comment` | `string` | Optional description — 1 to 1,024 characters. |
| `filter` | `SearchFilter` | JSON specification defining the collection's origin scope, search criteria, and sorting rules. |
| `creationDate` | `integer` | Creation timestamp. |
| `modificationDate` | `integer` | Last modification timestamp. |

---

## Anatomy of a collection filter

The `filter` object follows the `SearchFilter` contract shared across image search operations and comprises three
optional top-level properties: `origin`, `criteria`, and `sorting`.

### 1. Origin

The `origin` property restricts the candidate set of images evaluated by the collection and is discriminated by `kind`:

| Origin kind | Schema | Behavior |
|:---|:---|:---|
| `repositories` | `SearchRepositoriesOrigin` | Restricts matches to images belonging to the listed repository `ids` — used to scope a smart collection. |
| `images` | `SearchImagesOrigin` | Restricts matches to an explicit set of unique image `ids` — defining a manual collection. |

When `origin` is omitted, a smart collection evaluates across all images in non-disabled repositories. Disabled
repositories are always excluded from evaluation.

### 2. Criteria

The `criteria` object — `SearchCriteria` — is used by smart collections to combine up to five optional filter
dimensions:

| Property | Schema | Matching behavior |
|:---|:---|:---|
| `formats` | `ImageFormat[]` | Matches images whose format is one of the listed values — `png`, `jpeg`, `webp`, `gif`, `avif`, `heif`. |
| `keyword` | `SearchKeyword` | Matches substring `text` across any enabled combination of `inName`, `inMetadata`, and `inFeatures` — at least one flag must be `true`. |
| `tags` | `SearchTags` | Matches images carrying at least one tag listed in `values`. |
| `features` | `SearchFeatures` | Evaluates a logical tree combining `operator` — `and`, `or`, or `not` —, `conditions` as `SearchFeatureCondition[]`, and optional nested `features`. Each condition targets optional `extensionId`, optional `type`, required `format`, optional `name`, a comparison `operator` — `equals`, `different`, `contains`, `greaterThan`, `greaterThanOrEqual`, `lessThan`, or `lessThanOrEqual` —, and a typed `value`. |
| `properties` | `SearchProperties` | Applies optional `minimum` / `maximum` integer `SearchPropertyRange` bounds to `width`, `height`, `weightInBytes`, `creationDate`, and `modificationDate` — dates expressed in Unix milliseconds. |

### 3. Sorting

The `sorting` object — `SearchSorting` — defines result ordering for both smart and manual collections:

- `property` — `SearchSortingProperty` —: one of `name`, `creationDate`, `modificationDate`, `importDate`,
  `updateDate`, `binarySize`, `width`, or `height` — defaults to `name` when omitted;
- `isAscending` — `boolean` —: ascending order when `true` or omitted, descending order when `false`.

---

## Evaluation, membership, and lifecycle

### Evaluating a collection

When an image search or batch capability operation references a collection via `collectionId`, Picteus loads the
collection's stored `filter` and evaluates it against the current database state, applying any requested `skip` and
`take` pagination range.

### Direct image membership

Reverse membership lookup for a single image considers **manual collections** — those whose `filter.origin.kind` is
`"images"` — and returns the identifiers of manual collections that explicitly list the image, ordered by collection
name ascending. Smart collections are excluded from this lookup because their membership is computed dynamically from
criteria on query.

### Referential integrity and deletion

Picteus keeps collection origin references consistent as library entities change:

- **when an image is deleted**: its identifier is automatically removed from any manual collection — `origin.kind` set
  to `"images"` — that references it;
- **when a repository is deleted**: its identifier is automatically removed from any smart collection — `origin.kind`
  set to `"repositories"` — scoped to that repository;
- **when a collection is deleted**: only the `Collection` record is removed — no images, enrichment facets, or
  repositories are modified or deleted.

---

## Related documentation

- [Web services API — Collections](webservicesapi/collections.md) — HTTP endpoints and permissions;
- [Web services API — Images](webservicesapi/images.md) — image search and capability endpoints supporting `collectionId`;
- [Repositories](repositories.md) — registered image storage sources scoped by collections;
- [Databases](databases.md) — SQLite storage of the `Collection` entity.
