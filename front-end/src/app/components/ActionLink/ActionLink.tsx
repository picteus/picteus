import { MouseEventHandler, ReactElement, ReactNode } from "react";
import { Anchor, AnchorProps } from "@mantine/core";


type ActionLinkPropsType = Omit<AnchorProps, "children"> &
  {
    readonly children: ReactNode;
    readonly leftSection?: ReactNode;
    readonly rightSection?: ReactNode;
    readonly disabled?: boolean;
    readonly onClick: MouseEventHandler<HTMLButtonElement>;
  };

export default function ActionLink({
  children,
  leftSection,
  rightSection,
  disabled = false,
  size = "sm",
  c,
  underline,
  style,
  onClick,
  ...anchorProps
}: ActionLinkPropsType): ReactElement
{
  const hasLeftSection = leftSection !== undefined;
  const hasRightSection = rightSection !== undefined;
  const hasSection = hasLeftSection === true || hasRightSection === true;
  const computedStyle = {
    ...(hasSection === true ? { alignItems: "center", gap: 4 } : {}),
    ...(disabled === true ? { cursor: "default" } : {}),
    ...style
  };

  return (
    <Anchor
      component="button"
      type="button"
      display={hasSection === true ? "inline-flex" : undefined}
      disabled={disabled}
      size={size}
      fw={500}
      w="fit-content"
      c={disabled === true ? "dimmed" : c}
      underline={disabled === true ? "never" : underline}
      opacity={disabled === true ? 0.6 : undefined}
      style={computedStyle}
      onClick={onClick}
      {...anchorProps}
    >
      {hasSection === true ? (
        <>
          {leftSection}
          <span style={{ textDecoration: "inherit" }}>{children}</span>
          {rightSection}
        </>
      ) : (
        children
      )}
    </Anchor>
  );
}
