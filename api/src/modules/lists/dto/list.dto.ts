import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateListDto {
    @ApiProperty({ maxLength: 60 })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(60)
    name: string;

    @ApiProperty({ required: false, description: 'Optional emoji icon' })
    @IsOptional()
    @IsString()
    @MaxLength(16)
    emoji?: string | null;
}

export class UpdateListDto {
    @ApiProperty({ required: false, maxLength: 60 })
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(60)
    name?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(16)
    emoji?: string | null;
}

export class ReorderListsDto {
    @ApiProperty({ type: [String], description: 'List ids in the desired order' })
    @IsArray()
    @ArrayMaxSize(100)
    @IsUUID('all', { each: true })
    ids: string[];
}

export class AddListItemDto {
    @ApiProperty()
    @IsUUID()
    place_id: string;
}

export class UpdateListItemDto {
    @ApiProperty({ description: 'New 0-based position in custom order' })
    @IsInt()
    @Min(0)
    position: number;
}

export class ReorderItemsDto {
    @ApiProperty({ type: [String], description: 'Place ids in the desired custom order' })
    @IsArray()
    @ArrayMaxSize(1000)
    @IsUUID('all', { each: true })
    place_ids: string[];
}
