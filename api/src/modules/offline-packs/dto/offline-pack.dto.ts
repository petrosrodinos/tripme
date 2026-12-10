import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';

export class BBoxDto {
    @ApiProperty() @IsLatitude() min_lat: number;
    @ApiProperty() @IsLongitude() min_lng: number;
    @ApiProperty() @IsLatitude() max_lat: number;
    @ApiProperty() @IsLongitude() max_lng: number;
}

export class OfflinePackSourceDto {
    @ApiProperty({ enum: ['AREA', 'LIST', 'ROUTE'] })
    @IsIn(['AREA', 'LIST', 'ROUTE'])
    source: 'AREA' | 'LIST' | 'ROUTE';

    @ApiProperty({ type: BBoxDto, required: false, description: 'AREA: visible map area (max 20 × 20 km)' })
    @IsOptional()
    @ValidateNested()
    @Type(() => BBoxDto)
    bbox?: BBoxDto;

    @ApiProperty({ required: false, description: 'LIST: list id or "default"; ROUTE: saved route id' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    source_id?: string;

    @ApiProperty({ required: false }) @IsOptional() @IsBoolean() include_food?: boolean;
    @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(5) lang?: string;
}

export class CreateOfflinePackDto extends OfflinePackSourceDto {
    @ApiProperty({ maxLength: 80 })
    @IsString()
    @MinLength(1)
    @MaxLength(80)
    name: string;
}

export class PackIdDto {
    @ApiProperty() @IsUUID() id: string;
}
