# Facets

> In Picteus, **facets** represent distinct dimensions of data that qualify an image beyond its binary pixels. Image
> information is organized into **built-in metadata**, **application metadata**, and the **image enrichment facets
> triplet**:

- **built-in metadata**: immutable file-level information extracted by Picteus — such as EXIF, IPTC, XMP, and ICC data;
- **application metadata**: structured, extension-owned data embedded directly in the image file by Picteus;
- **the enrichment triplet**: tags, features, and vector embeddings, which extensions compute and store for search,
  classification, presentation, and workflow automation.

Together, these data sources support multi-layered search, provenance, automated classification, dynamic UI
presentations, and targeted extension workflows.

---

## The image enrichment facets triplet

The enrichment triplet groups the three extension-driven facets that Picteus uses to dynamically augment an image's knowledge corpus. Unlike built-in metadata — which is extracted automatically from the image file upon ingestion and cannot be modified — and unlike application metadata — which is embedded directly in the image file —, these three facets are computed and persisted in Picteus databases by extensions or automated pipelines. Each operates at a different level of abstraction, fulfills a distinct query need, and is stored in the database engine best suited to its access patterns:

```
+------------------------------------------------------------------------------------------------------+
|                                            Picteus image                                             |
+------------------------------------------------------------------------------------------------------+
        |                     |                          |                        |               |
        | (extracted,         | (embedded,               |                        |               |
        |  read-only)         |  extension-owned)        +---[ Enrichment triplet ]---------------+
        v                     v                          v                        v               v
+------------------+  +------------------+     +------------------+     +------------------+  +-----------+
| Built-in         |  | Application      |     | Categorical      |     | Structured       |  | Vector    |
| metadata         |  | metadata         |     | tags             |     | features         |  | embeddings|
| (ImageMetadata)  |  | (file block)     |     | (ImageTag)       |     | (ImageFeature)   |  | (ChromaDB)|
+------------------+  +------------------+     +------------------+     +------------------+  +-----------+
| - EXIF           |  | - Extension ID   |     | - Flat keywords  |     | - Typed & named  |  | - CLIP    |
| - IPTC           |  | - JSON recipes   |     | - Extension-bound|     | - Numbers & text |  | - SigLIP  |
| - XMP            |  | - Free-form JSON |     | - Fast taxonomy  |     | - JSON recipes   |  | - FaceNet |
| - ICC profiles   |  | - Portable with  |     | - Multi-select   |     | - Dynamic UIs    |  | - Cosine  |
| - Photoshop TIFF |  |   the image file |     |   pill filters   |     | - Binary links   |  |   distance|
+------------------+  +------------------+     +------------------+     +------------------+  +-----------+
        |                     |                          |                        |               |
        |                     v                          |                        |               |
        |             +------------------+               |                        |               |
        |             | Supported image  |               |                        |               |
        |             | file on disk     |               |                        |               |
        |             +------------------+               |                        |               |
        |                                                |                        |               |
        +------------------------------------------------+------------------------+               |
                                                         |                                        |
                                                         v                                        v
                                          +------------------------------+         +----------------------+
                                          | Relational SQL database      |         | Vector database      |
                                          | (SQLite via Prisma ORM)      |         | (Chroma DB)          |
                                          +------------------------------+         +----------------------+
```

---

## Built-in image metadata

Built-in metadata represents the intrinsic properties extracted directly from the image file streams and header blocks upon ingestion or repository synchronization:

- **Origin and extraction**: read automatically during file scanning by back-end metadata extractors;
- **Storage**: persisted in the `ImageMetadata` table within the relational SQL database;
- **Content**:
    - **EXIF (Exchangeable Image File Format)**: camera exposure settings, shutter speed, aperture, ISO, focal length,
      lens model, orientation, and capture timestamp;
    - **IPTC (International Press Telecommunications Council)**: editorial attributes, copyright notices, author
      credits, creation city, and captions;
    - **XMP (Extensible Metadata Platform)**: XML-based extensible metadata packets, rating values, editing software
      history, and camera raw processing profiles;
    - **ICC color profiles**: color space specifications — such as sRGB, Adobe RGB, or Display P3 — and color profile
      calibration records;
    - **Photoshop TIFF tags**: image resource blocks, print management tags, and layer metadata embedded by authoring
      software;
- **Nature and immutability**: unlike other facets that extensions can dynamically compute, replace, or overwrite,
  built-in metadata is **immutable**. It reflects the capture conditions and embedded attributes recorded by the camera,
  scanner, or authoring software.

---

## Application metadata

Application metadata is structured, mutable, extension-owned data embedded directly within the image file itself rather
than stored in a database. Because this metadata lives inside the image file, it travels with the asset whenever the
file is copied, moved, archived, or shared — without requiring any database export, synchronization, or central catalog.
This favors a decentralized mechanism: any Picteus instance knows how to read embedded application metadata directly
from the image file, recovering generation provenance, workflow parameters, external resource identifiers, or any
extension-specific JSON object independently of the database that originally indexed it.

Application metadata differs from built-in metadata:

| Aspect | Built-in metadata | Application metadata |
|:---|:---|:---|
| Origin | Extracted from the file's native metadata blocks | Written by a Picteus extension through the application API |
| Ownership | Belongs to the source file or its authoring software | Owned by an extension identifier |
| Mutability | Read-only in Picteus | Replaceable or removable by the owning extension |
| Storage | Parsed and persisted in the SQL `ImageMetadata` record | Embedded directly in the image file — no database required |
| Portability | May remain when the file is copied, depending on metadata preservation | Travels with the file independently of any database and is readable by any Picteus instance |

Application metadata uses items with an `extensionId` and a `value` — either a generation recipe or a free-form JSON
object. Picteus can read all items embedded in the file and can replace or remove the items owned by one extension.
For supported formats, ownership rules, and API usage, see [Application metadata](application-metadata.md).

---

## Categorical tags

Categorical tags are flat, lightweight textual keywords attached to an image and attributed to a specific extension namespace:

- **Origin**: computed programmatically by classification extensions — such as automated vision taggers, subject
  classifiers, or provenance detectors — or assigned through the API;
- **Storage**: persisted in the dedicated `ImageTag` table within the relational SQL database;
- **Content**: discrete alphanumeric identifiers — such as `"portrait"`, `"cyberpunk"`, `"landscape"`, `"comfyui"`, or
  `"automatic1111"`;
- **Role and capabilities**:
    - **Fast taxonomic filtering**: tag pills in the front-end allow rapid multi-select inclusion and exclusion queries
      across repositories;
    - **Smart collections**: user-defined smart collections can incorporate tag filters, automatically collecting newly
      indexed images that receive matching tags;
    - **Extension command gating**: extension manifests can declare `withTags` constraints on commands, ensuring that
      specialized actions — such as loading a generation workflow in ComfyUI — are only presented on images with the
      corresponding tag.

For in-depth details on tag storage mechanics, extension calculation hooks, and web service parameters, refer to the [Tags](tags.md) documentation.

---

## Structured features

Structured features are strongly typed, attributed metadata entities designed to capture deep analytical findings, narrative evaluations, and complex computational provenance:

The `recipe` feature is a specialized feature type for recording the prompt or structured instructions used to generate
an image, together with generation context. See [Generation recipes](recipe.md) for its forms and how it helps trace
image origins.

- **Origin**: inferred and stored by specialized Picteus extensions — including vision-language models (VLMs), OCR
  pipelines, facial landmark detectors, or generative AI workflow analyzers;
- **Storage**: persisted in the dedicated `ImageFeature` table within the relational SQL database;
- **Content**: typed, formatted, and optionally named records spanning eleven distinct formats:
    - numeric values (`integer`, `float`) for guidance scales, aesthetic ratings, face counts, or step counts;
    - booleans for categorical flags;
    - strings, rich Markdown narratives, or safe HTML for scene descriptions and critiques;
    - validated JSON schemas — such as machine-executable `recipe` workflows;
    - XML documents and YAML configurations;
    - binary attachment references (`ImageAttachment`) for segmentation masks, depth maps, or pose skeletons;
    - declarative dynamic UI containers (`ui`) rendering custom interactive widgets in the image view;
- **Role and capabilities**: features bridge the gap between simple flat keywords and full generative or analytical
  provenance, enabling arithmetic range comparisons (`cfg_scale >= 7.5`), substring queries, and rich visual
  presentation in the Picteus interface.

For full technical specifications on feature types, format validation matrices, and dynamic UI rendering, refer to the [Features](features.md) documentation.

---

## Vector embeddings

Vector embeddings represent high-dimensional numerical vectors generated by deep neural network models:

- **Origin**: computed by machine learning extensions executing vision or multimodal encoders — such as CLIP, SigLIP, or
  FaceNet;
- **Storage**: persisted in dedicated collections within the embedded Chroma DB vector database, indexed via
  hierarchical navigable small world (HNSW) graphs;
- **Content**: dense mathematical floating-point vectors — typically 512, 768, or 1024 dimensions — capturing semantic,
  aesthetic, or identity concepts in latent vector space;
- **Role and capabilities**: embeddings support cross-modal natural language search — querying images using arbitrary
  textual prompts such as "a quiet bookstore on a rainy afternoon" — and reverse image nearest-neighbor similarity
  searches using cosine distance metrics.

For details on embedding computation, Chroma DB collections, and similarity search, see [Embeddings](embedding.md).

---

## How facets work together

Built-in metadata, application metadata, and the enrichment triplet are designed to complement rather than duplicate each other. They operate together during search, exploration, and workflow execution:

1. **Latent semantic discovery via embeddings**: the user searches with natural language text or an image reference,
   querying Chroma DB to locate conceptually similar items across millions of candidates;
2. **Taxonomic restriction via tags**: the user applies tag filters to restrict the selection to specific categories —
   for instance, keeping only images tagged with `"cyberpunk"` and `"night"`;
3. **Parametric refinement via features**: the query builder applies relational and quantitative constraints to
   structured features — such as filtering for `steps >= 30`, `sampler = "DPM++ 2M Karras"`, or ensuring a caption
   contains `"rain"`;
4. **Validation via built-in and application metadata**: the user or an extension inspects the immutable capture
   metadata — camera model, lens parameters, capture date, or color profile — alongside portable extension-owned
   application metadata embedded in the file;
5. **Action execution via gated commands**: with the image selected, extension commands gated on assigned tags — such as
   sending the generation recipe to an external editing application — become available.

## Computing and updating enrichment facets

Extensions compute tags, features, and embeddings when Picteus asks them to process images for the capabilities declared
in their manifests. For each image, the back-end sends the corresponding capability event — `image.computeTags`,
`image.computeFeatures`, or `image.computeEmbeddings` — to the responsible extension. The extension performs the
computation and writes its results through the image web services.

The UI can trigger this work by requesting extension synchronization, synchronization for images matching filters, or
synchronization for a single image. These requests use the extension synchronization endpoint or the image capability
endpoints. Extension synchronization checks the library for images that do not yet have results from that extension;
image and filtered-image synchronization targets the requested image or matching set.

Extensions persist their results through the [tag write endpoints](webservicesapi/images.md#tags)
(`setTags` or `ensureTags`), [feature write endpoints](webservicesapi/images.md#features)
(`setFeatures` or `ensureFeatures`), and [embedding write endpoints](webservicesapi/images.md#embeddings)
(`setEmbeddings` or `ensureEmbeddings`). See [extension synchronization](webservicesapi/extensions.md#extension-synchronization) and
[single-image and filtered-image capability requests](webservicesapi/images.md#running-image-capabilities) for the
services that initiate computation.

---

## Storage architecture

Picteus separates its persistence layers according to data characteristics, portability, and querying requirements —
see [Databases](databases.md) for details:

| Facet | Storage engine | Storage table / collection | Primary index / query mechanism |
|:---|:---|:---|:---|
| **Built-in metadata** | Relational SQL — SQLite via Prisma | `ImageMetadata` | Foreign key index on `imageId` |
| **Application metadata** | Supported image file | Extension-owned metadata item | `extensionId` groups items within the file |
| **Categorical tags** | Relational SQL — SQLite via Prisma | `ImageTag` | B-tree indexes on `value`, `extensionId`, `imageId` |
| **Structured features** | Relational SQL — SQLite via Prisma | `ImageFeature` | B-tree indexes on `type`, `format`, `name`, `extensionId`, `imageId` |
| **Vector embeddings** | Vector database — Chroma DB | Extension-scoped collections | HNSW graphs using cosine distance metrics |

Relational SQL entities maintain referential integrity through foreign key cascades: deleting an image record
immediately removes its built-in metadata, tags, features, and auxiliary attachments — while embedded application
metadata remains in the image file unless the physical file is also deleted.

See [Databases](databases.md) for SQLite configuration, database migrations, and Chroma DB management.

---

## Web services API access

Built-in metadata, application metadata, and image enrichment facets are exposed through the Picteus REST web services API. See
the [Web services API](webservicesapi/index.md) overview for shared conventions and
the [image endpoint reference](webservicesapi/images.md#endpoint-summary) for image metadata, enrichment, and
multi-criteria search endpoints. The [Application metadata](application-metadata.md), [Tags](tags.md),
[Features](features.md), and [Embeddings](embedding.md) pages explain the domain concepts and behavior.
