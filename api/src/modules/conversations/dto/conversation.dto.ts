import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class AskQuestionDto {
    @ApiProperty({ maxLength: 500 })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    content: string;

    @ApiProperty({ required: false, description: 'Preferred answer language (falls back to the user preference)' })
    @IsOptional()
    @IsString()
    @MaxLength(5)
    lang?: string;
}

export class StartConversationDto {
    @ApiProperty({ required: false, maxLength: 500, description: 'Optional first question; when present the answer streams (SSE)' })
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    content?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(5)
    lang?: string;
}

export class RetryDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(5)
    lang?: string;
}
