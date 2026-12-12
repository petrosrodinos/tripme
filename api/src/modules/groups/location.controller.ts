import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { LocationsService } from './services/locations.service';
import { UpdateLocationDto } from './dto/location.dto';

@ApiTags('Groups')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('location')
export class LocationController {
    constructor(private readonly locations: LocationsService) {}

    @Post()
    @HttpCode(200)
    @PerMinute(30)
    @ApiOperation({ summary: 'Report my position; forwarded live to the groups I share with' })
    update(@CurrentUser('id') userId: string, @Body() dto: UpdateLocationDto) {
        return this.locations.update(userId, dto);
    }
}
