import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ListsService } from './lists.service';
import { AddListItemDto, CreateListDto, ReorderItemsDto, ReorderListsDto, UpdateListDto, UpdateListItemDto } from './dto/list.dto';
import { ListItemsQuerySchema, type ListItemsQueryType } from './dto/list-items-query.schema';

@ApiTags('Lists')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller()
export class ListsController {
    constructor(private readonly lists: ListsService) {}

    @Get('lists')
    findAll(@CurrentUser('id') userId: string) {
        return this.lists.findAll(userId);
    }

    @Post('lists')
    create(@CurrentUser('id') userId: string, @Body() dto: CreateListDto) {
        return this.lists.create(userId, dto);
    }

    @Put('lists/order')
    @ApiOperation({ summary: 'Reorder lists (Favorites always stays first)' })
    reorder(@CurrentUser('id') userId: string, @Body() dto: ReorderListsDto) {
        return this.lists.reorderLists(userId, dto.ids);
    }

    @Patch('lists/:id')
    @ApiOperation({ summary: 'Rename / change emoji. Renaming Favorites returns 409.' })
    update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() dto: UpdateListDto) {
        return this.lists.update(userId, id, dto);
    }

    @Delete('lists/:id')
    @ApiOperation({ summary: 'Delete a list (places, notes and visited state are kept). Favorites returns 409.' })
    remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
        return this.lists.remove(userId, id);
    }

    @Get('lists/:id/items')
    @ApiOperation({ summary: 'List items; `:id` accepts `default` for Favorites' })
    items(@CurrentUser('id') userId: string, @Param('id') id: string, @Query(new ZodValidationPipe(ListItemsQuerySchema)) q: ListItemsQueryType) {
        return this.lists.items(userId, id, q);
    }

    @Post('lists/:id/items')
    addItem(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() dto: AddListItemDto) {
        return this.lists.addItem(userId, id, dto.place_id);
    }

    @Put('lists/:id/items/order')
    reorderItems(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() dto: ReorderItemsDto) {
        return this.lists.reorderItems(userId, id, dto.place_ids);
    }

    @Patch('lists/:id/items/:placeId')
    moveItem(@CurrentUser('id') userId: string, @Param('id') id: string, @Param('placeId', ParseUUIDPipe) placeId: string, @Body() dto: UpdateListItemDto) {
        return this.lists.moveItem(userId, id, placeId, dto.position);
    }

    @Delete('lists/:id/items/:placeId')
    removeItem(@CurrentUser('id') userId: string, @Param('id') id: string, @Param('placeId', ParseUUIDPipe) placeId: string) {
        return this.lists.removeItem(userId, id, placeId);
    }

    @Get('places/:id/lists')
    @ApiOperation({ summary: "Which of the user's lists contain this place" })
    listsForPlace(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) placeId: string) {
        return this.lists.listsForPlace(userId, placeId);
    }

    @Get('me/saved-places')
    @ApiOperation({ summary: 'All saved places with their list ids (map badges)' })
    savedPlaces(@CurrentUser('id') userId: string) {
        return this.lists.savedPlaces(userId);
    }
}
