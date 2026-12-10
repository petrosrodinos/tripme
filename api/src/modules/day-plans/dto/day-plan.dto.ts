import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { StopDto, TRAVEL_MODES, WaypointDto, type TravelModeType } from '@/modules/routes/dto/route.dto';

export const PACES = ['RELAXED', 'NORMAL', 'PACKED'] as const;
export type Pace = (typeof PACES)[number];

export class DayPlanDto {
    @ApiProperty({ type: WaypointDto }) @ValidateNested() @Type(() => WaypointDto) start: WaypointDto;

    @ApiProperty({ enum: ['same', 'place', 'anywhere'] })
    @IsIn(['same', 'place', 'anywhere'])
    end_mode: 'same' | 'place' | 'anywhere';

    @ApiProperty({ type: WaypointDto, required: false })
    @IsOptional()
    @ValidateNested()
    @Type(() => WaypointDto)
    end?: WaypointDto;

    @ApiProperty({ example: '2026-12-10', description: 'Local date at the start location' })
    @Matches(/^\d{4}-\d{2}-\d{2}$/)
    date: string;

    @ApiProperty({ example: '10:00', description: 'Local start time' })
    @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    start_time: string;

    @ApiProperty({ required: false, description: 'Duration in hours (1–12); or give end_time' })
    @IsOptional()
    @IsNumber()
    @Min(1)
    @Max(12)
    duration_hours?: number;

    @ApiProperty({ required: false, example: '18:00' })
    @IsOptional()
    @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    end_time?: string;

    @ApiProperty({ enum: TRAVEL_MODES }) @IsIn(TRAVEL_MODES as unknown as string[]) mode: TravelModeType;

    @ApiProperty({ isArray: true, enum: CATEGORY_IDS, required: false })
    @IsOptional()
    @IsArray()
    @IsIn(CATEGORY_IDS, { each: true })
    categories?: string[];

    @ApiProperty({ required: false, maxLength: 300 })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    interests?: string;

    @ApiProperty({ enum: PACES, required: false }) @IsOptional() @IsIn(PACES as unknown as string[]) pace?: Pace;
    @ApiProperty({ required: false }) @IsOptional() @IsBoolean() coffee_break?: boolean;
    @ApiProperty({ required: false }) @IsOptional() @IsBoolean() lunch_break?: boolean;
    @ApiProperty({ required: false }) @IsOptional() @IsBoolean() free_only?: boolean;
    @ApiProperty({ required: false }) @IsOptional() @IsBoolean() wheelchair_only?: boolean;
    @ApiProperty({ required: false, default: true }) @IsOptional() @IsBoolean() prefer_indoor_if_rain?: boolean;

    @ApiProperty({ required: false, description: 'Plan from the places of this list ("default" = Favorites)' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    list_id?: string;

    @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(5) lang?: string;
}

export class AlternativeStopDto {
    @ApiProperty({ type: [StopDto], description: 'Current plan stops in order' })
    @IsArray()
    @ArrayMaxSize(12)
    @ValidateNested({ each: true })
    @Type(() => StopDto)
    stops: StopDto[];

    @ApiProperty({ description: 'Index of the stop to replace' })
    @IsInt()
    @Min(0)
    @Max(11)
    index: number;

    @ApiProperty({ enum: TRAVEL_MODES }) @IsIn(TRAVEL_MODES as unknown as string[]) mode: TravelModeType;

    @ApiProperty({ required: false, isArray: true, description: 'Place ids already rejected for this slot' })
    @IsOptional()
    @IsArray()
    @IsUUID('all', { each: true })
    exclude?: string[];

    @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(5) lang?: string;
}
