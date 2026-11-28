import dayjs from "dayjs";
import calendar from "dayjs/plugin/calendar";
import relativeTime from "dayjs/plugin/relativeTime";


dayjs.extend(calendar);
dayjs.extend(relativeTime);


export type FormatDateModeType = "calendar" | "relative" | "absolute";

export type FirstCharacterCaseType = "lower" | "upper";

export type FormatDateOptionsType =
  {
    readonly mode?: FormatDateModeType;
    readonly withSeconds?: boolean;
    readonly firstCharacterCase?: FirstCharacterCaseType;
  };

const coldDateFormat = "DD-MM-YYYY HH:mm";
const secondsSuffixFormat = ":ss";

const defaultCalendarFormats =
  {
    sameDay: "[Today,] HH:mm",
    nextDay: "[Tomorrow,] HH:mm",
    nextWeek: "dddd, HH:mm",
    lastDay: "[Yesterday,] HH:mm",
    lastWeek: "dddd, HH:mm",
    sameElse: coldDateFormat
  };

const defaultCalendarFormatsWithSeconds = Object.fromEntries(
  Object.entries(defaultCalendarFormats).map(([ key, value ]) => [ key, value + secondsSuffixFormat ])
);

function applyFirstCharacterCase(value: string, firstCharacterCase?: FirstCharacterCaseType): string
{
  if (firstCharacterCase === undefined || value.length === 0)
  {
    return value;
  }
  const firstCharacter = firstCharacterCase === "upper" ? value.charAt(0).toUpperCase() : value.charAt(0).toLowerCase();
  return firstCharacter + value.slice(1);
}

export function formatAbsoluteDate(timestampInMilliseconds: number, withSeconds = true): string
{
  return dayjs(timestampInMilliseconds).format(coldDateFormat + (withSeconds ? secondsSuffixFormat : ""));
}

export function formatDate(timestampInMilliseconds: number, options?: FormatDateOptionsType): string
{
  const mode = options?.mode ?? "calendar";
  const withSeconds = options?.withSeconds ?? false;

  let formattedDate: string;
  if (mode === "relative")
  {
    formattedDate = dayjs(timestampInMilliseconds).fromNow();
  }
  else if (mode === "absolute")
  {
    formattedDate = formatAbsoluteDate(timestampInMilliseconds, withSeconds);
  }
  else
  {
    const calendarFormats = withSeconds === true ? defaultCalendarFormatsWithSeconds : defaultCalendarFormats;
    formattedDate = dayjs(timestampInMilliseconds).calendar(null, calendarFormats);
  }

  return applyFirstCharacterCase(formattedDate, options?.firstCharacterCase);
}
