# Application metadata

> Application metadata is structured data that Picteus embeds directly inside a supported image file. Unlike the
> enrichment facets stored in the relational or vector databases, application metadata travels with the file and remains
> associated with it when the file is copied or moved without transcoding or metadata stripping.

Each item is owned by an extension:

| Property | Description |
|:---|:---|
| `extensionId` | The identifier of the extension that owns the item. |
| `value` | A generation recipe or an extension-specific free-form JSON object. |
| `generation` | Optional `ApplicationMetadataGeneration` provenance recording `aiModelTechnicalId` and optional `inputSlots` used to generate the image, enabling remixing even without a local generation job record. |

An item's `value` must be a JSON object. Objects containing `modelTags` are validated as a
[generation recipe](recipe.md) — capturing provenance such as the model, prompt, software, and input assets — while
other JSON objects are stored as free-form data for an integration's own needs.

Application metadata complements built-in file metadata — EXIF, IPTC, XMP, ICC, and Photoshop TIFF — rather than
replacing it. Picteus extracts built-in metadata into `ImageMetadata` and never modifies it through the application
metadata API. See [Facets](facets.md#application-metadata) for how application metadata compares with built-in metadata
and the enrichment triplet.

## Supported image formats

Application metadata is supported for:

- PNG;
- GIF;
- JPEG;
- WEBP;
- AVIF;
- HEIF.

Write operations require the image to belong to an operable `file` repository. Requests targeting unsupported formats
or repository types are rejected.

## Reading and writing

`GET /image/{id}/getApplicationMetadata` requires `image:read` and returns an object containing an `items` array with
every application metadata item embedded in the image file across all extensions — or an empty `items` array when none
is present.

`PUT /image/{id}/setApplicationMetadata?extensionId=<extensionId>` requires `image:applicationmetadata:write` and
replaces all items owned by the supplied extension. An API key scoped to an extension can only write items for that
extension. Supply a JSON array of item values to add or replace the extension's items:

```json
[
  {
    "schemaVersion": 2,
    "modelTags": ["example/model:1"],
    "prompt": {
      "kind": "textual",
      "text": "A lighthouse on a rocky coast"
    },
    "software": "example-generator"
  }
]
```

Passing an empty array removes the extension's items. When no items remain for any extension, Picteus removes the
application metadata block from the file. If the resulting items are unchanged, the operation completes without
modifying the file. Otherwise, Picteus rewrites the image file, updates the stored image record — file size,
timestamps, and built-in metadata —, and emits an `image.updated` event.

When downloading an image through `GET /image/{id}/download` with `stripMetadata=true` — or when resizing or converting
formats, which requires stripping metadata — embedded metadata is removed from the returned binary, including
application metadata.

The complete request and response schemas are available in the [generated API reference](webservicesapi/reference/picteus).
