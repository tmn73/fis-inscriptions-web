import {beforeEach, describe, expect, it, vi} from "vitest";

// Aperçu de l'email avant envoi et texte modifié à la main (27/12/2026)
const {send, select} = vi.hoisted(() => ({send: vi.fn(), select: vi.fn()}));
vi.mock("resend", () => ({Resend: class { emails = {send}; }}));
vi.mock("@/app/db/inscriptionsDB", () => ({
  db: {select, update: () => ({set: () => ({where: async () => []})})},
}));
vi.mock("@/lib/soft-delete", () => ({selectNotDeleted: (_t: unknown, w: unknown) => w}));
vi.mock("@/app/lib/getUserOrganization", () => ({getUserOrganizationCode: async () => "FRA"}));

import {POST} from "@/app/api/send-inscription-pdf/route";

async function run(fields: Record<string, unknown>) {
  const eventData = {
    startDate: "2027-01-10", endDate: "2027-01-11", place: "Bardonecchia", placeNationCode: "ITA",
    categoryCodes: ["FIS"], genderCodes: ["W"], competitions: [],
  };
  const limited = (v: unknown) => ({from: () => ({where: () => ({limit: async () => [v]})})});
  select
    .mockReturnValueOnce(limited({eventData}))
    .mockReturnValueOnce(limited({baseUrl: "https://x.test", fromEmail: "a@x.test", name: "FFS"}));
  const form = new Map<string, unknown>([
    ["to", '["org@x.test"]'], ["inscriptionId", "1"], ["subject", "S"], ["gender", "W"],
    ...Object.entries(fields),
  ]);
  const response = await POST({formData: async () => form} as unknown as Request);
  return {status: response.status, body: await response.json()};
}

describe("Aperçu de l'email avant envoi", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.RESEND_API_KEY = "test";
    send.mockResolvedValue({data: {id: "1"}, error: null});
  });

  it("renvoie le texte prévu sans PDF et sans rien envoyer", async () => {
    const {status, body} = await run({preview: "1"});
    expect(status).toBe(200);
    expect(body.html).toContain("Dear Ski Friend,");
    expect(body.html).toContain("WOMEN");
    expect(body).toMatchObject({from: "a@x.test", to: ["org@x.test"], subject: "S"});
    expect(send).not.toHaveBeenCalled();
  });

  it("exige toujours le PDF pour un vrai envoi", async () => {
    const {status} = await run({});
    expect(status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("envoie le texte modifié à la place du modèle", async () => {
    const {status} = await run({pdf: {arrayBuffer: async () => new ArrayBuffer(8)}, customHtml: "<p>Hello, texte modifié</p>"});
    expect(status).toBe(200);
    expect(send.mock.calls[0][0].html).toBe("<p>Hello, texte modifié</p>");
    expect(send.mock.calls[0][0].attachments).toHaveLength(1);
  });

  it("sans modification, envoie le modèle", async () => {
    await run({pdf: {arrayBuffer: async () => new ArrayBuffer(8)}, customHtml: "  "});
    expect(send.mock.calls[0][0].html).toContain("Dear Ski Friend,");
  });

  it("refuse un texte démesuré", async () => {
    const {status} = await run({pdf: {arrayBuffer: async () => new ArrayBuffer(8)}, customHtml: "x".repeat(200001)});
    expect(status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
});
