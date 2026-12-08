export type MagnificFile =
  {
    id: number;
    name: string;
    reference: string;
    user_id: number;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
    file_type_id: number;
    origin: string;
    is_external: boolean;
    thumbnail: MagnificFileThumbnail;
    download_url: string;
    external_id: string;
    file_size: number;
    folder_id: number;
    tool_name: string;
    tool_file_type: string;
    creation: MagnificCreation;
    shared: boolean;
    folder_name: string;
    folder_reference: string;
    meta: null;
    owner: MagnificFileOwner;
    reactions: unknown[];
    comments_count: number;
    is_container: boolean;
    user_tags: string[];
  };

export type MagnificFileThumbnail =
  {
    url: string;
    width: number;
    height: number;
  };

export type MagnificCreation =
  {
    id: number;
    identifier: string;
    family: string;
    tool: string;
    metadata: MagnificCreationMetadata;
    model?: MagnificModel;
    url: string;
    raw: null;
    stored: boolean;
    folder: null;
    properties: MagnificCreationProperties;
    preview: string;
    large_preview: string;
    display: null;
    public: number;
    is_last: number;
    nsfw: boolean;
    created_at: string;
    date_for_humans: string;
    persisted: boolean;
    is_watermarked: boolean;
    status: string;
    user_id: number;
    job: null;
    conversions: MagnificCreationConversions;
    expectTime: number;
    visible: number;
    webUrl: string;
    folder_reference: string;
    user_tags: string[];
  };

export type MagnificCreationMetadata =
  {
    mode: string;
    name?: string;
    seed: string;
    slug: string;
    tags: string[];
    index: number;
    width: number;
    height: number;
    prompt: string;
    service: string;
    task_id: string;
    enhancer: MagnificCreationEnhancer;
    iqsTaskId: string;
    modelName: string;
    modifiers: unknown[];
    unlimited: boolean;
    expectTime: number;
    request_id: string;
    resolution: string;
    aspectRatio: string;
    client_type: string;
    elapsedTime: number;
    inputPrompt: string;
    outputWidth: number;
    smartPrompt: boolean;
    content_slot: null;
    outputHeight: number;
    requestedMode: string;
    thinkingLevel: string;
    transactionId: string;
    queue_priority: number;
    imageReferences: MagnificCreationImageReference[];
    source_metadata: MagnificCreationSourceMetadata;
    credits_consumed: unknown[];
    projects_folder_reference: string;
    projects_project_reference: string;
    cinematicEngine?: string;
    cinematographer?: MagnificCreationCinematographer;
  };

export type MagnificCreationCinematographer =
  {
    grain: string | null;
    camera: string | null;
    aperture: string | null;
    halation: string | null;
    lighting: string | null;
    shotType: string | null;
    filmStock: string | null;
    lensBrand: string | null;
    movieLook: string | null;
    tonalLook: string | null;
    motionBlur: string | null;
    focalLength: string | null;
  };

export type MagnificCreationEnhancer =
  {
    style: string;
    applied: boolean;
    fallback: boolean;
    request_id: string;
  };

export type MagnificCreationImageReference =
  {
    type: string;
    image: string;
    label: string;
    category: string;
  };

export type MagnificCreationSourceMetadata =
  {
    mode: string;
    seed: number;
    prompt: string;
  };

export type MagnificCreationProperties =
  {
    ratio: number;
    blurhash: string;
  };

export type MagnificCreationConversions =
  {
    svg: string | null;
    png: string | null;
  };

export type MagnificModel =
  {
    slug: string;
    name: string;
    icon: string;
  };

export type MagnificFileOwner =
  {
    user_id: number;
    avatar: string;
    display_name: string;
    email: string;
    username: string;
  };
