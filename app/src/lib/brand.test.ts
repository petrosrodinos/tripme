import { describe, expect, it } from "vitest";
import { readableOn, shade, tint } from "./brand";
import { isBareDomain } from "./domain";
import { parseTags, brandingSchema, itinerarySchema, partnerSchema } from "@/features/agency-workspace/validation-schemas/workspace.schema";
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
    it("needs a picked place with coordinates for a partner", () => {
        const base = { name: "Winery", category: "TASTING", description: "", price_text: "", booking_url: "", trip_id: "__all", active: true };
        const place = { name: "Lyrarakis", address: "Alagni 701 00, Greece", lat: 35.18, lng: 25.21, google_place_id: "ChIJabc", local_address: null };
        expect(partnerSchema.safeParse({ ...base, place: null }).success).toBe(false);
        expect(partnerSchema.safeParse({ ...base, place: { ...place, lat: null, lng: null } }).success).toBe(false);
        expect(partnerSchema.safeParse({ ...base, place }).success).toBe(true);
    });
    it("normalises tags", () => {
        expect(parseTags(" VIP, wine lovers,vip ,, ")).toEqual(["vip", "wine lovers"]);
    });
    it("validates branding like the API", () => {
        expect(brandingSchema.safeParse({ app_name: "", brand_color: "#0F766E", custom_domain: "Trips.Acme.com", website: "", support_phone: "", review_url: "" }).success).toBe(true);
        expect(brandingSchema.safeParse({ app_name: "", brand_color: "teal", custom_domain: "", website: "", support_phone: "", review_url: "" }).success).toBe(false);
        expect(brandingSchema.safeParse({ app_name: "", brand_color: "", custom_domain: "https://acme.com", website: "", support_phone: "", review_url: "" }).success).toBe(false);
        expect(brandingSchema.safeParse({ app_name: "", brand_color: "", custom_domain: "", website: "", support_phone: "+302101234567", review_url: "" }).success).toBe(true);
        expect(brandingSchema.safeParse({ app_name: "", brand_color: "", custom_domain: "", website: "", support_phone: "+30210", review_url: "" }).success).toBe(false);
    });
    it("rejects an itinerary entry that ends before it starts", () => {
        const base = { day: "2026-05-12", start_time: "13:00", end_time: "12:00", kind: "MEAL", title: "Lunch", notes: "", group_id: "x", place: null, local_address: "", outdoor: false, notify: true };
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

describe("custom domains", () => {
    it("tells bare domains from subdomains", () => {
        expect(isBareDomain("acme.com")).toBe(true);
        expect(isBareDomain("acme.co.uk")).toBe(true);
        expect(isBareDomain("acme.com.gr")).toBe(true);
        expect(isBareDomain("trips.acme.com")).toBe(false);
        expect(isBareDomain("trips.acme.co.uk")).toBe(false);
    });
});
