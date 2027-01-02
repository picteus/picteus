import { type ReactElement } from "react";
import { Box, Fieldset, Group, type MantineSpacing, SimpleGrid, Text } from "@mantine/core";
import { Templates as MantineTemplates } from "@rjsf/mantine";
import {
  buttonId,
  descriptionId,
  type FormContextType,
  getErrorsToDraw,
  getUiOptions,
  type ObjectFieldTemplatePropertyType,
  type ObjectFieldTemplateProps,
  type RJSFSchema,
  type StrictRJSFSchema,
  titleDrawsOptionalDataControl
} from "@rjsf/utils";

import { formatWidgetError } from "../widgets/widgetUtils.ts";


export default function ObjectFieldTemplate<
  FormDataType = unknown,
  SchemaType extends StrictRJSFSchema = RJSFSchema,
  FormContextValueType extends FormContextType = FormContextType
>(props: ObjectFieldTemplateProps<FormDataType, SchemaType, FormContextValueType>): ReactElement
{
  const {
    description,
    disabled,
    properties,
    optionalDataControl,
    addButtonProps,
    onAddProperty,
    readonly,
    required,
    schema,
    uiSchema,
    presentation,
    id,
    formData,
    registry
  } = props;

  const uiOptions = getUiOptions<FormDataType, SchemaType, FormContextValueType>(uiSchema, registry.globalUiOptions);
  const gridColumns = typeof uiOptions?.gridCols === "number" ? uiOptions.gridCols : undefined;
  const gridSpacing = uiOptions?.gridSpacing as MantineSpacing | undefined;
  const gridVerticalSpacing = uiOptions?.gridVerticalSpacing as MantineSpacing | undefined;
  const defaultGridSpacing: MantineSpacing | undefined = gridColumns !== undefined ? "sm" : undefined;

  // We keep the root object borderless; when "gridCols" is set we lay out root fields in a "SimpleGrid", otherwise we delegate to @rjsf/mantine's default template
  const isRootObject = id === registry.globalFormOptions.idPrefix;
  if (isRootObject === true && gridColumns === undefined)
  {
    const DefaultObjectFieldTemplate = MantineTemplates.ObjectFieldTemplate;
    return <DefaultObjectFieldTemplate {...props}/>;
  }

  const shouldShowOptionalDataControlInTitle = titleDrawsOptionalDataControl<FormDataType, SchemaType, FormContextValueType>(props);
  const {
    ButtonTemplates: { AddButton }
  } = registry.templates;
  const { schemaUtils } = registry;
  const errorMessage = formatWidgetError(getErrorsToDraw<FormDataType, SchemaType, FormContextValueType>(props), false);

  const explicitTitle = typeof uiOptions?.title === "string" ? uiOptions.title : schema.title;
  const hasExplicitTitle = isRootObject === false && uiOptions?.label !== false && typeof explicitTitle === "string" && explicitTitle.length > 0;
  const hasDescription = isRootObject === false && (typeof description === "string" ? description.length > 0 : Boolean(description));
  const shouldRenderFieldset = isRootObject === false && (hasExplicitTitle === true || hasDescription === true);
  const shouldShowOptionalDataControlInLegend = hasExplicitTitle === true && shouldShowOptionalDataControlInTitle === true;

  const legendContent = hasExplicitTitle === true ? (
    <Group gap="xs" align="center" display="inline-flex">
      <Text component="span" size="sm" fw={500}>
        {explicitTitle}
      </Text>
      {required === true && (
        <Text component="span" size="sm" c="red">
          *
        </Text>
      )}
      {shouldShowOptionalDataControlInLegend === true ? optionalDataControl : undefined}
    </Group>
  ) : undefined;

  const content = (
    <>
      {hasDescription === true && (
        <Text id={presentation?.description.id ?? descriptionId(id)} size="xs" c="dimmed" mb="sm">
          {description}
        </Text>
      )}
      <SimpleGrid
        cols={gridColumns}
        spacing={gridSpacing ?? defaultGridSpacing}
        verticalSpacing={gridVerticalSpacing ?? defaultGridSpacing}
      >
        {shouldShowOptionalDataControlInLegend === false ? optionalDataControl : undefined}
        {properties
          .filter(property => property.hidden === false)
          .map((element: ObjectFieldTemplatePropertyType<FormDataType, SchemaType, FormContextValueType>) => (
            <Box key={element.content.key} miw={0}>{element.content}</Box>
          ))}
      </SimpleGrid>
      {schemaUtils.canExpand(schema, uiSchema, formData) === true && (
        <Group mt="xs" justify="flex-end">
          <AddButton
            id={buttonId(id, "add")}
            disabled={disabled === true || readonly === true}
            onClick={onAddProperty}
            {...addButtonProps}
            className="rjsf-object-property-expand"
            uiSchema={uiSchema}
            registry={registry}
          />
        </Group>
      )}
      {errorMessage !== undefined && (
        <Text size="xs" c="red" mt="xs">
          {errorMessage}
        </Text>
      )}
    </>
  );

  if (shouldRenderFieldset === false)
  {
    return <Box id={id}>{content}</Box>;
  }

  return (
    <Fieldset id={id} legend={legendContent} radius="md">
      {content}
    </Fieldset>
  );
}
