import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { Limits } from '@/shared/config/limits/limits.config';

export const TRAVEL_MODES = ['WALK', 'BICYCLE', 'DRIVE'] as const;
export type TravelModeType = (typeof TRAVEL_MODES)[number];

export class WaypointDto {
    @ApiProperty({ example: 'Acropolis Museum' })
    @IsString()
    @MaxLength(200)
    label: string;

    @ApiProperty() @IsLatitude() lat: number;
    @ApiProperty() @IsLongitude() lng: number;

    @ApiProperty({ required: false, description: 'Internal place id' })
    @IsOptional()
    @IsUUID()
    place_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    google_place_id?: string;
}

export class StopDto extends WaypointDto {
    @ApiProperty({ required: false, description: 'Visit duration in minutes (5–360); defaults by category' })
    @IsOptional()
    @IsInt()
    @Min(5)
    @Max(360)
    visit_minutes?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    category?: string;

    @ApiProperty({ required: false, description: 'Day plans: why this stop' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    why?: string;

    @ApiProperty({ required: false, description: 'Day plans: a coffee / lunch break' })
    @IsOptional()
    @IsBoolean()
    is_break?: boolean;
}

export class ComputeRouteDto {
    @ApiProperty({ type: WaypointDto }) @ValidateNested() @Type(() => WaypointDto) origin: WaypointDto;
    @ApiProperty({ type: WaypointDto }) @ValidateNested() @Type(() => WaypointDto) destination: WaypointDto;

    @ApiProperty({ type: [StopDto], required: false })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(Limits.routes.maxDayPlanStops)
    @ValidateNested({ each: true })
    @Type(() => StopDto)
    stops?: StopDto[];

    @ApiProperty({ enum: TRAVEL_MODES }) @IsIn(TRAVEL_MODES as unknown as string[]) mode: TravelModeType;

    @ApiProperty({ required: false, description: 'Departure (ISO). Omit for "Leave now".' })
    @IsOptional()
    @IsISO8601()
    departure_at?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(5)
    lang?: string;
}

export class RoutePoisDto {
    @ApiProperty({ description: 'Encoded polyline of the route' })
    @IsString()
    @MinLength(4)
    @MaxLength(100000)
    polyline: string;

    @ApiProperty({ enum: TRAVEL_MODES }) @IsIn(TRAVEL_MODES as unknown as string[]) mode: TravelModeType;

    @ApiProperty({ required: false, description: 'Corridor width in metres (100–10000)' })
    @IsOptional()
    @IsInt()
    @Min(Limits.routes.corridorMin)
    @Max(Limits.routes.corridorMax)
    corridor_m?: number;

    @ApiProperty({ required: false, isArray: true, enum: CATEGORY_IDS })
    @IsOptional()
    @IsArray()
    @IsIn(CATEGORY_IDS, { each: true })
    categories?: string[];

    @ApiProperty({ required: false, description: 'Route duration in seconds (for "closed when you pass")' })
    @IsOptional()
    @IsInt()
    @Min(0)
    duration_s?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsISO8601()
    departure_at?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(5)
    lang?: string;
}

export class SaveRouteDto extends ComputeRouteDto {
    @ApiProperty({ maxLength: 100 })
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    name: string;

    @ApiProperty({ required: false, enum: ['ROUTE', 'DAY_PLAN'] })
    @IsOptional()
    @IsIn(['ROUTE', 'DAY_PLAN'])
    kind?: 'ROUTE' | 'DAY_PLAN';

    @ApiProperty({ required: false })
    @IsOptional()
    @IsInt()
    @Min(Limits.routes.corridorMin)
    @Max(Limits.routes.corridorMax)
    corridor_m?: number;

    @ApiProperty({ required: false, isArray: true, enum: CATEGORY_IDS })
    @IsOptional()
    @IsArray()
    @IsIn(CATEGORY_IDS, { each: true })
    categories?: string[];

    @ApiProperty({ required: false, description: 'Day planner form, for "regenerate"' })
    @IsOptional()
    plan_input?: Record<string, unknown>;

    @ApiProperty({ required: false, description: 'Selected route polyline (recomputed if omitted)' })
    @IsOptional()
    @IsString()
    @MaxLength(100000)
    encoded_polyline?: string;

    @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(0) distance_m?: number;
    @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(0) duration_s?: number;
}

export class UpdateRouteDto {
    @ApiProperty({ required: false }) @IsOptional() @IsString() @MinLength(1) @MaxLength(100) name?: string;
    @ApiProperty({ type: WaypointDto, required: false }) @IsOptional() @ValidateNested() @Type(() => WaypointDto) origin?: WaypointDto;
    @ApiProperty({ type: WaypointDto, required: false }) @IsOptional() @ValidateNested() @Type(() => WaypointDto) destination?: WaypointDto;

    @ApiProperty({ type: [StopDto], required: false })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(Limits.routes.maxDayPlanStops)
    @ValidateNested({ each: true })
    @Type(() => StopDto)
    stops?: StopDto[];

    @ApiProperty({ enum: TRAVEL_MODES, required: false }) @IsOptional() @IsIn(TRAVEL_MODES as unknown as string[]) mode?: TravelModeType;
    @ApiProperty({ required: false, nullable: true }) @IsOptional() @IsISO8601() departure_at?: string | null;
    @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(Limits.routes.corridorMin) @Max(Limits.routes.corridorMax) corridor_m?: number;
    @ApiProperty({ required: false, isArray: true, enum: CATEGORY_IDS }) @IsOptional() @IsArray() @IsIn(CATEGORY_IDS, { each: true }) categories?: string[];
}
