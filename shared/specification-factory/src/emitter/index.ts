import { createTypeSpecLibrary, EmitContext, emitFile, resolvePath } from "@typespec/compiler";

import { extractTypeSpecViewKitModel } from "./viewkit/typespecModel.js";
import { generateTypeScriptCode } from "./viewkit/typescriptGenerator.js";
import { generatePythonCode } from "./viewkit/pythonGenerator.js";
import { generateReactCode } from "./viewkit/reactGenerator.js";
import { extractTypeSpecIntents } from "./intents/intentsModel.js";
import { generateIntentPythonCode, generateIntentTypeScriptCode } from "./intents/intentsGenerator.js";
import { generateZodIntentsTypeScriptCode } from "./intents/zodGenerator.js";
import { extractTypeSpecSdk } from "./sdk/sdkModel.js";
import {
  generateBackEndWireTypeScriptCode,
  generateSdkPythonCode,
  generateSdkTypeScriptCode
} from "./sdk/sdkGenerator.js";
import { extractTypeSpecGeneration } from "./generation/generationModel.js";
import { generateGenerationPythonCode, generateGenerationTypeScriptCode } from "./generation/generationGenerator.js";
import { generateGenerationMarkdown, generateIntentsMarkdown, generateViewKitMarkdown } from "./markdownGenerator.js";
import { PICTEUS_NAMESPACE } from "./common.js";


export {
  $dslRoot,
  $dslAlias,
  $dslIgnore,
  $uiLayout,
  $uiWidget,
  $uiLabel,
  $uiValue,
  $uiDivider,
  $uiMeterBound,
  $uiModifiers,
  $semanticRole,
  $customRenderer,
  isDslRoot,
  getModelAliases,
  isDslIgnored,
  getUiLayout,
  getUiWidget,
  isUiLabel,
  isUiValue,
  getUiDivider,
  getUiMeterBound,
  isUiModifiers,
  isSemanticRole,
  isCustomRenderer,
  DslAliasName,
  UiLayoutKind,
  UiWidgetKind,
  UiDividerOrientation,
  UiDividerOptions,
  UiMeterBoundKind
} from "./viewkit/decorators.js";
export {
  $intent,
  isIntent,
  $frontEndIntent,
  $backEndIntent,
  getIntentAudience,
  IntentAudience
} from "./intents/decorators.js";
export {
  $openApiSource,
  $openApiModel,
  $pythonKind,
  $internalOnly,
  $backEndWire,
  getOpenApiSource,
  isOpenApiModel,
  getPythonKind,
  isInternal,
  isBackEndWire,
  OpenApiSourceMetadata,
  PythonModelKind
} from "./sdk/decorators.js";

export {
  $supportedJsonSchemaType,
  $roleMinimum,
  $roleExclusiveMinimum,
  $rolePattern,
  getSupportedJsonSchemaType,
  getRoleMinimum,
  getRoleExclusiveMinimum,
  getRolePattern,
  GenerationParameterJsonSchemaType
} from "./generation/decorators.js";

const EMIT_TARGETS =
  {
    typescript: "typescript",
    python: "python",
    react: "react",
    markdown: "markdown"
  } as const;

type EmitTarget = (typeof EMIT_TARGETS)[keyof typeof EMIT_TARGETS];

const OUTPUT_DOMAINS =
  {
    generation: "generation",
    viewkit: "viewkit",
    intents: "intents",
    sdk: "sdk"
  } as const;

type OutputDomain = (typeof OUTPUT_DOMAINS)[keyof typeof OUTPUT_DOMAINS];

export interface EmitterOptions
{

  readonly "emitter-output-dir"?: string;
  readonly targets?: EmitTarget[];

}

export const $lib = createTypeSpecLibrary(
  {
    name: "@picteus/specification-factory",
    diagnostics: {},
    emitter: {
      options: {
        type: "object",
        properties: {
          "emitter-output-dir": { type: "string", nullable: true },
          targets: {
            type: "array",
            items: { type: "string", enum: Object.values(EMIT_TARGETS) },
            nullable: true
          }
        },
        required: []
      }
    }
  }
);

export async function $onEmit(context: EmitContext<EmitterOptions>): Promise<void>
{
  const program = context.program;
  const picteusNamespace = program.getGlobalNamespaceType().namespaces.get(PICTEUS_NAMESPACE);
  const shouldGenerateViewKit = picteusNamespace?.namespaces.has("ViewKit") ?? false;
  const shouldGenerateIntents = picteusNamespace?.namespaces.has("Intents") ?? false;
  const shouldGenerateSdk = picteusNamespace?.namespaces.has("Sdk") ?? false;
  const shouldGenerateGeneration = picteusNamespace?.namespaces.has("Generation") ?? false;
  const targets = new Set<EmitTarget>(context.options.targets ?? [ EMIT_TARGETS.typescript, EMIT_TARGETS.python, EMIT_TARGETS.react ]);
  const outputDirectory = context.emitterOutputDir;

  async function emitTargetFile(
    domain: OutputDomain,
    target: EmitTarget,
    fileName: string,
    content: string
  ): Promise<void>
  {
    await emitFile(program, { path: resolvePath(outputDirectory, domain, target, fileName), content });
  }

  if (shouldGenerateGeneration)
  {
    const generationSpecification = extractTypeSpecGeneration(program);

    if (targets.has(EMIT_TARGETS.typescript))
    {
      await emitTargetFile(OUTPUT_DOMAINS.generation, EMIT_TARGETS.typescript, "generationParameterRoles.ts", generateGenerationTypeScriptCode(generationSpecification));
    }

    if (targets.has(EMIT_TARGETS.python))
    {
      await emitTargetFile(OUTPUT_DOMAINS.generation, EMIT_TARGETS.python, "generation_parameter_roles.py", generateGenerationPythonCode(generationSpecification));
    }

    if (targets.has(EMIT_TARGETS.markdown))
    {
      await emitTargetFile(OUTPUT_DOMAINS.generation, EMIT_TARGETS.markdown, "generation-parameter-roles.md", generateGenerationMarkdown(generationSpecification));
    }
  }

  if (shouldGenerateViewKit)
  {
    const viewKitSpecification = extractTypeSpecViewKitModel(program);

    if (targets.has(EMIT_TARGETS.typescript))
    {
      await emitTargetFile(OUTPUT_DOMAINS.viewkit, EMIT_TARGETS.typescript, "viewKit.ts", generateTypeScriptCode(viewKitSpecification));
    }

    if (targets.has(EMIT_TARGETS.python))
    {
      await emitTargetFile(OUTPUT_DOMAINS.viewkit, EMIT_TARGETS.python, "view_kit.py", generatePythonCode(viewKitSpecification));
      await emitTargetFile(OUTPUT_DOMAINS.viewkit, EMIT_TARGETS.python, "__init__.py", "");
    }

    if (targets.has(EMIT_TARGETS.react))
    {
      await emitTargetFile(OUTPUT_DOMAINS.viewkit, EMIT_TARGETS.react, "ViewKit.tsx", generateReactCode(viewKitSpecification));
    }

    if (targets.has(EMIT_TARGETS.markdown))
    {
      await emitTargetFile(OUTPUT_DOMAINS.viewkit, EMIT_TARGETS.markdown, "viewkit.md", generateViewKitMarkdown(viewKitSpecification));
    }
  }

  if (shouldGenerateIntents)
  {
    const intents = extractTypeSpecIntents(program);

    if (targets.has(EMIT_TARGETS.typescript))
    {
      await emitTargetFile(OUTPUT_DOMAINS.intents, EMIT_TARGETS.typescript, "frontEndIntents.ts", generateIntentTypeScriptCode(intents, "frontEnd"));
      await emitTargetFile(OUTPUT_DOMAINS.intents, EMIT_TARGETS.typescript, "backEndIntents.ts", generateIntentTypeScriptCode(intents, "backEnd"));
      await emitTargetFile(OUTPUT_DOMAINS.intents, EMIT_TARGETS.typescript, "intentsZod.ts", generateZodIntentsTypeScriptCode(intents));
    }

    if (targets.has(EMIT_TARGETS.python))
    {
      await emitTargetFile(OUTPUT_DOMAINS.intents, EMIT_TARGETS.python, "front_end_intents.py", generateIntentPythonCode(intents, "frontEnd"));
      await emitTargetFile(OUTPUT_DOMAINS.intents, EMIT_TARGETS.python, "back_end_intents.py", generateIntentPythonCode(intents, "backEnd"));
    }

    if (targets.has(EMIT_TARGETS.markdown))
    {
      await emitTargetFile(OUTPUT_DOMAINS.intents, EMIT_TARGETS.markdown, "intents.md", generateIntentsMarkdown(intents));
    }
  }

  if (shouldGenerateSdk)
  {
    const sdkSpecification = extractTypeSpecSdk(program);

    if (targets.has(EMIT_TARGETS.typescript))
    {
      await emitTargetFile(OUTPUT_DOMAINS.sdk, EMIT_TARGETS.typescript, "sdkModels.ts", generateSdkTypeScriptCode(sdkSpecification));

      const backEndWireTypeScriptCode = generateBackEndWireTypeScriptCode(sdkSpecification);
      if (backEndWireTypeScriptCode !== undefined)
      {
        await emitTargetFile(OUTPUT_DOMAINS.sdk, EMIT_TARGETS.typescript, "extensionWireModels.ts", backEndWireTypeScriptCode);
      }
    }

    if (targets.has(EMIT_TARGETS.python))
    {
      await emitTargetFile(OUTPUT_DOMAINS.sdk, EMIT_TARGETS.python, "sdk_models.py", generateSdkPythonCode(sdkSpecification));
    }
  }

  if (!shouldGenerateViewKit && !shouldGenerateIntents && !shouldGenerateSdk && !shouldGenerateGeneration)
  {
    throw new Error("The TypeSpec program must contain the Picteus.ViewKit, Picteus.Intents, Picteus.Sdk, or Picteus.Generation namespace.");
  }
}
