import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsPhoneNumber, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { E164_REGEX, normalizePhone } from '@/shared/utils/phone/phone.utils';

export class RegisterEmailDto {
    @ApiProperty({ example: 'user@example.com', format: 'email' })
    @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
    @IsEmail()
    @MaxLength(254)
    email: string;

    @ApiProperty({ example: 'password123', minLength: 8 })
    @IsString()
    @MinLength(8)
    @MaxLength(128)
    password: string;

    @ApiProperty({ required: false, example: 'Maria' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    display_name?: string;

    @ApiProperty({ example: '+306912345678', description: 'E.164 phone (required): travel companions invite you by it, and guides are reachable on it' })
    @Transform(({ value }) => normalizePhone(value) || undefined)
    @IsString({ message: 'Enter your phone number' })
    @Matches(E164_REGEX, { message: 'Enter the phone in international format, e.g. +306912345678' })
    @IsPhoneNumber(undefined, { message: 'Enter a valid phone number' })
    phone: string;

    @ApiProperty({ required: false, description: 'Staff invite token from an agency invite link: the new account joins that agency' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    agency_invite?: string;
}
