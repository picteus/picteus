const repositories = "repositories";
const collections = "collections";
const extensions = "extensions";
const marketplace = "marketplace";
const images = "images";
const generations = "generations";

const detail = "detail";
const summaries = "summaries";
const pickerSummaries = "pickerSummaries";
const commandSummaries = "commandSummaries";

export const queryKeys =
  {
    repositories: {
      list: [ repositories, "list" ] as const,
      detail: (repositoryId: string) => [ repositories, detail, repositoryId ] as const,
      allSummaries: [ repositories, summaries ] as const,
      repositorySummaries: (repositoryId: string) => [ repositories, summaries, repositoryId ] as const,
      summaries: (repositoryId: string, count: number) => [ repositories, summaries, repositoryId, count ] as const,
      tags: [ repositories, "tags" ] as const,
      features: [ repositories, "features" ] as const,
      embeddings: [ repositories, "embeddings" ] as const,
      activities: [ repositories, "activities" ] as const
    },
    collections: {
      list: [ collections, "list" ] as const,
      detail: (collectionId: number) => [ collections, detail, collectionId ] as const,
      allSummaries: [ collections, summaries ] as const,
      collectionSummaries: (collectionId: number) => [ collections, summaries, collectionId ] as const,
      summaries: (collectionId: number, count: number) => [ collections, summaries, collectionId, count ] as const
    },
    extensions: {
      list: [ extensions, "list" ] as const,
      detail: (extensionId: string) => [ extensions, detail, extensionId ] as const,
      activities: [ extensions, "activities" ] as const,
      reports: [ extensions, "reports" ] as const,
      aiModels: [ extensions, "aiModels" ] as const,
      settings: (extensionId: string) => [ extensions, "settings", extensionId ] as const,
      instructions: (extensionId: string) => [ extensions, "instructions", extensionId ] as const
    },
    marketplace: {
      list: [ marketplace, "list" ] as const,
      detail: (extensionId: string) => [ marketplace, detail, extensionId ] as const
    },
    images: {
      all: [ images ] as const,
      hasAny: [ images, "hasAny" ] as const,
      detail: (imageId: string) => [ images, detail, imageId ] as const,
      applicationMetadata: (imageId: string) => [ images, "applicationMetadata", imageId ] as const,
      references: (imageId: string) => [ images, "references", imageId ] as const,
      allEmbeddings: (imageId: string) => [ images, "allEmbeddings", imageId ] as const,
      closestImages: (imageId: string, extensionId: string, aiModelTechnicalId: string, count: number) =>
        [ images, "closestImages", imageId, extensionId, aiModelTechnicalId, count ] as const,
      allPickerSummaries: [ images, pickerSummaries ] as const,
      pickerSummaries: (scope: string, key: string) => [ images, pickerSummaries, scope, key ] as const,
      allCommandSummaries: [ images, commandSummaries ] as const,
      commandSummaries: (filterKey: string) => [ images, commandSummaries, filterKey ] as const
    },
    generations: {
      all: [ generations ] as const,
      searches: [ generations, "search" ] as const,
      search: (filterKey: string) => [ generations, "search", filterKey ] as const,
      counts: [ generations, "counts" ] as const,
      count: (filterKey: string) => [ generations, "counts", filterKey ] as const,
      detail: (jobId: string) => [ generations, detail, jobId ] as const
    }
  } as const;
