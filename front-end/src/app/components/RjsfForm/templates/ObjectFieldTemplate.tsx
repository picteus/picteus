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
  T = unknown,
  S extends StrictRJSFSchema = RJSFSchema,
  F extends FormContextType = FormContextType
>(props: ObjectFieldTemplateProps<T, S, F>): ReactElement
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

  // We keep the root object borderless by delegating to @rjsf/mantine's default template
  const isRootObject = id === registry.globalFormOptions.idPrefix;
  if (isRootObject === true)
  {
    const DefaultObjectFieldTemplate = MantineTemplates.ObjectFieldTemplate;
    return <DefaultObjectFieldTemplate {...props}/>;
  }

  const uiOptions = getUiOptions<T, S, F>(uiSchema, registry.globalUiOptions);
  const shouldShowOptionalDataControlInTitle = titleDrawsOptionalDataControl<T, S, F>(props);
  const {
    ButtonTemplates: { AddButton }
  } = registry.templates;
  const { schemaUtils } = registry;
  const gridCols = typeof uiOptions?.gridCols === "number" ? uiOptions.gridCols : undefined;
  const gridSpacing = uiOptions?.gridSpacing as MantineSpacing | undefined;
  const gridVerticalSpacing = uiOptions?.gridVerticalSpacing as MantineSpacing | undefined;
  const errorMessage = formatWidgetError(getErrorsToDraw<T, S, F>(props), false);

  const explicitTitle = typeof uiOptions?.title === "string" ? uiOptions.title : schema.title;
  const hasExplicitTitle = uiOptions?.label !== false && typeof explicitTitle === "string" && explicitTitle.length > 0;
  const hasDescription = typeof description === "string" ? description.length > 0 : Boolean(description);
  const shouldRenderFieldset = hasExplicitTitle === true || hasDescription === true;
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
        cols={gridCols}
        spacing={gridSpacing}
        verticalSpacing={gridVerticalSpacing}
      >
        {shouldShowOptionalDataControlInLegend === false ? optionalDataControl : undefined}
        {properties
          .filter(property => property.hidden === false)
          .map((element: ObjectFieldTemplatePropertyType<T, S, F>) => (
            <Box key={element.content.key}>{element.content}</Box>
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
