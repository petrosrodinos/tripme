import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsPhoneNumber, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { E164_REGEX, normalizePhone } from '@/shared/utils/phone/phone.utils';

export class UpdateMeDto {
    @ApiProperty({ required: false, example: 'Maria' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    display_name?: string;

    @ApiProperty({ required: false, example: 'new@example.com', format: 'email', description: 'New sign-in email; takes effect immediately' })
    @IsOptional()
    @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
    @IsEmail({}, { message: 'Enter a valid email address' })
    @MaxLength(254)
    email?: string;

    @ApiProperty({ required: false, nullable: true, example: '+306912345678', description: 'E.164 phone; empty string or null removes it' })
    @IsOptional()
    @Transform(({ value }) => (value === null ? '' : normalizePhone(value)))
    @IsString()
    @ValidateIf((_, v) => v !== '')
    @Matches(E164_REGEX, { message: 'Enter the phone in international format, e.g. +306912345678' })
    @IsPhoneNumber(undefined, { message: 'Enter a valid phone number' })
    phone?: string;
}
