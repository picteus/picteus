import { type ForwardRefExoticComponent, type ReactElement, type RefAttributes } from "react";
import { Button, Center, EmptyState } from "@mantine/core";
import { type IconProps } from "@tabler/icons-react";


type EmptyResultsPropsType = {
  readonly icon: ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>;
  readonly isSmall?: boolean;
  readonly title: string;
  readonly description: string;
  readonly buttonText?: string;
  readonly buttonAction?: () => void;
};

export default function EmptyResults({
  icon: Icon,
  isSmall = false,
  title,
  description,
  buttonText,
  buttonAction
}: EmptyResultsPropsType): ReactElement
{
  return (
    <Center h="100%" m="auto" style={{ alignSelf: "center" }}>
      <EmptyState
        size={isSmall === true ? "lg" : "xl"}
        icon={<Icon stroke={1}/>}
        title={title}
        description={description}
        vars={() => ({
          root: {
            "--empty-state-indicator-size": isSmall === true ? "100px" : "140px",
            "--empty-state-indicator-color": "var(--mantine-color-gray-5)",
            "--empty-state-gap": isSmall === true ? "var(--mantine-spacing-md)" : "var(--mantine-spacing-lg)",
            "--empty-state-title-fz": isSmall === true ? "var(--mantine-font-size-lg)" : "var(--mantine-h1-font-size)",
            "--empty-state-description-fz": isSmall === true ? "var(--mantine-font-size-md)" : "var(--mantine-font-size-lg)"
          }
        })}
      >
        {buttonAction !== undefined && (
          <EmptyState.Actions>
            <Button size="md" onClick={buttonAction}>
              {buttonText}
            </Button>
          </EmptyState.Actions>
        )}
      </EmptyState>
    </Center>
  );
}
