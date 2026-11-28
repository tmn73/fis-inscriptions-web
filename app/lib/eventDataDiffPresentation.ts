import type {EventDataDifference} from "@/app/lib/eventDataDiff";

export type PresentedChange = {
  key: string;
  label: string;
  oldValue: string;
  newValue: string;
};

export type ChangeGroup = {
  id: string;
  title: string;
  subtitle?: string;
  // Matching page on the official FIS site, to check the change at the source.
  href?: string;
  changes: PresentedChange[];
};

export type PresentationLabels = {
  // Readable name of a raw field; must fall back to the raw key when there is no translation.
  fieldLabel: (key: string) => string;
  eventTitle: string;
  contactTitle: string;
  codexLabel: (codex: string) => string;
};

const DATE_KEYS = new Set(["startDate", "endDate", "date"]);
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

const TIME_KEYS = new Set(["times", "schedule.startTime"]);
// FIS start times: "2026-12-02T08:30:00+00:00". The FIS writes the local time of the race with a "+00:00"
// suffix, so the hour is read as is (as on the event page), without any time-zone conversion.
const ISO_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

// "2026-12-02T08:30:00+00:00, 2026-12-02T10:45:00+00:00" -> "02/12/2026 08:30, 10:45" (the date written once
// when all the times share it). Anything that is not a list of such times is returned unchanged.
const formatTimes = (value: string): string => {
  const parts = value.split(",").map((part) => part.trim().match(ISO_DATE_TIME));
  if (parts.length === 0 || parts.some((part) => !part)) return value;
  const times = parts as RegExpMatchArray[];
  const day = (m: RegExpMatchArray) => `${m[3]}/${m[2]}/${m[1]}`;
  const hour = (m: RegExpMatchArray) => `${m[4]}:${m[5]}`;
  const sameDay = times.every((m) => day(m) === day(times[0]));
  return sameDay
    ? `${day(times[0])} ${times.map(hour).join(", ")}`
    : times.map((m) => `${day(m)} ${hour(m)}`).join(", ");
};

// Dates arrive from the FIS as yyyy-MM-dd; they are shown as dd/MM/yyyy. Start times as dd/MM/yyyy HH:mm.
export const formatChangeValue = (key: string, value: string): string => {
  if (TIME_KEYS.has(key)) return formatTimes(value);
  if (!DATE_KEYS.has(key)) return value;
  const match = value.match(ISO_DATE);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
};

// Groups flat differences by origin: the event first, then its contact, then each race with its name and codex.
export const groupDifferences = (
  diffs: EventDataDifference[],
  labels: PresentationLabels
): ChangeGroup[] => {
  const groups = new Map<string, ChangeGroup>();

  const groupFor = (diff: EventDataDifference): ChangeGroup => {
    const {scope} = diff;
    const id = scope.kind === "competition" ? `competition-${scope.id}` : scope.kind;
    let group = groups.get(id);
    if (!group) {
      group =
        scope.kind === "competition"
          ? {id, title: scope.label, subtitle: labels.codexLabel(scope.codex), href: scope.url, changes: []}
          : {
              id,
              title: scope.kind === "contact" ? labels.contactTitle : labels.eventTitle,
              href: scope.kind === "event" ? scope.url : undefined,
              changes: [],
            };
      groups.set(id, group);
    }
    return group;
  };

  diffs.forEach((diff) => {
    groupFor(diff).changes.push({
      key: diff.key,
      label: labels.fieldLabel(diff.key),
      oldValue: formatChangeValue(diff.key, diff.oldValue),
      newValue: formatChangeValue(diff.key, diff.newValue),
    });
  });

  const rank = (group: ChangeGroup) =>
    group.id === "event" ? 0 : group.id === "contact" ? 1 : 2;
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
};

// Important changes and secondary ones (live results, PDF flags, jury...) are listed apart.
export const groupByImportance = (
  diffs: EventDataDifference[],
  labels: PresentationLabels
): {important: ChangeGroup[]; other: ChangeGroup[]; otherCount: number} => {
  const other = diffs.filter((diff) => !diff.important);
  return {
    important: groupDifferences(
      diffs.filter((diff) => diff.important),
      labels
    ),
    other: groupDifferences(other, labels),
    otherCount: other.length,
  };
};
