import { type CSSProperties, type ReactElement, type ReactNode } from "react";
import { Center, EmptyState, type StyleProp } from "@mantine/core";


type EmptyStateBoxPropsType = {
  readonly icon?: ReactNode;
  readonly title?: string;
  readonly description?: string;
  readonly action?: ReactNode;
  readonly minHeight?: StyleProp<CSSProperties["minHeight"]>;
};

export default function EmptyStateBox({
  icon,
  title,
  description,
  action,
  minHeight
}: EmptyStateBoxPropsType): ReactElement
{
  return (
    <Center
      flex={1}
      w="100%"
      mih={minHeight}
      mx="auto"
      p="xl"
      bd="1px dashed var(--mantine-color-default-border)"
      bdrs="md"
      bg="light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-6))"
    >
      <EmptyState
        size="sm"
        icon={icon}
        title={title}
        description={description}
        vars={() => ({
          root: {
            "--empty-state-indicator-size": "28px",
            "--empty-state-gap": "var(--mantine-spacing-xs)"
          }
        })}
        styles={{
          description: { maxWidth: 440 }
        }}
      >
        {action !== undefined && (
          <EmptyState.Actions mt={4}>
            {action}
          </EmptyState.Actions>
        )}
      </EmptyState>
    </Center>
  );
}
