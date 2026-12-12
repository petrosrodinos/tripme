import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsPhoneNumber, Matches } from 'class-validator';
import { E164_REGEX, normalizePhone } from '@/shared/utils/phone/phone.utils';

export class CreateInviteDto {
    @ApiProperty({ example: '+306912345678', description: 'E.164 phone of the person to invite' })
    @Transform(({ value }) => normalizePhone(value))
    @Matches(E164_REGEX, { message: 'Enter the phone in international format, e.g. +306912345678' })
    @IsPhoneNumber(undefined, { message: 'Enter a valid phone number' })
    phone: string;
}
