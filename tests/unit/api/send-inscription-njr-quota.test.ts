import {beforeEach, describe, expect, it, vi} from "vitest";

const {send, select} = vi.hoisted(() => ({send: vi.fn(), select: vi.fn()}));
vi.mock("resend", () => ({Resend: class { emails = {send}; }}));
vi.mock("@/app/db/inscriptionsDB", () => ({
  db: {select, update: () => ({set: () => ({where: async () => []})})},
}));
vi.mock("@/lib/soft-delete", () => ({selectNotDeleted: (_t: unknown, w: unknown) => w}));
vi.mock("@/app/lib/getUserOrganization", () => ({getUserOrganizationCode: async () => "FRA"}));

import {POST} from "@/app/api/send-inscription-pdf/route";

const race = (codex: number, genderCode = "M", categoryCode = "NJR") => ({
  codex, genderCode, categoryCode, eventCode: "SL", date: "2027-01-10",
});
const entries = (n: number, codex: number, gender = "M", from = 0) =>
  Array.from({length: n}, (_, i) => ({
    competitorId: from + i, competitorid: from + i, codexNumber: String(codex), gender,
  }));

async function run(competitions: ReturnType<typeof race>[], rows: ReturnType<typeof entries>, gender = "M", requested?: string, extra: Record<string, string> = {}) {
  const eventData = {
    startDate: "2027-01-10", endDate: "2027-01-11", place: "Bardonecchia", placeNationCode: "ITA",
    categoryCodes: [...new Set(competitions.map((c) => c.categoryCode))],
    genderCodes: [gender], competitions,
  };
  const limited = (v: unknown) => ({from: () => ({where: () => ({limit: async () => [v]})})});
  select
    .mockReturnValueOnce(limited({eventData}))
    .mockReturnValueOnce(limited({baseUrl: "https://x.test", fromEmail: "a@x.test", name: "FFS"}))
    .mockReturnValue({from: () => ({innerJoin: () => ({where: async () => rows})})});
  const form = new Map<string, unknown>([
    ["pdf", {arrayBuffer: async () => new ArrayBuffer(8)}],
    ["to", '["org@x.test"]'], ["inscriptionId", "1"], ["subject", "S"], ["gender", gender],
    ["njrRequestedPlaces", requested ?? null], ...Object.entries(extra),
  ]);
  const response = await POST({formData: async () => form} as unknown as Request);
  return {status: response.status, body: await response.json(), html: send.mock.calls[0]?.[0].html as string | undefined};
}

describe("Email NJR hommes au-delà du quota", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.RESEND_API_KEY = "test";
    send.mockResolvedValue({data: {id: "1"}, error: null});
  });

  it("garde l'email standard jusqu'à 5 hommes", async () => {
    const {html} = await run([race(1)], entries(5, 1));
    expect(html).toContain("Dear Ski Friend,");
    expect(html).not.toContain("additional place");
  });

  it("demande 1 place à 6 hommes et 5 places à 10", async () => {
    expect((await run([race(1)], entries(6, 1))).html).toContain("1 additional place<");
    send.mockClear();
    const {html, status} = await run([race(1)], entries(10, 1));
    expect(status).toBe(200);
    expect(html).toContain("<b>10 men</b>");
    expect(html).toContain("5 additional places");
  });

  it("envoie une demande de places au-delà de 10 hommes, sans demande préalable", async () => {
    const {status, html} = await run([race(1)], entries(11, 1));
    expect(status).toBe(200);
    expect(html).toContain("<b>11 men</b>");
    expect(html).toContain("6 additional places");
  });

  it("donne l'aperçu au-delà de 10 hommes sans rien envoyer", async () => {
    const {status, body} = await run([race(1)], entries(11, 1), "M", undefined, {preview: "1"});
    expect(status).toBe(200);
    expect(body.html).toContain("<b>11 men</b>");
    expect(send).not.toHaveBeenCalled();
  });

  it("envoie le texte modifié dans l'aperçu au-delà de 10 hommes", async () => {
    const {status, html} = await run([race(1)], entries(11, 1), "M", undefined, {customHtml: "<p>Texte modifié</p>"});
    expect(status).toBe(200);
    expect(html).toBe("<p>Texte modifié</p>");
  });

  it("envoie l'email normal si la demande préalable couvre les inscrits", async () => {
    for (const [men, places] of [[8, "10"], [10, "10"], [14, "15"], [20, "20"]] as const) {
      send.mockClear();
      const {status, html} = await run([race(1)], entries(men, 1), "M", places);
      expect(status).toBe(200);
      expect(html).toContain("Dear Ski Friend,");
      expect(html).not.toContain("additional place");
    }
  });

  it("ne se contente pas d'une demande préalable insuffisante", async () => {
    expect((await run([race(1)], entries(9, 1), "M", "7")).html).toContain("4 additional places");
    send.mockClear();
    expect((await run([race(1)], entries(16, 1), "M", "15")).html).toContain("<b>16 men</b>");
  });

  it("refuse un nombre de places invalide", async () => {
    expect((await run([race(1)], entries(8, 1), "M", "abc")).status).toBe(400);
  });

  it("compte par course, pas sur tout le séjour", async () => {
    const {html} = await run([race(1), race(2)], [...entries(5, 1), ...entries(5, 2, "M", 50)]);
    expect(html).toContain("Dear Ski Friend,");
  });

  it("détaille par codex si le nombre varie", async () => {
    const {html} = await run([race(1), race(2)], [...entries(8, 1), ...entries(4, 2)]);
    expect(html).toContain("Codex 1 (SL): <b>8 men</b>, i.e. <b>3 additional places</b>");
    expect(html).not.toContain("Codex 2");
  });

  it("ne change rien pour les dames, même à 15", async () => {
    const {html} = await run([race(1, "W")], entries(15, 1, "W"), "W");
    expect(html).toContain("Dear Ski Friend,");
  });

  it("ne change rien pour les courses FIS et NC", async () => {
    expect((await run([race(1, "M", "FIS")], entries(12, 1))).html).toContain("Dear Ski Friend,");
    send.mockClear();
    expect((await run([race(1, "M", "NC")], entries(12, 1))).html).toContain("National Championship");
  });
});
