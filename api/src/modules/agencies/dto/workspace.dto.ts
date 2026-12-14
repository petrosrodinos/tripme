import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsEmail,
    IsEnum,
    IsIn,
    IsInt,
    IsLatitude,
    IsLongitude,
    IsNumber,
    IsOptional,
    IsString,
    IsUrl,
    IsUUID,
    Matches,
    Max,
    MaxLength,
    Min,
    MinLength,
} from 'class-validator';
import { ItineraryKind, PartnerRequestStatus } from 'generated/prisma';
import { Limits } from '@/shared/config/limits/limits.config';
import { E164_REGEX, normalizePhone } from '@/shared/utils/phone/phone.utils';

const L = Limits.agency;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Trimmed text; an empty string clears the field (null). */
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);
const lower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() || null : value);
const phone = ({ value }: { value: unknown }) => (typeof value === 'string' ? (value.trim() ? normalizePhone(value.trim()) : null) : value);
const URL_OPTS = { require_protocol: true, protocols: ['http', 'https'] };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX = /^#[0-9a-fA-F]{6}$/;
const HOST = /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export const PARTNER_CATEGORIES = ['RESTAURANT', 'TASTING', 'EXCURSION', 'BOAT', 'SHOP', 'OTHER'] as const;

// ───────────── Branding (§12.9) ─────────────

export class UpdateBrandingDto {
    @ApiPropertyOptional({ example: 'Acme Tours', description: 'Name travellers see instead of TripMe' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(40)
    app_name?: string | null;

    @ApiPropertyOptional({ example: '#0f766e' })
    @IsOptional()
    @Transform(trimOrNull)
    @Matches(HEX, { message: 'Use a colour like #0f766e' })
    brand_color?: string | null;

    @ApiPropertyOptional({ example: 'trips.acme.com' })
    @IsOptional()
    @Transform(lower)
    @Matches(HOST, { message: 'Enter a domain like trips.acme.com' })
    custom_domain?: string | null;

    @ApiPropertyOptional({ example: 'https://acme.com' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsUrl(URL_OPTS, { message: 'Enter a full link (https://…)' })
    @MaxLength(500)
    website?: string | null;

    @ApiPropertyOptional({ example: '+302101234567' })
    @IsOptional()
    @Transform(phone)
    @Matches(E164_REGEX, { message: 'Enter the phone in international format, e.g. +302101234567' })
    support_phone?: string | null;

    @ApiPropertyOptional({ example: 'https://g.page/r/acme/review' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsUrl(URL_OPTS, { message: 'Enter a full link (https://…)' })
    @MaxLength(500)
    review_url?: string | null;
}

// ───────────── CRM ─────────────

export class CreateCustomerDto {
    @ApiPropertyOptional({ example: 'Maria Papadopoulou' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(120)
    name?: string | null;

    @ApiPropertyOptional({ example: 'maria@example.com' })
    @IsOptional()
    @Transform(lower)
    @IsEmail({}, { message: 'Enter a valid email' })
    @MaxLength(200)
    email?: string | null;

    @ApiPropertyOptional({ example: '+306912345678' })
    @IsOptional()
    @Transform(phone)
    @Matches(E164_REGEX, { message: 'Enter the phone in international format, e.g. +306912345678' })
    phone?: string | null;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(L.customerNotesMax)
    notes?: string | null;

    @ApiPropertyOptional({ type: [String], example: ['vip', 'school'] })
    @IsOptional()
    @Transform(({ value }) => (Array.isArray(value) ? [...new Set(value.map((t) => String(t).trim().toLowerCase()).filter(Boolean))] : value))
    @IsArray()
    @ArrayMaxSize(L.customerTagsMax)
    @IsString({ each: true })
    @MaxLength(L.customerTagMax, { each: true })
    tags?: string[];

    @ApiPropertyOptional({ example: '1985-04-23' })
    @IsOptional()
    @Transform(trimOrNull)
    @Matches(DATE, { message: 'Use the format YYYY-MM-DD' })
    date_of_birth?: string | null;

    @ApiPropertyOptional({ example: 'Greek' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(80)
    nationality?: string | null;

    @ApiPropertyOptional({ example: 'English' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(60)
    preferred_language?: string | null;

    @ApiPropertyOptional({ example: 'Nikos Papadopoulos' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(120)
    emergency_contact_name?: string | null;

    @ApiPropertyOptional({ example: 'Husband' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(60)
    emergency_contact_relation?: string | null;

    @ApiPropertyOptional({ example: '+306912345678' })
    @IsOptional()
    @Transform(phone)
    @Matches(E164_REGEX, { message: 'Enter the phone in international format, e.g. +306912345678' })
    emergency_contact_phone?: string | null;

    @ApiPropertyOptional({ example: 'Peanuts, shellfish' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(1000)
    allergies?: string | null;

    @ApiPropertyOptional({ example: 'Vegetarian, no pork' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(1000)
    dietary?: string | null;

    @ApiPropertyOptional({ example: 'Uses a walking stick; carries an inhaler' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(2000)
    medical_notes?: string | null;
}

export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}

export class AddCustomerToTripDto {
    @ApiProperty({ description: 'Trip group to invite the customer into' })
    @IsUUID()
    group_id: string;
}

// ───────────── Knowledge (§12.9) ─────────────

export class CreateKnowledgeDto {
    @ApiProperty({ example: 'Dress code for monasteries' })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(L.knowledgeTitleMax)
    title: string;

    @ApiProperty({ example: 'Shoulders and knees covered. Wraps are lent at the entrance.' })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(L.knowledgeBodyMax)
    body: string;

    @ApiPropertyOptional({ description: 'Only for this trip; leave out for every trip of the agency' })
    @IsOptional()
    @IsUUID()
    trip_id?: string | null;
}

export class UpdateKnowledgeDto extends PartialType(CreateKnowledgeDto) {}

// ───────────── Itinerary (§12.8) ─────────────

export class CreateItineraryItemDto {
    @ApiProperty({ example: '2026-05-13' })
    @Matches(DATE, { message: 'Use the format YYYY-MM-DD' })
    day: string;

    @ApiPropertyOptional({ example: '09:30' })
    @IsOptional()
    @Transform(trimOrNull)
    @Matches(TIME, { message: 'Use the format HH:mm' })
    start_time?: string | null;

    @ApiPropertyOptional({ example: '11:00' })
    @IsOptional()
    @Transform(trimOrNull)
    @Matches(TIME, { message: 'Use the format HH:mm' })
    end_time?: string | null;

    @ApiProperty({ enum: ItineraryKind })
    @IsEnum(ItineraryKind)
    kind: ItineraryKind;

    @ApiProperty({ example: 'Knossos palace' })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(L.itineraryTitleMax)
    title: string;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(L.itineraryNotesMax)
    notes?: string | null;

    @ApiPropertyOptional({ description: 'Group the entry is for; leave out for the whole trip' })
    @IsOptional()
    @IsUUID()
    group_id?: string | null;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(200)
    place_name?: string | null;

    @ApiPropertyOptional()
    @IsOptional()
    @IsLatitude()
    lat?: number | null;

    @ApiPropertyOptional()
    @IsOptional()
    @IsLongitude()
    lng?: number | null;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(300)
    address?: string | null;

    @ApiPropertyOptional({ description: 'Address in the local language (shown to a taxi driver)' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(300)
    local_address?: string | null;

    @ApiPropertyOptional({ description: 'Internal place id when picked from search' })
    @IsOptional()
    @IsUUID()
    place_id?: string | null;

    @ApiPropertyOptional({ description: 'Outdoors: weather-aware replanning can suggest a swap' })
    @IsOptional()
    @IsBoolean()
    outdoor?: boolean;

    @ApiPropertyOptional({ description: 'Notify the travellers of this change (default: yes, while the trip is ahead or running)' })
    @IsOptional()
    @IsBoolean()
    notify?: boolean;
}

export class UpdateItineraryItemDto extends PartialType(CreateItineraryItemDto) {}

export class DeleteItineraryItemQuery {
    @ApiPropertyOptional()
    @IsOptional()
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    notify?: boolean;
}

// ───────────── Announcements (§12.10) ─────────────

export class CreateAnnouncementDto {
    @ApiProperty({ example: 'Lunch moved to 13:30, meet at the fountain.' })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(L.announcementMax)
    body: string;

    @ApiPropertyOptional({ description: 'Only this group; leave out for the whole trip' })
    @IsOptional()
    @IsUUID()
    group_id?: string | null;

    @ApiPropertyOptional({ description: 'Text travellers who have no push notifications (needs SMS configured)' })
    @IsOptional()
    @IsBoolean()
    sms_fallback?: boolean;
}

// ───────────── Trip safety settings & recap (§12.10, §12.11) ─────────────

export class TripSettingsDto {
    @ApiPropertyOptional({ example: 1000, description: 'Drift alert distance in metres; null turns it off' })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(L.driftMinMeters)
    @Max(L.driftMaxMeters)
    drift_alert_m?: number | null;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsUrl(URL_OPTS, { message: 'Enter a full link (https://…)' })
    @MaxLength(500)
    review_url?: string | null;

    @ApiPropertyOptional({ example: 'Rhodes in September' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(120)
    next_trip_title?: string | null;

    @ApiPropertyOptional({ example: '10% off for returning travellers' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(500)
    next_trip_text?: string | null;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsUrl(URL_OPTS, { message: 'Enter a full link (https://…)' })
    @MaxLength(500)
    next_trip_url?: string | null;
}

// ───────────── Partner places (§12.11) ─────────────

export class CreatePartnerDto {
    @ApiProperty({ example: 'Lyrarakis winery tasting' })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ enum: PARTNER_CATEGORIES })
    @IsIn(PARTNER_CATEGORIES)
    category: (typeof PARTNER_CATEGORIES)[number];

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(2000)
    description?: string | null;

    @ApiPropertyOptional({ example: '€35 per person' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(80)
    price_text?: string | null;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsUrl(URL_OPTS, { message: 'Enter a full link (https://…)' })
    @MaxLength(500)
    booking_url?: string | null;

    @ApiProperty()
    @IsLatitude()
    lat: number;

    @ApiProperty()
    @IsLongitude()
    lng: number;

    @ApiPropertyOptional()
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(300)
    address?: string | null;

    @ApiPropertyOptional({ description: 'Only on this trip; leave out for every trip' })
    @IsOptional()
    @IsUUID()
    trip_id?: string | null;

    @ApiPropertyOptional()
    @IsOptional()
    @IsBoolean()
    active?: boolean;
}

export class UpdatePartnerDto extends PartialType(CreatePartnerDto) {}

export class UpdatePartnerRequestDto {
    @ApiProperty({ enum: [PartnerRequestStatus.CONFIRMED, PartnerRequestStatus.DECLINED] })
    @IsIn([PartnerRequestStatus.CONFIRMED, PartnerRequestStatus.DECLINED])
    status: PartnerRequestStatus;
}

// ───────────── Traveller side ─────────────

export class PartnerInterestDto {
    @ApiPropertyOptional({ example: '2 people, Thursday evening' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(L.partnerNoteMax)
    note?: string | null;
}

export class SosDto {
    @ApiPropertyOptional()
    @IsOptional()
    @IsLatitude()
    lat?: number;

    @ApiPropertyOptional()
    @IsOptional()
    @IsLongitude()
    lng?: number;

    @ApiPropertyOptional()
    @IsOptional()
    @IsNumber()
    accuracy?: number;

    @ApiPropertyOptional({ example: 'Twisted my ankle near the harbour' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(300)
    message?: string | null;
}

export class TripQuestionDto {
    @ApiProperty({ example: 'What time is dinner tonight?' })
    @Transform(trim)
    @IsString()
    @MinLength(2)
    @MaxLength(L.tripQuestionMax)
    question: string;
}

const card = () => [IsOptional(), Transform(trimOrNull), IsString(), MaxLength(200)];
const apply = (decorators: PropertyDecorator[]) => (target: object, key: string) => decorators.forEach((d) => d(target, key));

export class EmergencyCardDto {
    @ApiPropertyOptional() @apply(card()) full_name?: string | null;
    @ApiPropertyOptional() @apply(card()) insurance_provider?: string | null;
    @ApiPropertyOptional() @apply(card()) insurance_policy?: string | null;
    @ApiPropertyOptional() @apply(card()) insurance_phone?: string | null;
    @ApiPropertyOptional() @apply([IsOptional(), Transform(trimOrNull), IsString(), MaxLength(500)]) allergies?: string | null;
    @ApiPropertyOptional() @apply([IsOptional(), Transform(trimOrNull), IsString(), MaxLength(500)]) medications?: string | null;
    @ApiPropertyOptional() @apply([IsOptional(), Transform(trimOrNull), IsString(), MaxLength(1000)]) medical_notes?: string | null;
    @ApiPropertyOptional() @apply([IsOptional(), Transform(trimOrNull), IsString(), MaxLength(10)]) blood_type?: string | null;
    @ApiPropertyOptional() @apply(card()) emergency_contact_name?: string | null;
    @ApiPropertyOptional() @apply(card()) emergency_contact_phone?: string | null;
}
