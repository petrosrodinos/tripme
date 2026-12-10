import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateMeDto {
    @ApiProperty({ required: false, example: 'Maria' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    display_name?: string;
}
