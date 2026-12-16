import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { E164_REGEX, normalizePhone } from '@/shared/utils/phone/phone.utils';

/** Trimmed text; an empty string clears the field (null). */
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);
const phone = ({ value }: { value: unknown }) => (typeof value === 'string' ? (value.trim() ? normalizePhone(value.trim()) : null) : value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const text = (max: number) => [IsOptional(), Transform(trimOrNull), IsString(), MaxLength(max)];
const apply = (decorators: PropertyDecorator[]) => (target: object, key: string) => decorators.forEach((d) => d(target, key));

/**
 * A person's emergency and health details. The one shape used everywhere they are edited: by the traveller in
 * the app (PUT /me/emergency-card) and by an agency on the customer (`profile` of a customer). Every field is
 * optional; leaving one out keeps it, `null` or an empty string clears it.
 */
export class TravellerProfileDto {
    @ApiPropertyOptional({ example: 'Maria Papadopoulou', description: 'Full name as on the passport' }) @apply(text(200)) full_name?: string | null;

    @ApiPropertyOptional({ example: '1985-04-23', description: 'YYYY-MM-DD' })
    @IsOptional()
    @Transform(trimOrNull)
    @Matches(DATE, { message: 'Use the format YYYY-MM-DD' })
    date_of_birth?: string | null;

    @ApiPropertyOptional({ example: 'Greek' }) @apply(text(80)) nationality?: string | null;
    @ApiPropertyOptional({ example: 'English' }) @apply(text(60)) preferred_language?: string | null;
    @ApiPropertyOptional({ example: 'A+' }) @apply(text(10)) blood_type?: string | null;
    @ApiPropertyOptional({ example: 'Peanuts, shellfish' }) @apply(text(1000)) allergies?: string | null;
    @ApiPropertyOptional({ example: 'Insulin, twice a day' }) @apply(text(1000)) medications?: string | null;
    @ApiPropertyOptional({ example: 'Vegetarian, no pork' }) @apply(text(1000)) dietary?: string | null;
    @ApiPropertyOptional({ example: 'Uses a walking stick; carries an inhaler' }) @apply(text(2000)) medical_notes?: string | null;
    @ApiPropertyOptional({ example: 'Allianz Travel' }) @apply(text(120)) insurance_provider?: string | null;
    @ApiPropertyOptional({ example: 'TRV-1234567' }) @apply(text(120)) insurance_policy?: string | null;
    @ApiPropertyOptional({ example: '+4989123456' }) @apply(text(40)) insurance_phone?: string | null;
    @ApiPropertyOptional({ example: 'Nikos Papadopoulos' }) @apply(text(120)) emergency_contact_name?: string | null;
    @ApiPropertyOptional({ example: 'Husband' }) @apply(text(60)) emergency_contact_relation?: string | null;

    @ApiPropertyOptional({ example: '+306912345678' })
    @IsOptional()
    @Transform(phone)
    @Matches(E164_REGEX, { message: 'Enter the phone in international format, e.g. +306912345678' })
    emergency_contact_phone?: string | null;
}
