import { describe, it } from "node:test";
import { strict as assert } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { GENERATION_PARAMETER_JSON_SCHEMA_TYPES } from "../src/emitter/generation/decorators.js";
import {
  generateGenerationPythonCode,
  generateGenerationTypeScriptCode
} from "../src/emitter/generation/generationGenerator.js";
import { GenerationSpec } from "../src/emitter/generation/generationModel.js";
import { generateGenerationMarkdown } from "../src/emitter/markdownGenerator.js";
import {
  GENERATION_PARAMETER_ROLE_CONSTRAINTS,
  GENERATION_PARAMETER_ROLES,
  GENERATION_PARAMETER_ROLES_SET,
  GenerationParameterRole
} from "../dist/generation/typescript/generationParameterRoles.js";
import {
  createUiContainer,
  dimensions,
  divider,
  isUiContainer,
  labelValue,
  numberUnbounded,
  string
} from "../dist/viewkit/typescript/viewKit.js";


const currentDirectoryPath = path.dirname(fileURLToPath(import.meta.url));
const distDirectoryPath = path.resolve(currentDirectoryPath, "..", "dist");

const sampleGenerationSpec: GenerationSpec =
  {
    summary: "Sample generation roles.",
    enumName: "GenerationParameterRole",
    enumDocumentation:
      {
        summary: "Sample role enum."
      },
    roles: [
      {
        name: "Dimensions",
        value: "dimensions",
        schemaType: "string",
        pattern: "^(auto|[1-9]\\d*x[1-9]\\d*)$",
        summary: "Combined dimensions preset."
      },
      {
        name: "InferenceSteps",
        value: "inferenceSteps",
        schemaType: "integer",
        minimum: 1,
        summary: "Number of denoising steps."
      },
      {
        name: "UpscaleFactor",
        value: "upscaleFactor",
        schemaType: "number",
        exclusiveMinimum: 0,
        summary: "Magnification multiplier."
      }
    ]
  };

describe("GenerationParameterRole generator", () =>
{
  it("should generate TypeScript, Python, and Markdown from a GenerationSpec", () =>
  {
    const typeScriptCode = generateGenerationTypeScriptCode(sampleGenerationSpec);
    assert.ok(typeScriptCode.includes("export enum GenerationParameterRole"));
    assert.ok(typeScriptCode.includes("export const GENERATION_PARAMETER_ROLES: readonly GenerationParameterRole[] = Object.values(GenerationParameterRole);"));
    assert.ok(typeScriptCode.includes("export const GENERATION_PARAMETER_ROLES_SET: ReadonlySet<string> = new Set<string>(GENERATION_PARAMETER_ROLES);"));
    assert.ok(typeScriptCode.includes("[GenerationParameterRole.Dimensions]: { type: \"string\", pattern: \"^(auto|[1-9]\\\\d*x[1-9]\\\\d*)$\" }"));
    assert.ok(typeScriptCode.includes("[GenerationParameterRole.InferenceSteps]: { type: \"integer\", minimum: 1 }"));
    assert.ok(typeScriptCode.includes("[GenerationParameterRole.UpscaleFactor]: { type: \"number\", exclusiveMinimum: 0 }"));

    const pythonCode = generateGenerationPythonCode(sampleGenerationSpec);
    assert.ok(pythonCode.includes("class GenerationParameterRole(str, Enum):"));
    assert.ok(pythonCode.includes("GENERATION_PARAMETER_ROLES: Final[tuple[GenerationParameterRole, ...]] = tuple(GenerationParameterRole)"));
    assert.ok(pythonCode.includes("GENERATION_PARAMETER_ROLES_SET: Final[frozenset[str]] = frozenset(role.value for role in GENERATION_PARAMETER_ROLES)"));
    assert.ok(pythonCode.includes("GenerationParameterRole.INFERENCE_STEPS: { \"type\": \"integer\", \"minimum\": 1 },"));
    assert.ok(pythonCode.includes("GenerationParameterRole.UPSCALE_FACTOR: { \"type\": \"number\", \"exclusiveMinimum\": 0 },"));

    const markdown = generateGenerationMarkdown(sampleGenerationSpec);
    assert.ok(markdown.includes("# Generation parameter roles reference"));
    assert.ok(markdown.includes("| `Dimensions` | `dimensions` | `string` | pattern: `^(auto\\|[1-9]\\d*x[1-9]\\d*)$` | Combined dimensions preset. |"));
    assert.ok(markdown.includes("| `InferenceSteps` | `inferenceSteps` | `integer` | minimum: `1` | Number of denoising steps. |"));
    assert.ok(markdown.includes("| `UpscaleFactor` | `upscaleFactor` | `number` | exclusiveMinimum: `0` | Magnification multiplier. |"));
  });

  it("should emit consistent role invariants, constraints, and regexes in dist artifacts", () =>
  {
    const enumValues = Object.values(GenerationParameterRole);
    assert.deepEqual([ ...GENERATION_PARAMETER_ROLES ], enumValues);
    assert.equal(new Set(GENERATION_PARAMETER_ROLES).size, GENERATION_PARAMETER_ROLES.length);
    assert.equal(GENERATION_PARAMETER_ROLES_SET.size, GENERATION_PARAMETER_ROLES.length);
    assert.equal(GENERATION_PARAMETER_ROLES_SET.has(GenerationParameterRole.Dimensions), true);
    assert.equal(GENERATION_PARAMETER_ROLES_SET.has("unknownRole"), false);
    assert.deepEqual(Object.keys(GENERATION_PARAMETER_ROLE_CONSTRAINTS).sort(), [ ...GENERATION_PARAMETER_ROLES ].sort());

    for (const role of GENERATION_PARAMETER_ROLES)
    {
      const constraint = GENERATION_PARAMETER_ROLE_CONSTRAINTS[role];
      assert.ok(constraint !== undefined, `Missing constraint for role '${role}'`);
      assert.ok((GENERATION_PARAMETER_JSON_SCHEMA_TYPES as readonly string[]).includes(constraint.type));
      if (constraint.pattern !== undefined)
      {
        assert.doesNotThrow(() => new RegExp(constraint.pattern!));
      }
    }

    const dimensionsPattern = new RegExp(GENERATION_PARAMETER_ROLE_CONSTRAINTS[GenerationParameterRole.Dimensions].pattern!);
    assert.equal(dimensionsPattern.test("auto"), true);
    assert.equal(dimensionsPattern.test("1024x1024"), true);
    assert.equal(dimensionsPattern.test("1536x1024"), true);
    assert.equal(dimensionsPattern.test("0x1024"), false);
    assert.equal(dimensionsPattern.test("1024x0"), false);
    assert.equal(dimensionsPattern.test("1024"), false);
    assert.equal(dimensionsPattern.test("large"), false);

    const pythonSource = readFileSync(
      path.join(distDirectoryPath, "generation", "python", "generation_parameter_roles.py"),
      "utf8"
    );
    const markdown = readFileSync(
      path.join(distDirectoryPath, "generation", "markdown", "generation-parameter-roles.md"),
      "utf8"
    );
    for (const role of GENERATION_PARAMETER_ROLES)
    {
      assert.ok(pythonSource.includes(`= ${JSON.stringify(role)}`), `Python artifact missing role value '${role}'`);
      assert.ok(markdown.includes(`\`${role}\``), `Markdown artifact missing role value '${role}'`);
    }
  });

  it("should support role on opted-in ViewKit primitives, exclude layout/chrome elements, and enforce deep validation", () =>
  {
    const container = createUiContainer({
      elements: [
        labelValue("Seed", numberUnbounded(42, { role: GenerationParameterRole.Seed })),
        dimensions(1024, 1024, { role: GenerationParameterRole.Dimensions }),
        string("16:9", { role: GenerationParameterRole.AspectRatio }),
        divider()
      ]
    }).toJSON();

    assert.equal("role" in container.elements[0], false);
    assert.equal(((container.elements[0] as { value: { role?: string } }).value).role, "seed");
    assert.equal((container.elements[1] as { role?: string }).role, "dimensions");
    assert.equal((container.elements[2] as { role?: string }).role, "aspectRatio");
    assert.equal("role" in container.elements[3], false);

    assert.equal(isUiContainer(container, true), true);

    const invalidContainer =
      {
        ...container,
        elements: [
          { type: "string", value: "16:9", role: "notARealRole" }
        ]
      };
    assert.equal(isUiContainer(invalidContainer, true), false);
  });
});
