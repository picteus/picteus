import {
  collapsibleGroup,
  createUiContainer,
  dimensions,
  GenerationParameterRole,
  type GenerationRecipe,
  type GenerationRecipePrompt,
  Helper,
  numberUnbounded,
  PromptKind,
  string,
  StringRepresentation,
  surface,
  SurfaceVariant,
  table,
  tableColumn,
  TableColumnAlign,
  tableRow,
  type TableRow,
  TextIntensity,
  type UiContainer,
  type UiElement
} from "@picteus/extension-sdk";

import { type CivitaiAspectRatio, type CivitaiImage, type CivitaiImageMeta } from "./civitaiClient.js";


export interface CitivaiImageData
{

  readonly image: CivitaiImage;
  readonly prompts:
    {
      readonly positive?: string;
      readonly negative?: string;
    };
  readonly postId?: number;
  readonly recipe: GenerationRecipe;
  readonly uiContainer?: UiContainer;

}

export class CivitaiAnalyzer
{

  computeData(image: CivitaiImage): CitivaiImageData
  {
    const modelTags: string[] = [];
    for (const model of [ image.basemodel, image.baseModel ])
    {
      if (model !== undefined && model !== null)
      {
        modelTags.push(model);
      }
    }
    const meta: CivitaiImageMeta | undefined = image.meta === undefined ? undefined : (image.meta.meta !== undefined ? image.meta.meta : image.meta);
    if (meta)
    {
      if ("models" in meta)
      {
        modelTags.push(...meta["models"]);
      }
      if ("Model" in meta)
      {
        modelTags.push(meta["Model"]);
      }
      if ("baseModel" in meta)
      {
        modelTags.push(meta["baseModel"]);
      }
    }
    const aspectRatio = this.extractRecipeAspectRatio(meta, image);
    const sanitizedModelTags = modelTags.map(tag => tag.replaceAll(" ", "_"));
    let prompt: GenerationRecipePrompt;
    let uiContainer: UiContainer | undefined;
    if (meta)
    {
      if ("comfy" in meta)
      {
        const comfy: string | undefined = meta["comfy"] as string;
        let value: { [key: string]: any; };
        if (comfy === undefined)
        {
          value = meta;
        }
        else
        {
          const parseJSObject = (code: string): Record<string, any> =>
          {
            return Function(`"use strict"; return (${code});`)();
          };
          try
          {
            value = parseJSObject(comfy);
            uiContainer = undefined;
          }
          catch (error)
          {
            value = meta;
            uiContainer = this.toUiContainer(meta, { hasRecipeAspectRatio: aspectRatio !== undefined });
          }
        }
        prompt = { kind: PromptKind.Instructions, value };
      }
      else
      {
        if (Object.keys(meta).length === 1 && meta.prompt)
        {
          prompt = { kind: PromptKind.Textual, text: meta.prompt };
          uiContainer = undefined;
        }
        else
        {
          prompt = { kind: PromptKind.Instructions, value: meta };
          uiContainer = this.toUiContainer(meta, { hasRecipeAspectRatio: aspectRatio !== undefined });
        }
      }
    }
    else
    {
      prompt = { kind: PromptKind.Instructions, value: image };
      uiContainer = undefined;
    }
    return {
      image,
      prompts: { positive: meta?.prompt, negative: meta?.negativePrompt },
      postId: image.postId,
      recipe: {
        schemaVersion: Helper.GENERATION_RECIPE_SCHEMA_VERSION,
        id: image.id.toString(10),
        url: image.url,
        inceptionDate: image.createdAt === undefined ? undefined : Date.parse(image.createdAt),
        author: image.username,
        modelTags: sanitizedModelTags,
        aspectRatio,
        prompt
      },
      uiContainer
    };
  }

  toUiContainer(meta: CivitaiImageMeta, options?: { readonly hasRecipeAspectRatio?: boolean }): UiContainer
  {
    const elements: UiElement[] = [];
    const primaryRows: TableRow[] = [];
    const secondaryRows: TableRow[] = [];
    const firstColumnOptions = { modifiers: { intensity: TextIntensity.low } };
    const copyableOptions = { modifiers: { copyable: true } };
    const tokenCopyableOptions = { representation: StringRepresentation.token, modifiers: { ...copyableOptions.modifiers, monospace: true } };
    const multilineOptions = { ...copyableOptions, representation: StringRepresentation.multiline };
    const commonTableOptions =
      {
        isStriped: true,
        columns:
          [
            tableColumn(),
            tableColumn({ align: TableColumnAlign.right })
          ]
      };
    const hasRecipeAspectRatio = options?.hasRecipeAspectRatio ?? (this.extractRecipeAspectRatio(meta) !== undefined);

    const promptElement = this.formatText(meta.prompt, { ...multilineOptions, role: GenerationParameterRole.Prompt });
    if (promptElement !== undefined)
    {
      elements.push(surface([ promptElement ], { title: "Prompt", variant: SurfaceVariant.plain }));
    }

    // Primary generation parameters in defined display order
    const primaryFieldDefinitions: ReadonlyArray<{
      readonly keys: readonly (keyof CivitaiImageMeta & string)[];
      readonly label: string;
      readonly format: (value: unknown, record: Record<string, unknown>) => UiElement | undefined;
    }> =
      [
        {
          keys: [ "negativePrompt" ],
          label: "Negative Prompt",
          format: (value: unknown): UiElement | undefined =>
          {
            return this.formatText(value, { ...multilineOptions, role: GenerationParameterRole.NegativePrompt });
          }
        },
        {
          keys: [ "Model", "model" ],
          label: "Model",
          format: (value: unknown): UiElement | undefined =>
          {
            return this.formatIdentifier(value, copyableOptions);
          }
        },
        {
          keys: [ "baseModel", "basemodel" ],
          label: "Base Model",
          format: (value: unknown, record: Record<string, unknown>): UiElement | undefined =>
          {
            const modelName = record["Model"] ?? record["model"];
            return typeof value === "string" && value.trim().length > 0 && value !== modelName
              ? string(value.trim(), copyableOptions)
              : undefined;
          }
        },

        {
          keys: [ "sampler", "Sampler" ],
          label: "Sampler",
          format: (value: unknown): UiElement | undefined =>
          {
            return this.formatText(value, { ...copyableOptions, role: GenerationParameterRole.Sampler });
          }
        },
        {
          keys: [ "steps" ],
          label: "Steps",
          format: (value: unknown): UiElement | undefined =>
          {
            return this.formatInteger(value, { ...copyableOptions, role: GenerationParameterRole.InferenceSteps });
          }
        },
        {
          keys: [ "cfgScale" ],
          label: "CFG Scale",
          format: (value: unknown): UiElement | undefined =>
          {
            return this.formatFloat(value, { ...copyableOptions, role: GenerationParameterRole.GuidanceScale });
          }
        },
        {
          keys: [ "seed" ],
          label: "Seed",
          format: (value: unknown): UiElement | undefined =>
          {
            return value !== null && value !== undefined && value !== -1
              ? string(String(value), { ...copyableOptions, role: GenerationParameterRole.Seed })
              : undefined;
          }
        },
        {
          keys: [ "width", "height", "aspectRatio" ],
          label: "Dimensions",
          format: (propertyValue: unknown, record: Record<string, unknown>): UiElement | undefined =>
          {
            const aspectRatioRecord = typeof record["aspectRatio"] === "object" && record["aspectRatio"] !== null ? (record["aspectRatio"] as Record<string, unknown>) : undefined;
            const rawWidth = record["width"] ?? aspectRatioRecord?.["width"];
            const rawHeight = record["height"] ?? aspectRatioRecord?.["height"];
            if (rawWidth === null || rawWidth === undefined || rawHeight === null || rawHeight === undefined)
            {
              return undefined;
            }

            const width = typeof rawWidth === "number" ? rawWidth : parseInt(String(rawWidth).trim(), 10);
            const height = typeof rawHeight === "number" ? rawHeight : parseInt(String(rawHeight).trim(), 10);

            if (Number.isNaN(width) === false && Number.isNaN(height) === false && width > 0 && height > 0)
            {
              return dimensions(width, height, { ...copyableOptions, role: GenerationParameterRole.Dimensions });
            }

            return undefined;
          }
        },
        {
          keys: [ "clipSkip" ],
          label: "Clip Skip",
          format: (value: unknown): UiElement | undefined =>
          {
            return this.formatInteger(value, copyableOptions);
          }
        }
      ];

    const handledKeys = new Set<string>([
      "prompt",
      "comfy",
      "models",
      ...(hasRecipeAspectRatio === true ? [ "aspectRatio", "aspect_ratio", "Aspect Ratio" ] : []),
      "Model hash",
      "modelHash",
      "hashes",
      "Created Date",
      "civitaiResources",
      "resources",
      ...primaryFieldDefinitions.flatMap(definition => definition.keys)
    ]);

    const metaRecord = meta as Record<string, unknown>;

    for (const definition of primaryFieldDefinitions)
    {
      for (const propertyKey of definition.keys)
      {
        const propertyValue = metaRecord[propertyKey];
        if (propertyValue !== null && propertyValue !== undefined && propertyValue !== "Undefined")
        {
          const element = definition.format(propertyValue, metaRecord);
          if (element !== undefined)
          {
            primaryRows.push(tableRow([
              string(definition.label, firstColumnOptions),
              element
            ]));
            break;
          }
        }
      }
    }

    // Civitai resources
    let civitaiResourcesTable: UiElement | undefined;
    if (Array.isArray(meta.civitaiResources) === true && meta.civitaiResources.length > 0)
    {
      const candidateColumns: ReadonlyArray<{
        readonly key: "type" | "modelVersionId" | "modelName" | "modelVersionName";
        readonly header: string;
      }> =
        [
          { key: "type", header: "Type" },
          { key: "modelVersionId", header: "Model Version Id" },
          { key: "modelName", header: "Model Name" },
          { key: "modelVersionName", header: "Model Version Name" }
        ];

      const usedColumns = candidateColumns.filter(
        (candidateColumn) => meta.civitaiResources!.some((resource) =>
          {
            const propertyValue = (resource as Record<string, unknown>)[candidateColumn.key];
            return propertyValue !== null && propertyValue !== undefined && String(propertyValue).trim().length > 0;
          }
        ));

      if (usedColumns.length > 0)
      {
        const resourceTableColumns = usedColumns.map((usedColumn) =>
          {
            return tableColumn({
              header: usedColumn.header,
              align: TableColumnAlign.left
            });
          }
        );

        const resourceTableRows = meta.civitaiResources.map((resource) =>
          {
            const resourceRecord = resource as Record<string, unknown>;
            const cells = usedColumns.map((usedColumn) =>
              {
                const cellValue = resourceRecord[usedColumn.key];
                if (cellValue === null || cellValue === undefined || String(cellValue).trim().length === 0)
                {
                  return string("");
                }
                const formattedValue = String(cellValue).trim();
                if (usedColumn.key === "type")
                {
                  return string(formattedValue, firstColumnOptions);
                }
                if (usedColumn.key === "modelVersionId")
                {
                  return string(formattedValue, tokenCopyableOptions);
                }
                return string(formattedValue, copyableOptions);
              }
            );
            return tableRow(cells);
          }
        );

        civitaiResourcesTable = table(
          resourceTableRows,
          {
            withRowSeparators: true,
            columns: resourceTableColumns
          }
        );
      }
    }

    // Generic resources list
    let resourcesTable: UiElement | undefined;
    const rawResources = meta.resources;
    if (Array.isArray(rawResources) === true && rawResources.length > 0)
    {
      const resourceTableColumns =
        [
          tableColumn({
            header: "Type",
            align: TableColumnAlign.left,
            width: 25
          }),
          tableColumn({
            header: "Name",
            align: TableColumnAlign.left,
            width: 50
          }),
          tableColumn({
            header: "Weight",
            align: TableColumnAlign.left,
            width: 25
          })
        ];

      const resourceTableRows = rawResources.map((resource) =>
        {
          const resourceRecord = (typeof resource === "object" && resource !== null ? resource : {}) as Record<string, unknown>;

          // Type (not copyable)
          const typeValue = resourceRecord["type"];
          const formattedType = typeValue !== null && typeValue !== undefined ? String(typeValue).trim() : "";
          const typeCell = formattedType.length > 0 ? string(formattedType, firstColumnOptions) : string("");

          // Name (50% width, copyable)
          const nameValue = resourceRecord["name"] ?? resourceRecord["modelName"];
          const formattedName = nameValue !== null && nameValue !== undefined ? String(nameValue).trim() : "";
          const nameCell = formattedName.length > 0 ? string(formattedName, tokenCopyableOptions) : string("");

          // Weight (25% width, copyable)
          const weightValue = resourceRecord["weight"];
          const weightCell = weightValue !== null && weightValue !== undefined && String(weightValue).trim().length > 0
            ? this.formatScalarElement(weightValue, copyableOptions)
            : string("");

          return tableRow([ typeCell, nameCell, weightCell ]);
        }
      );

      const hasAnyContent = rawResources.some((resource) =>
        {
          if (typeof resource !== "object" || resource === null)
          {
            return false;
          }
          const record = resource as Record<string, unknown>;
          const name = record["name"] ?? record["modelName"];
          return (
            (record["type"] !== null && record["type"] !== undefined && String(record["type"]).trim().length > 0) ||
            (name !== null && name !== undefined && String(name).trim().length > 0) ||
            (record["weight"] !== null && record["weight"] !== undefined && String(record["weight"]).trim().length > 0)
          );
        }
      );

      if (hasAnyContent === true)
      {
        resourcesTable = table(
          resourceTableRows,
          {
            withRowSeparators: true,
            columns: resourceTableColumns
          }
        );
      }
    }

    // Generic loop over all remaining declared ImageMeta and dynamic metadata properties
    for (const [ propertyKey, propertyValue ] of Object.entries(metaRecord))
    {
      if (handledKeys.has(propertyKey) === false && propertyValue !== null && propertyValue !== undefined)
      {
        if (typeof propertyValue === "string" || typeof propertyValue === "number" || typeof propertyValue === "boolean")
        {
          const formattedStringValue = String(propertyValue).trim();
          if (formattedStringValue.length > 0)
          {
            const SECONDARY_LABELS: Readonly<Record<string, string>> =
              {
                "Hires upscaler": "Hires Upscaler",
                "Hires upscale": "Hires Upscale",
                "Hires steps": "Hires Steps",
                "Denoising strength": "Denoising Strength",
                "Version": "Version",
                "Mask blur": "Mask Blur",
                "Inpaint area": "Inpaint Area",
                "Masked area padding": "Masked Area Padding",
                "ADetailer model": "ADetailer Model",
                "ADetailer version": "ADetailer Version",
                "ADetailer confidence": "ADetailer Confidence",
                "ADetailer dilate erode": "ADetailer Dilate Erode",
                "ADetailer mask blur": "ADetailer Mask Blur",
                "ADetailer denoising strength": "ADetailer Denoising",
                "ADetailer inpaint only masked": "ADetailer Inpaint Only Masked",
                "ADetailer inpaint padding": "ADetailer Inpaint Padding",
                "ADetailer model 2nd": "ADetailer Model (2nd Pass)",
                "ADetailer confidence 2nd": "ADetailer Confidence (2nd Pass)",
                "ADetailer dilate erode 2nd": "ADetailer Dilate Erode (2nd Pass)",
                "ADetailer mask blur 2nd": "ADetailer Mask Blur (2nd Pass)",
                "ADetailer denoising strength 2nd": "ADetailer Denoising (2nd Pass)",
                "ADetailer inpaint only masked 2nd": "ADetailer Inpaint Only Masked (2nd Pass)",
                "ADetailer inpaint padding 2nd": "ADetailer Inpaint Padding (2nd Pass)"
              };

            const propertyLabel = SECONDARY_LABELS[propertyKey] ?? propertyKey;
            const valueElement = this.formatScalarElement(propertyValue, copyableOptions);

            secondaryRows.push(tableRow([
              string(propertyLabel, firstColumnOptions),
              valueElement
            ]));
          }
        }
      }
    }

    if (primaryRows.length > 0)
    {
      elements.push(
        surface(
          [ table(primaryRows, commonTableOptions) ],
          { title: "Parameters", variant: SurfaceVariant.outlined }
        )
      );
    }

    if (civitaiResourcesTable !== undefined)
    {
      const resourceCount = meta.civitaiResources?.length ?? 0;
      elements.push(this.createCollapsibleSection(
        "Civitai Resources",
        civitaiResourcesTable,
        resourceCount,
        "resource"
      ));
    }

    if (resourcesTable !== undefined)
    {
      const resourceCount = rawResources?.length ?? 0;
      elements.push(this.createCollapsibleSection(
        "Resources",
        resourcesTable,
        resourceCount,
        "resource"
      ));
    }

    if (secondaryRows.length > 0)
    {
      elements.push(this.createCollapsibleSection(
        "Details",
        table(secondaryRows, commonTableOptions),
        secondaryRows.length,
        "property",
        "properties"
      ));
    }

    return createUiContainer({ elements });
  }

  private static parsePositiveInteger(value: unknown): number | undefined
  {
    if (value === null || value === undefined)
    {
      return undefined;
    }
    const parsedValue = typeof value === "number" ? value : Number.parseInt(String(value).trim(), 10);
    return Number.isNaN(parsedValue) === false && parsedValue > 0 ? parsedValue : undefined;
  }

  private static parseRatioFromDelimitedString(value: string, delimiter: string): number | undefined
  {
    const parts = value.split(delimiter);
    if (parts.length !== 2)
    {
      return undefined;
    }
    const width = CivitaiAnalyzer.parsePositiveInteger(parts[0]);
    const height = CivitaiAnalyzer.parsePositiveInteger(parts[1]);
    return width !== undefined && height !== undefined ? width / height : undefined;
  }

  private extractRecipeAspectRatio(meta: CivitaiImageMeta | undefined, image?: CivitaiImage): number | undefined
  {
    const metaRecord = meta as Record<string, unknown> | undefined;
    const rawAspectRatio: unknown = meta?.aspectRatio ?? metaRecord?.["aspect_ratio"] ?? metaRecord?.["Aspect Ratio"];
    if (rawAspectRatio !== null && rawAspectRatio !== undefined)
    {
      if (typeof rawAspectRatio === "object")
      {
        const aspectRatioObject = rawAspectRatio as CivitaiAspectRatio;
        const width = CivitaiAnalyzer.parsePositiveInteger(aspectRatioObject.width);
        const height = CivitaiAnalyzer.parsePositiveInteger(aspectRatioObject.height);
        if (width !== undefined && height !== undefined)
        {
          return width / height;
        }
        if (typeof aspectRatioObject.value === "string")
        {
          const parsedRatio = CivitaiAnalyzer.parseRatioFromDelimitedString(aspectRatioObject.value, ":");
          if (parsedRatio !== undefined)
          {
            return parsedRatio;
          }
        }
      }
      else if (typeof rawAspectRatio === "string")
      {
        const parsedRatio = CivitaiAnalyzer.parseRatioFromDelimitedString(rawAspectRatio, ":");
        if (parsedRatio !== undefined)
        {
          return parsedRatio;
        }
      }
      else if (typeof rawAspectRatio === "number" && Number.isFinite(rawAspectRatio) === true && rawAspectRatio > 0)
      {
        return rawAspectRatio;
      }
    }

    const metaWidth = CivitaiAnalyzer.parsePositiveInteger(metaRecord?.["width"]);
    const metaHeight = CivitaiAnalyzer.parsePositiveInteger(metaRecord?.["height"]);
    if (metaWidth !== undefined && metaHeight !== undefined)
    {
      return metaWidth / metaHeight;
    }

    const rawSize = meta?.Size ?? metaRecord?.["size"];
    if (typeof rawSize === "string")
    {
      const parsedRatio = CivitaiAnalyzer.parseRatioFromDelimitedString(rawSize, "x");
      if (parsedRatio !== undefined)
      {
        return parsedRatio;
      }
    }

    if (typeof image?.width === "number" && typeof image?.height === "number" && image.width > 0 && image.height > 0)
    {
      return image.width / image.height;
    }

    return undefined;
  }

  private formatText(
    value: unknown,
    options: { representation?: StringRepresentation; modifiers?: { copyable?: boolean }; role?: GenerationParameterRole }
  ): UiElement | undefined
  {
    return typeof value === "string" && value.trim().length > 0
      ? string(value.trim(), options)
      : undefined;
  }

  private formatIdentifier(value: unknown, options: { modifiers?: { copyable?: boolean } }): UiElement | undefined
  {
    return typeof value === "string" && value.trim().length > 0
      ? string(value.trim(), { representation: StringRepresentation.token, modifiers: { ...options.modifiers, monospace: true } })
      : undefined;
  }

  private formatInteger(value: unknown, options: { modifiers?: { copyable?: boolean }; role?: GenerationParameterRole }): UiElement | undefined
  {
    const integerNumber = typeof value === "number" ? value : parseInt(String(value), 10);
    return Number.isNaN(integerNumber) === false
      ? numberUnbounded(integerNumber, options)
      : undefined;
  }

  private formatFloat(value: unknown, options: { modifiers?: { copyable?: boolean }; role?: GenerationParameterRole }): UiElement | undefined
  {
    const floatNumber = typeof value === "number" ? value : parseFloat(String(value));
    return Number.isNaN(floatNumber) === false
      ? numberUnbounded(floatNumber, options)
      : undefined;
  }

  private formatScalarElement(value: unknown, options: { modifiers?: { copyable?: boolean; }; }): UiElement
  {
    if (typeof value === "number")
    {
      return numberUnbounded(value, options);
    }
    const formattedStringValue = String(value).trim();
    const numericValue = parseFloat(formattedStringValue);
    if (Number.isNaN(numericValue) === false && String(numericValue) === formattedStringValue)
    {
      return numberUnbounded(numericValue, options);
    }
    return string(formattedStringValue, options);
  }

  private createCollapsibleSection(
    title: string,
    element: UiElement,
    itemCount: number,
    unitSingular: string,
    unitPlural: string = `${unitSingular}s`
  ): UiElement
  {
    const unit = itemCount === 1 ? unitSingular : unitPlural;
    return collapsibleGroup(
      title,
      [ element ],
      {
        summary: `${itemCount} ${unit}`,
        defaultExpanded: false
      }
    );
  }

}


