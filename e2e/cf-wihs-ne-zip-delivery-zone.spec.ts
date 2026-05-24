/**
 * cf-wihs: leading-zero ZIP delivery-zone regression — 7 Northeast states
 *
 * Tests /api/delivery-zone with the godfrey ZIP matrix. Before the fix,
 * Number(zip.slice(0,3)) stripped the leading zero ("021" → 21), causing
 * every Northeast ZIP to fall through all CONUS bands and resolve as "other"
 * instead of "mid". Fix: compare the zip-3 prefix as a string.
 *
 * Run against a live deployment:
 *   BASE_URL=https://carolina-futons-web.vercel.app npx playwright test e2e/cf-wihs-ne-zip-delivery-zone.spec.ts
 */

import { test, expect } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "https://carolina-futons-web.vercel.app";

type DeliveryZoneOk = {
  ok: true;
  zip: string;
  zone: string;
  eligible: boolean;
  service: string;
  tier: string;
  estDays: { min: number; max: number };
  label: string;
};

// godfrey ZIP matrix — one canonical sample per state, spread across each
// state's full prefix band so a regression touching ANY sub-range surfaces.
const NE_ZIPS = [
  { state: "MA", zip: "02115", city: "Boston" },
  { state: "MA", zip: "01060", city: "Northampton" },
  { state: "RI", zip: "02901", city: "Providence" },
  { state: "NH", zip: "03101", city: "Manchester" },
  { state: "ME", zip: "04101", city: "Portland" },
  { state: "VT", zip: "05401", city: "Burlington" },
  { state: "CT", zip: "06010", city: "Bristol" },
  { state: "NJ", zip: "07001", city: "Avenel" },
  { state: "NJ", zip: "08989", city: "Trenton-area" },
] as const;

// Boundary: territory band immediately before the NE mid-range must NOT get
// pulled into 'mid'.
const TERRITORY_BOUNDARY = [
  { zip: "00601", desc: "Adjuntas, PR" },
  { zip: "00902", desc: "San Juan, PR" },
] as const;

test.describe("cf-wihs: NE leading-zero ZIP → 'mid' zone (not 'other')", () => {
  for (const { state, zip, city } of NE_ZIPS) {
    test(`${state} ${zip} (${city}) → zone=mid, service=ltl, eligible`, async ({ request }) => {
      const res = await request.get(`${BASE}/api/delivery-zone?zip=${zip}`);
      expect(res.status()).toBe(200);
      const body = (await res.json()) as DeliveryZoneOk;
      expect(body.ok).toBe(true);
      expect(body.zone, `${state} ${zip} zone`).toBe("mid");
      expect(body.service, `${state} ${zip} service`).toBe("ltl");
      expect(body.eligible, `${state} ${zip} eligible`).toBe(true);
      expect(body.estDays.min, `${state} ${zip} estDays.min`).toBe(3);
      expect(body.estDays.max, `${state} ${zip} estDays.max`).toBe(5);
    });
  }

  for (const { zip, desc } of TERRITORY_BOUNDARY) {
    test(`territory boundary preserved — ${zip} (${desc}) stays 'territory'`, async ({
      request,
    }) => {
      const res = await request.get(`${BASE}/api/delivery-zone?zip=${zip}`);
      expect(res.status()).toBe(200);
      const body = (await res.json()) as { ok: boolean; zone?: string; eligible?: boolean };
      expect(body.ok).toBe(true);
      expect(body.zone, `${zip} zone`).toBe("territory");
      expect(body.eligible, `${zip} eligible`).toBe(false);
    });
  }

  // Control: NC ZIP must still return white-glove (not mid/ltl).
  test("NC ZIP 28801 stays 'nc' zone — control (not regressed by NE band addition)", async ({
    request,
  }) => {
    const res = await request.get(`${BASE}/api/delivery-zone?zip=28801`);
    expect(res.status()).toBe(200);
    const body = (await res.json()) as DeliveryZoneOk;
    expect(body.ok).toBe(true);
    expect(body.zone).toBe("nc");
    expect(body.service).toBe("white-glove");
    expect(body.eligible).toBe(true);
  });
});
