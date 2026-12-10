import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class SummaryActionDto {
    @ApiProperty({ required: false, description: 'Language; omit for all languages' })
    @IsOptional()
    @IsString()
    @MaxLength(5)
    lang?: string;

    @ApiProperty({ required: false, enum: ['SHORT', 'LONG'] })
    @IsOptional()
    @IsIn(['SHORT', 'LONG'])
    length?: 'SHORT' | 'LONG';
}
