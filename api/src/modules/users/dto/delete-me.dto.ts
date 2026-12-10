import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class DeleteMeDto {
    @ApiProperty({ description: 'Current password, to confirm account deletion' })
    @IsString()
    @MinLength(1)
    password: string;
}
