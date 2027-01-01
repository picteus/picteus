import { type ReactElement } from "react";
import { Switch } from "@mantine/core";
import { type WidgetProps } from "@rjsf/utils";

import useBooleanWidget from "./useBooleanWidget.tsx";


export default function SwitchWidget(props: WidgetProps): ReactElement
{
  const controlProps = useBooleanWidget(props);
  return <Switch {...controlProps}/>;
}
