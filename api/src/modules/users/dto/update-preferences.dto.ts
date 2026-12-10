import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional } from 'class-validator';
import { CATEGORY_IDS } from '@/shared/config/categories/categories.config';
import { LANGUAGE_CODES } from '@/shared/config/languages/languages.config';
import { Limits } from '@/shared/config/limits/limits.config';

export class UpdatePreferencesDto {
    @ApiProperty({ required: false, enum: LANGUAGE_CODES })
    @IsOptional()
    @IsIn(LANGUAGE_CODES)
    language?: string;

    @ApiProperty({ required: false, enum: ['METRIC', 'IMPERIAL'] })
    @IsOptional()
    @IsIn(['METRIC', 'IMPERIAL'])
    units?: 'METRIC' | 'IMPERIAL';

    @ApiProperty({ required: false, enum: ['WALK', 'BICYCLE', 'DRIVE'] })
    @IsOptional()
    @IsIn(['WALK', 'BICYCLE', 'DRIVE'])
    default_travel_mode?: 'WALK' | 'BICYCLE' | 'DRIVE';

    @ApiProperty({ required: false, enum: Limits.nearby.radii })
    @IsOptional()
    @IsIn(Limits.nearby.radii as unknown as number[])
    default_radius_m?: number;

    @ApiProperty({ required: false, isArray: true, enum: CATEGORY_IDS })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8)
    @IsIn(CATEGORY_IDS, { each: true })
    default_categories?: string[];

    @ApiProperty({ required: false, enum: ['SYSTEM', 'LIGHT', 'DARK'] })
    @IsOptional()
    @IsIn(['SYSTEM', 'LIGHT', 'DARK'])
    theme?: 'SYSTEM' | 'LIGHT' | 'DARK';

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    proximity_alerts?: boolean;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    visit_suggestions?: boolean;

    @ApiProperty({ required: false, description: 'Push a notification when rain is about to start nearby' })
    @IsOptional()
    @IsBoolean()
    rain_alerts?: boolean;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    intro_completed?: boolean;
}
