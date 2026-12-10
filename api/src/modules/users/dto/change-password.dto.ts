import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
    @ApiProperty()
    @IsString()
    @MinLength(1)
    current_password: string;

    @ApiProperty({ minLength: 8 })
    @IsString()
    @MinLength(8)
    @MaxLength(128)
    new_password: string;

    @ApiProperty({ required: false, description: "This device's refresh token, so this session stays signed in" })
    @IsOptional()
    @IsString()
    refresh_token?: string;
}
