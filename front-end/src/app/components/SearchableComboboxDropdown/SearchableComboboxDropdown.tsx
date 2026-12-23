import { type ReactElement, type ReactNode } from "react";
import { CheckIcon, Combobox, Flex, ScrollArea, Stack } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";

import Common from "../Common/Common.ts";
import {
  FLOATING_DROPDOWN_MAX_HEIGHT,
  SCROLL_AREA_BLOCK_CONTENT_STYLES
} from "../FloatingDropdown/FloatingDropdown.ts";


type SearchableComboboxDropdownPropsType =
  {
    readonly searchValue: string;
    readonly searchPlaceholder: string;
    readonly onSearchChange: (searchValue: string) => void;
    readonly children: ReactNode;
  };

type ComboboxCheckIconPropsType =
  {
    readonly isSelected: boolean;
  };

export function ComboboxCheckIcon({ isSelected }: ComboboxCheckIconPropsType): ReactElement
{
  return (
    <Flex mt={4} flex="0 0 auto" opacity={isSelected === true ? 1 : 0}>
      <CheckIcon className={Combobox.classes.optionsDropdownCheckIcon}/>
    </Flex>
  );
}

export default function SearchableComboboxDropdown({
  searchValue,
  searchPlaceholder,
  onSearchChange,
  children
}: SearchableComboboxDropdownPropsType): ReactElement
{
  return (
    <Combobox.Dropdown>
      <Stack gap={0} mah={FLOATING_DROPDOWN_MAX_HEIGHT}>
        <Combobox.Search
          value={searchValue}
          onChange={event => onSearchChange(event.currentTarget.value)}
          leftSection={<IconSearch size={Common.IconXSmallSize}/>}
          placeholder={searchPlaceholder}
        />
        <Combobox.Options display="flex" flex={1} mih={0}>
          <ScrollArea.Autosize
            flex={1}
            mih={0}
            type="scroll"
            scrollbars="y"
            styles={SCROLL_AREA_BLOCK_CONTENT_STYLES}
          >
            {children}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Stack>
    </Combobox.Dropdown>
  );
}
