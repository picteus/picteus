import {
  Autocomplete,
  Combobox,
  createTheme,
  type CSSVariablesResolver,
  DataList,
  MultiSelect,
  Select,
  TagsInput
} from "@mantine/core";

import style from "./theme.module.scss";


const comboboxOptionClassNames = {
  option: style.comboboxOption
};

const theme = createTheme({
  fontFamily: "Roboto, sans-serif",
  components: {
    Autocomplete: Autocomplete.extend({ classNames: comboboxOptionClassNames }),
    Combobox: Combobox.extend({ classNames: comboboxOptionClassNames }),
    MultiSelect: MultiSelect.extend({ classNames: comboboxOptionClassNames }),
    Select: Select.extend({ classNames: comboboxOptionClassNames }),
    TagsInput: TagsInput.extend({ classNames: comboboxOptionClassNames }),
    DataList: DataList.extend({
      styles: (_theme, props) => ({
        itemLabel: props.orientation === "vertical"
          ? undefined
          : { width: "var(--data-list-label-width)", flexShrink: 0 },
        itemValue: props.orientation === "vertical"
          ? { minWidth: 0, width: "100%" }
          : { flex: 1, minWidth: 0 }
      })
    })
  }
});

export const cssVariablesResolver: CSSVariablesResolver = mantineTheme => ({
  variables: {},
  light: {
    "--picteus-icon-plate": mantineTheme.white
  },
  dark: {
    "--picteus-icon-plate": mantineTheme.colors.gray[1]
  }
});

export default theme;
