import { Program } from "@typespec/compiler";

import { DocumentationType, extractDocumentation, resolvePicteusNamespace } from "../common.js";
import {
  GenerationParameterJsonSchemaType,
  getRoleExclusiveMinimum,
  getRoleMinimum,
  getRolePattern,
  getSupportedJsonSchemaType
} from "./decorators.js";


export interface GenerationParameterRoleSpec extends DocumentationType
{

  readonly name: string;
  readonly value: string;
  readonly schemaType: GenerationParameterJsonSchemaType;
  readonly minimum?: number;
  readonly exclusiveMinimum?: number;
  readonly pattern?: string;

}

export interface GenerationSpec extends DocumentationType
{

  readonly enumName: string;
  readonly enumDocumentation: DocumentationType;
  readonly roles: readonly GenerationParameterRoleSpec[];

}

export function extractTypeSpecGeneration(program: Program): GenerationSpec
{
  const generationNamespace = resolvePicteusNamespace(program, "Generation");
  const roleEnum = generationNamespace.enums.get("GenerationParameterRole");
  if (roleEnum === undefined)
  {
    throw new Error("The Picteus.Generation namespace must define the GenerationParameterRole enum.");
  }

  const roles: GenerationParameterRoleSpec[] = [];
  for (const [ memberName, member ] of roleEnum.members)
  {
    const schemaType = getSupportedJsonSchemaType(program, member);
    if (schemaType === undefined)
    {
      throw new Error(`GenerationParameterRole.${memberName} must declare @supportedJsonSchemaType(...).`);
    }

    roles.push(
      {
        name: memberName,
        value: typeof member.value === "string" ? member.value : memberName,
        schemaType,
        minimum: getRoleMinimum(program, member),
        exclusiveMinimum: getRoleExclusiveMinimum(program, member),
        pattern: getRolePattern(program, member),
        ...extractDocumentation(program, member)
      }
    );
  }

  return {
    ...extractDocumentation(program, generationNamespace),
    enumName: roleEnum.name,
    enumDocumentation: extractDocumentation(program, roleEnum),
    roles
  };
}
