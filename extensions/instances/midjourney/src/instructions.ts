import { XMLParser } from "fast-xml-parser";

import {
  boolean,
  collapsibleGroup,
  createUiContainer,
  flowing,
  GenerationParameterRole,
  imageRef,
  numberUnbounded,
  Representation,
  string,
  StringRepresentation,
  stringUrl,
  surface,
  SurfaceVariant,
  table,
  tableColumn,
  TableColumnAlign,
  tableRow,
  type TableRow,
  TextIntensity,
  Tone,
  type UiContainerClass,
  type UiElement
} from "@picteus/extension-sdk";


const MidjourneyConstants =
  {
    Author: "Author",
    CreationTime: "Creation Time",
    Description: "Description",
    DigImageGUID: "DigImageGUID",
    DigitalSourceType: "DigitalSourceType",
    XMP: "XML:com.adobe.xmp"
  } as const;


export class MidjourneyInstructions
{

  static parseAspectRatio(value: string): number
  {
    // We parse the aspect ratio from a string representation (e.g., "2:3", "16:9", or "1") into a floating-point number.
    const trimmedValue = value.trim();
    let separator: string | undefined;
    if (trimmedValue.includes(":") === true)
    {
      separator = ":";
    }
    else if (trimmedValue.includes("/") === true)
    {
      separator = "/";
    }
    else if (trimmedValue.toLowerCase().includes("x") === true)
    {
      separator = trimmedValue.includes("x") === true ? "x" : "X";
    }

    if (separator !== undefined)
    {
      const parts = trimmedValue.split(separator);
      if (parts.length === 2)
      {
        const width = parseFloat(parts[0].trim());
        const height = parseFloat(parts[1].trim());
        if (Number.isNaN(width) === false && Number.isNaN(height) === false && width > 0 && height > 0)
        {
          return width / height;
        }
      }
    }
    else
    {
      const numericValue = parseFloat(trimmedValue);
      if (Number.isNaN(numericValue) === false && numericValue > 0)
      {
        return numericValue;
      }
    }
    return Number.NaN;
  }

  static parseMetadata(metadata: Record<string, any>): MidjourneyInstructions | undefined
  {
    const creationTime = metadata[MidjourneyConstants.CreationTime];
    const author: string = metadata[MidjourneyConstants.Author];
    const description = metadata[MidjourneyConstants.Description];
    let guid: string = metadata[MidjourneyConstants.DigImageGUID];
    let source: string = metadata[MidjourneyConstants.DigitalSourceType];
    const xmp = metadata[MidjourneyConstants.XMP];
    if (xmp !== undefined)
    {
      const parser = new XMLParser({ ignoreAttributes: false });
      const document = parser.parse(xmp);
      const xmpDescription = document["x:xmpmeta"]?.["rdf:RDF"]?.["rdf:Description"];
      guid = guid ?? xmpDescription?.["@_iptcExt:DigImageGUID"];
      source = source ?? xmpDescription?.["@_iptcExt:DigitalSourceType"];
    }
    if (creationTime !== undefined && description !== undefined && guid !== undefined && source !== undefined)
    {
      return MidjourneyInstructions.parse(creationTime, author, description, guid, source);
    }
    return undefined;
  }

  static parse(creationTime: string, author: string, description: string, guid: string, source: string): MidjourneyInstructions
  {
    // console.debug(`Parsing the Midjourney description '${description}'`);
    const instructions = description.substring(0, description.indexOf(" Job ID:"));
    const space = " ";
    const tokens = instructions.split(space);
    const referenceAssetPattern = /https:\/\/s\.mj\.run\/[^\s]+/g;
    const referenceAssets = instructions.match(referenceAssetPattern) ?? undefined;
    let modelVersion: string | undefined;
    let dref: string | undefined;
    let profile: string | undefined;
    let quality: number | undefined;
    let repeat: number | undefined;
    let weird: number | undefined;
    let imageWeight: number | undefined;
    let stylize: number | undefined;
    let styleWeight: number | undefined;
    let chaos: number | undefined;
    let aspectRatio: number | undefined;
    let tile: boolean | undefined;
    let raw: boolean | undefined;
    let seed: number | undefined;
    const promptTokens: string[] = [];
    const midJourney = "Midjourney";
    const optionPrefix = "--";

    for (let index = 0; index < tokens.length; index++)
    {
      const instruction = tokens[index];
      if (instruction.startsWith(optionPrefix) === true)
      {
        // The parameters documentation is available at https://docs.midjourney.com/hc/en-us/articles/32859204029709-Parameter-List
        const option = instruction.substring(optionPrefix.length);
        if (option === "raw")
        {
          raw = true;
        }
        else if (option === "tile")
        {
          tile = true;
        }
        else
        {
          const value = tokens[++index];
          switch (option)
          {
            default:
              console.warn(`Ignoring the ${midJourney} instruction '${instruction}'`);
              break;
            case "version":
            case "v":
              modelVersion = value;
              break;
            case "dref":
              dref = value;
              break;
            case "profile":
            case "p":
            case "personalize":
              profile = value;
              break;
            case "quality":
            case "q":
              quality = parseInt(value);
              break;
            case "repeat":
            case "r":
              repeat = parseInt(value);
              break;
            case "weird":
            case "w":
              weird = parseInt(value);
              break;
            case "iw":
              imageWeight = parseInt(value);
              break;
            case "stylize":
            case "s":
              stylize = parseInt(value);
              break;
            case "sw":
              styleWeight = parseInt(value);
              break;
            case "chaos":
            case "c":
              chaos = parseInt(value);
              break;
            case "aspect":
            case "ar":
            {
              const parsedAspectRatio = MidjourneyInstructions.parseAspectRatio(value);
              if (Number.isNaN(parsedAspectRatio) === false)
              {
                aspectRatio = parsedAspectRatio;
              }
              break;
            }
            case "seed":
            case "sref":
              seed = Number.isNaN(parseInt(value)) === true ? -1 : parseInt(value);
              break;
          }
        }
      }
      else
      {
        const promptToken = instruction.replace(referenceAssetPattern, "");
        if (promptToken.length > 0)
        {
          promptTokens.push(promptToken);
        }
      }
    }
    const prompt = promptTokens.join(space);
    let url: string;
    if (guid !== undefined)
    {
      const tokens = guid.split("_");
      const urlPrefix = `https://www.midjourney.com/jobs/`;
      if (tokens.length >= 2)
      {
        url = `${urlPrefix}${tokens[0]}?index=${tokens[1]}`;
      }
      else
      {
        url = `${urlPrefix}${tokens[0]}`;
      }
    }
    return new MidjourneyInstructions(Date.parse(creationTime), guid, author, source, instructions, prompt, url, modelVersion, dref, profile, quality, repeat, weird, imageWeight, stylize, styleWeight, chaos, tile, aspectRatio, raw, seed, [ ...new Set<string>(referenceAssets) ]);
  }

  readonly creationDate: number;

  readonly guid: string;

  readonly author: string;

  readonly source: string;

  readonly command: string;

  readonly prompt: string;

  readonly url?: string;

  readonly modelVersion?: string;

  readonly dref?: string;

  readonly profile?: string;

  readonly quality?: number;

  readonly repeat?: number;

  readonly weird?: number;

  readonly imageWeight?: number;

  readonly stylize?: number;

  readonly styleWeight?: number;

  readonly chaos?: number;

  readonly aspectRatio?: number;

  readonly tile?: boolean;

  readonly raw?: boolean;

  readonly seed?: number;

  readonly referenceAssets?: string[];

  constructor(creationDate: number, guid: string, author: string, source: string, command: string, prompt: string, url?: string, modelVersion?: string, dref?: string, profile?: string, quality?: number, repeat?: number, weird?: number, imageWeight?: number, stylize?: number, styleWeight?: number, chaos?: number, tile?: boolean, aspectRatio?: number, raw?: boolean, seed?: number, referenceAssets?: string[])
  {
    this.creationDate = creationDate;
    this.guid = guid;
    this.author = author;
    this.source = source;
    this.command = command;
    this.prompt = prompt;
    this.url = url;
    this.modelVersion = modelVersion;
    this.dref = dref;
    this.profile = profile;
    this.quality = quality;
    this.repeat = repeat;
    this.weird = weird;
    this.imageWeight = imageWeight;
    this.stylize = stylize;
    this.styleWeight = styleWeight;
    this.chaos = chaos;
    this.tile = tile;
    this.aspectRatio = aspectRatio;
    this.raw = raw;
    this.seed = seed;
    this.referenceAssets = referenceAssets;
  }

  toUiContainer(): UiContainerClass
  {
    const elements: UiElement[] = [];
    const primaryRows: TableRow[] = [];
    const secondaryRows: TableRow[] = [];
    const firstColumnOptions = { modifiers: { intensity: TextIntensity.low } };
    const copiableOptions = { modifiers: { copyable: true } };
    const tokenCopiableOptions = { representation: StringRepresentation.token, modifiers: { ...copiableOptions.modifiers, monospace: true } };
    const copiableAndMultilineOptions = { ...copiableOptions, representation: StringRepresentation.multiline };

    if (this.prompt !== undefined && this.prompt.length > 0)
    {
      elements.push(
        surface(
          [ string(this.prompt, { ...copiableAndMultilineOptions, role: GenerationParameterRole.Prompt }) ],
          { title: "Prompt", variant: SurfaceVariant.plain }
        )
      );
    }

    if (this.referenceAssets !== undefined && this.referenceAssets.length > 0)
    {
      const edge = 75;
      primaryRows.push(tableRow([
        string("Reference Assets", firstColumnOptions),
        flowing(this.referenceAssets.map(referenceAsset => imageRef(referenceAsset, edge, edge, {
          radius: 5,
          openable: true
        })))
      ]));
    }

    // The command is shifted to the Details collapsible section
    if (this.command !== undefined && this.command.length > 0)
    {
      secondaryRows.push(tableRow([ string("Command", firstColumnOptions), string(this.command, copiableAndMultilineOptions) ]));
    }

    if (this.stylize !== undefined)
    {
      primaryRows.push(tableRow([ string("Stylize", firstColumnOptions), numberUnbounded(this.stylize, { ...copiableOptions, role: GenerationParameterRole.Style }) ]));
    }

    if (this.chaos !== undefined)
    {
      primaryRows.push(tableRow([ string("Chaos", firstColumnOptions), numberUnbounded(this.chaos, copiableOptions) ]));
    }

    if (this.weird !== undefined)
    {
      primaryRows.push(tableRow([ string("Weird", firstColumnOptions), numberUnbounded(this.weird, copiableOptions) ]));
    }

    if (this.quality !== undefined)
    {
      primaryRows.push(tableRow([ string("Quality", firstColumnOptions), numberUnbounded(this.quality, { ...copiableOptions, role: GenerationParameterRole.Quality }) ]));
    }

    if (this.raw !== undefined)
    {
      primaryRows.push(tableRow([ string("Raw", firstColumnOptions), boolean(this.raw, {
        representation: Representation.badge,
        trueLabel: "Raw",
        falseLabel: "Standard",
        tone: Tone.success
      }) ]));
    }

    if (this.tile !== undefined)
    {
      primaryRows.push(tableRow([ string("Tile", firstColumnOptions), boolean(this.tile, {
        representation: Representation.badge,
        trueLabel: "Tiled",
        falseLabel: "No",
        tone: Tone.success
      }) ]));
    }

    if (this.seed !== undefined && this.seed !== -1)
    {
      primaryRows.push(tableRow([ string("Seed", firstColumnOptions), string(String(this.seed), { ...copiableOptions, role: GenerationParameterRole.Seed }) ]));
    }

    if (this.profile !== undefined)
    {
      primaryRows.push(tableRow([ string("Profile", firstColumnOptions), string(this.profile, copiableOptions) ]));
    }

    if (this.imageWeight !== undefined)
    {
      primaryRows.push(tableRow([ string("Image Weight", firstColumnOptions), numberUnbounded(this.imageWeight, copiableOptions) ]));
    }

    if (this.styleWeight !== undefined)
    {
      primaryRows.push(tableRow([ string("Style Weight", firstColumnOptions), numberUnbounded(this.styleWeight, copiableOptions) ]));
    }

    if (this.dref !== undefined)
    {
      primaryRows.push(tableRow([ string("Dref", firstColumnOptions), string(this.dref, copiableOptions) ]));
    }

    if (this.repeat !== undefined)
    {
      primaryRows.push(tableRow([ string("Repeat", firstColumnOptions), numberUnbounded(this.repeat, copiableOptions) ]));
    }

    if (Math.random() > 1 && this.source !== undefined)
    {
      const isUrl = this.source.startsWith("http://") === true || this.source.startsWith("https://") === true;
      secondaryRows.push(tableRow([ string("Digital Source", firstColumnOptions), isUrl === true ? stringUrl(this.source) : string(this.source) ]));
    }

    if (this.guid !== undefined && Math.random() > 1)
    {
      secondaryRows.push(tableRow([ string("Job ID", firstColumnOptions), string(this.guid, tokenCopiableOptions) ]));
    }

    const tableOptions =
      {
        isStriped: true,
        columns:
          [
            tableColumn(),
            tableColumn({ align: TableColumnAlign.right })
          ]
      };
    if (primaryRows.length > 0)
    {
      elements.push(
        surface(
          [ table(primaryRows, tableOptions) ],
          { title: "Properties", variant: SurfaceVariant.outlined }
        )
      );
    }
    if (secondaryRows.length > 0)
    {
      const unit = secondaryRows.length === 1 ? "property" : "properties";
      elements.push(collapsibleGroup("Details",
        [
          table(secondaryRows, tableOptions)
        ],
        {
          summary: `${secondaryRows.length} ${unit}`,
          defaultExpanded: false
        }
      ));
    }

    return createUiContainer({ elements });
  }

}
