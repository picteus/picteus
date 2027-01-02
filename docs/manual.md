# User manual

> The user manual explains the conceptual entities that make up Picteus and how to operate and configure the application after installation. Understanding these entities is important for properly understanding the scope of Picteus, its data model, its enrichment workflows, and the services that expose them. The section also covers storage, image enrichment, web services, and the application container so that users can choose the appropriate workflow for their environment.

## Documentation in this section

- [Web services API](manual/webservicesapi/index.md) — use the shared API guidance and navigate to endpoint documentation by domain;
- [Databases](manual/databases.md) — understand the relational and vector databases used to persist Picteus data;
- [Repositories](manual/repositories.md) — register, synchronize, watch, and manage image storage locations;
- [Collections](manual/collections.md) — organize images with reusable smart and manual `SearchFilter` definitions;
- [Facets](manual/facets.md) — understand built-in metadata, application metadata, and the enrichment model;
- [Application metadata](manual/application-metadata.md) — store and extract structured, extension-owned data in image files;
- [Tags](manual/tags.md) — configure and use categorical image tags;
- [Features](manual/features.md) — work with structured image features and validation;
- [Image generation recipes](manual/recipe.md) — capture structured generation provenance for AI-generated images;
- [Embeddings](manual/embedding.md) — use vector embeddings and similarity search;
- [Image generation](manual/generation.md) — orchestrate AI image creation and transformation jobs across extensions;
- [Schemas](manual/schemas.md) — locate the OpenAPI and JSON Schema contracts used across Picteus;
- [Container](manual/container.md) — run Picteus in its containerized environment and access its exposed services.

## Guidance

Start with [Repositories](manual/repositories.md) and [Collections](manual/collections.md) to understand how Picteus indexes and groups images, then read [Facets](manual/facets.md) for the conceptual metadata and enrichment model. Use [Application metadata](manual/application-metadata.md), [Tags](manual/tags.md), [Features](manual/features.md), and [Embeddings](manual/embedding.md) for the corresponding data mechanisms, [Image generation](manual/generation.md) for AI image generation and transformation workflows, and consult [Databases](manual/databases.md) when storage or maintenance details matter.

The [Web services API](manual/webservicesapi/index.md) is the entry point for programmatic access. Its overview contains conventions shared by all services, while its domain documentation describes the available endpoint groups. Use [Container](manual/container.md) for deployment-specific instructions.
