import path from "node:path";
import fs, { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

import { fdir } from "fdir";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import waitForExpect from "wait-for-expect";
import { exiftool } from "exiftool-vendored";
import HttpCodes from "http-codes";
import moment from "moment";

import { paths } from "../src/paths";
import {
  ApplicationMetadata,
  ApplicationMetadataItem,
  ExtensionIdImageEmbeddingName,
  FieldLengths,
  FileNameCollisionStrategy,
  fileWithProtocol,
  GenerationRecipe,
  Image,
  ImageEmbedding,
  ImageFeature,
  ImageFeatureFormat,
  ImageFeatureType,
  ImageFormat,
  ImageSummary,
  Repository,
  RepositoryActivityKind,
  RepositoryLocationType,
  RepositoryMode,
  RepositoryState,
  SearchCriteria,
  SearchFilter,
  SearchOriginKind,
  SearchParameters,
  SearchProperties,
  SearchPropertyRange,
  SearchRange,
  SearchRepositoriesOrigin,
  SearchSorting,
  SearchSortingProperty,
  SearchTags,
  TextualPrompt,
  toFileExtension,
  toFilePath
} from "../src/dtos/app.dtos";
import { ServiceError } from "../src/app.exceptions";
import { ApiScope } from "../src/app.guards";
import { Base, Core, Defaults } from "./base";
import { RepositoryWatcher } from "../src/services/utils/repositoryWatcher";
import { getTemporaryDirectoryPath } from "../src/services/utils/downloader";
import { EventEntity, ImageEventAction, NotifierService, RepositoryEventAction } from "../src/services/notifierService";
import { computeFormat, readApplicationMetadata, writeMetadata } from "../src/services/utils/images";
import { deepCopy } from "../src/utils";
import { ImageDeclarationManager } from "../src/threads/managers";


const { BAD_REQUEST } = HttpCodes;


describe("Repository", () =>
{

  const base = new Base(false);

  // Synchronizing a repository runs asynchronously in the background and can complete in milliseconds when handling few images. This latch temporarily pauses the background file discovery, allowing tests to deterministically verify that the repository is in the 'Synchronizing' state or that concurrent operations (such as synchronize or delete) are properly rejected while synchronization is ongoing.
  function holdSynchronization(): { release: () => void }
  {
    let releaseLatch: () => void;
    const latch = new Promise<void>(resolve =>
    {
      releaseLatch = resolve;
    });
    const originalListFiles = ImageDeclarationManager.prototype.listFiles;
    ImageDeclarationManager.prototype.listFiles = async function (this: ImageDeclarationManager, type: RepositoryLocationType, url: string): Promise<string[]>
    {
      await latch;
      return originalListFiles.call(this, type, url);
    };
    return {
      release: (): void =>
      {
        releaseLatch();
        ImageDeclarationManager.prototype.listFiles = originalListFiles;
      }
    };
  }

  const includedFileNames = [ base.imageFeeder.pngImageFileName, base.imageFeeder.jpegWithJpegExtensionImageFileName, base.imageFeeder.jpegWithJpgExtensionImageFileName, base.imageFeeder.webpWithoutMetadataImageFileName, base.imageFeeder.gifImageFileName, base.imageFeeder.avifFileName, base.imageFeeder.heifFileName ];

  const nonExistentPath = (process.platform === "win32" ? "C:" : "") + `${path.sep}non-existent${path.sep}path${path.sep}${randomUUID()}`;

  beforeAll(async () =>
  {
    await Base.beforeAll();
  });

  beforeEach(async () =>
  {
    await base.beforeEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterEach(async () =>
  {
    await base.afterEach();
  }, Core.beforeAfterTimeoutInMilliseconds);

  afterAll(async () =>
  {
    await Base.afterAll();
  });

  test.each([ RepositoryMode.Disabled, RepositoryMode.Enabled, RepositoryMode.Watching ])("Create with mode=%p", async mode =>
  {
    const newImageFileName = base.imageFeeder.pngImageFileName;
    const directoryPath = base.prepareEmptyDirectory("images", base.getWorkingDirectoryPath());
    const filePaths = (await new fdir().withFullPaths().glob("**/*").crawl(base.imageFeeder.imagesDirectoryPath).withPromise()).filter(nodePath =>
    {
      const fileName = path.basename(nodePath);
      return includedFileNames.indexOf(fileName) !== -1 && fileName !== newImageFileName;
    });
    for (const filePath of filePaths)
    {
      fs.copyFileSync(filePath, path.join(directoryPath, path.basename(filePath)));
    }

    const listener = base.registerEventListener(EventEntity.Repository, RepositoryEventAction.Created, undefined, true);
    const url = fileWithProtocol + directoryPath + "/";
    const name = "name-" + randomUUID();
    const comment = "An interesting repository";
    const synchronizationHolder = holdSynchronization();
    let repository: Repository;
    try
    {
      repository = await base.getRepositoryController().create(Defaults.locationType, url, name, comment, mode);
      expect(repository.extensionId).toBeNull();
      expect(repository.mode).toBe(mode);
      expect(repository.available).toBe(true);
      await checkActivity(repository.id, mode === RepositoryMode.Disabled ? RepositoryActivityKind.None : RepositoryActivityKind.Synchronizing);
    }
    finally
    {
      synchronizationHolder.release();
    }
    await base.waitForEvent(listener, EventEntity.Repository, RepositoryEventAction.Created, { id: repository.id });

    expect(repository.type).toBe(Defaults.locationType);
    expect(repository.url).toBe(url.substring(0, url.length - 1));
    expect(repository.name).toBe(name);
    expect(repository.comment).toBe(comment);
    const id = repository.id;
    if (mode === RepositoryMode.Disabled)
    {
      expect((await base.getRepositoryController().get(id)).state).toBe(RepositoryState.Unindexed);
      await checkActivity(repository.id, RepositoryActivityKind.None);
      const result = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id));
      expect(result.items.length).toBe(0);
      expect(result.totalCount).toBe(0);
      return;
    }

    await base.waitUntilRepositoryReady(id);
    if (mode === RepositoryMode.Watching)
    {
      await base.waitUntilRepositoryWatching(id);
    }
    await checkActivity(repository.id, mode === RepositoryMode.Watching ? RepositoryActivityKind.Watching : RepositoryActivityKind.None);

    const result = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id));
    const expectedTotalCount = includedFileNames.length - 1;
    expect(result.items.length).toBe(expectedTotalCount);
    expect(result.totalCount).toBe(expectedTotalCount);
    for (const imageSummary of result.items)
    {
      expect(imageSummary.repositoryId).toBe(id);
    }

    // We check that the repository is being watched
    const newImageFilePath = base.imageFeeder.copyImage(directoryPath, newImageFileName);
    const imageUrl = fileWithProtocol + newImageFilePath;
    if (mode === RepositoryMode.Watching)
    {
      await base.waitUntil(async () =>
      {
        try
        {
          await base.getRepositoryController().getImageByUrl(imageUrl);
          return true;
        }
        catch (error)
        {
          // The image has not been indexed yet
          return false;
        }
      });
      // We check that this is not possible to declare another repository with the same URL
      await expect(async () =>
      {
        await base.getRepositoryController().create(Defaults.locationType, url, name + "-new", undefined, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The parameter 'url' with value '${url}' is invalid because a repository with the same URL already exists`, BAD_REQUEST, base.badParameterCode));
    }
    else
    {
      await base.wait();
      await expect(async () =>
      {
        await base.getRepositoryController().getImageByUrl(imageUrl);
      }).rejects.toThrow(new ServiceError(`The parameter 'url' with value '${imageUrl}' is invalid because there is no image with id '${imageUrl}'`, BAD_REQUEST, base.badParameterCode));
    }
  }, base.largeTimeoutInMilliseconds);

  test("Create with symbolic link", async () =>
  {
    {
      // We assess with a broken directory symbolic link
      const directoryPath = path.join(base.getWorkingDirectoryPath(), "symbolic-link1");
      fs.symlinkSync(nonExistentPath, directoryPath, "dir");
      await expect(async () =>
      {
        await base.getRepositoryController().create(RepositoryLocationType.File, fileWithProtocol + directoryPath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The directory with path '${directoryPath}' is a broken symbolic link`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with a symbolic link to a file
      const directoryPath = path.join(base.getWorkingDirectoryPath(), "symbolic-link2");
      const filePath = path.join(base.getWorkingDirectoryPath(), "file");
      fs.writeFileSync(filePath, "");
      fs.symlinkSync(filePath, directoryPath, "file");
      await expect(async () =>
      {
        await base.getRepositoryController().create(RepositoryLocationType.File, fileWithProtocol + directoryPath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The directory with path '${directoryPath}' is a symbolic link pointing to the path '${filePath}' which is not a directory`, BAD_REQUEST, base.badParameterCode));
    }
    {
      // We assess with a valid directory symbolic link
      const declaredDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
      const symbolicDirectoryPath = path.join(base.getWorkingDirectoryPath(), "symbolic-link3");
      fs.symlinkSync(declaredDirectoryPath, symbolicDirectoryPath, "dir");

      await base.getRepositoryController().create(RepositoryLocationType.File, fileWithProtocol + symbolicDirectoryPath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
    }
  });

  test("Create with mapping paths", async () =>
  {
    const declaredDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const fileName = base.imageFeeder.pngImageFileName;
    base.imageFeeder.copyImage(declaredDirectoryPath, fileName);
    const symbolicDirectoryPath = path.join(base.getWorkingDirectoryPath(), "symbolic-link");
    fs.symlinkSync(declaredDirectoryPath, symbolicDirectoryPath, "dir");
    const map = new Map<string, string>();
    map.set(declaredDirectoryPath, symbolicDirectoryPath);
    paths.repositoryMappingPaths = map;

    const repository = await base.getRepositoryController().create(RepositoryLocationType.File, fileWithProtocol + symbolicDirectoryPath, Defaults.repositoryName, undefined, RepositoryMode.Watching);
    expect(repository.url).toBe(fileWithProtocol + declaredDirectoryPath);
    await base.waitUntilRepositoryReady(repository.id);
    const list = await base.getImageController().searchSummaries({});
    const summary = list.items[0];
    expect(summary.uri).toBe(fileWithProtocol + path.join(declaredDirectoryPath, fileName));
    expect(summary.url).toBe(fileWithProtocol + path.join(symbolicDirectoryPath, fileName));
  });

  test("Create with wrong parameters", async () =>
  {
    const emptyDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const url = fileWithProtocol + emptyDirectoryPath;

    {
      const name = "";
      await expect(async () =>
      {
        await base.getRepositoryController().create(Defaults.locationType, url, name, undefined, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The parameter 'name' with value '${name}' is invalid because it is empty`, BAD_REQUEST, base.badParameterCode));
    }
    {
      const name = "0".repeat(FieldLengths.l128 + 1);
      await expect(async () =>
      {
        await base.getRepositoryController().create(Defaults.locationType, url, name, undefined, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The parameter 'name' with value '${name}' is invalid because it exceeds 128 characters`, BAD_REQUEST, base.badParameterCode));
    }

    {
      const comment = "";
      await expect(async () =>
      {
        await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, comment, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The parameter 'comment' with value '${comment}' is invalid because it is empty`, BAD_REQUEST, base.badParameterCode));
    }
    {
      const comment = "0".repeat(FieldLengths.l1k + 1);
      await expect(async () =>
      {
        await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, comment, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The parameter 'comment' with value '${comment}' is invalid because it exceeds 1024 characters`, BAD_REQUEST, base.badParameterCode));
    }
    {
      await expect(async () =>
      {
        await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, undefined, undefined as unknown as RepositoryMode);
      }).rejects.toThrow(new ServiceError(`The 'mode' parameter is missing`, BAD_REQUEST, base.badParameterCode));
    }
    {
      const directoryPath = nonExistentPath;
      await expect(async () =>
      {
        await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + directoryPath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The directory with path '${directoryPath}' does not exist`, BAD_REQUEST, base.badParameterCode));
    }
    {
      const filePath = path.join(emptyDirectoryPath, "file");
      fs.writeFileSync(filePath, "");
      await expect(async () =>
      {
        await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + filePath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
      }).rejects.toThrow(new ServiceError(`The node with path '${filePath}' is not a directory`, BAD_REQUEST, base.badParameterCode));
    }
  });

  test("Create with same name", async () =>
  {
    const emptyDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const repository = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + base.prepareEmptyDirectory("first", emptyDirectoryPath), Defaults.repositoryName, undefined, RepositoryMode.Enabled);
    await base.waitUntilRepositoryReady(repository.id);
    const newRepository = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + base.prepareEmptyDirectory("second", emptyDirectoryPath), repository.name, undefined, RepositoryMode.Enabled);
    expect(newRepository.id).not.toBe(repository.id);
  });

  test("Create with same directory prefix", async () =>
  {
    const emptyDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const prefix = "prefix";
    const firstDirectoryName = `${prefix}`;
    const firstDirectoryPath = base.prepareEmptyDirectory(firstDirectoryName, emptyDirectoryPath);
    const secondDirectoryName = `${prefix}Long`;
    const secondSubDirectoryName = "Second";
    const secondDirectoryPath = base.prepareEmptyDirectory(secondSubDirectoryName, base.prepareEmptyDirectory(secondDirectoryName, emptyDirectoryPath));
    await base.waitUntilRepositoryReady((await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + firstDirectoryPath, firstDirectoryName, undefined, RepositoryMode.Enabled)).id);
    await base.waitUntilRepositoryReady((await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + secondDirectoryPath, secondSubDirectoryName, undefined, RepositoryMode.Enabled)).id);
  });

  test("Create with nested URL", async () =>
  {
    const emptyDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const subDirectoryName = "sub";
    const subDirectoryPath = base.prepareEmptyDirectory(subDirectoryName, emptyDirectoryPath);
    const url = fileWithProtocol + emptyDirectoryPath;
    const repository = await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName + randomUUID(), undefined, RepositoryMode.Enabled);
    await base.waitUntilRepositoryReady(repository.id);
    const subUrl = fileWithProtocol + subDirectoryPath;
    await expect(async () =>
    {
      await base.getRepositoryController().create(Defaults.locationType, subUrl, Defaults.repositoryName + randomUUID(), undefined, RepositoryMode.Enabled);
    }).rejects.toThrow(new ServiceError(`The parameter 'url' with value '${subUrl}' is invalid because the already existing repository with id '${repository.id}' and URL '${repository.url}' is in conflict with it`, BAD_REQUEST, base.badParameterCode));
    {
      const otherDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName + "-bis", base.getWorkingDirectoryPath());
      const otherRepository = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + otherDirectoryPath, Defaults.repositoryName + randomUUID(), undefined, RepositoryMode.Enabled);
      await base.waitUntilRepositoryReady(otherRepository.id);
    }
  });

  test("Update", async () =>
  {
    let repository = await base.prepareEmptyRepository();

    {
      // We assess with invalid parameters
      const invalidName = "a".repeat(FieldLengths.l128 + 1);
      await expect(async () =>
      {
        await base.getRepositoryController().update(repository.id, invalidName);
      }).rejects.toThrow(new ServiceError(`The parameter 'name' with value '${invalidName}' is invalid because it exceeds 128 characters`, BAD_REQUEST, base.badParameterCode));
    }

    {
      // We assess with valid parameters
      const names = [ `${repository.name}-updated`, undefined ];
      const comments = [ `${repository.comment}-updated`, undefined ];
      for (const name of names)
      {
        for (const comment of comments)
        {
          const listener = base.registerEventListener(EventEntity.Repository, RepositoryEventAction.Updated, undefined, true);
          const updatedRepository = await base.getRepositoryController().update(repository.id, name, comment);
          expect(updatedRepository.name).toBe(name === undefined ? repository.name : name);
          expect(updatedRepository.comment).toBe(comment === undefined ? repository.comment : comment);
          repository = updatedRepository;
          await base.waitForEvent(listener, EventEntity.Repository, RepositoryEventAction.Updated, { id: repository.id });
        }
      }
    }
  });

  test("Ensure", async () =>
  {
    paths.repositoriesDirectoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName);
    const extension1 = await base.prepareExtension("extension1");
    const extension2 = await base.prepareExtension("extension2");
    const extension1PolicyContext = Base.createExtensionPolicyContext(extension1.manifest.id, [ ApiScope.RepositoryEnsure ]);

    // We verify that when an extension ensures a repository, the repository gets attached to that extension at creation time
    const repository = await base.getRepositoryController().ensure(extension1PolicyContext, extension1.manifest.id, "name", "comment");
    expect(repository.extensionId).toBe(extension1.manifest.id);
    expect(repository.mode).toBe(RepositoryMode.Watching);
    await base.waitUntilRepositoryReady(repository.id);
    await base.waitUntilRepositoryWatching(repository.id);

    // We verify that another call causes no change
    const updatedRepository = await base.getRepositoryController().ensure(Base.allPolicyContext, extension1.manifest.id, "updatedName", "updatedComment");
    expect(updatedRepository.id).toBe(repository.id);
    expect(updatedRepository.name).toBe(repository.name);
    expect(updatedRepository.comment).toBe(repository.comment);

    // We verify that an extension cannot ensure a repository attached to another extension
    await expect(base.getRepositoryController().ensure({
        extensionId: extension2.manifest.id,
        scopes: [ ApiScope.RepositoryEnsure ]
      },
      extension1.manifest.id,
      "name3",
      undefined
    )).rejects.toThrow("Mismatching API secret and extension identifiers");
  });

  test("List repositories", async () =>
  {
    const directory1Path = base.prepareEmptyDirectory("repo1", base.getWorkingDirectoryPath());
    const repository1 = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + directory1Path, "b", undefined, RepositoryMode.Enabled);
    await base.waitUntilRepositoryReady(repository1.id);
    const directory2Path = base.prepareEmptyDirectory("repo2", base.getWorkingDirectoryPath());
    const repository2 = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + directory2Path, "a", undefined, RepositoryMode.Enabled);
    await base.waitUntilRepositoryReady(repository2.id);
    const repositories = await base.getRepositoryController().list();
    expect(repositories[0].id).toBe(repository2.id);
    expect(repositories[1].id).toBe(repository1.id);
  });

  test("2 repositories", async () =>
  {
    const name1 = "repo1";
    const name2 = "repo2";
    await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, name1, RepositoryMode.Watching);
    await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName, name2, RepositoryMode.Watching);
    // There was a suspicion that when 2 repositories were created in watch mode, the test fixture was dangling
  });

  test("Search", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory("images", base.getWorkingDirectoryPath());
    const specialImageFilePath = path.join(directoryPath, base.imageFeeder.pngImageFileName);
    const filePaths = (await new fdir().withFullPaths().glob("**/*").filter(nodePath =>
    {
      const fileName = path.basename(nodePath);
      return fileName !== path.basename(specialImageFilePath) && includedFileNames.indexOf(fileName) !== -1;
    }).crawl(base.imageFeeder.imagesDirectoryPath).withPromise());
    for (const filePath of filePaths)
    {
      const imageFilePath = path.join(directoryPath, path.basename(filePath));
      fs.copyFileSync(filePath, imageFilePath);
    }
    await base.imageFeeder.prepareComfyUiImage(specialImageFilePath);
    const repository = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + directoryPath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
    await base.waitUntilRepositoryReady(repository.id);

    {
      const list = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria([ ImageFormat.JPEG ])));
      const count = 2;
      expect(list.items.length).toBe(count);
      expect(list.totalCount).toBe(count);
    }
    {
      const mapFunction = (summary: ImageSummary): string => summary.name;
      {
        const result = await base.getImageController().searchSummaries(new SearchParameters(
          new SearchFilter(new SearchCriteria([ ImageFormat.JPEG ]), new SearchRepositoriesOrigin([ repository.id ]), new SearchSorting(SearchSortingProperty.Name))));
        expect(result.items.map(mapFunction)).toEqual(result.items.map(mapFunction).sort());
      }
      {
        const list = await base.getImageController().searchSummaries(new SearchParameters(
          new SearchFilter(new SearchCriteria([ ImageFormat.JPEG ]), new SearchRepositoriesOrigin([ repository.id ]), new SearchSorting(SearchSortingProperty.Name, false))));
        expect(list.items.map(mapFunction)).toEqual(list.items.map(mapFunction).sort().reverse());
      }
    }
    {
      const list = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria([ ImageFormat.PNG ])));
      const count = 1;
      expect(list.items.length).toBe(count);
      expect(list.totalCount).toBe(count);
    }
    {
      const list = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria(undefined, {
          text: "Dali",
          inName: true,
          inFeatures: false,
          inMetadata: false
        })
      ));
      const count = 1;
      expect(list.items.length).toBe(count);
      expect(list.totalCount).toBe(count);
    }
    {
      const list = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria(undefined, undefined, undefined, undefined)));
      const count = 7;
      expect(list.items.length).toBe(count);
      expect(list.totalCount).toBe(count);
    }
    {
      const take = 2;
      const list = await base.getImageController().searchSummaries(new SearchParameters(new SearchFilter(new SearchCriteria([ ImageFormat.PNG, ImageFormat.JPEG, ImageFormat.WEBP, ImageFormat.GIF ]), new SearchRepositoriesOrigin([ repository.id ])), undefined, new SearchRange(take)));
      expect(list.items.length).toBe(take);
      expect(list.totalCount).toBe(5);
    }
    {
      // We assess the tags
      const extension = await base.prepareExtension();
      const commandTag = "tag";
      const specificTagPrefix = "specific";
      let summaries: ImageSummary[];
      {
        summaries = (await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id))).items;
        let index = 0;
        for (const summary of summaries)
        {
          await base.getImageController().setTags(Base.allPolicyContext, summary.id, extension.manifest.id, [ commandTag, `${specificTagPrefix}${index++}` ]);
        }
      }
      expect((await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria(undefined, undefined, new SearchTags([ commandTag ]))))).items.length).toBe(summaries.length);
      expect((await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria(undefined, undefined, new SearchTags([ "inexistentTag" ]))))).items.length).toBe(0);
      for (let index = 0; index < summaries.length; index++)
      {
        const summary = summaries[index];
        const list = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria(undefined, undefined, new SearchTags([ `${specificTagPrefix}${index}` ]))));
        expect(list.items.length).toBe(1);
        expect(list.items[0].id).toBe(summary.id);
      }
    }
    {
      // We assess the properties
      const list = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id));

      interface Case
      {
        readonly property: string;
        readonly groupBy: (summary: ImageSummary) => number;
        readonly factory: (minimum: number | undefined, maximum: number | undefined) => SearchProperties;
      }

      const cases: Case[] =
        [
          {
            property: "width",
            groupBy: (summary: ImageSummary) => summary.dimensions.width,
            factory: (minimum: number | undefined, maximum: number | undefined) => new SearchProperties(new SearchPropertyRange(minimum, maximum))
          },
          {
            property: "height",
            groupBy: (summary: ImageSummary) => summary.dimensions.height,
            factory: (minimum: number | undefined, maximum: number | undefined) => new SearchProperties(undefined, new SearchPropertyRange(minimum, maximum))
          },
          {
            property: "weightInBytes",
            groupBy: (summary: ImageSummary) => summary.sizeInBytes,
            factory: (minimum: number | undefined, maximum: number | undefined) => new SearchProperties(undefined, undefined, new SearchPropertyRange(minimum, maximum))
          },
          {
            property: "creationDate",
            groupBy: (summary: ImageSummary) => summary.creationDate,
            factory: (minimum: number | undefined, maximum: number | undefined) => new SearchProperties(undefined, undefined, undefined, new SearchPropertyRange(minimum, maximum))
          },
          {
            property: "modificationDate",
            groupBy: (summary: ImageSummary) => summary.modificationDate,
            factory: (minimum: number | undefined, maximum: number | undefined) => new SearchProperties(undefined, undefined, undefined, undefined, new SearchPropertyRange(minimum, maximum))
          }
        ];
      for (const aCase of cases)
      {
        const perFacetSummariesMap = Object.groupBy(list.items, summary => aCase.groupBy(summary).toString());
        const increasingFacets = Object.keys(perFacetSummariesMap).sort();
        const sum = increasingFacets.reduce((previousValue, facet) => previousValue + perFacetSummariesMap[facet]!.length, 0);
        for (const facet of increasingFacets)
        {
          const facetAsNumber = Number.parseInt(facet);
          const withFacetNumber = perFacetSummariesMap[facet]!.length;
          expect((await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria(undefined, undefined, undefined, undefined, aCase.factory(facetAsNumber, facetAsNumber))))).items.length).toBe(withFacetNumber);
          const lowerFacets = increasingFacets.filter(facet => Number.parseInt(facet) <= facetAsNumber);
          const lessThanOrEqualToSum = lowerFacets.reduce((previousValue, facet) => previousValue + perFacetSummariesMap[facet]!.length, 0);
          expect((await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria(undefined, undefined, undefined, undefined, aCase.factory(undefined, facetAsNumber))))).items.length).toBe(lessThanOrEqualToSum);
          expect((await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id, new SearchCriteria(undefined, undefined, undefined, undefined, aCase.factory(facetAsNumber, undefined))))).items.length).toBe(sum - lessThanOrEqualToSum + withFacetNumber);
        }
      }
    }
  });

  test("getFeatureNames", async () =>
  {
    const { images } = await base.prepareRepositoryWithImages([ base.imageFeeder.pngImageFileName, base.imageFeeder.jpegWithJpegExtensionImageFileName, base.imageFeeder.webpWithoutMetadataImageFileName ]);
    const extension1 = await base.prepareExtension("extension1");
    const extension2 = await base.prepareExtension("extension2");
    const commonImages = [ images[0], images[1] ];
    const featureName = "string";
    for (const image of commonImages)
    {
      await base.getImageController().setFeatures(Base.allPolicyContext, image.id, extension1.manifest.id, [ new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, featureName, "string"), new ImageFeature(ImageFeatureType.OTHER, ImageFeatureFormat.FLOAT, "float", 3.14) ]);
      await base.getImageController().setFeatures(Base.allPolicyContext, image.id, extension2.manifest.id, [ new ImageFeature(ImageFeatureType.ANNOTATION, ImageFeatureFormat.STRING, featureName, "string"), new ImageFeature(ImageFeatureType.METADATA, ImageFeatureFormat.JSON, undefined, JSON.stringify({ key: "value" })) ]);
    }
    await base.getImageController().setFeatures(Base.allPolicyContext, images[2].id, extension1.manifest.id, [ new ImageFeature(ImageFeatureType.IDENTITY, ImageFeatureFormat.INTEGER, "integer", 42) ]);

    const featureNames = await base.getRepositoryController().getFeatureNames();
    expect(featureNames.length).toEqual(4);
    const sortedFeatureNames = featureNames.sort((featureName1, featureName2) => featureName1.id.localeCompare(featureName2.id));
    expect(sortedFeatureNames).toEqual(featureNames);
  });

  test("getTags", async () =>
  {
    const { images } = await base.prepareRepositoryWithImages([ base.imageFeeder.pngImageFileName, base.imageFeeder.jpegWithJpegExtensionImageFileName, base.imageFeeder.webpWithoutMetadataImageFileName ]);
    const extension1 = await base.prepareExtension("extension1");
    const extension2 = await base.prepareExtension("extension2");
    const commonImages = [ images[0], images[1] ];
    for (const image of commonImages)
    {
      await base.getImageController().setTags(Base.allPolicyContext, image.id, extension1.manifest.id, [ "tag1", image.id ]);
      await base.getImageController().setTags(Base.allPolicyContext, image.id, extension2.manifest.id, [ "tag2", image.name ]);
    }
    await base.getImageController().setTags(Base.allPolicyContext, images[2].id, extension1.manifest.id, []);

    const tags = await base.getRepositoryController().getTags();
    expect(tags.length).toEqual(commonImages.length * 2 + 2);
    const sortedTags = tags.sort((tag1, tag2) => tag1.id.localeCompare(tag2.id));
    expect(sortedTags).toEqual(tags);
  });

  test("getEmbeddingsNames", async () =>
  {
    const { images } = await base.prepareRepositoryWithImages([ base.imageFeeder.pngImageFileName, base.imageFeeder.jpegWithJpegExtensionImageFileName ]);
    const image1Id = images[0].id;
    const image2Id = images[1].id;
    const extension1 = await base.prepareExtension("extension1");
    const extension2 = await base.prepareExtension("extension2");
    const embedding1 = "embedding1";
    const embedding2 = "embedding2";
    const embedding3 = "embedding3";
    const embeddingValue = [ 1, 2, 3 ];
    await base.getImageController().setEmbeddings(Base.allPolicyContext, image1Id, extension1.manifest.id, [ new ImageEmbedding(embedding1, embeddingValue), new ImageEmbedding(embedding2, embeddingValue) ]);
    await base.getImageController().setEmbeddings(Base.allPolicyContext, image2Id, extension1.manifest.id, [ new ImageEmbedding(embedding3, embeddingValue) ]);
    await base.getImageController().setEmbeddings(Base.allPolicyContext, image1Id, extension2.manifest.id, [ new ImageEmbedding(embedding1, embeddingValue) ]);

    const embeddingsNames = await base.getRepositoryController().getEmbeddingsNames();
    const expectedNames: ExtensionIdImageEmbeddingName[] =
      [
        { extensionId: extension1.manifest.id, name: embedding1 },
        { extensionId: extension1.manifest.id, name: embedding2 },
        { extensionId: extension1.manifest.id, name: embedding3 },
        { extensionId: extension2.manifest.id, name: embedding1 }
      ];
    expect(embeddingsNames.length).toEqual(expectedNames.length);

    const sorter = (embeddingName1: ExtensionIdImageEmbeddingName, embeddingName2: ExtensionIdImageEmbeddingName): number =>
    {
      const result = embeddingName1.extensionId.localeCompare(embeddingName2.extensionId);
      if (result !== 0)
      {
        return result;
      }
      return embeddingName1.name.localeCompare(embeddingName2.name);
    };
    const sortedEmbeddingsNames: ExtensionIdImageEmbeddingName[] = embeddingsNames.sort(sorter);
    const expectedEmbeddingNames: ExtensionIdImageEmbeddingName[] = expectedNames.sort(sorter);
    expect(sortedEmbeddingsNames).toEqual(expectedEmbeddingNames);
  });

  test("Image renamed", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory("images", base.getWorkingDirectoryPath());
    const imageFilePath = base.imageFeeder.copyImage(directoryPath, base.imageFeeder.pngImageFileName);
    const repository = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + directoryPath, Defaults.repositoryName, undefined, RepositoryMode.Watching);
    await base.waitUntilRepositoryReady(repository.id);
    await base.waitUntilRepositoryWatching(repository.id);
    const result = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id));
    expect(result.items.length).toBe(1);
    const imageSummary = result.items[0];

    const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Renamed, undefined, true);
    const newFilePath = path.join(path.join(imageFilePath, ".."), `${path.basename(imageFilePath)}.${toFileExtension(imageSummary.format)}`);
    fs.renameSync(imageFilePath, newFilePath);
    await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.Renamed, { id: imageSummary.id });
  });

  test("Synchronize", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const preexistingFilePath = path.join(directoryPath, base.imageFeeder.pngImageFileName);
    const newlyAddedFilePath = path.join(directoryPath, "a.file.with.dots.jpeg");
    await base.imageFeeder.prepareComfyUiImage(preexistingFilePath);

    const url = fileWithProtocol + directoryPath;
    const synchronizationHolder = holdSynchronization();
    let repository: Repository;
    try
    {
      repository = await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
      await checkActivity(repository.id, RepositoryActivityKind.Synchronizing);

      const id = repository.id;
      await expect(async () =>
      {
        await base.getRepositoryController().synchronize(id);
      }).rejects.toThrow(new ServiceError(`The repository with id '${id}' is already synchronizing`, BAD_REQUEST, base.badParameterCode));
    }
    finally
    {
      synchronizationHolder.release();
    }

    const id = repository.id;
    let preexistingImage: Image | undefined;
    {
      await base.waitUntilRepositoryReady(id);
      const result = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(id));
      preexistingImage = await base.getImageController().get(result.items[0].id);
    }
    {
      // We add a file
      const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Created, undefined, true);
      fs.copyFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName), newlyAddedFilePath);
      const secondSynchronizationHolder = holdSynchronization();
      try
      {
        await base.getRepositoryController().synchronize(id);
        await checkActivity(id, RepositoryActivityKind.Synchronizing);
      }
      finally
      {
        secondSynchronizationHolder.release();
      }
      await base.waitUntilRepositoryReady(id);
      await checkActivity(id, RepositoryActivityKind.None);

      const result = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(id));
      expect(result.items.length).toBe(2);
      await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.Created, { id: (result.items.find(imageSummary => imageSummary.url === fileWithProtocol + newlyAddedFilePath))!.id });
    }
    {
      // We delete a file
      const extensionId = "extensionId";
      // We introduce fake embeddings for a supposedly existing extension
      await base.getVectorDatabaseAccessor().setEmbeddings(preexistingImage.id, id, extensionId, [ {
        id: "default",
        values: [ 1, 2, 3 ]
      } ]);
      const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Deleted, undefined, true);
      fs.rmSync(preexistingFilePath);
      await base.getRepositoryController().synchronize(id);
      await base.waitUntilRepositoryReady(id);
      const result = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(id));
      expect(result.items.length).toBe(1);
      await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.Deleted, { id: preexistingImage.id });
      expect(await base.getVectorDatabaseAccessor().getEmbeddings(preexistingImage.id, extensionId)).toEqual([]);
    }
    {
      // We update a file and change its metadata
      const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Updated, undefined, true);
      const filePath = newlyAddedFilePath;
      const accessDate = fs.statSync(filePath).atime;
      const exifDate = new Date();
      exifDate.setMilliseconds(0);
      const momentObject = moment(exifDate);
      const exifDateValue = momentObject.format("YYYY:MM:DD HH:mm:ss");
      // See https://exiftool.org/TagNames/EXIF.html
      const exifDateOffset = `${momentObject.utcOffset() < 0 ? "-" : ""}${(momentObject.utcOffset() / 60).toString().padStart(2, "0")}:${(momentObject.utcOffset() % 60).toString().padStart(2, "0")}`;
      const metadata =
        {
          0x9003: exifDateValue,
          0x9011: exifDateOffset
        };
      fs.writeFileSync(filePath, await writeMetadata(filePath, ImageFormat.JPEG, metadata));
      const now = new Date();
      if (process.platform === "linux")
      {
        // Because, on Linux, the precision is at the level of the second
        now.setMilliseconds(0);
      }
      fs.utimesSync(filePath, accessDate, now);
      await base.getRepositoryController().synchronize(id);
      await base.waitUntilRepositoryReady(id);
      const result = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(id));
      const image = await base.getImageController().get(result.items[0].id);
      expect(image.fileDates.modificationDate).toBe(now.getTime());
      expect(image.modificationDate).toBeGreaterThan(now.getTime());
      expect(image.metadata.exif).toBeDefined();
      const exif = JSON.parse(image.metadata.exif!);
      expect(exif["DateTimeOriginal"]).toBe(exifDate.toISOString());
      expect(exif["OffsetTimeOriginal"]).toBe(exifDateOffset);
      await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.Updated, { id: image.id });
    }
  }, base.largeTimeoutInMilliseconds);

  test("Watch", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const preexistingFilePath = base.imageFeeder.copyImage(directoryPath, base.imageFeeder.pngImageFileName);
    const newlyAddedFilePath = path.join(directoryPath, "a.file.with.dots.jpeg");

    const url = fileWithProtocol + directoryPath;
    const repository = await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, undefined, RepositoryMode.Enabled);

    const id = repository.id;
    await base.waitUntilRepositoryReady(id);
    const modeListener = base.registerEventListener(EventEntity.Repository, RepositoryEventAction.Mode, RepositoryMode.Watching, true);
    const updatedRepository = await base.getRepositoryController().setMode(id, RepositoryMode.Watching);
    expect(updatedRepository.mode).toBe(RepositoryMode.Watching);
    await base.waitForEvent(modeListener, EventEntity.Repository, RepositoryEventAction.Mode, { id }, RepositoryMode.Watching);
    await checkActivity(id, RepositoryActivityKind.Watching);

    let newlyAddedImageSummary: ImageSummary;
    {
      // We add a file
      const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Created, undefined, true);
      fs.copyFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName), newlyAddedFilePath);
      newlyAddedImageSummary = await base.waitUntilImage(id, newlyAddedFilePath, true);
      await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.Created, { id: newlyAddedImageSummary.id });
    }
    {
      // We delete a file
      const preexistingImage = await base.getRepositoryController().getImageByUrl(fileWithProtocol + preexistingFilePath);
      const extensionId = "extensionId";
      // We introduce fake embeddings for a supposedly existing extension
      await base.getVectorDatabaseAccessor().setEmbeddings(preexistingImage.id, id, extensionId, [ {
        id: "default",
        values: [ 1, 2, 3 ]
      } ]);
      const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Deleted, undefined, true);
      const imageSummary = await base.waitUntilImage(id, preexistingFilePath, false, () =>
      {
        fs.rmSync(preexistingFilePath);
      });
      await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.Deleted, { id: imageSummary.id });
      expect(await base.getVectorDatabaseAccessor().getEmbeddings(preexistingImage.id, extensionId)).toEqual([]);
    }
    {
      // We update a file
      const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Updated, undefined, true);
      // We ensure the timestamp is strictly in the future to avoid sub-second or filesystem resolution collisions
      const futureDate = new Date(Math.max(Date.now(), newlyAddedImageSummary.fileDates.modificationDate) + 2_000);
      if (process.platform === "linux")
      {
        futureDate.setMilliseconds(0);
      }
      fs.utimesSync(newlyAddedFilePath, futureDate, futureDate);

      await base.waitUntil(async () => (await base.getImageController().get(newlyAddedImageSummary.id)).fileDates.modificationDate !== newlyAddedImageSummary.fileDates.modificationDate);

      const image = await base.getImageController().get(newlyAddedImageSummary.id);
      expect(image.modificationDate).toBeGreaterThan(newlyAddedImageSummary.modificationDate);
      expect(image.fileDates.modificationDate).toBeGreaterThan(newlyAddedImageSummary.modificationDate);
      expect(image.creationDate).toBe(newlyAddedImageSummary.creationDate);
      expect(image.fileDates.creationDate).toBe(newlyAddedImageSummary.fileDates.creationDate);
      await base.waitForEvent(listener, EventEntity.Image, ImageEventAction.Updated, { id: image.id });
    }
  }, base.largeTimeoutInMilliseconds);

  test("startOrStop", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const url = fileWithProtocol + directoryPath;
    const repository = await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, undefined, RepositoryMode.Watching);
    const id = repository.id;
    await base.waitUntilRepositoryReady(id);
    await base.waitUntilRepositoryWatching(id);

    await base.getRepositoryController().startOrStop(true);

    // We add a file
    await base.addImage(repository.id, base.imageFeeder.jpegWithJpegExtensionImageFileName);

    await base.getRepositoryController().startOrStop(false);
    expect(RepositoryWatcher.get(id)).toBeUndefined();
  });

  test("resume indexing", async () =>
  {
    const { repository } = await base.prepareRepositoryWithImage(base.imageFeeder.jpegWithJpegExtensionImageFileName);
    // We stop the repositories
    await base.getRepositoryController().startOrStop(false);
    // We indicate that it is indexing
    await base.getRegularDatabaseProvider().repositories.update({
      where: { id: repository.id },
      data:
        {
          state: RepositoryState.Indexing
        }
    });
    // We resume them
    await base.getRepositoryController().startOrStop(true);
    // And we make sure that it becomes ready again
    await base.waitUntilRepositoryReady(repository.id);
  });

  test("unavailable", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const url = fileWithProtocol + directoryPath;
    const repository = await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
    const id = repository.id;
    await base.waitUntilRepositoryReady(id);

    const newDirectoryPath = directoryPath + "-renamed";
    {
      await base.restart(async () =>
      {
        fs.renameSync(directoryPath, newDirectoryPath);
      });
      const reloadedRepository = await base.getRepositoryController().get(repository.id);
      expect(reloadedRepository.available).toEqual(false);
      expect(reloadedRepository.state).toEqual(RepositoryState.Ready);
      const activities = await base.getRepositoryController().activities();
      expect(activities.length).toEqual(1);
      expect(activities[0].id).toEqual(id);
      expect(activities[0].kind).toEqual(RepositoryActivityKind.None);
      const serviceError = new ServiceError(`The repository with id '${repository.id}' is not available`, BAD_REQUEST, base.badParameterCode);
      await base.expectAllToReject(
        [
          () => base.getRepositoryController().storeImage(repository.id, "name", undefined, undefined, undefined, undefined, undefined, undefined, fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName))),
          () => base.getRepositoryController().synchronize(repository.id),
          () => base.getRepositoryController().setMode(repository.id, RepositoryMode.Watching)
        ],
        serviceError
      );
      // We verify that disabling an unavailable repository succeeds
      const disabledListener = base.registerEventListener(EventEntity.Repository, RepositoryEventAction.Mode, RepositoryMode.Disabled, true);
      const disabledRepository = await base.getRepositoryController().setMode(repository.id, RepositoryMode.Disabled);
      expect(disabledRepository.mode).toEqual(RepositoryMode.Disabled);
      expect(disabledRepository.available).toEqual(false);
      await base.waitForEvent(disabledListener, EventEntity.Repository, RepositoryEventAction.Mode, { id: repository.id }, RepositoryMode.Disabled);
      // We verify that re-enabling an unavailable repository while its directory is still missing fails
      await expect(async () =>
      {
        await base.getRepositoryController().setMode(repository.id, RepositoryMode.Enabled);
      }).rejects.toThrow(serviceError);
    }
    {
      await base.restart(async () =>
      {
        fs.renameSync(newDirectoryPath, directoryPath);
      });
      const reloadedRepository = await base.getRepositoryController().get(repository.id);
      expect(reloadedRepository.available).toEqual(true);
      expect(reloadedRepository.state).toEqual(RepositoryState.Ready);
      expect(reloadedRepository.mode).toEqual(RepositoryMode.Disabled);
      const enabledRepository = await base.getRepositoryController().setMode(repository.id, RepositoryMode.Enabled);
      expect(enabledRepository.mode).toEqual(RepositoryMode.Enabled);
    }
  });

  test("setMode with wrong conditions", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());

    const url = fileWithProtocol + directoryPath;
    const repository = await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
    const id = repository.id;
    await base.waitUntilRepositoryReady(id);

    // We try to change mode or store an image into a repository while it is synchronizing
    const synchronizationHolder = holdSynchronization();
    try
    {
      await base.getRepositoryController().synchronize(id);
      await base.expectAllToReject(
        [
          () => base.getRepositoryController().setMode(id, RepositoryMode.Watching),
          () => base.getRepositoryController().storeImage(id, "name", undefined, undefined, undefined, undefined, undefined, undefined, fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName)))
        ],
        new ServiceError(`The repository with id '${id}' is synchronizing`, BAD_REQUEST, base.badParameterCode)
      );
    }
    finally
    {
      synchronizationHolder.release();
    }

    await base.waitUntilRepositoryReady(id);
    // We verify that setting the same mode throws a bad parameter error
    const modeListener = base.registerEventListener(EventEntity.Repository, RepositoryEventAction.Mode, undefined, true);
    await expect(async () =>
    {
      await base.getRepositoryController().setMode(id, RepositoryMode.Enabled);
    }).rejects.toThrow(new ServiceError(`The parameter 'mode' with value '${RepositoryMode.Enabled}' is invalid because the repository with id '${id}' is already in this mode`, BAD_REQUEST, base.badParameterCode));
    expect(modeListener).toHaveBeenCalledTimes(0);
  });

  test("Watch and synchronize", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    const url = fileWithProtocol + directoryPath;
    const repository = await base.getRepositoryController().create(Defaults.locationType, url, Defaults.repositoryName, undefined, RepositoryMode.Enabled);

    const id = repository.id;
    await base.waitUntilRepositoryReady(id);
    await base.getRepositoryController().setMode(id, RepositoryMode.Watching);

    // We verify that synchronization succeeds while watching...
    await base.getRepositoryController().synchronize(id);
    await base.waitUntilRepositoryReady(id);
    // We verify that watching resumes after synchronization and can be stopped
    await base.getRepositoryController().setMode(id, RepositoryMode.Enabled);
  });

  test("Disabled repository lifecycle and filtering", async () =>
  {
    const {
      repository: repository1,
      images: images1
    } = await base.prepareRepositoryWithImages([ base.imageFeeder.pngImageFileName, base.imageFeeder.jpegWithJpegExtensionImageFileName ], "repository1", RepositoryMode.Watching);
    const { images: images2 } = await base.prepareRepositoryWithImages([ base.imageFeeder.webpWithoutMetadataImageFileName ], "repository2", RepositoryMode.Enabled);
    const extension = await base.prepareExtension("extension1");
    const image1 = images1[0];
    const image2 = images2[0];

    await base.getImageController().setTags(Base.allPolicyContext, image1.id, extension.manifest.id, [ "repo1Tag" ]);
    await base.getImageController().setTags(Base.allPolicyContext, image2.id, extension.manifest.id, [ "repo2Tag" ]);
    await base.getImageController().setFeatures(Base.allPolicyContext, image1.id, extension.manifest.id, [ new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, "repo1Feature", "value1") ]);
    await base.getImageController().setFeatures(Base.allPolicyContext, image2.id, extension.manifest.id, [ new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, "repo2Feature", "value2") ]);
    await base.getImageController().setEmbeddings(Base.allPolicyContext, image1.id, extension.manifest.id, [ new ImageEmbedding("repo1Embedding", [ 1, 0, 0 ]) ]);
    await base.getImageController().setEmbeddings(Base.allPolicyContext, image2.id, extension.manifest.id, [ new ImageEmbedding("repo2Embedding", [ 0, 1, 0 ]) ]);

    // We disable repository1
    const disabledListener = base.registerEventListener(EventEntity.Repository, RepositoryEventAction.Mode, RepositoryMode.Disabled, true);
    const disabledRepository1 = await base.getRepositoryController().setMode(repository1.id, RepositoryMode.Disabled);
    expect(disabledRepository1.mode).toBe(RepositoryMode.Disabled);
    expect(RepositoryWatcher.get(repository1.id)).toBeUndefined();
    await base.waitForEvent(disabledListener, EventEntity.Repository, RepositoryEventAction.Mode, { id: repository1.id }, RepositoryMode.Disabled);
    await checkActivity(repository1.id, RepositoryActivityKind.None);

    const disabledError = new ServiceError(`The repository with id '${repository1.id}' is disabled`, BAD_REQUEST, base.badParameterCode);

    // We verify that repository write operations and single-image operations on disabled repository1 fail
    await base.expectAllToReject(
      [
        () => base.getRepositoryController().synchronize(repository1.id),
        () => base.getRepositoryController().renameImage(repository1.id, image1.id, "newName", undefined, undefined),
        () => base.getRepositoryController().storeImage(repository1.id, "newImage", undefined, undefined, undefined, undefined, undefined, undefined, fs.readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.gifImageFileName))),
        () => base.getRepositoryController().getImageByUrl(image1.url),
        () => base.getImageController().get(image1.id),
        () => base.getImageController().getMetadata(image1.id),
        () => base.getImageController().getAllTags(image1.id),
        () => base.getImageController().getAllFeatures(image1.id),
        () => base.getImageController().getAllEmbeddings(image1.id),
        () => base.getImageController().setTags(Base.allPolicyContext, image1.id, extension.manifest.id, [ "otherTag" ])
      ],
      disabledError
    );

    // We verify that search operations exclude disabled repository1
    const allSearchResult = await base.getImageController().searchSummaries({});
    expect(allSearchResult.totalCount).toBe(1);
    expect(allSearchResult.items.map(item => item.id)).toEqual([ image2.id ]);
    const repository1SearchResult = await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository1.id));
    expect(repository1SearchResult.totalCount).toBe(0);

    // We verify that aggregations exclude disabled repository1
    const tags = await base.getRepositoryController().getTags();
    expect(tags.map(tag => tag.value)).toEqual([ "repo2Tag" ]);
    const features = await base.getRepositoryController().getFeatureNames();
    expect(features.map(feature => feature.name)).toEqual([ "repo2Feature" ]);
    const embeddingsNames = await base.getRepositoryController().getEmbeddingsNames();
    expect(embeddingsNames).toEqual([ { extensionId: extension.manifest.id, name: "repo2Embedding" } ]);

    // We re-enable repository1 and verify that visibility is restored immediately since it is already Ready
    const enabledListener = base.registerEventListener(EventEntity.Repository, RepositoryEventAction.Mode, RepositoryMode.Enabled, true);
    const reenabledRepository1 = await base.getRepositoryController().setMode(repository1.id, RepositoryMode.Enabled);
    expect(reenabledRepository1.mode).toBe(RepositoryMode.Enabled);
    expect(reenabledRepository1.state).toBe(RepositoryState.Ready);
    await base.waitForEvent(enabledListener, EventEntity.Repository, RepositoryEventAction.Mode, { id: repository1.id }, RepositoryMode.Enabled);

    const restoredSearchResult = await base.getImageController().searchSummaries({});
    expect(restoredSearchResult.totalCount).toBe(3);
    const restoredImage1 = await base.getImageController().get(image1.id);
    expect(restoredImage1.id).toBe(image1.id);
  }, base.largeTimeoutInMilliseconds);

  test("Delete", async () =>
  {
    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    base.imageFeeder.copyImage(directoryPath, base.imageFeeder.pngImageFileName);
    const synchronizationHolder = holdSynchronization();
    let repositoryId: string;
    try
    {
      const repository = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + directoryPath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
      repositoryId = repository.id;
      await expect(async () =>
      {
        await base.getRepositoryController().delete(repositoryId);
      }).rejects.toThrow(new ServiceError(`Cannot delete a repository which is synchronizing`, BAD_REQUEST, base.badParameterCode));
    }
    finally
    {
      synchronizationHolder.release();
    }
    await base.waitUntilRepositoryReady(repositoryId);
    const imageSummary = (await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repositoryId))).items[0];

    const extension = await base.prepareExtension();
    await base.getImageController().setTags(Base.allPolicyContext, imageSummary.id, extension.manifest.id, [ "tag" ]);
    await base.getImageController().setFeatures(Base.allPolicyContext, imageSummary.id, extension.manifest.id, [ new ImageFeature(ImageFeatureType.CAPTION, ImageFeatureFormat.STRING, "name", "string") ]);
    await base.getImageController().setEmbeddings(Base.allPolicyContext, imageSummary.id, extension.manifest.id, [ new ImageEmbedding("default", [ 1, 2, 3 ]) ]);
    const filter =
      {
        criteria: { formats: [ ImageFormat.PNG ] },
        origin:
          {
            kind: SearchOriginKind.Repositories,
            ids: [ repositoryId ]
          }
      };
    const collection = await base.getCollectionController().create("name", undefined, filter);

    const repositoryListener = base.registerEventListener(EventEntity.Repository, RepositoryEventAction.Deleted, undefined, true);
    const imageListener = base.registerEventListener(EventEntity.Image, ImageEventAction.Deleted);
    await base.getRepositoryController().delete(repositoryId);

    expect((await base.getImageController().searchSummaries({})).items.length).toBe(0);
    expect((await base.getRegularDatabaseProvider().imageMetadata.findMany()).length).toBe(0);
    expect((await base.getRegularDatabaseProvider().imageTag.findMany()).length).toBe(0);
    expect((await base.getRegularDatabaseProvider().imageFeature.findMany()).length).toBe(0);
    expect(await base.getVectorDatabaseAccessor().getEmbeddings(imageSummary.id, extension.manifest.id)).toEqual([]);
    {
      // We check that the repository has been removed from the collection, leaving the rest of the filter intact
      const updatedCollection = await base.getCollectionController().get(collection.id);
      expect(updatedCollection.filter.origin?.ids).toEqual([]);
      expect(updatedCollection.filter.criteria).toEqual(filter.criteria);
    }
    await base.waitForEvent(imageListener, EventEntity.Image, ImageEventAction.Deleted, { id: imageSummary.id });
    base.expectEvent(repositoryListener, EventEntity.Repository, RepositoryEventAction.Deleted, { id: repositoryId });

    await expect(async () =>
    {
      await base.getRepositoryController().delete(repositoryId);
    }).rejects.toThrow(new ServiceError(`The parameter 'id' with value '${repositoryId}' is invalid because there is no repository with that identifier`, BAD_REQUEST, base.badParameterCode));
  });

  test("Get nonexistent", async () =>
  {
    const directoryPath = nonExistentPath;
    await expect(async () =>
    {
      await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + directoryPath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
    }).rejects.toThrow(new ServiceError(`The directory with path '${directoryPath}' does not exist`, BAD_REQUEST, base.badParameterCode));
  });

  test("Notify", async () =>
  {
    const started = "started";
    const stopped = "stopped";
    const events: string[] = [];
    const values: object[] = [];
    const commonListener = (event: string, value: object): Promise<void> =>
    {
      events.push(event);
      values.push(value);
      return Promise.resolve();
    };
    const notifierService = base.getNotifierService();
    const listeners =
      [
        notifierService.on(EventEntity.Repository, RepositoryEventAction.Created, undefined, commonListener),
        notifierService.on(EventEntity.Repository, RepositoryEventAction.Synchronize, started, commonListener),
        notifierService.on(EventEntity.Repository, RepositoryEventAction.Synchronize, stopped, commonListener)
      ];

    const directoryPath = base.prepareEmptyDirectory(Defaults.emptyDirectoryName, base.getWorkingDirectoryPath());
    let repositoryId: string;
    try
    {
      const repository = await base.getRepositoryController().create(Defaults.locationType, fileWithProtocol + directoryPath, Defaults.repositoryName, undefined, RepositoryMode.Enabled);
      repositoryId = repository.id;
      await base.waitUntilRepositoryReady(repositoryId);
    }
    finally
    {
      for (const listener of listeners)
      {
        listener.off();
      }
    }

    await waitForExpect(() =>
    {
      expect(events.length).toBe(3);
    });
    expect(events[0]).toBe(EventEntity.Repository + NotifierService.delimiter + RepositoryEventAction.Created);
    expect(events[1]).toBe(EventEntity.Repository + NotifierService.delimiter + RepositoryEventAction.Synchronize + NotifierService.stateDelimiter + started);
    expect(events[2]).toBe(EventEntity.Repository + NotifierService.delimiter + RepositoryEventAction.Synchronize + NotifierService.stateDelimiter + stopped);
    for (const value of values)
    {
      expect(value).toEqual({ id: repositoryId });
    }
  });

  test("Rename image", async () =>
  {
    const {
      repository,
      images: [ image, secondImage ]
    } = await base.prepareRepositoryWithImages([
      base.imageFeeder.pngImageFileName,
      base.imageFeeder.pngWithDescriptionImageFileName
    ]);
    const fileDirectoryPath = path.dirname(toFilePath(image.url));

    {
      // We assess with invalid parameters
      {
        // We assess with an invalid file name without extension
        const namesWithoutExtension = [ "path/name" ];
        for (const nameWithoutExtension of namesWithoutExtension)
        {
          await expect(async () =>
          {
            await base.getRepositoryController().renameImage(repository.id, image.id, nameWithoutExtension, undefined, undefined);
          }).rejects.toThrow(new ServiceError(`The parameter 'nameWithoutExtension' with value '${nameWithoutExtension}' is invalid because it contains illegal characters`, BAD_REQUEST, base.badParameterCode));
        }
      }
      {
        // We assess with an invalid directory relative path
        {
          const relativeDirectoryPaths = [ "/", "/file", "/path/file" ];
          for (const relativeDirectoryPath of relativeDirectoryPaths)
          {
            await expect(async () =>
            {
              await base.getRepositoryController().renameImage(repository.id, image.id, "newName", relativeDirectoryPath, undefined);
            }).rejects.toThrow(new ServiceError(`The parameter 'relativeDirectoryPath' with value '${relativeDirectoryPath}' is invalid because it starts with a '/'`, BAD_REQUEST, base.badParameterCode));
          }
        }
        {
          const relativeDirectoryPaths = [ "..", "name/../..", "name/path/../../../other/path", `../${path.basename(fileDirectoryPath)}/directory` ];
          for (const relativeDirectoryPath of relativeDirectoryPaths)
          {
            await expect(async () =>
            {
              await base.getRepositoryController().renameImage(repository.id, image.id, "newName", relativeDirectoryPath, undefined);
            }).rejects.toThrow(new ServiceError(`The parameter 'relativeDirectoryPath' with value '${relativeDirectoryPath}' is invalid because it is a traversal path pointing to a location higher that the repository's on the file system`, BAD_REQUEST, base.badParameterCode));
          }
        }
      }
      {
        // We assess with an invalid collision strategy
        await expect(async () =>
        {
          await base.getRepositoryController().renameImage(repository.id, image.id, "newName", undefined, "invalid" as FileNameCollisionStrategy);
        }).rejects.toThrow(new ServiceError("The parameter 'collisionStrategy' with value 'invalid' is invalid because it is not a valid enum value", BAD_REQUEST, base.badParameterCode));
      }
    }
    {
      // We assess with valid parameters
      const fileExtension = path.extname(image.name);
      {
        const namesWithoutExtension = [ "newName", ".newName", "newName.dot", "newNameWith'" ];
        for (const nameWithoutExtension of namesWithoutExtension)
        {
          const renamedImage = await base.getRepositoryController().renameImage(repository.id, image.id, nameWithoutExtension, undefined, undefined);
          const newFileName = nameWithoutExtension + fileExtension;
          expect(renamedImage.name).toEqual(newFileName);
          expect(renamedImage.url).toEqual(fileWithProtocol + path.join(fileDirectoryPath, newFileName));
        }
      }
      {
        const relativeDirectoryPaths = [ "path\\directory1", "path/directory2", "path/../directory3", "path\\..\\directory4" ];
        const nameWithoutExtension = "name";
        for (const relativeDirectoryPath of relativeDirectoryPaths)
        {
          const renamedImage = await base.getRepositoryController().renameImage(repository.id, image.id, nameWithoutExtension, relativeDirectoryPath, undefined);
          const newFileName = nameWithoutExtension + fileExtension;
          expect(renamedImage.name).toEqual(newFileName);
          expect(renamedImage.url).toEqual(fileWithProtocol + path.resolve(fileDirectoryPath, relativeDirectoryPath, newFileName));
        }
      }
      {
        // We assess collision strategies
        const targetName = "renamed-target";
        await base.getRepositoryController().renameImage(repository.id, image.id, targetName, undefined, undefined);

        // Default collisionStrategy ("fail") rejects when a file with the same name already exists
        await expect(async () =>
        {
          await base.getRepositoryController().renameImage(repository.id, secondImage.id, targetName, undefined, undefined);
        }).rejects.toThrow(new ServiceError("There is already a file with the same name in the repository", BAD_REQUEST, base.badParameterCode));

        // Explicit "fail" rejects
        await expect(async () =>
        {
          await base.getRepositoryController().renameImage(repository.id, secondImage.id, targetName, undefined, FileNameCollisionStrategy.Fail);
        }).rejects.toThrow(new ServiceError("There is already a file with the same name in the repository", BAD_REQUEST, base.badParameterCode));

        // Same-path rename still rejects even with "rename"
        await expect(async () =>
        {
          await base.getRepositoryController().renameImage(repository.id, image.id, targetName, undefined, FileNameCollisionStrategy.Rename);
        }).rejects.toThrow(new ServiceError("The image file path is the same as the current one", BAD_REQUEST, base.badParameterCode));

        // Explicit "rename" auto-suffixes on collision
        const renamedSecondImage = await base.getRepositoryController().renameImage(repository.id, secondImage.id, targetName, undefined, FileNameCollisionStrategy.Rename);
        expect(renamedSecondImage.name).toBe(`${targetName}-2${fileExtension}`);
        expect(renamedSecondImage.url).toBe(`${repository.url}/${targetName}-2${fileExtension}`);
      }
    }
  });

  test("Store image", async () =>
  {
    const extension = await base.prepareExtension();
    const {
      repository,
      image: existingImage
    } = await base.prepareRepositoryWithImage(base.imageFeeder.pngImageFileName);
    const noUserCommentBuffer = readFileSync(path.join(base.imageFeeder.imagesDirectoryPath, base.imageFeeder.jpegWithJpegExtensionImageFileName));

    {
      // We assess with invalid values
      {
        const nameWithoutExtension = "../file";
        await expect(async () =>
        {
          await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, undefined, undefined, undefined, undefined, undefined, undefined, noUserCommentBuffer);
        }).rejects.toThrow(new ServiceError(`The parameter 'nameWithoutExtension' with value '${nameWithoutExtension}' is invalid because it contains illegal characters`, BAD_REQUEST, base.badParameterCode));
      }
      {
        const relativeDirectoryPath = "..";
        await expect(async () =>
        {
          await base.getRepositoryController().storeImage(repository.id, undefined, relativeDirectoryPath, undefined, undefined, undefined, undefined, undefined, noUserCommentBuffer);
        }).rejects.toThrow(new ServiceError(`The parameter 'relativeDirectoryPath' with value '${relativeDirectoryPath}' is invalid because it is a traversal path pointing to a location higher that the repository's on the file system`, BAD_REQUEST, base.badParameterCode));
      }
      {
        await expect(async () =>
        {
          await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, undefined, undefined, undefined, undefined, Buffer.alloc(base.imageMaximumBinaryWeightInBytes + 1));
        }).rejects.toThrow(new ServiceError(`The provided image exceeds the maximum allowed binary weight of ${base.imageMaximumBinaryWeightInBytes} bytes`, BAD_REQUEST, base.badParameterCode));
      }
    }

    const withUserCommentFilePath = path.join(base.getWorkingDirectoryPath(), `image-${randomUUID()}`);
    await base.imageFeeder.prepareAutomatic1111Image(withUserCommentFilePath);
    const withUserCommentBuffer = readFileSync(withUserCommentFilePath);
    const withDescriptionBuffer = base.imageFeeder.readImage(base.imageFeeder.pngWithDescriptionImageFileName);
    const webpBuffer = base.imageFeeder.readImage(base.imageFeeder.webpWithoutMetadataImageFileName);
    const avifBuffer = base.imageFeeder.readImage(base.imageFeeder.avifFileName);
    const heifBuffer = base.imageFeeder.readImage(base.imageFeeder.heifFileName);
    const gifBuffer = base.imageFeeder.readImage(base.imageFeeder.gifImageFileName);
    const buffers = [ noUserCommentBuffer, withUserCommentBuffer, withDescriptionBuffer, webpBuffer, avifBuffer, heifBuffer, gifBuffer ];
    const metadataArray = [ undefined, new ApplicationMetadata([ new ApplicationMetadataItem(extension.manifest.id, new GenerationRecipe(2, [], new TextualPrompt("prompt"))) ]), new ApplicationMetadata([ new ApplicationMetadataItem(extension.manifest.id, { key: "value" }) ]) ];

    {
      // We assess with metadata referring to an unexisting extension
      const extensionId = "inexistent";
      await expect(async () =>
      {
        await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, JSON.stringify(new ApplicationMetadata([ new ApplicationMetadataItem(extensionId, {}) ])), undefined, undefined, undefined, noUserCommentBuffer);
      }).rejects.toThrow(new ServiceError(`The parameter 'applicationMetadata.items[0]' with value '${extensionId}' is invalid because that extension is not installed`, BAD_REQUEST, base.badParameterCode));
    }

    let imagesCount = 1;
    let index = 0;
    for (const buffer of buffers)
    {
      for (const metadata of metadataArray)
      {
        const stringifiedMetadata = JSON.stringify(metadata);
        const parentImageId = existingImage.id;
        const sourceUrl = "https://i.pinimg.com/736x/ff/6e/fc/ff6efca1dbea44c34bc18614a3cc5320.jpg";
        const inceptionDate = new Date();
        if (process.platform === "linux")
        {
          // Because, on Linux, the precision is at the level of the second
          inceptionDate.setMilliseconds(0);
        }
        const inceptionDateMilliseconds = inceptionDate.getTime();
        const imageFormat = await computeFormat(buffer);
        const suffix = `-${imageFormat}-${metadata === undefined ? "no" : "with"}-metadata-${index++}`;
        const nameWithoutExtension = `nameWithoutExtension${suffix}`;
        const fileName = nameWithoutExtension + "." + toFileExtension(imageFormat);
        const pathSeparator = path.sep;
        {
          const bufferFilePath = path.join(getTemporaryDirectoryPath(), "image");
          fs.writeFileSync(bufferFilePath, buffer);
          const originalTags = deepCopy(await exiftool.read(bufferFilePath));
          const originalApplicationMetadata = await readApplicationMetadata(buffer, imageFormat);
          expect(originalApplicationMetadata).toBeUndefined();
          const listener = base.registerEventListener(EventEntity.Image, ImageEventAction.Created, undefined, true);
          const image = await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, undefined, undefined, stringifiedMetadata, parentImageId, sourceUrl, inceptionDateMilliseconds, buffer);
          base.expectEvent(listener, EventEntity.Image, ImageEventAction.Created, { id: image.id });
          imagesCount++;
          expect(image.repositoryId).toBe(repository.id);
          expect(image.format).toBe(imageFormat);
          expect(image.name).toBe(fileName);
          expect(image.url).toBe(`${repository.url}${pathSeparator}${fileName}`);
          expect(image.sourceUrl).toBe(sourceUrl);
          expect(image.parentId).toBe(parentImageId);
          expect((await base.getImageController().searchSummaries(SearchParameters.withRepositoryIdAndSearchCriteria(repository.id))).totalCount).toBe(imagesCount);
          const storedImageFilePath = toFilePath(image.url);
          const fileDescriptor = fs.openSync(storedImageFilePath, "r");
          try
          {
            const stats = fs.fstatSync(fileDescriptor);
            expect(stats.mtime).toEqual(inceptionDate);
            expect(stats.birthtime).toEqual(inceptionDate);
          }
          finally
          {
            fs.close(fileDescriptor);
          }
          const newApplicationMetadata = await readApplicationMetadata(fs.readFileSync(storedImageFilePath), imageFormat);
          expect(newApplicationMetadata).toEqual(metadata);
          const newTags = deepCopy(await exiftool.read(storedImageFilePath));
          const isExifFormat = imageFormat === ImageFormat.JPEG || imageFormat === ImageFormat.WEBP || imageFormat === ImageFormat.AVIF || imageFormat === ImageFormat.HEIF;
          const picteusTag = imageFormat === ImageFormat.PNG ? "Picteus" : (isExifFormat === true ? "TargetPrinter" : undefined);
          if (metadata !== undefined && picteusTag !== undefined)
          {
            expect(newTags[picteusTag]).toEqual(JSON.stringify(isExifFormat === true ? { picteus: metadata } : metadata));
          }
          const toIgnoreTags =
            [
              "Directory",
              "FileName",
              "FileSize",
              "SourceFile",
              "FileModifyDate",
              "FileInodeChangeDate",
              "FileAccessDate",
              "CreationTime",
              "ProfileDateTime",
              "ExifByteOrder",
              "FileType",
              "WebP_Flags",
              "MediaDataSize",
              "MediaDataOffset"
            ];
          if (picteusTag !== undefined)
          {
            toIgnoreTags.push(picteusTag);
          }
          for (const tag of toIgnoreTags)
          {
            delete originalTags[tag];
            delete newTags[tag];
          }
          expect(newTags).toEqual(originalTags);
        }
        {
          const relativeDirectoryPath = `relative${pathSeparator}path`;
          const image = await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, relativeDirectoryPath, undefined, stringifiedMetadata, parentImageId, sourceUrl, inceptionDateMilliseconds, buffer);
          imagesCount++;
          expect(image.repositoryId).toBe(repository.id);
          expect(image.format).toBe(imageFormat);
          expect(image.url).toBe(`${repository.url}${pathSeparator}${relativeDirectoryPath}${pathSeparator}${fileName}`);
          expect(image.name).toBe(nameWithoutExtension + "." + toFileExtension(imageFormat));
        }
        {
          const image = await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, stringifiedMetadata, parentImageId, sourceUrl, inceptionDateMilliseconds, buffer);
          imagesCount++;
          expect(image.repositoryId).toBe(repository.id);
          expect(image.format).toBe(imageFormat);
          expect(image.url).toBe(`${repository.url}${pathSeparator}${image.name}`);
          expect(image.name.startsWith("image-")).toBeTruthy();
        }

        await expect(async () =>
        {
          await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, undefined, FileNameCollisionStrategy.Fail, stringifiedMetadata, parentImageId, sourceUrl, inceptionDateMilliseconds, buffer);
        }).rejects.toThrow(new ServiceError(`The parameter 'nameWithoutExtension' with value '${nameWithoutExtension}' is invalid because a file with the same name already exists in the repository`, BAD_REQUEST, base.badParameterCode));

        await expect(async () =>
        {
          await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, stringifiedMetadata, parentImageId, sourceUrl, inceptionDateMilliseconds, Buffer.from("dummyString"));
        }).rejects.toThrow(new ServiceError("The provided file is not a supported image. Reason: 'Unable to parse the image metadata. Reason: 'Input buffer contains unsupported image format''", BAD_REQUEST, base.badParameterCode));
      }
    }
  }, base.xxLargeTimeoutInMilliseconds);

  test("Store image collision strategy", async () =>
  {
    const repository = await base.prepareEmptyRepository();
    const buffer = base.imageFeeder.readImage(base.imageFeeder.pngImageFileName);
    const nameWithoutExtension = "collision-test";

    const firstImage = await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, undefined, undefined, undefined, undefined, undefined, undefined, buffer);
    expect(firstImage.name).toBe(`${nameWithoutExtension}.png`);
    expect(firstImage.url).toBe(`${repository.url}/${nameWithoutExtension}.png`);

    // Default collisionStrategy ("rename") auto-suffixes on duplicate file names
    const secondImage = await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, undefined, undefined, undefined, undefined, undefined, undefined, buffer);
    expect(secondImage.id).not.toBe(firstImage.id);
    expect(secondImage.name).toBe(`${nameWithoutExtension}-2.png`);
    expect(secondImage.url).toBe(`${repository.url}/${nameWithoutExtension}-2.png`);

    // Explicit "rename" increments the suffix
    const thirdImage = await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, undefined, FileNameCollisionStrategy.Rename, undefined, undefined, undefined, undefined, buffer);
    expect(thirdImage.id).not.toBe(secondImage.id);
    expect(thirdImage.name).toBe(`${nameWithoutExtension}-3.png`);
    expect(thirdImage.url).toBe(`${repository.url}/${nameWithoutExtension}-3.png`);

    // Explicit "fail" rejects when a file with the same name already exists
    await expect(async () =>
    {
      await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, undefined, FileNameCollisionStrategy.Fail, undefined, undefined, undefined, undefined, buffer);
    }).rejects.toThrow(new ServiceError(`The parameter 'nameWithoutExtension' with value '${nameWithoutExtension}' is invalid because a file with the same name already exists in the repository`, BAD_REQUEST, base.badParameterCode));

    // Invalid collisionStrategy value is rejected
    await expect(async () =>
    {
      await base.getRepositoryController().storeImage(repository.id, nameWithoutExtension, undefined, "invalid" as FileNameCollisionStrategy, undefined, undefined, undefined, undefined, buffer);
    }).rejects.toThrow(new ServiceError("The parameter 'collisionStrategy' with value 'invalid' is invalid because it is not a valid enum value", BAD_REQUEST, base.badParameterCode));
  }, base.largeTimeoutInMilliseconds);

  test("Application metadata", async () =>
  {
    const extension1 = await base.prepareExtension("id1");
    const extension2 = await base.prepareExtension("id2");
    const repository = await base.prepareEmptyRepository();
    const item1 = new ApplicationMetadataItem(extension1.manifest.id, new GenerationRecipe(2, [ "model1" ], new TextualPrompt("prompt1")));
    const item1Second = new ApplicationMetadataItem(extension1.manifest.id, { step: 2 });
    const item2 = new ApplicationMetadataItem(extension2.manifest.id, { key: "value" });

    const imageFileNames =
      [
        base.imageFeeder.jpegWithJpegExtensionImageFileName,
        base.imageFeeder.pngImageFileName,
        base.imageFeeder.webpWithoutMetadataImageFileName,
        base.imageFeeder.avifFileName,
        base.imageFeeder.heifFileName,
        base.imageFeeder.gifImageFileName
      ];
    for (const imageFileName of imageFileNames)
    {
      const imageBuffer = base.imageFeeder.readImage(imageFileName);
      const image = await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, JSON.stringify(new ApplicationMetadata([ item1, item1Second ])), undefined, undefined, undefined, imageBuffer);
      const storedBuffer = fs.readFileSync(toFilePath(image.url));
      const newImage = await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, JSON.stringify(new ApplicationMetadata([ item2 ])), undefined, undefined, undefined, storedBuffer);
      const mergedBuffer = fs.readFileSync(toFilePath(newImage.url));
      const applicationMetadata = await readApplicationMetadata(mergedBuffer, newImage.format);
      expect(applicationMetadata).toEqual(new ApplicationMetadata([ item1, item1Second, item2 ]));

      // Re-storing with another item for extension1 appends it while preserving all previously stored items
      const item1Third = new ApplicationMetadataItem(extension1.manifest.id, new GenerationRecipe(2, [ "model1-v2" ], new TextualPrompt("prompt1-updated")));
      const appendedImage = await base.getRepositoryController().storeImage(repository.id, undefined, undefined, undefined, JSON.stringify(new ApplicationMetadata([ item1Third ])), undefined, undefined, undefined, mergedBuffer);
      const appendedMetadata = await readApplicationMetadata(fs.readFileSync(toFilePath(appendedImage.url)), appendedImage.format);
      expect(appendedMetadata).toEqual(new ApplicationMetadata([ item1, item1Second, item2, item1Third ]));
    }
  }, base.xLargeTimeoutInMilliseconds);

  async function checkActivity(repositoryId: string, kind: RepositoryActivityKind): Promise<void>
  {
    await waitForExpect(async () =>
    {
      const activities = await base.getRepositoryController().activities();
      const repositoryActivity = activities.find(activity => activity.id === repositoryId);
      expect(repositoryActivity).toBeDefined();
      expect(repositoryActivity!.kind).toEqual(kind);
    });
  }

});
