import {beforeEach, describe, expect, it, vi} from "vitest";

// Envoi test (01/01/2027) : seulement à l'utilisateur connecté, objet « [TEST] », statut de l'inscription inchangé.
const {send, select, update, user} = vi.hoisted(() => ({send: vi.fn(), select: vi.fn(), update: vi.fn(), user: vi.fn()}));
vi.mock("resend", () => ({Resend: class { emails = {send}; }}));
vi.mock("@/app/db/inscriptionsDB", () => ({db: {select, update}}));
vi.mock("@/lib/soft-delete", () => ({selectNotDeleted: (_t: unknown, w: unknown) => w}));
vi.mock("@/app/lib/getUserOrganization", () => ({getUserOrganizationCode: async () => "FRA"}));
vi.mock("@clerk/nextjs/server", () => ({currentUser: user}));

import {POST} from "@/app/api/send-inscription-pdf/route";

async function run(fields: Record<string, unknown>) {
  const eventData = {
    startDate: "2027-01-10", endDate: "2027-01-11", place: "Bardonecchia", placeNationCode: "ITA",
    categoryCodes: ["FIS"], genderCodes: ["M"], competitions: [],
  };
  const limited = (v: unknown) => ({from: () => ({where: () => ({limit: async () => [v]})})});
  select
    .mockReturnValueOnce(limited({eventData}))
    .mockReturnValueOnce(limited({baseUrl: "https://x.test", fromEmail: "a@x.test", name: "FFS"}));
  const form = new Map<string, unknown>([
    ["to", '["org@x.test","ffs@x.test"]'], ["inscriptionId", "1"], ["subject", "[UPDATE] French entries"], ["gender", "M"],
    ["pdf", {arrayBuffer: async () => new ArrayBuffer(8)}],
    ...Object.entries(fields),
  ]);
  const response = await POST({formData: async () => form} as unknown as Request);
  return {status: response.status, body: await response.json()};
}

describe("Envoi test", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.RESEND_API_KEY = "test";
    send.mockResolvedValue({data: {id: "1"}, error: null});
    update.mockReturnValue({set: () => ({where: async () => []})});
    user.mockResolvedValue({primaryEmailAddress: {emailAddress: "moi@x.test"}});
  });

  it("envoie seulement à l'utilisateur connecté, objet [TEST], sans changer le statut", async () => {
    const {status, body} = await run({test: "1"});
    expect(status).toBe(200);
    expect(body).toMatchObject({test: true, to: "moi@x.test"});
    expect(send.mock.calls[0][0].to).toEqual(["moi@x.test"]);
    expect(send.mock.calls[0][0].subject).toBe("[TEST] French entries");
    expect(send.mock.calls[0][0].attachments).toHaveLength(1);
    expect(update).not.toHaveBeenCalled();
  });

  it("refuse l'envoi test sans adresse d'utilisateur", async () => {
    user.mockResolvedValue(null);
    const {status} = await run({test: "1"});
    expect(status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("un vrai envoi garde les destinataires et met à jour le statut", async () => {
    const {status} = await run({});
    expect(status).toBe(200);
    expect(send.mock.calls[0][0].to).toEqual(["org@x.test", "ffs@x.test"]);
    expect(send.mock.calls[0][0].subject).toBe("[UPDATE] French entries");
    expect(update).toHaveBeenCalled();
  });
});
