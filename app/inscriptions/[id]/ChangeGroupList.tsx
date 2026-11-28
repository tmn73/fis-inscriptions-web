import React from "react";
import {useTranslations} from "next-intl";
import type {ChangeGroup} from "@/app/lib/eventDataDiffPresentation";

interface ChangeGroupListProps {
  groups: ChangeGroup[];
  // Text of the link to the official FIS page (shown only for groups that have one).
  linkLabel?: string;
}

// One block per origin (event, contact, race); for each change its label, then "Before" and "After" on two lines.
export const ChangeGroupList = ({groups, linkLabel}: ChangeGroupListProps) => {
  const t = useTranslations("modals.updateEvent.groups");
  return (
  <div className="space-y-3">
    {groups.map((group) => (
      <div key={group.id}>
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-slate-800">
          {group.title}
          {group.subtitle && (
            <span className="text-xs font-normal text-slate-500">
              {group.subtitle}
            </span>
          )}
          {group.href && linkLabel && (
            <a
              href={group.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-normal text-blue-700 underline hover:text-blue-900 whitespace-nowrap"
            >
              {linkLabel} ↗
            </a>
          )}
        </div>
        <ul className="mt-1 space-y-2">
          {group.changes.map((change) => (
            <li
              key={`${change.key}-${change.oldValue}-${change.newValue}`}
              className="text-sm text-slate-700 break-words"
            >
              <div className="font-medium">{change.label}</div>
              <div className="ml-3">
                <span className="text-slate-500">{t("before")} : </span>
                <span className="text-red-700">{change.oldValue}</span>
              </div>
              <div className="ml-3">
                <span className="text-slate-500">{t("after")} : </span>
                <span className="font-semibold text-green-700">{change.newValue}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    ))}
  </div>
  );
};
