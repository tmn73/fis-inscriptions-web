"use client";

import React from "react";
import {useTranslations} from "next-intl";
import {NJR_MEN_REGULAR_QUOTA, type NjrMenEmailKind} from "@/app/lib/njrMenQuota";

type NjrMenQuotaFieldProps = {
  menCount: number;
  emailKind: NjrMenEmailKind;
  hasRequest: boolean;
  onHasRequestChange: (value: boolean) => void;
  requestedPlaces: string;
  onRequestedPlacesChange: (value: string) => void;
  disabled: boolean;
};

/** Demande spéciale de quota déjà faite pour une course NJR hommes. */
export const NjrMenQuotaField: React.FC<NjrMenQuotaFieldProps> = ({
  menCount,
  emailKind,
  hasRequest,
  onHasRequestChange,
  requestedPlaces,
  onRequestedPlacesChange,
  disabled,
}) => {
  const t = useTranslations("inscriptionDetail.pdf.recipientManager.njrMenQuota");
  const waitingForPlaces = hasRequest && !requestedPlaces;

  return (
    <div className="mb-4 p-3 border border-amber-300 bg-amber-50 rounded-lg">
      <p className="text-sm font-medium text-gray-800 mb-2">
        {t("info", {count: menCount, quota: NJR_MEN_REGULAR_QUOTA})}
      </p>
      <div className="flex items-start space-x-3">
        <input
          type="checkbox"
          id="njrQuotaRequested"
          checked={hasRequest}
          onChange={(e) => onHasRequestChange(e.target.checked)}
          disabled={disabled}
          className="mt-0.5 h-5 w-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500 disabled:opacity-50 cursor-pointer"
        />
        <label htmlFor="njrQuotaRequested" className="text-sm text-gray-800 cursor-pointer">
          {t("checkbox")}
        </label>
      </div>
      {hasRequest && (
        <div className="mt-3">
          <label htmlFor="njrQuotaPlaces" className="block text-sm font-medium text-gray-700 mb-1">
            {t("places")}
          </label>
          <input
            type="number"
            inputMode="numeric"
            id="njrQuotaPlaces"
            min={1}
            step={1}
            required
            value={requestedPlaces}
            onChange={(e) => onRequestedPlacesChange(e.target.value)}
            disabled={disabled}
            className="w-28 px-3 py-2 border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50"
          />
        </div>
      )}
      {!waitingForPlaces && (
        <p
          className={`mt-3 text-sm font-medium ${
            emailKind === "blocked"
              ? "text-red-700"
              : emailKind === "request"
                ? "text-amber-700"
                : "text-green-700"
          }`}
        >
          {t(emailKind)}
        </p>
      )}
    </div>
  );
};
