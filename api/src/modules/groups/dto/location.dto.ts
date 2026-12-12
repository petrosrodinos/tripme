import { ApiProperty } from '@nestjs/swagger';
import { IsLatitude, IsLongitude, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class UpdateLocationDto {
    @ApiProperty({ example: 38.7223 })
    @IsLatitude()
    lat: number;

    @ApiProperty({ example: -9.1393 })
    @IsLongitude()
    lng: number;

    @ApiProperty({ required: false, description: 'Accuracy radius in metres' })
    @IsOptional()
    @IsNumber()
    @Min(0)
    @Max(100000)
    accuracy?: number | null;

    @ApiProperty({ required: false, description: 'Direction of travel in degrees' })
    @IsOptional()
    @IsNumber()
    @Min(0)
    @Max(360)
    heading?: number | null;
}
