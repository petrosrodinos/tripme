import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsOptional, IsPhoneNumber, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { Limits } from '@/shared/config/limits/limits.config';
import { E164_REGEX, normalizePhone } from '@/shared/utils/phone/phone.utils';

const trimOrUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : (value ?? undefined));
const emailOrUndefined = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() || undefined : (value ?? undefined));

/** Invite by phone (in-app + join link) and, for agency trip groups, by email. At least one is needed. */
export class CreateInviteDto {
    @ApiProperty({ required: false, example: '+306912345678', description: 'E.164 phone of the person to invite' })
    @IsOptional()
    @Transform(({ value }) => (value === '' || value == null ? undefined : normalizePhone(value)))
    @Matches(E164_REGEX, { message: 'Enter the phone in international format, e.g. +306912345678' })
    @IsPhoneNumber(undefined, { message: 'Enter a valid phone number' })
    phone?: string;

    @ApiProperty({ required: false, example: 'maria@example.com', description: 'Email to send the join link to (agency trip groups)' })
    @IsOptional()
    @Transform(emailOrUndefined)
    @IsEmail({}, { message: 'Enter a valid email' })
    @MaxLength(200)
    email?: string;

    @ApiProperty({ required: false, example: 'Maria Papadopoulou', description: "Traveller's name, shown while the invite is pending (agency trip groups)" })
    @IsOptional()
    @Transform(trimOrUndefined)
    @IsString()
    @MaxLength(80)
    name?: string;
}

/** One CSV row; checked row by row so one bad row doesn't stop the rest. */
export class BulkInviteRowDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    name?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    phone?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    email?: string;
}

export class BulkInviteDto {
    @ApiProperty({ type: [BulkInviteRowDto], maxItems: Limits.agency.maxBulkInvites })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(Limits.agency.maxBulkInvites)
    @ValidateNested({ each: true })
    @Type(() => BulkInviteRowDto)
    invites: BulkInviteRowDto[];
}

export class MarkArrivalDto {
    @ApiProperty({ description: 'true: at the meeting point; false: not (yet)' })
    @IsBoolean()
    here: boolean;
}
