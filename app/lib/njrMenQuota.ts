import type {CompetitionItem} from "@/app/types";

/** Quota régulier par course NJR à l'étranger, hommes uniquement. */
export const NJR_MEN_REGULAR_QUOTA = 5;
/** Au-delà, sans demande préalable suffisante : avertissement affiché, mais l'envoi reste possible. */
export const NJR_MEN_MAX_QUOTA = 10;

type Entry = {
  competitorId: number;
  codexNumber: string;
  gender: string | null;
};

type Race = Pick<
  CompetitionItem,
  "codex" | "categoryCode" | "genderCode" | "eventCode" | "date"
>;

export type NjrRaceCount = {
  codex: number;
  eventCode: string;
  date: string;
  count: number;
};

export type NjrMenQuota = {
  races: NjrRaceCount[];
  /** Plus grand nombre d'hommes inscrits sur une même course NJR. */
  maxCount: number;
};

export type NjrMenEmailKind = "standard" | "request" | "overMax";

/**
 * Email à envoyer selon le nombre d'hommes sur une même course NJR.
 * "overMax" : même email que "request", avec un avertissement à l'écran.
 * `requestedPlaces` : total des places déjà demandées au préalable, sinon null.
 */
export function getNjrMenEmailKind(
  maxCount: number,
  requestedPlaces: number | null
): NjrMenEmailKind {
  if (maxCount <= Math.max(NJR_MEN_REGULAR_QUOTA, requestedPlaces ?? 0)) {
    return "standard";
  }
  return maxCount > NJR_MEN_MAX_QUOTA ? "overMax" : "request";
}

/** Compte les hommes inscrits course par course (codex), jamais sur tout le séjour. */
export function getNjrMenQuota(
  competitions: Race[] | null | undefined,
  entries: Entry[]
): NjrMenQuota {
  const races = (competitions ?? [])
    .filter((race) => race.categoryCode === "NJR" && race.genderCode !== "W")
    .map((race) => ({
      codex: race.codex,
      eventCode: race.eventCode,
      date: race.date,
      count: new Set(
        entries
          .filter(
            (entry) =>
              entry.gender === "M" && entry.codexNumber === String(race.codex)
          )
          .map((entry) => entry.competitorId)
      ).size,
    }));
  const maxCount = Math.max(0, ...races.map((race) => race.count));

  return {races, maxCount};
}

const places = (count: number) =>
  `${count} additional ${count === 1 ? "place" : "places"}`;

/** Paragraphes de la demande ; détail par codex si le nombre varie selon les courses. */
export function buildNjrMenQuotaRequestHtml({races, maxCount}: NjrMenQuota): string {
  const p = (text: string) =>
    `<p style="font-size: 16px; margin-bottom: 18px;">${text}</p>`;

  if (races.every((race) => race.count === maxCount)) {
    return p(
      `We would like to enter <b>${maxCount} men</b> in your National Junior Race. As this exceeds the regular quota of ${NJR_MEN_REGULAR_QUOTA}, we kindly request <b>${places(maxCount - NJR_MEN_REGULAR_QUOTA)}</b>.`
    );
  }

  const items = races
    .filter((race) => race.count > NJR_MEN_REGULAR_QUOTA)
    .map(
      (race) =>
        `<li style="font-size: 16px;">Codex ${race.codex} (${race.eventCode}): <b>${race.count} men</b>, i.e. <b>${places(race.count - NJR_MEN_REGULAR_QUOTA)}</b></li>`
    )
    .join("");
  return (
    p(
      `We would like to enter more men in your National Junior Races than the regular quota of ${NJR_MEN_REGULAR_QUOTA}, and kindly request additional places for the following races:`
    ) + `<ul style="margin-bottom: 18px;">${items}</ul>`
  );
}
