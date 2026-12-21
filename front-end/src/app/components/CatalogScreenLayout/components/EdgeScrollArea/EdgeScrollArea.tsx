import { ReactElement, ReactNode } from "react";
import { Flex } from "@mantine/core";

import variables from "assets/style/variablesExport.module.scss";
import FlexScrollArea from "../../../FlexScrollArea/FlexScrollArea.tsx";


type EdgeScrollAreaPropsType = {
  readonly children: ReactNode;
  readonly hasTopBleed: boolean;
};

export default function EdgeScrollArea({
  children,
  hasTopBleed
}: EdgeScrollAreaPropsType): ReactElement
{
  const margin = 6;

  return (
    <FlexScrollArea
      mt={hasTopBleed === true ? -margin : undefined}
      ml={-margin}
      mb={-margin}
      mr={`-${variables.contentPaddingHorizontal}`}
      isContentFlex
    >
      <Flex
        direction="column"
        flex={1}
        pt={hasTopBleed === true ? margin : undefined}
        pl={margin}
        pb={margin}
        pr={variables.contentPaddingHorizontal}
      >
        {children}
      </Flex>
    </FlexScrollArea>
  );
}
