import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { AgenciesService } from './services/agencies.service';
import { TripsService } from './services/trips.service';
import { AddStaffDto, CreateAgencyDto, UpdateAgencyDto, UpdateStaffDto } from './dto/agency.dto';
import { CreateTripDto } from './dto/trip.dto';
import { TripQuerySchema, type TripQueryType } from './dto/trip-query.schema';

@ApiTags('Agencies')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('agencies')
export class AgenciesController {
    constructor(
        private readonly agencies: AgenciesService,
        private readonly trips: TripsService,
    ) {}

    @Get()
    @ApiOperation({ summary: 'Agencies I own or work for' })
    list(@CurrentUser('id') userId: string) {
        return this.agencies.list(userId);
    }

    @Post()
    @PerMinute(5)
    @ApiOperation({ summary: 'Start an agency (I become its owner)' })
    create(@CurrentUser('id') userId: string, @Body() dto: CreateAgencyDto) {
        return this.agencies.create(userId, dto);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Agency with its staff' })
    get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.agencies.get(userId, id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Rename (owners)' })
    update(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAgencyDto) {
        return this.agencies.update(userId, id, dto);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete the agency with all its trips (owners)' })
    remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.agencies.remove(userId, id);
    }

    @Post(':id/staff')
    @PerMinute(20)
    @ApiOperation({ summary: 'Add a guide or owner by email (owners); without a TripMe account they are invited to sign up' })
    addStaff(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddStaffDto) {
        return this.agencies.addStaff(userId, id, dto);
    }

    @Delete(':id/invites/:inviteId')
    @ApiOperation({ summary: 'Cancel a staff invite to someone without an account yet (owners)' })
    revokeInvite(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('inviteId', ParseUUIDPipe) inviteId: string) {
        return this.agencies.revokeInvite(userId, id, inviteId);
    }

    @Get(':id/staff/:userId')
    @ApiOperation({ summary: "A team member's profile and the groups they lead" })
    getStaff(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) staffId: string) {
        return this.agencies.getStaff(userId, id, staffId);
    }

    @Patch(':id/staff/:userId')
    @ApiOperation({ summary: 'Edit a team member: role, title, languages, notes (owners); title and languages of myself' })
    updateStaff(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) staffId: string, @Body() dto: UpdateStaffDto) {
        return this.agencies.updateStaff(userId, id, staffId, dto);
    }

    @Delete(':id/staff/:userId')
    @ApiOperation({ summary: 'Remove a staff member (owners), or leave the agency (myself)' })
    removeStaff(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) staffId: string) {
        return this.agencies.removeStaff(userId, id, staffId);
    }

    @Get(':id/trips')
    @ApiOperation({ summary: "The agency's trips" })
    @ApiQuery({ name: 'when', required: false, enum: ['upcoming', 'ongoing', 'past', 'all'] })
    @ApiQuery({ name: 'page', required: false })
    @ApiQuery({ name: 'limit', required: false })
    listTrips(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(TripQuerySchema)) query: TripQueryType) {
        return this.trips.list(userId, id, query);
    }

    @Post(':id/trips')
    @PerMinute(20)
    @ApiOperation({ summary: 'Create a trip (owners)' })
    createTrip(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateTripDto) {
        return this.trips.create(userId, id, dto);
    }
}
