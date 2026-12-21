import { CSSProperties, ReactElement, ReactNode } from "react";
import { StyleProp, Table } from "@mantine/core";


type TableHeaderCellPropsType = {
  readonly children?: ReactNode;
  readonly ta?: StyleProp<CSSProperties["textAlign"]>;
  readonly w?: StyleProp<CSSProperties["width"]>;
  readonly miw?: StyleProp<CSSProperties["minWidth"]>;
};

export default function TableHeaderCell({
  children,
  ta,
  w,
  miw
}: TableHeaderCellPropsType): ReactElement
{
  return (
    <Table.Th h={34} py={0} fz={13} fw={500} c="dimmed" ta={ta} w={w} miw={miw} style={{ whiteSpace: "nowrap" }}>
      {children}
    </Table.Th>
  );
}
