import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { TripsService } from './services/trips.service';
import { CreateTripGroupDto, UpdateTripDto, UpdateTripGroupDto } from './dto/trip.dto';

@ApiTags('Agencies')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('trips')
export class TripsController {
    constructor(private readonly trips: TripsService) {}

    @Get(':id')
    @ApiOperation({ summary: "Trip with its groups, guides, traveller counts and headcounts (the agency's staff)" })
    get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.trips.get(userId, id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Rename or change the dates (owners)' })
    update(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTripDto) {
        return this.trips.update(userId, id, dto);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete the trip and its groups (owners)' })
    remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.trips.remove(userId, id);
    }

    @Post(':id/groups')
    @PerMinute(20)
    @ApiOperation({ summary: 'Add a group (e.g. Bus 1) with its guides (owners)' })
    createGroup(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateTripGroupDto) {
        return this.trips.createGroup(userId, id, dto);
    }

    @Patch(':id/groups/:groupId')
    @ApiOperation({ summary: 'Rename a group or change its guides (owners); delete it with DELETE /groups/:id' })
    updateGroup(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('groupId', ParseUUIDPipe) groupId: string, @Body() dto: UpdateTripGroupDto) {
        return this.trips.updateGroup(userId, id, groupId, dto);
    }
}
