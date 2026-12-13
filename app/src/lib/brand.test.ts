import { describe, expect, it } from "vitest";
import { readableOn, shade, tint } from "./brand";
import { parseCoords, parseTags, brandingSchema, itinerarySchema } from "@/features/agency-workspace/validation-schemas/workspace.schema";
import { formatTripDay, tripDays } from "@/pages/agency/utils/trip-dates";

describe("brand colours", () => {
    it("picks readable text", () => {
        expect(readableOn("#ffffff")).toBe("#000000");
        expect(readableOn("#0f766e")).toBe("#ffffff");
        expect(readableOn("#facc15")).toBe("#000000");
        expect(readableOn("nope")).toBe("#ffffff");
    });
    it("tints and shades", () => {
        expect(tint("#000000", 0.5)).toBe("#808080");
        expect(shade("#ffffff", 0.5)).toBe("#808080");
    });
});

describe("agency form helpers", () => {
    it("reads coordinates and map links", () => {
        expect(parseCoords("35.3387, 25.1442")).toEqual({ lat: 35.3387, lng: 25.1442 });
        expect(parseCoords("https://www.google.com/maps/@35.3387,25.1442,15z")).toEqual({ lat: 35.3387, lng: 25.1442 });
        expect(parseCoords("95, 10")).toBeNull();
        expect(parseCoords("Heraklion")).toBeNull();
    });
    it("normalises tags", () => {
        expect(parseTags(" VIP, wine lovers,vip ,, ")).toEqual(["vip", "wine lovers"]);
    });
    it("validates branding like the API", () => {
        expect(brandingSchema.safeParse({ app_name: "", brand_color: "#0F766E", custom_domain: "Trips.Acme.com", website: "", support_phone: "", review_url: "" }).success).toBe(true);
        expect(brandingSchema.safeParse({ app_name: "", brand_color: "teal", custom_domain: "", website: "", support_phone: "", review_url: "" }).success).toBe(false);
        expect(brandingSchema.safeParse({ app_name: "", brand_color: "", custom_domain: "https://acme.com", website: "", support_phone: "", review_url: "" }).success).toBe(false);
    });
    it("rejects an itinerary entry that ends before it starts", () => {
        const base = { day: "2026-05-12", start_time: "13:00", end_time: "12:00", kind: "MEAL", title: "Lunch", notes: "", group_id: "x", place_name: "", address: "", local_address: "", coords: "", outdoor: false, notify: true };
        expect(itinerarySchema.safeParse(base).success).toBe(false);
        expect(itinerarySchema.safeParse({ ...base, end_time: "14:00" }).success).toBe(true);
    });
});

describe("trip days", () => {
    it("lists every day of the trip", () => {
        expect(tripDays("2026-05-30", "2026-06-02")).toEqual(["2026-05-30", "2026-05-31", "2026-06-01", "2026-06-02"]);
        expect(formatTripDay("2026-06-01", "2026-05-30")).toMatch(/^Day 3 · /);
    });
});
