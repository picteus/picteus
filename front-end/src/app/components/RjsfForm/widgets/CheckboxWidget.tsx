import { type ReactElement } from "react";
import { Checkbox } from "@mantine/core";
import { type WidgetProps } from "@rjsf/utils";

import useBooleanWidget from "./useBooleanWidget.tsx";


export default function CheckboxWidget(props: WidgetProps): ReactElement
{
  const controlProps = useBooleanWidget(props);
  return <Checkbox {...controlProps}/>;
}
