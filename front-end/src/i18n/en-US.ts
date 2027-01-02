export default {
  errorBoundary: {
    message: "Something went wrong!!!",
    button: "Try again"
  },
  splashscreen: {
    applicationName: "Picteus",
    tagline: "Local-First Image Intelligence",
    loading: "Loading application…",
    statusInitializing: "Initializing local runtime",
    stepsCompleted_one: "{{count}} step completed",
    stepsCompleted_other: "{{count}} steps completed",
    firstStartNotice: "The first time the application starts, it may take between 2 and 5 minutes to initialize.",
    features: {
      spotlight: {
        badge: "Quick Actions",
        title: "Jump anywhere with the Universal Action Center",
        description: "Once loaded, press ⌘K (or Ctrl+K) to navigate screens, search recent assets, toggle themes, or trigger commands."
      },
      localFirst: {
        badge: "Local-First",
        title: "Structured metadata & vector similarity search",
        description: "The application combines local SQLite persistence with ChromaDB embeddings for instant faceted filtering and visual discovery."
      },
      integrations: {
        badge: "AI Ecosystem",
        title: "Orchestrate local & cloud creative runtimes",
        description: "Connect ComfyUI, Automatic1111, Ollama, Claude, Gemini, Replicate, and C2PA content credentials through isolated extensions."
      },
      extensions: {
        badge: "Extensible & MCP",
        title: "Build custom plugins & connect AI agents",
        description: "Author Python or TypeScript extensions with the SDK and expose your image catalog to AI agents via MCP."
      }
    },
    links: {
      documentation: {
        title: "Documentation",
        description: "Guides, manuals & extension SDK"
      },
      github: {
        title: "GitHub",
        description: "Source code, releases & issues"
      },
      discord: {
        title: "Discord",
        description: "Join the community & get support",
        onlineCount: "{{count}} online"
      }
    }
  },
  menu: {
    explorer: "Explorer",
    desk: "Desk",
    imageCommands: "Image commands",
    repositories: "Repositories",
    generation: "Generation",
    collections: "Collections",
    extensions: "Extensions",
    activity: "Activity",
    test: "Test",
    settings: "Settings"
  },
  actionsCenter: {
    searchOrJump: "Jump to or run an action…",
    placeholder: "Jump to, search images, run a command…",
    sections: {
      frequent: "Frequent",
      jumpTo: "Jump to",
      create: "Create",
      quickToggles: "Quick toggles",
      recentImages: "Recent images"
    },
    scopes: {
      quickToggles: "Toggles"
    },
    generateImage: "Generate image",
    uploadImages: "Upload images",
    switchToLight: "Switch to light mode",
    switchToDark: "Switch to dark mode",
    noResults: "No results found",
    navigate: "navigate",
    select: "select",
    section: "section",
    showAllInSection: "Show all {{count}} in {{section}}…",
    resetRanking: "Reset usage ranking",
    resultsCount_zero: "0 results",
    resultsCount_one: "1 result",
    resultsCount_other: "{{count}} results"
  },
  titles: {
    warning: "Warning",
    error: "Error"
  },
  message: {
    idCopied: "The image ID has been successfully copied to your clipboard.",
    fileProcessing:
      "File processing is in progress and may take some time. Please do not close the window.",
    toastSuccessTitle: "Operation successful",
    toastProgressTitle: "Operation ongoing",
    toastCancelTitle: "Operation cancelled",
    toastWarningTitle: "Warning",
    toastFailureTitle: "Operation failed",
    notFoundImage: "The image no longer exists"
  },
  errors: {
    imageTitle: "Loading error",
    imageDetail: "An error occurred: could not load the image visual.",
    imageCondensed: "Could not load the visual",
    imageNotAvailable: "Image not available anymore"
  },
  keyShortcuts: {
    escape: "ESC"
  },
  field: {
    noValue: "—",
    value: "Value",
    id: "ID",
    parent: "Parent",
    url: "URL",
    link: "Link",
    search: "Search",
    file: "File",
    folder: "Folder",
    comment: "Comment",
    name: "Name",
    sourceUrl: "Source",
    state: "State",
    date: "Date",
    created: "Created",
    createdOn: "Created on",
    modifiedOn: "Modified on",
    importedOn: "Imported on",
    updatedOn: "Updated on",
    inceptionDate: "Inception date",
    dimensions: "Dimensions",
    repository: "Repository",
    repositories: "Repositories",
    properties: "Properties",
    essentials: "Essentials",
    icon: "Icon",
    size: "Size",
    maximum: "Maximum",
    minimum: "Minimum",
    from: "From",
    to: "To",
    all: "All",
    any: "Any",
    format: "Format",
    formats: "Formats",
    features: "Features",
    tags: "Tags",
    location: "Location",
    entity: "Entity",
    action: "Action",
    payload: "Payload",
    contextId: "Context",
    description: "Description",
    message: "Message",
    version: "Version",
    extension: "Extension",
    extensions: "Extensions",
    collections: "Collections",
    categories: "Categories",
    imageCount: "Image count",
    source: "Source",
    logLevel: "Level",
    binarySize: "Binary size",
    width: "Width",
    height: "Height",
    generatorPlaceholder: "Choose a generator",
    distance: "Distance",
    runtimes: "Runtimes",
    runtime: "Runtime",
    events: "Events",
    capabilities: "Capabilities",
    commands: "Commands",
    schemaVersion: "Schema",
    software: "Software",
    aspectRatio: "Aspect ratio",
    model: "Model",
    modelTags: "Models",
    assetIds: "Assets",
    prompt: "Prompt",
    instructions: "Instructions",
    manual: "Manual",
    prerequisites: "Prerequisites",
    settings: "Settings",
    author: "Author",
    image: "Image",
    images: "Images",
    process: "Server",
    details: "Details",
    status: "Status",
    enabled: "Enabled"
  },
  filters: {
    title: "Filters",
    search: "Search",
    searchTextIn: "Search text in",
    inName: "Image name",
    inMetadata: "Image metadata",
    inFeatures: "Image features",
    allValues: "All values",
    pickAnOption: "Pick an option",
    collection: "Collection",
    selectAll: "Select all",
    clearAll: "Clear all",
    clearSearch: "Clear",
    noMatching: "No matching",
    noConditions: "No conditions. Click to add.",
    addCondition: "Add condition"
  },
  sort: {
    ascending: "Ascending",
    descending: "Descending",
    sortBy: "Sort by",
    sortedBy: "Sorted by",
    sortOrder: "Sort order",
    sortByPlaceholder: "Choose sorting criteria",
    sortOrderPlaceholder: "Choose sorting order",
    descriptions: {
      alphabetical: "A to Z. Reverse: Z to A.",
      newestFirst: "Newest first. Reverse: oldest first.",
      mostImagesFirst: "Most images first. Reverse: fewest first.",
      largestFirst: "Largest first. Reverse: smallest first.",
      widestFirst: "Widest first. Reverse: narrowest first.",
      tallestFirst: "Tallest first. Reverse: shortest first."
    }
  },
  viewMode: {
    cards: "Cards",
    list: "List"
  },
  button: {
    add: "Add",
    remove: "Remove",
    edit: "Edit",
    find: "Find",
    open: "Open",
    copy: "Copy",
    copied: "Copied",
    externalLinkOpen: "Show on filesystem",
    clearAll: "Clear all",
    clearSearch: "Clear search",
    assess: "Assess",
    synchronize: "Synchronize",
    delete: "Delete",
    apply: "Apply",
    update: "Update",
    save: "Save",
    send: "Send",
    run: "Run",
    view: "View",
    install: "Install",
    create: "Create",
    uninstall: "Uninstall",
    confirm: "Confirm",
    pause: "Pause",
    start: "Start",
    resume: "Resume",
    settings: "Settings",
    cancel: "Cancel",
    back: "Back",
    next: "Next",
    close: "Close",
    refresh: "Refresh",
    retry: "Retry",
    show: "Show",
    hide: "Hide",
    showMore: "Show more",
    showLess: "Show less",
    addToSelection: "Add to selection",
    removeFromSelection: "Remove from selection"
  },
  rjsfForm: {
    internalError: "Internal error: {{message}}"
  },
  widgets: {
    collectionPlaceHolder: "Select a collection",
    repositoryPlaceHolder: "Select a repository",
    tagsPlaceHolder: "Select tags",
    filePlaceHolder: "Select a file",
    directoryPlaceHolder: "Select a directory",
    prompt: {
      characterCount_one: "{{formattedCount}} character",
      characterCount_other: "{{formattedCount}} characters",
      charactersLeft: "{{formattedCount}} left",
      charactersOverLimit: "{{formattedCount}} over limit",
      minimumLength: "Min {{formattedMinimum}}",
      minimumLengthNeeded: "Min {{formattedMinimum}} ({{formattedRemaining}} more needed)",
      typedOfMaximum: "{{formattedCount}} / {{formattedMaximum}}"
    }
  },
  imagePicker: {
    defaultTitleSingle: "Pick an image",
    defaultTitleMultiple: "Pick images",
    pickTitleSingle: "Pick the image for {{command}}",
    pickTitleMultiple: "Pick the images for {{command}}",
    tabRecent: "Recent images",
    tabUpload: "Upload",
    recentCaptionSingle: "Images you opened recently, newest first. Pick one.",
    recentCaptionMultiple: "Images you opened recently, newest first. Pick one or more.",
    recentFallbackCaption: "Nothing opened yet, so here is your whole library, newest first.",
    emptyLibraryTitle: "No images yet",
    emptyLibraryDescription: "Add images to a repository and they will show up here.",
    emptyMatchingConstraintsTitle: "No matching images",
    emptyMatchingTagsDescription: "No images match the required tag(s): {{tags}}.",
    emptyMatchingFormatsDescription: "No images match the accepted format(s): {{formats}}.",
    emptyMatchingTagsAndFormatsDescription: "No images match the required tag(s) ({{tags}}) and accepted format(s) ({{formats}}).",
    noCollectionsTitle: "No collections yet",
    noCollectionsDescription: "Make one in Explore and it shows up here.",
    emptyCollectionTitle: "No images in this collection",
    emptyCollectionDescription: "Add images to this collection in Explore and they will show up here.",
    emptyCollectionMatchingTagsDescription: "No images in this collection match the required tag(s): {{tags}}.",
    emptyCollectionMatchingFormatsDescription: "No images in this collection match the accepted format(s): {{formats}}.",
    emptyCollectionMatchingTagsAndFormatsDescription: "No images in this collection match the required tag(s) ({{tags}}) and accepted format(s) ({{formats}}).",
    noRepositoriesTitle: "No repositories yet",
    noRepositoriesDescription: "Add a repository in Repositories and its images will show up here.",
    emptyRepositoryTitle: "No images in this repository",
    emptyRepositoryDescription: "Index images in this repository and they will show up here.",
    emptyRepositoryMatchingTagsDescription: "No images in this repository match the required tag(s): {{tags}}.",
    emptyRepositoryMatchingFormatsDescription: "No images in this repository match the accepted format(s): {{formats}}.",
    emptyRepositoryMatchingTagsAndFormatsDescription: "No images in this repository match the required tag(s) ({{tags}}) and accepted format(s) ({{formats}}).",
    selectedCount: "{{count}} selected",
    selectedCountWithMax: "{{count}} / {{max}} selected",
    constraintExactCount_one: "1 image",
    constraintExactCount_other: "{{count}} images",
    constraintRangeCount: "{{min}}–{{max}} images",
    constraintMinimumCount: "At least {{min}}",
    constraintMaximumCount: "Up to {{max}}",
    constraintFormats: "Formats: {{formats}}",
    clear: "Clear",
    emptyFieldSingle: "No image selected",
    emptyFieldMultiple: "No images selected",
    pickSingle: "Pick image…",
    pickMultiple: "Pick images…",
    change: "Change…",
    overflowCount: "+{{count}}"
  },
  imageUpload: {
    modalTitle: "Upload images",
    repositoryLabel: "Destination repository",
    repositoryPlaceholder: "Select a repository",
    savedImmediatelyHint: "Uploaded files are saved immediately to the selected repository.",
    dragAndDropSingle: "Drop an image here, or choose a file",
    dragAndDropMultiple: "Drop images here, or choose files",
    selectFile: "Choose image",
    selectFiles: "Choose images",
    maximumReachedTitle: "Maximum number of selected images reached",
    acceptedFormatsHint: "Accepted formats: {{formats}} (up to {{maximumSize}} each)",
    uploadingProgress: "Uploading image {{completed}} of {{total}}…",
    uploadedSectionTitle_one: "Uploaded in this session (1)",
    uploadedSectionTitle_other: "Uploaded in this session ({{count}})",
    noRepositoriesTitle: "No available repository",
    noRepositoriesDescription: "Add or enable a user repository in Repositories before uploading images.",
    uploadFailedTitle_one: "Failed to upload 1 image",
    uploadFailedTitle_other: "Failed to upload {{count}} images",
    errorTooLarge: "File is too large. Maximum size is {{maximumSize}}.",
    errorInvalidType: "Unsupported file format. Accepted formats: {{formats}}.",
    errorTooManyFiles_one: "You can upload at most 1 image.",
    errorTooManyFiles_other: "You can upload at most {{maximum}} images.",
    errorRejectedGeneric: "One or more selected files could not be accepted."
  },
  emptyImages: {
    title: "No available image",
    titleNoEmbedding: "No image",
    titleAllRepositoriesDisabled: "All repositories are disabled",
    titleRepositoryDisabled: "This repository is disabled",
    titleImageRepositoryDisabled: "Repository is disabled",
    description:
      "There are currently no images corresponding to your search criteria. Please try again with different criteria.",
    descriptionNoRepository:
      "There are currently no images stored in your repositories. Please upload or add images to your repositories to see them listed here.",
    descriptionAllRepositoriesDisabled:
      "All your configured repositories are currently disabled. Enable at least one repository to see its images here.",
    descriptionRepositoryDisabled:
      "Images in this repository are hidden while it is disabled. Enable the repository to browse its images.",
    descriptionImageRepositoryDisabled:
      "This image belongs to a disabled repository. Enable the repository to view it again.",
    descriptionNoData:
      "There is no more image in the collection or in the initial set.",
    descriptionNoEmbedding: "There is no image displayed, because no embedding was computed so far: install or enable an extension which compute embeddings.",
    buttonTextNoRepository: "Manage repositories",
    buttonTextEnableRepository: "Enable repository"
  },
  emptyDesk: {
    title: "Desk is empty",
    description: "There are currently no tabs on the desk. Generated images and interactive extension results will appear here as tabs."
  },
  deskTabsMenu: {
    allTabs: "All tabs",
    searchPlaceholder: "Search open tabs",
    current: "Current",
    noTabsFound: "No matching tabs found",
    noTabMatches: "No tab matches \"{{criterion}}\"",
    searchDescription: "Search looks at tab titles and subtitles.",
    tabCount: "{{count}} tabs",
    tabCountSingle: "1 tab",
    filteredTabCount: "{{filteredCount}} of {{totalCount}} tabs",
    navigate: "navigate",
    open: "open"
  },
  deskTabHeader: {
    tabDetails: "Details"
  },
  deskTabDetails: {
    title: "Details",
    description: "Description",
    details: "Details",
    openedBy: "Opened by"
  },
  emptySelectedImages: {
    title: "No selected image",
    description: "There are currently no images selected."
  },
  emptyRepositories: {
    title: "No repository",
    description:
      "It seems there are no repositories configured at the moment. Please add a repository to start managing your images.",
    buttonText: "Add repository"
  },
  emptyExtensions: {
    title: "No installed extension",
    description:
      "It seems there are no extensions configured at the moment. Please add an extension to start enhancing the app's features.",
    buttonText: "Install extension"
  },
  pagination: {
    results: "results",
    of: "of",
    resultsPerPage: "Show {{count}} entries "
  },
  fieldError: {
    wrongFileFormat: "Invalid file format. Please upload a {{extensions}} file",
    empty: "This field can not be empty",
    badUrl: "The URL is not valid"
  },
  addOrUpdateRepositoryModal: {
    successAdd: "The repository has been successfully added",
    successUpdate: "The repository has been successfully updated",
    errorAdd: "An error occurred while adding the repository",
    errorUpdate: "An error occurred while updating the repository",
    addTitle: "Add repository",
    updateTitle: "Edit repository",
    addButton: "Add repository",
    noFolderSelected: "No folder selected",
    chooseFolder: "Choose",
    changeFolder: "Change",
    folderHint: "Includes images in subfolders.",
    sameFolderConflict: "A repository named \"{{name}}\" already uses this folder.",
    namePlaceholder: "ComfyUI",
    nameAddHint: "This is how it appears in the application. Pick a name you'll recognise, like \"ComfyUI\". You can rename it any time.",
    nameEditHint: "This is how it appears in the application. The folder name on disk does not change.",
    commentPlaceholder: "What is in this repository?",
    whatHappensNext: "The application indexes the images in this folder and keeps watching it for new ones. Your files stay where they are. Supported: PNG, JPEG, WEBP, GIF, AVIF and HEIF."
  },
  addOrUpdateCollectionModal: {
    successAdd: "The collection has been successfully added",
    successUpdate: "The collection has been successfully updated",
    successDuplicate: "The collection has been successfully duplicated",
    errorAdd: "An error occurred while adding the collection",
    errorUpdate: "An error occurred while updating the collection",
    addTitle: "New manual collection",
    addSmartTitle: "New smart collection",
    updateTitle: "Rename collection",
    duplicateTitle: "Duplicate collection",
    duplicateButton: "Duplicate",
    duplicateHintManual_one: "A new manual collection with the same 1 image. Changes to one do not touch the other.",
    duplicateHintManual_other: "A new manual collection with the same {{count}} images. Changes to one do not touch the other.",
    duplicateHintSmart: "A new smart collection with the same search filter. Changes to one do not touch the other.",
    duplicateNameError: "Another collection already has this name.",
    namePlaceholder: "My collection",
    commentPlaceholder: "Add a short note (optional)"
  },
  installExtensionModal: {
    successAdd: "The extension has been successfully installed",
    errorAdd: "An error occurred while installing the extension",
    title: "Install extension",
    subtitle: "Add an extension from a .zip, .tar.gz or .tgz file, or from a URL.",
    confirmMessage: "Are you sure you want to install the extension from '{{source}}'?",
    sourceFile: "File",
    sourceUrl: "URL",
    urlLabel: "URL of the extension file",
    urlPlaceholder: "https://example.com/extension.zip",
    extensionGuideHint: "Looking for extensions or building your own? Read the extension guide",
    dropzone: {
      select: "Choose a file",
      dragAndDrop: "Drop the extension file here",
      acceptedExtensions: ".zip, .tar.gz or .tgz",
      acceptedFormatsList: "ZIP, GZIP, or TAR.GZ"
    }
  },
  updateExtensionModal: {
    successAdd: "The extension has been successfully updated",
    errorAdd: "An error occurred while updating the extension",
    subtitle: "Install another version of {{name}} from a .zip, .tar.gz or .tgz file, or from a URL.",
    installedVersionLabel: "Installed version",
    confirmMessage: "Are you sure you want to update the extension '{{name}}'?",
    warning:
      "You are about to update the extension with ID : <strong>{{name}}</strong>. This will terminate all related processes, which may result in data loss. Please ensure you understand the implications before proceeding."
  },
  marketplaceUpdateModal: {
    subtitle: "A newer version is ready in the marketplace.",
    installedLabel: "Installed",
    newVersionLabel: "New version",
    latestBadge: "Latest",
    stopWarning: "{{name}} stops while it updates, so anything it's running right now ends."
  },
  updateAllExtensionsModal: {
    title_one: "Update {{count}} extension",
    title_other: "Update {{count}} extensions",
    versionTransition: "{{currentVersion}} → {{targetVersion}}",
    consequences_one:
      "Any running processes will be stopped while the new version and its runtime dependencies are installed, then the extension will be restarted. Your saved settings and existing computed data will be preserved.",
    consequences_other:
      "Any running processes will be stopped while the new versions and their runtime dependencies are installed, then the extensions will be restarted. Your saved settings and existing computed data will be preserved.",
    confirm: "Update all",
    success_one: "The extension has been updated.",
    success_other: "{{count}} extensions have been updated.",
    partialFailure: "{{succeeded}} of {{total}} extensions were updated. Failed: {{failedNames}}.",
    error: "The extensions could not be updated.",
    synchronizeLabel: "Synchronize existing images",
    synchronizeDescription:
      "Run the updated extensions on all existing images in your library after the update completes. You can also synchronize later from each extension menu.",
    synchronizeSubsetDescription_one:
      "Run the {{count}} eligible enabled extension (out of {{total}}) on all existing images in your library after the update completes.",
    synchronizeSubsetDescription_other:
      "Run the {{count}} eligible enabled extensions (out of {{total}}) on all existing images in your library after the update completes."
  },
  createExtensionModal: {
    success: "The extension has been successfully generated",
    error: "An error occurred while generating the extension",
    errorLoadConfiguration: "Failed to load the application configuration",
    title: "Create an extension",
    subtitle: "The application generates a starter extension and installs it, so you can edit its files with your code editor or an AI agent.",
    readExtensionGuide: "Read the extension guide",
    unpackedExtensionsDirectoryPathNotDefinedAlert: "The unpacked extensions directory path is not configured. You will be prompted to select a directory manually upon submission.",
    extensionAlreadyExistsError: "An extension with the identifier '{{id}}' already exists.",
    sections: {
      about: "About",
      technical: "Technical"
    },
    fields: {
      id: {
        description: "Made from the name. Letters, numbers, - _ and . only.",
        placeholder: "my-extension",
        invalid: "The identifier must be 1-32 characters long and contain only lowercase letters, uppercase letters, numbers, dashes, underscores, and dots."
      },
      version: {
        description: "Semver format (e.g. 0.1.0)",
        placeholder: "0.1.0",
        invalid: "The version must be 5-32 characters long and follow the semver convention."
      },
      name: {
        placeholder: "My Extension",
        invalid: "The name must be 1-128 characters long and contain only letters, numbers, spaces, and standard symbols."
      },
      description: {
        placeholder: "Computes tags on images.",
        invalid: "The description must be 1-1024 characters long."
      },
      categories: {
        placeholder: "Add a category"
      },
      author: {
        placeholder: "Your name",
        invalid: "The author must be 1-128 characters long."
      }
    }
  },
  extensionConfiguration: {
    errorLoading: "An error occurred while loading the extension settings",
    errorSaving: "An error occurred while saving the extension settings",
    successSaving: "The extension settings have been successfully saved",
    saveErrorTitle: "Couldn't save settings",
    reset: "Reset",
    errorResetting: "An error occurred while resetting the extension settings",
    successResetting: "The extension settings have been successfully reset",
    prerequisitesHeading: "Before you start",
    discardTitle: "Discard unsaved changes?",
    unsavedCount_zero: "No unsaved changes",
    unsavedCount_one: "1 unsaved change",
    unsavedCount_other: "Not saved • {{count}} unsaved changes",
    instructions: {
      batchTitle: "Batch configuration",
      batchSubtitle: "Same questions for every model, in one go",
      batchDescription: "Define instructions to quickly apply to all enabled AI models below.",
      batchChangesModels_one: "Changes 1 model: {{names}}.",
      batchChangesModels_other: "Changes {{count}} models: {{names}}.",
      batchModelsConjunction: "{{first}} and {{second}}",
      batchChangesHint: "Only models with captions or tags on. Switch a model on first to include it.",
      batchChangesNone: "No enabled models to update. Switch captions or tags on for a model first.",
      applyToModels_one: "Apply to 1 model",
      applyToModels_other: "Apply to {{count}} models",
      commonCaptionQuestion: "Caption question template",
      commonEligibleTagsQuestion: "Eligible tags question template. Should contain the {{tags}} string.",
      commonEligibleTags: "Eligible tags template",
      enableCaptions: "Enable captions",
      isAuto: "Run automatically on image indexing",
      captionQuestion: "Caption question",
      captionQuestionPlaceholder: "Describe this image in one concise sentence in plain text.",
      changedBadge: "Changed",
      enableEligibleTags: "Enable eligible tags",
      eligibleTagsQuestionPlaceholder: "Which of the candidate following tags best describe this image: {{tags}}?",
      eligibleTags: "Candidate tags",
      eligibleTagsPlaceholder: "Type a tag and press Enter…",
      eligibleTagsOnSummary_one: "Eligible tags • on • 1 tag",
      eligibleTagsOnSummary_other: "Eligible tags • on • {{count}} tags",
      eligibleTagsOffSummary: "Eligible tags • off",
      enableEmbeddings: "Enable embeddings",
      configuredModelsTitle: "Configured models",
      availableModelsTitle: "Available models",
      allModelsConfigured: "All available AI models are currently configured.",
      noMatchingModels: "No matching models found.",
      deleteModel: "Remove model configuration",
      searchModelsPlaceholder: "Search available models…",
      loadErrorTitle: "Couldn't load {{name}}'s models"
    }
  },
  extensionPage: {
    tabs: {
      overview: "Overview",
      aiModels: "Enrichment AI models",
      generationModels: "Generation AI models"
    },
    unsavedConfirmTitle: "Unsaved changes",
    unsavedConfirmMessage: "You have unsaved changes. Discard them and leave?",
    overview: {
      whatItDoes: "What it does",
      readFullManual: "Read the full manual",
      checkSettings: "Check settings →",
      runsOnItsOwn: "Runs on its own",
      runsOnItsOwnSummaryNone: "No AI models are configured yet. Configure models to generate captions, tags, or embeddings for your images.",
      runsOnItsOwnSummaryManualOnly: "{{configuredCount}} model(s) configured. Auto-indexing is currently off, so models only run when you trigger synchronization.",
      runsOnItsOwnSummaryAuto: "{{configuredCount}} model(s) configured, with {{autoCount}} running automatically when new images are indexed.",
      manageAiModels: "Manage enrichment AI models →",
      browseGenerationModels: "Browse generation AI models →",
      generationModelsNoneDeclared: "No generation models declared yet.",
      computesLabel: "Computes",
      computesCaptions: "Captions",
      aiModelsMoreAvailable: "{{count}} more available",
      aiModelsNoneConfigured: "No models configured yet.",
      aiModelCaptionsAuto: "captions on new images",
      aiModelCaptionsManual: "captions when you run them",
      aiModelTagsAuto: "tags on new images",
      aiModelTagsManual: "tags when you run them",
      aiModelEmbeddingsAuto: "embeddings on new images",
      aiModelEmbeddingsManual: "embeddings when you run them"
    },
    reportStrip: {
      noProblemsFound: "No problems found",
      notAssessedYet: "Not assessed yet",
      pausedPrompt: "Enable the extension to assess it",
      assessing: "Assessing…",
      messageCount_one: "{{count}} message",
      messageCount_other: "{{count}} messages",
      lastAssessed: "Last assessed",
      diagnosticActionLabel: "Suggested action:",
      activityHint: "Errors on single images are not listed here.",
      viewInActivity: "View in Activity"
    },
    commands: {
      headerNote: "What each command does, word for word from the extension.",
      headerNoteSingle: "What this command does, word for word from the extension.",
      scopeAll: "All",
      scopeProcess: "No selection",
      scopeImage: "On one image",
      scopeImages: "On one or more images",
      groupProcessTitle: "Runs without a selection",
      groupImageTitle: "Runs on one image",
      groupImageCaption: "You pick one image first.",
      groupImagesTitle: "Runs on one or more images",
      groupImagesCaption: "You pick the images first.",
      emptyLibraryNotice: "Index some images in Explore first.",
      targetOneImage: "One image",
      targetImages: "One or more images",
      asksFor: "Asks for: {{parameters}}",
      optionalParameter: "{{name}} (optional)",
      runDisabledPaused: "Enable {{name}} to run commands.",
      runDisabledStarting: "{{name}} is starting…",
      runDisabledError: "{{name}} is in an error state.",
      runDisabledNotReady: "{{name}} is not ready yet.",
      emptyFiltered: "No commands match your search.",
      resetFilters: "Reset filters"
    },
    settings: {
      aboutSettingsTitle: "About these settings",
      readSettingsManual: "Read the settings manual",
      lookingForModelsTitle: "Looking for enrichment AI model settings?",
      lookingForModelsDescription: "Caption questions, eligible tags, and auto-indexing are configured per AI model.",
      goToAiModels: "Go to enrichment AI models →",
      resetConfirmTitle: "Reset settings",
      resetConfirmMessage: "Reset {{name}}'s settings back to their default values?"
    },
    aiModels: {
      missingSettingsTitle: "Add your required settings to see {{name}}'s models",
      missingSettingsDescription: "{{name}} lists its models only once its required settings are configured. No images are sent until you add a model and turn it on.",
      noModelsAvailableTitle: "No models available from {{name}}",
      noModelsAvailableWithSettingsDescription: "{{name}} hasn't listed any models yet. Check its settings so the application can load them. No images are sent until you add a model and turn it on.",
      noModelsAvailableDescription: "{{name}} hasn't listed any AI models yet.",
      noModelsDisabledTitle: "Enable {{name}} to see its models",
      noModelsDisabledDescription: "{{name}} is currently disabled. Turn it on to load its available AI models.",
      openSettings: "Open Settings",
      emptyTitle: "No AI models set up yet",
      emptyDescription: "Add a model from {{name}} to configure caption questions, eligible tags, or embeddings.",
      addModel: "Add model",
      newBadge: "New",
      declareError: "Couldn't refresh AI models.",
      declareDisabledDisconnected: "Extension must be enabled and connected to refresh AI models.",
      declareDisabledUnsaved: "Save or cancel your unsaved changes before refreshing AI models.",
      summaryInitial_one: "{{name}} offers 1 model; {{configured}} are set up.",
      summaryInitial_other: "{{name}} offers {{total}} models; {{configured}} are set up.",
      summaryRefreshing: "Refreshing… {{name}} is declaring its models again. The list below stays usable.",
      summaryRefreshedPrefix: "Refreshed",
      summaryRefreshedNew_one: "{{name}} now offers {{total}} models: 1 is new, {{configured}} are set up.",
      summaryRefreshedNew_other: "{{name}} now offers {{total}} models: {{newCount}} are new, {{configured}} are set up.",
      summaryRefreshedNothingNew_one: "Nothing new: {{name}} still offers 1 model; {{configured}} are set up.",
      summaryRefreshedNothingNew_other: "Nothing new: {{name}} still offers {{total}} models; {{configured}} are set up.",
      summaryRefreshFailed: "Couldn't refresh: {{reason}}",
      summaryRefreshFailedPrevious: "The list is from",
      rowSummaryCaptionsOff: "Captions off",
      rowSummaryCaptionsAuto: "Captions on new images",
      rowSummaryCaptionsManual: "Captions when you run them",
      rowSummaryTagsOff: "Tags off",
      rowSummaryTagsAuto: "Tags on new images",
      rowSummaryTagsManual: "Tags when you run them",
      rowSummaryEmbeddingsOff: "Embeddings off",
      rowSummaryEmbeddingsAuto: "Embeddings on new images",
      rowSummaryEmbeddingsManual: "Embeddings when you run them",
      saveSuccess: "AI model instructions have been saved.",
      saveError: "Couldn't save AI model instructions."
    },
    generationModels: {
      missingSettingsTitle: "Add your required settings to see {{name}}'s generation models",
      missingSettingsDescription: "{{name}} lists its image generation models only once its required settings are configured.",
      noModelsAvailableTitle: "No image generation models available from {{name}}",
      noModelsAvailableWithSettingsDescription: "{{name}} hasn't listed any image generation models yet. Check its settings so the application can load them.",
      noModelsAvailableDescription: "{{name}} hasn't listed any image generation models yet.",
      noModelsDisabledTitle: "Enable {{name}} to see its generation models",
      noModelsDisabledDescription: "{{name}} is currently disabled. Turn it on to load its available image generation models.",
      declaredCount_one: "1 generation model declared",
      declaredCount_other: "{{count}} generation models declared",
      searchPlaceholder: "Search generation models…",
      promptRequired: "Prompt required",
      promptOptional: "Prompt optional",
      inputsLabel: "Inputs: {{inputs}}",
      formatsLabel: "Formats: {{formats}}",
      maxOutputsLabel: "Up to {{count}} outputs",
      parametersLabel: "Parameters: {{parameters}}",
      cancellable: "Cancellable"
    }
  },
  extensionSettingsModal: {
    title: "Extension settings",
    intentSubtitle: "Requested by the extension",
    openFullPage: "Open the full page →",
    discardMessage: "Your edits to {{name}}'s settings haven't been saved yet."
  },
  extensionManualDrawer: {
    title: "{{name}} manual",
    commandSubtitle: "{{extension}} • v{{version}}",
    noManual: "No manual provided for this extension yet.",
    settingsCalloutTitle: "Change these settings",
    settingsCalloutDescription: "Values are edited in the Settings tab.",
    openSettings: "Open Settings"
  },
  captionModelModal: {
    title: "Configure",
    subtitle: "The model that wrote this caption",
    editQuestionAction: "Edit question",
    futureCaptionsNotice: "This changes the question used for future captions from this model, across the application. This caption stays as it is.",
    allAiModelsLink: "All of {{extension}}'s enrichment AI models →",
    discardMessage: "Your changes to {{model}}'s caption question haven't been saved yet.",
    saveSuccess: "Caption question updated for {{model}}.",
    saveError: "Couldn't update the caption question."
  },
  imageDetail: {
    aiGenerated: "AI-generated",
    information: "Information",
    metadata: "Metadata",
    tags: "Tags",
    recipe: "Recipe",
    recipeAvailable: "With {{extension}} recipe",
    embeddings: "Embeddings",
    embeddingsSubtitle: "Images closest to this one, by each embedding",
    exploreSimilar: "Explore similar",
    commands: "Image commands",
    noCommandsFound: "No commands found",
    features: "Features",
    rawFeatures: "Raw",
    newFeatures: "Features",
    schemaComplianceError: "The underlying information cannot be displayed because of a schema compliance issue",
    type:
      {
        caption: "Caption",
        description: "Description",
        comment: "Comment",
        annotation: "Annotation",
        metadata: "Metadata",
        recipe: "Recipe",
        identity: "Identity",
        physics: "Physics",
        other: "Other"
      },
    metadataSources:
      {
        exif: "EXIF",
        iptc: "IPTC",
        xmp: "XMP",
        icc: "ICC",
        tiffTagPhotoshop: "Photoshop",
        others: "Other",
        all: "All"
      },
    settings:
      {
        title: "Customize panel",
        description: "Choose what the image panel shows, and in what order.",
        commandsTab: "Commands",
        cardsTab: "Cards",
        commandsDescription: "The first {{count}} that work on this image show on the panel. The rest are under More commands.",
        cardsDescription: "Switch cards on or off and drag them. Open a card to order the extensions inside it.",
        onThePanel: "On the panel",
        moreCommands: "More commands",
        customizeCommands: "Customize commands",
        customizePanel: "Customize panel…",
        searchCommandsPlaceholder: "Search commands",
        cardsDragToReorder: "Cards · drag to reorder",
        hiddenExtensionsCount: "{{count}} hidden",
        notOnThisImage: "Not on this image",
        cardExtensionsHint: "The order here is the order inside the card. Applies to all images.",
        resetToDefault: "Reset to default",
        done: "Done",
        hide: "Hide",
        moveUp: "Move up",
        moveDown: "Move down"
      }
  },
  catalog: {
    recentImages: "Recent images",
    searchNamesAndComments: "Search names and comments",
    viewImages: "View images",
    viewInExplore: "View in Explore",
    runCommand: "Run a command",
    runCommandOnImages_one: "Run a command on 1 image",
    runCommandOnImages_other: "Run a command on {{count}} images",
    filters: {
      clearFilters: "Clear filters",
      statusPill: "Status: {{values}}",
      resultsCounter: "{{shown}} of {{total}}"
    }
  },
  firstLaunch: {
    caption: "New to the application? Start here",
    watchOnYoutube: "Watch on YouTube",
    readManual: "Read the manual"
  },
  repositoryScreen: {
    title: "Repositories",
    repositoriesCount_one: "{{count}} repository",
    repositoriesCount_other: "{{count}} repositories",
    repositoriesFilteredCount_one: "{{shown}} of {{count}} repository",
    repositoriesFilteredCount_other: "{{shown}} of {{count}} repositories",
    subtitle: "Folders you add, and the ones your extensions fill.",
    addRepository: "Add repository",
    uploadImages: "Upload images",
    filters: {
      watchingHeading: "Watching",
      watchingLabel: "Watching",
      watchingPill: "Watching",
      footerHint: "Shows repositories with any ticked status. Counts show what you would get."
    },
    sort: {
      statusDescription: "Issues first: Unavailable, Indexing, Watching, Ready, Disabled. Reverse: Disabled first."
    },
    origin: {
      all: "All",
      user: "Added by you",
      extensions: "From extensions"
    },
    imagesCount_one: "{{count}} image",
    imagesCount_other: "{{count}} images",
    noImagesIndexed: "No images indexed yet",
    disabledPreview: "Repository is disabled",
    unavailablePreview: "Repository is unavailable",
    addedBy: "Added by {{name}}",
    drawer: {
      addedByYou: "Added by you",
      folderNotFoundTitle: "Folder not found",
      folderNotFoundDescription: "{{path}} can’t be reached. If it is on another drive, connect it. Its images stay indexed but can’t be opened until then.",
      watchFolderTitle: "Watch this folder",
      watchFolderDescription: "New, changed and deleted images in the folder are indexed automatically.",
      watchFolderUnavailable: "Available when the folder is found.",
      watchFolderDisabled: "Available when the repository is enabled.",
      openInNewWindow: "Open in new window",
      viewAll: "View all {{number}}",
      folder: "Folder",
      showInFinder: "Show in Finder",
      copyPath: "Copy path"
    },
    imagesScreen: {
      subtitle: "Repository • {{path}} • {{number}} images",
      lockedRepositoryHint: "Locked on this screen. To search every repository, use Explore."
    },
    status: {
      ready: "Ready",
      watching: "Watching",
      indexing: "Indexing…",
      disabled: "Disabled",
      unavailable: "Unavailable"
    },
    firstLaunch: {
      title: "Add your own folders",
      description: "Add the folders where you save your generations, like your ComfyUI outputs. The application indexes them and watches for new images. Your files stay where they are.",
      chooseFolder: "Choose a folder"
    },
    menu: {
      enable: "Enable",
      disable: "Disable",
      watch: "Watch",
      stopWatching: "Stop watching"
    },
    emptyFiltered: {
      title: "No repositories match",
      description: "Try changing your search, the origin or the filters."
    },
    successRemove: "The repository has been successfully removed",
    errorRemove: "An error occurred while removing the repository",
    successEnable: "The repository has been enabled",
    successDisable: "The repository has been disabled",
    successWatch: "The repository is now watched for new images",
    successStopWatching: "The repository is no longer watched for new images",
    errorMode: "An error occurred while updating the mode of the repository",
    confirmSynchronizeTitle: "Synchronize repository",
    confirmSynchronizeMessage: "Are you sure you want to synchronize the repository '{{name}}'?",
    confirmSynchronizeConsequences:
      "The application will scan its folder to index new or updated images and remove any missing ones from its index, which may take some time.",
    confirmEnableTitle: "Enable repository",
    confirmEnableMessage: "Are you sure you want to enable the repository '{{name}}'?",
    confirmEnableConsequences:
      "Its images will become visible again in browsing, search, and extensions.",
    confirmDisableTitle: "Disable repository",
    confirmDisableMessage: "Are you sure you want to disable the repository '{{name}}'?",
    confirmDisableConsequences:
      "Folder watching will stop and its images will be hidden from browsing, search, and extensions until re-enabled (your files on disk and indexed data will be preserved).",
    confirmWatchTitle: "Watch repository",
    confirmWatchMessage: "Are you sure you want to watch the repository '{{name}}'?",
    confirmWatchConsequences:
      "The application will continuously monitor its folder to automatically index new, updated, or deleted images, and will synchronize it first if it has not been indexed yet.",
    confirmStopWatchingTitle: "Stop watching repository",
    confirmStopWatchingMessage: "Are you sure you want to stop watching the repository '{{name}}'?",
    confirmStopWatchingConsequences:
      "The application will no longer monitor its folder for file system changes, so new, updated, or deleted images will not be indexed automatically until you synchronize manually or re-enable watching.",
    confirmDeleteTitle: "Delete repository",
    confirmDeleteMessage: "Are you sure you want to delete the repository '{{name}}'?",
    confirmDeleteConsequences:
      "Any active watching will stop and the repository, along with all its indexed images, metadata, embeddings, and collection entries, will be permanently removed from the application. Your image files on disk will not be deleted."
  },
  repositoryDetail: {
    latestImages: "Latest images",
    imageCount: "Image count"
  },
  collectionsScreen: {
    title: "Collections",
    subtitle: "Smart ones fill themselves from a search. Manual ones hold the images you pick.",
    collectionsCount_zero: "No collections yet",
    collectionsCount_one: "{{count}} collection",
    collectionsCount_other: "{{count}} collections",
    imagesCount_one: "{{count}} image",
    imagesCount_other: "{{count}} images",
    newCollection: "New collection",
    newMenu: {
      smartDescription: "Opens Explore. Set the filters, then save as a collection. New matching images join on their own.",
      manualDescription: "Create an empty manual collection now, then add images to it whenever you pick them."
    },
    kind: {
      label: "Kind",
      all: "All",
      smart: "Smart",
      manual: "Manual",
      smartFull: "Smart collection",
      manualFull: "Manual collection"
    },
    sort: {
      kindDescription: "Smart collections first, then manual. Reverse: manual first."
    },
    table: {
      collection: "Collection"
    },
    emptyMosaic: "No images yet",
    emptyState: {
      videoTitle: "Collections in 2 minutes",
      smartCardDescription: "Save a search: a repository, tags, text, sizes, or dates. New images that match join on their own.",
      smartCardButton: "Start from a search",
      manualCardDescription: "Hand-pick images for a client, a moodboard, or a shortlist. Nothing joins unless you add it.",
      manualCardButton: "Create manual collection"
    },
    emptyFiltered: {
      title: "No collections match",
      description: "Try changing your search query or switching collection kind.",
      clearFilters: "Clear filters"
    },
    menu: {
      rename: "Rename",
      duplicate: "Duplicate",
      empty: "Empty"
    },
    drawer: {
      savedFilters: "Saved filters",
      savedFiltersHelper: "New images that match join on their own. To change the filters, open it in Explore and save from there.",
      pickedByYouTitle: "Picked by you",
      pickedByYouDescription: "Only the images you add are in it. Removing never deletes the files.",
      allImagesFilter: "All images",
      filterRepository: "Repository",
      filterFormat: "Format",
      filterKeyword: "Keyword",
      filterTags: "Tags",
      filterFeatures: "Features",
      filterFeatureConditions_one: "1 condition",
      filterFeatureConditions_other: "{{count}} conditions",
      filterProperties: "Properties",
      sortedByLine: "Sorted by {{property}}, {{direction}}",
      sortDirections: {
        alphabeticalAsc: "A to Z",
        alphabeticalDesc: "Z to A",
        dateAsc: "oldest first",
        dateDesc: "newest first",
        numericAsc: "smallest first",
        numericDesc: "largest first"
      },
      sortProperties: {
        name: "Name",
        creationDate: "Created on",
        modificationDate: "Modified on",
        importDate: "Imported on",
        updateDate: "Updated on",
        binarySize: "File size",
        width: "Width",
        height: "Height"
      }
    },
    successEmpty: "The collection has been emptied",
    errorEmpty: "An error occurred while emptying the collection",
    confirmEmptyTitle: "Empty collection",
    confirmEmptyButton: "Empty",
    confirmEmptyMessage_one: "Takes its 1 image out of the collection. The collection stays, and the file stays on disk.",
    confirmEmptyMessage_other: "Takes its {{count}} images out of the collection. The collection stays, and the files stay on disk.",
    successDelete: "The collection has been successfully deleted",
    errorDelete: "An error occurred while deleting the collection",
    confirmDeleteTitle: "Delete collection",
    confirmDeleteMessage: "The collection is removed. Its images stay in Picteus and on disk.",
    confirmDeleteMessageWithCount_one: "The collection is removed. Its 1 image stays in Picteus and on disk.",
    confirmDeleteMessageWithCount_other: "The collection is removed. Its {{count}} images stay in Picteus and on disk."
  },
  extension: {
    categories: {
      capture: "Capture",
      enrichment: "Enrichment",
      generation: "Generation",
      integration: "Integration",
      utility: "Utility",
      other: "Other"
    },
    runtimes: {
      node: "Node.js",
      python: "Python"
    },
    status: {
      running: "Running",
      starting: "Starting…",
      paused: "Paused",
      error: "Error",
      notInstalled: "Not installed",
      installing: "Installing…",
      updating: "Updating…"
    },
    diagnosticConcerns: {
      configuration: "Configuration",
      prerequisite: "Prerequisite",
      connectivity: "Connectivity",
      authentication: "Authentication",
      quota: "Quota",
      performance: "Performance",
      compatibility: "Compatibility",
      runtime: "Runtime",
      other: "Other"
    },
    diagnostics: {
      errorCount_one: "{{count}} error",
      errorCount_other: "{{count}} errors",
      warningCount_one: "{{count}} warning",
      warningCount_other: "{{count}} warnings",
      mixedCount: "{{errors}}, {{warnings}}",
      moreCount: "+{{count}} more"
    },
    updatePill: "Update {{version}}",
    byAuthorVersion: "By {{author}} • v{{version}}",
    versionOnly: "v{{version}}",
    menu: {
      updateFromFileOrLink: "Update from file or link…"
    },
    successInstall: "The extension has been installed.",
    successUpdate: "The extension has been updated to v{{version}}.",
    successUninstall: "The extension has been successfully uninstalled",
    errorInstall: "The extension could not be installed.",
    errorUpdate: "The extension could not be updated.",
    errorUninstall: "An error occurred while uninstalling the extension",
    errorToggleStatus: "An error occurred while changing the extension state.",
    confirmInstallTitle: "Install extension",
    confirmInstallMessage: "Are you sure you want to install the '{{name}}' extension?",
    confirmInstallConsequences:
      "The application will download and install the extension along with its runtime dependencies, enable it, and start its processes. Only install extensions from sources you trust.",
    confirmUpdateTitle: "Update extension",
    confirmUpdateConsequences:
      "Any running processes will be stopped while the new version and its runtime dependencies are installed, then the extension will be restarted. Your saved settings and existing computed data will be preserved.",
    confirmDeleteTitle: "Uninstall extension",
    confirmDeleteMessage: "Are you sure you want to uninstall the extension '{{name}}'?",
    confirmDeleteConsequences:
      "Any running processes will stop and the extension, along with its settings, declared AI models, computed features, embeddings, tags, and attachments, will be permanently removed from the application. Your repositories and image files will not be deleted.",
    pause: "Pause",
    enable: "Enable",
    confirmPauseTitle: "Pause extension",
    confirmPauseMessage: "Are you sure you want to pause the '{{name}}' extension?",
    confirmPauseConsequences:
      "Its running processes will be stopped and it will no longer process images until you enable it again. Your saved settings and existing computed data will be preserved.",
    confirmEnableTitle: "Enable extension",
    confirmEnableMessage: "Are you sure you want to enable the '{{name}}' extension?",
    confirmEnableConsequences:
      "Its processes will be started and it will handle new image events.",
    synchronizeAfterActionLabel: "Synchronize existing images",
    synchronizeAfterActionDescription:
      "Run this extension on all existing images in your library after completion. You can also synchronize later from the extension menu.",
    assessing: "Assessing extension '{{name}}'…",
    synchronizing: "The extension '{{name}}' is now synchronizing…"
  },
  extensionsScreen: {
    title: "Extensions",
    subtitle: "They add features to the application. Install more, or pause the ones you don't use.",
    extensionsCount_one: "{{count}} extension",
    extensionsCount_other: "{{count}} extensions",
    createExtension: "Create extension",
    installExtension: "Install extension",
    searchPlaceholder: "Search extensions",
    scope: {
      installed: "Installed",
      notInstalled: "Not installed",
      all: "All"
    },
    filters: {
      categoryHeading: "Category",
      categorySearchPlaceholder: "Filter categories",
      noMatchingCategories: "No matching categories",
      updatesHeading: "Updates",
      updateAvailable: "Update available",
      statusNotUsedHint: "Not used for extensions that are not installed. Your Status choice comes back when you switch to Installed.",
      footerHint: "Shows extensions in any ticked category AND with any ticked status. Counts show what you would get.",
      categoryPill: "Category: {{values}}",
      statusPillNotUsed: "Status: {{values}} • not used here",
      updatesOnlyPill: "Updates available",
      updatesOnlyPillNotUsed: "Updates available • not used here"
    },
    updatesStrip: {
      available_one: "{{count}} extension has an update",
      available_other: "{{count}} extensions have updates",
      updateAll: "Update all"
    },
    sort: {
      statusDescription: "Errors first: Error, Updating, Installing, Starting, Running, Paused. Reverse: Paused first.",
      categoryNote: "Category is a filter, not a sort: an extension can have several."
    },
    emptyFiltered: {
      title: "No extensions match",
      description: "Try clearing a filter, switching install view, or changing your search query."
    },
    errorLoading: "The marketplace extensions could not be loaded."
  },
  eventInformation: {
    idle: "Listening to events…",
    unknownEvent: "Unknown event",
    extension: {
      installed: "The extension '{{id}}' has been installed",
      updated: "The extension '{{id}}' has been updated",
      uninstalled: "The extension '{{id}}' has been uninstalled",
      started: "The extension '{{id}}' has been started",
      stopped: "The extension '{{id}}' has been paused",
      state: {
        started: "The extension '{{id}}' has been started",
        stopped: "The extension '{{id}}' has been stopped"
      },
      process: {
        started: "The process of the extension '{{id}}' has started",
        stopped: "The process of the extension '{{id}}' has stopped"
      },
      connection: {
        started: "The extension '{{id}}' is now connected",
        stopped: "The extension '{{id}}' was disconnected"
      },
      error: "An error occurred in the extension",
      report: "The extension '{{id}}' updated its report",
      aiModels: "The extension '{{id}}' updated its AI models",
      information: "The extension '{{id}}' updated its status information",
      diagnostics: "The extension '{{id}}' updated its diagnostics",
      info: "The extension sent an informational message",
      fatal: "The extension has been stopped due too many process stops",
      notification: "The extension has send a notification",
      intent: "The extension triggered {{type}} intent",
      acknowledgment: "The extension has acknowledged a processing"
    },
    repository: {
      created: "The repository '{{id}}' has been created",
      updated: "The repository '{{id}}' has been updated",
      mode: {
        disabled: "The repository '{{id}}' has been disabled",
        enabled: "The repository '{{id}}' has been enabled",
        watching: "The repository '{{id}}' is now watched"
      },
      available: {
        true: "The repository '{{id}}' is now available",
        false: "The repository '{{id}}' is no longer available"
      },
      synchronize: {
        started:
          "The synchronization for the repository with ID '{{id}}' has been initiated",
        stopped:
          "The synchronization for the repository with ID '{{id}}' has been completed"
      },
      watch: {
        started: "Watch on the repository '{{id}}' has been started",
        stopped: "Watch on the repository '{{id}}' has been stopped"
      },
      deleted: "Repository '{{id}}' has been deleted"
    },
    collection: {
      created: "The collection '{{id}}' has been created",
      updated: "The collection '{{id}}' has been updated",
      deleted: "Collection '{{id}}' has been deleted"
    },
    image: {
      created: "The image has been created",
      updated: "The image has been updated",
      tags: { updated: "The image tags have been updated" },
      features: { updated: "The image features have been updated" },
      embeddings: { updated: "The image embeddings have been updated" },
      deleted: "The image '{{id}}' has been deleted"
    },
    generation: {
      created: "The generation job '{{id}}' has been created",
      updated: "The generation job '{{id}}' has been updated",
      updatedWithStatus: "The generation job '{{id}}' is now {{status}}",
      deleted: "The generation job '{{id}}' has been deleted"
    }
  },
  notifications: {
    empty: {
      title: "No notification",
      description: "Notification will pop when new images will be indexed or images updated."
    },
    repositoryEvent: "Repository event",
    imageCreated: "Image created",
    imageUpdated: "Image updated",
    imageDeleted: "Image deleted",
    imageCreatedDescription: "The image {{imageName}} has been created.",
    imageUpdatedDescription: "The image '{{imageName}}' has been updated.",
    imageDeletedDescription: "The image '{{imageName}}' has been deleted.",
    imagesCreatedBurstTitle: "{{count}} images created",
    imagesUpdatedBurstTitle: "{{count}} images updated",
    imagesBurstTitle: "{{count}} images processed"
  },
  imagesScreen: {
    masonryView: "Masonry",
    galleryView: "Gallery",
    detailView: "Detail"
  },
  activityScreen: {
    title: "Activity",
    search: "Filter results",
    searchValuePlaceholder: "Search value",
    emptyActivity: {
      title: "No activity available",
      description: "There are currently no activities to display"
    },
    confirmDeleteTitle: "Clear activity events",
    confirmDeleteMessage: "Are you sure you want to clear all activity events?",
    successDelete: "All activity events have been cleared",
    errorDelete: "An error occurred while clearing activity events"
  },
  settingsScreen: {
    title: "Settings",
    tabs: {
      display: "Display",
      extensions: "Extensions"
    },
    extensions: {
      shouldConfirmRedirection:
        "Display a confirmation dialog before the extension triggers a redirection",
      resetDoNotAskAgainCommands: "Reset skipped command confirmation prompts",
      resetDoNotAskAgainCommandsDescription:
        "Restore confirmation prompts for all commands previously marked as 'Do not ask again' ({{count}} currently skipped)",
      resetDoNotAskAgainCommandsButton: "Reset prompts"
    },
    darkMode: "Dark color scheme",
    lightMode: "Light color scheme",
    autoReload: "Auto reload on new or updated images"
  },
  textToImagesModal: {
    title: "Text-to-images search",
    errorFind: "Error",
    description:
      "Define the number of similar images to retrieve. The system will perform a text-to-image search on embeddings in the library to find the most relevant matches.",
    countPlaceholder: "The amount of images to retrieve",
    searchPlaceholder: "Search text"
  },
  closestEmbeddingsImagesModal: {
    title: "Closest images",
    errorFind: "Error",
    description:
      "Define the number of similar images to retrieve. The system will execute a nearest neighbor search against image embeddings in the library to identify the most relevant matches.",
    countPlaceholder: "The amount of images to retrieve"
  },
  runCapabilitiesModal: {
    title: "Synchronize extensions",
    explanation:
      "Synchronization re-runs the selected extensions' tagging, feature and embedding capabilities over the matching images. Existing results may be overwritten and the operation can take a while.",
    collectionExplanation: "Images involved in the synchronization:",
    capabilities: "Capabilities to run:",
    noCapabilities: "Please select at least one capability.",
    selectAll: "Select all",
    noExtensions: "There is no installed and enabled extension providing image capabilities.",
    synchronizingSingle: "The image is now synchronizing…",
    synchronizingMultiple: "The images are now synchronizing…"
  },
  synchronizeExtensionModal: {
    title: "Synchronize extension",
    explanation:
      "Synchronization re-runs the \"{{name}}\" extension over the images of the library. Existing results may be overwritten and the operation can take a while.",
    collectionExplanation: "Images that will be synchronized:",
    facets: "Facets involved:"
  },
  useFileOrDirectoryPicker: {
    file: "Please, select a file",
    directory: "Please, select a directory"
  },
  commands: {
    coreFeatures: "Core features",
    extensionsCommands: "Extensions commands",
    generate: "Generate from image",
    remix: "Remix",
    closestImages: "Closest images",
    synchronize: "Synchronize",
    pin: "Pin",
    pinNotification: {
      title: "Image pinned",
      subtitle: "The image has been added to the Desk"
    },
    allExtensionsDetails: "All extensions",
    noExtensionDetails: " ",
    open: "Open",
    copy: "Copy",
    copySuccess: "The image has been copied to your clipboard",
    download: "Download",
    delete: "Delete",
    noCommandsAvailable: "No commands available",
    textToImages: "Text to images",
    doNotAskAgain: "Do not ask again",
    by: "By",
    howItWorks: "How it works",
    searchPlaceholder: "Search commands",
    runsOnImages_one: "Runs on 1 image",
    runsOnImages_other: "Runs on {{count}} images",
    confirmRun: "Ready to run {{command}}.",
    extensionCommandFailed:
      "The command '{{command}}' of extension '{{extension}}' failed to trigger",
    deleteImagesModal: {
      title_one: "Delete image",
      title_other: "Delete {{count}} images",
      consequences_one:
        "This image, along with its metadata, embeddings, and collection entries, will be removed from the application.",
      consequences_other:
        "These {{count}} images, along with their metadata, embeddings, and collection entries, will be removed from the application.",
      shouldDeleteFile_one:
        "Also delete the corresponding file from the file system, which cannot be recovered",
      shouldDeleteFile_other:
        "Also delete the corresponding files from the file system, which cannot be recovered",
      error_one: "The image could not be deleted.",
      error_other: "The images could not be deleted.",
      overflowNotice_one: "+1 more image not checked for references (limit: {{limit}})",
      overflowNotice_other: "+{{count}} more images not checked for references (limit: {{limit}})",
      moreDerivedImages_one: "+1 more derived image",
      moreDerivedImages_other: "+{{count}} more derived images",
      moreGenerationJobs_one: "+1 more generation job",
      moreGenerationJobs_other: "+{{count}} more generation jobs",
      status: {
        checking: "Checking…",
        noReferences: "No references",
        referenced: "Referenced",
        unavailable: "Unavailable"
      },
      tooltip: {
        derivedImages_one: "Referenced by 1 derived image",
        derivedImages_other: "Referenced by {{count}} derived images",
        parentLinkCleared: "Its parent link will be cleared on derived images.",
        generationJobs_one: "Referenced by 1 generation job",
        generationJobs_other: "Referenced by {{count}} generation jobs"
      }
    }
  },
  selectedImages: {
    selectLabel: "Select bulk action for images",
    selectPlaceholder: "Choose an action",
    buttonLabelWithCount_one: "1 image selected",
    buttonLabelWithCount_other: "{{count}} images selected",
    buttonUnselectAll: "Unselect all",
    createCollection: "Create collection",
    addToCollection: "Add to collection"
  },
  imagesCollection: {
    images: "images",
    more: "more"
  },
  extensionCapabilities: {
    imageFeatures: {
      label: "Features",
      description: "Extracts and analyzes image features, attributes, and generation metadata."
    },
    imageTags: {
      label: "Tags",
      description: "Detects and generates semantic tags and labels for images."
    },
    imageEmbeddings: {
      label: "Image Embeddings",
      description: "Computes vector embeddings from images for visual similarity search."
    },
    textEmbeddings: {
      label: "Text Embeddings",
      description: "Computes vector embeddings from text prompts for semantic search."
    },
    imageGeneration: {
      label: "Image Generation",
      description: "Generates, edits, or transforms images using AI models."
    }
  },
  generation: {
    subtitle: "Generate and edit images using installed AI extensions",
    noModelsTitle: "No image generation models available",
    noModelsDescription: "Install and configure an extension with the image generation capability to start generating images.",
    openExtensionsAction: "Open extensions",
    composer: {
      modelLabel: "Model",
      modelPlaceholder: "Select an AI model",
      modelSearchPlaceholder: "Search models or extensions…",
      noModelsFound: "No matching models",
      unavailableModelWarning: "The original model \"{{modelName}}\" is no longer available. Another available model has been selected.",
      missingInputImagesWarning_one: "1 original input image is no longer available and was removed from the input slots.",
      missingInputImagesWarning_other: "{{count}} original input images are no longer available and were removed from the input slots.",
      modalityLabel: "Modality",
      outputCountLabel: "Output count",
      outputFormatLabel: "Output format",
      outputFormatPlaceholder: "Model default",
      targetRepositoryLabel: "Target repository",
      targetRepositoryPlaceholder: "Extension default repository",
      dimensionsSectionTitle: "Dimensions",
      optionalSectionTitle: "Optional",
      generateButton: "Generate",
      slotCountHint: "{{min}}–{{max}} images",
      slotCountExactHint_one: "1 image required",
      slotCountExactHint_other: "{{count}} images required",
      slotCountUpToHint_one: "Up to 1 image",
      slotCountUpToHint_other: "Up to {{count}} images"
    },
    modalities: {
      generation: "Generate",
      editing: "Edit",
      inpainting: "Inpaint",
      outpainting: "Outpaint",
      upscaling: "Upscale",
      backgroundRemoval: "Remove background"
    },
    status: {
      queued: "Queued",
      running: "Running",
      polling: "Polling",
      cancelling: "Cancelling",
      completed: "Completed",
      failed: "Failed",
      cancelled: "Cancelled"
    },
    errors: {
      invalidParameters: "Invalid parameters",
      authentication: "Authentication error",
      quota: "Quota or rate limit exceeded",
      safetyFilter: "Blocked by safety filter",
      providerError: "Provider error",
      timeout: "Timed out",
      extensionDisconnected: "Extension disconnected",
      cancelled: "Cancelled",
      internal: "Internal error",
      submitFailed: "Could not start the generation job"
    },
    stage: {
      inProgressFallback: "Generating image…",
      cancelledMessage: "This generation job was cancelled.",
      noOutputImages: "The job completed without returning any image assets."
    },
    catalog: {
      jobsCount_zero: "No generations",
      jobsCount_one: "1 generation",
      jobsCount_other: "{{count}} generations",
      newGenerationAction: "New generation",
      searchPlaceholder: "Search models, extensions, or prompts…",
      openImageDetailTooltip: "Open image details",
      clearFilters: "Clear filters",
      usageDurationSeconds: "{{seconds}} s",
      usageDurationMinutes: "{{minutes}}m {{seconds}}s",
      usageTokens: "{{input}} in / {{output}} out tokens",
      usageCredits: "{{credits}} credits",
      usageCost: "{{cost}} {{currency}}",
      scope: {
        all: "All",
        active: "Active",
        completed: "Completed",
        failed: "Failed",
        cancelled: "Cancelled"
      },
      sort: {
        model: "Model",
        duration: "Duration",
        durationDescription: "Longest first. Reverse: shortest first.",
        statusDescription: "Active first: Running, Polling, Queued, Cancelling, Completed, Failed, Cancelled. Reverse: Cancelled first."
      },
      table: {
        extension: "Extension",
        model: "Model",
        modality: "Modality",
        outputs: "Outputs",
        duration: "Duration"
      },
      filters: {
        extensionHeading: "Extension",
        extensionSearchPlaceholder: "Filter extensions",
        noMatchingExtensions: "No matching extensions",
        modelHeading: "Model",
        modelSearchPlaceholder: "Filter models",
        noMatchingModels: "No matching models",
        modalityHeading: "Modality",
        footerHint: "Filters are combined with AND. Counts show matching jobs.",
        extensionPill: "Extension: {{value}}",
        modelPill: "Model: {{value}}",
        modalityPill: "Modality: {{value}}"
      },
      menu: {
        rerun: "Re-run with parameters",
        openInDesk: "Open in Desk",
        cancel: "Cancel"
      },
      empty: {
        title: "No generations yet",
        description: "Start a new generation to create or edit images with your installed AI extensions."
      },
      emptyFiltered: {
        title: "No matching generations",
        description: "Try adjusting your search query or filters."
      },
      deleteConfirm: {
        title: "Delete generation job",
        message: "This removes the generation job from history. Generated images remain in their repository.",
        question: "Delete the generation job run with \"{{modelName}}\"?"
      }
    },
    modal: {
      newTitle: "New generation",
      rerunTitle: "Re-run generation",
      remixTitle: "Remix image",
      title: "Generate from image",
      title_one: "Generate from image",
      title_other: "Generate from {{count}} images",
      noCompatibleModelsTitle: "No compatible AI model available",
      noCompatibleModelsDescription_one: "No installed image generation model accepts this image as input.",
      noCompatibleModelsDescription_other: "No installed image generation model accepts {{count}} images in a single input slot.",
      openInDesk_one: "Open in Desk",
      openInDesk_other: "Open {{count}} images in Desk"
    },
    deskTab: {
      title_one: "Generated Image",
      title_other: "Generated Images",
      subtitle_one: "1 generated image",
      subtitle_other: "{{count}} generated images",
      detailsModel: "Model",
      detailsModality: "Modality",
      detailsOutputCount: "Output count",
      detailsOutputFormat: "Output format",
      detailsTargetRepository: "Target repository",
      detailsInputSlot: "Input slot ({{slotId}})",
      detailsInputImages_one: "1 image",
      detailsInputImages_other: "{{count}} images",
      detailsParameters: "Parameters"
    }
  },
  extensionIntent: {
    modalTitle: "{{extension}}",
    onResultSuccess: "Information has been successfully sent to the extension",
    onResultError:
      "An error occurred while sending information to the extension",
    title: "Confirmation",
    question: "Do you want to proceed?",
    onAction: "Action executed",
    settingsMessage: "You are about to be redirecting you to the extension settings.",
    repositoryMessage: "You are about to be redirecting you to a repository detail screen.",
    showImageMessage: "An image is about to be displayed.",
    showSidebarMessage: "A new sidebar is about to be opened.",
    openBrowserMessage: "Your browser is about to be opened with the '{{url}}' URL.",
    unsupportedUiIntegration: "Cannot handle a UI intent with integration '{{integration}}'"
  },
  utils: {
    timeAgo: {
      second: "{{count}} second ago",
      second_other: "{{count}} seconds ago",
      minute: "{{count}} minute ago",
      minute_other: "{{count}} minutes ago",
      hour: "{{count}} hour ago",
      hour_other: "{{count}} hours ago",
      fullDate: "{{date}}"
    }
  }
};
