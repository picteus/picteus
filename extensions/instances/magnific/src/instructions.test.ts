import { test } from "node:test";
import { strict as assert } from "node:assert/strict";

import {
  type CollapsibleGroupElement,
  type DimensionsElement,
  type FlowingElement,
  GenerationParameterRole,
  type IdentifierElement,
  isUiContainer,
  type RatioElement,
  type StringElement,
  StringRepresentation,
  type StringsElement,
  type StringUrlElement,
  type SurfaceElement,
  type TableElement,
  type TableRow,
  type UiElement
} from "@picteus/extension-sdk";

import { computeMagnificRecipeUi } from "./instructions";


function getRowLabels(tableElement: TableElement): string[]
{
  return tableElement.rows.map((row: TableRow) => (row.cells[0] as StringElement).value);
}

function getRowValueByLabel(tableElement: TableElement, label: string): UiElement | undefined
{
  const matchingRow = tableElement.rows.find((row: TableRow) =>
  {
    const firstCell = row.cells[0];
    return firstCell !== undefined && firstCell.type === "string" && (firstCell as StringElement).value === label;
  });
  return matchingRow?.cells[1];
}

test("Keeps Prompt, distinct Input Prompt, Resolution, Tags, and Image References at top level and remaining 6 properties in Details", () =>
{
  const magnificCreation: Record<string, unknown> =
    {
      id: 202,
      identifier: "creation-id-202",
      tool: "mystic",
      webUrl: "https://www.magnific.com/app/creations/creation-id-202",
      user_tags: [ "city", "rain" ],
      metadata:
        {
          name: "neon-city.png",
          mode: "realism",
          seed: "429496729",
          tags: [ "neon", "cyberpunk" ],
          width: 1024,
          height: 576,
          prompt: "Cinematic rain-soaked neon street at night",
          inputPrompt: "neon street at night",
          resolution: "2K",
          outputWidth: 2048,
          outputHeight: 1152,
          imageReferences:
            [
              { type: "reference", category: "image", image: "creation:abc-123" },
              { type: "reference", category: "image", image: "creation:def-456" },
              { type: "reference", category: "image", image: "creation:abc-123" },
              { type: "style", category: "image", image: "creation:ignored-type" },
              { type: "reference", category: "video", image: "creation:ignored-category" },
              { type: "reference", category: "image", image: "upload:ignored-prefix" },
              { type: "reference", category: "image", image: "creation:   " }
            ],
          source_metadata:
            {
              mode: "base",
              seed: 987654
            }
        }
    };

  const container = computeMagnificRecipeUi(magnificCreation);
  const serialized = container.toString();

  assert.equal(isUiContainer(JSON.parse(serialized), true), true);
  assert.equal(container.elements.length, 3);

  const promptSurface = container.elements[0] as SurfaceElement;
  assert.equal(promptSurface.type, "surface");
  assert.equal(promptSurface.title, "Prompt");
  const promptElement = promptSurface.elements[0] as StringElement;
  assert.equal(promptElement.value, "Cinematic rain-soaked neon street at night");
  assert.equal(promptElement.representation, StringRepresentation.multiline);
  assert.equal(promptElement.role, GenerationParameterRole.Prompt);

  const parametersSurface = container.elements[1] as SurfaceElement;
  assert.equal(parametersSurface.type, "surface");
  assert.equal(parametersSurface.title, "Parameters");
  const primaryTable = parametersSurface.elements[0] as TableElement;
  assert.equal(primaryTable.type, "table");
  assert.deepEqual(getRowLabels(primaryTable), [ "Input Prompt", "Resolution", "Tags", "Image References" ]);

  const inputPromptElement = getRowValueByLabel(primaryTable, "Input Prompt") as StringElement;
  assert.equal(inputPromptElement.value, "neon street at night");
  assert.equal(inputPromptElement.representation, StringRepresentation.multiline);

  const resolutionElement = getRowValueByLabel(primaryTable, "Resolution") as StringElement;
  assert.equal(resolutionElement.value, "2K");
  assert.equal(resolutionElement.role, GenerationParameterRole.Resolution);
  assert.deepEqual((getRowValueByLabel(primaryTable, "Tags") as StringsElement).values, [ "neon", "cyberpunk", "city", "rain" ]);

  const imageReferencesFlow = getRowValueByLabel(primaryTable, "Image References") as FlowingElement;
  assert.equal(imageReferencesFlow.type, "flowing");
  assert.equal(imageReferencesFlow.elements.length, 2);

  const firstReference = imageReferencesFlow.elements[0] as StringUrlElement;
  assert.equal(firstReference.type, "string-url");
  assert.equal(firstReference.value, "https://www.magnific.com/app/creation/abc-123");
  assert.equal(firstReference.label, "abc-123");

  const secondReference = imageReferencesFlow.elements[1] as StringUrlElement;
  assert.equal(secondReference.type, "string-url");
  assert.equal(secondReference.value, "https://www.magnific.com/app/creation/def-456");
  assert.equal(secondReference.label, "def-456");

  const detailsSection = container.elements[2] as CollapsibleGroupElement;
  assert.equal(detailsSection.type, "collapsible-group");
  assert.equal(detailsSection.title, "Details");
  assert.equal(detailsSection.summary, "6 properties");

  const detailsTable = detailsSection.elements[0] as TableElement;
  assert.deepEqual(getRowLabels(detailsTable), [
    "Dimensions",
    "Seed",
    "File Name",
    "Tool",
    "Creation ID",
    "ID"
  ]);

  const dimensionsFlow = getRowValueByLabel(detailsTable, "Dimensions") as FlowingElement;
  assert.equal((dimensionsFlow.elements[0] as DimensionsElement).width, 2048);
  assert.equal((dimensionsFlow.elements[0] as DimensionsElement).height, 1152);
  assert.equal((dimensionsFlow.elements[1] as RatioElement).value, 2048 / 1152);

  assert.equal((getRowValueByLabel(detailsTable, "Seed") as IdentifierElement).value, "429496729");
  assert.equal((getRowValueByLabel(detailsTable, "File Name") as StringElement).value, "neon-city.png");
  assert.equal((getRowValueByLabel(detailsTable, "Tool") as StringElement).value, "mystic");
  assert.equal((getRowValueByLabel(detailsTable, "Creation ID") as IdentifierElement).value, "creation-id-202");
  assert.equal((getRowValueByLabel(detailsTable, "ID") as IdentifierElement).value, "202");
});

test("Omits Input Prompt and File Name when equal to creation.metadata.prompt, and skips -1 seed", () =>
{
  const deduplicatedCreation: Record<string, unknown> =
    {
      tool: "Upscaler",
      webUrl: "https://www.magnific.com/app/creations/ignored",
      metadata:
        {
          name: "Shared prompt text",
          mode: "creative",
          prompt: "Shared prompt text",
          inputPrompt: "Shared prompt text",
          width: 1200,
          height: 800,
          seed: "-1",
          imageReferences:
            [
              { type: "other", category: "image", image: "creation:skip-1" },
              "https://cdn.magnific.com/raw-string-ignored.png"
            ],
          source_metadata:
            {
              seed: -1
            }
        }
    };

  const container = computeMagnificRecipeUi(deduplicatedCreation);
  assert.equal(isUiContainer(JSON.parse(container.toString()), true), true);
  assert.equal(container.elements.length, 2);

  const promptSurface = container.elements[0] as SurfaceElement;
  assert.equal(promptSurface.type, "surface");
  assert.equal(promptSurface.title, "Prompt");
  assert.equal((promptSurface.elements[0] as StringElement).value, "Shared prompt text");

  const detailsSection = container.elements[1] as CollapsibleGroupElement;
  assert.equal(detailsSection.title, "Details");
  const detailsTable = detailsSection.elements[0] as TableElement;
  assert.deepEqual(getRowLabels(detailsTable), [ "Dimensions", "Tool" ]);

  const dimensionsFlow = getRowValueByLabel(detailsTable, "Dimensions") as FlowingElement;
  assert.equal((dimensionsFlow.elements[0] as DimensionsElement).width, 1200);
  assert.equal((dimensionsFlow.elements[0] as DimensionsElement).height, 800);
  assert.equal((getRowValueByLabel(detailsTable, "Tool") as StringElement).value, "Upscaler");
});

test("Returns empty UI container when none of the kept properties are present", () =>
{
  const container = computeMagnificRecipeUi({ prompt: "Ignored", model: "Ignored" });
  assert.equal(container.elements.length, 0);
  assert.equal(isUiContainer(JSON.parse(container.toString()), true), true);
});
