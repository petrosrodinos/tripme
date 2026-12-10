import { Body, Controller, Delete, Get, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerHourAndDay, PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { Limits } from '@/shared/config/limits/limits.config';
import { openSse } from '@/shared/utils/sse/sse.utils';
import { ConversationsService } from './services/conversations.service';
import { QaService, type QaEvent } from './services/qa.service';
import { AskQuestionDto, RetryDto, StartConversationDto } from './dto/conversation.dto';
import {
    ConversationsQuerySchema, type ConversationsQueryType,
    MessagesQuerySchema, type MessagesQueryType,
    SuggestedQuestionsQuerySchema, type SuggestedQuestionsQueryType,
} from './dto/conversations-query.schema';

@ApiTags('Conversations')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller()
export class ConversationsController {
    constructor(
        private readonly conversations: ConversationsService,
        private readonly qa: QaService,
    ) {}

    @Get('places/:id/conversations')
    @ApiOperation({ summary: "The user's conversations about this place (latest first)" })
    forPlace(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) placeId: string, @Query(new ZodValidationPipe(ConversationsQuerySchema)) q: ConversationsQueryType) {
        return this.conversations.list(userId, q, placeId);
    }

    @Get('places/:id/questions/suggested')
    @PerMinute(30)
    suggested(@Param('id', ParseUUIDPipe) placeId: string, @Query(new ZodValidationPipe(SuggestedQuestionsQuerySchema)) q: SuggestedQuestionsQueryType) {
        return this.conversations.suggested(placeId, q.lang);
    }

    @Post('places/:id/conversations')
    @PerHourAndDay(Limits.qa.perHour, Limits.qa.perDay)
    @ApiOperation({ summary: 'Start a conversation; with `content` the answer streams as SSE' })
    async start(
        @CurrentUser('id') userId: string,
        @Param('id', ParseUUIDPipe) placeId: string,
        @Body() dto: StartConversationDto,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        if (!dto.content) {
            const conversation = await this.qa.createConversation(userId, placeId);
            return res.status(HttpStatus.CREATED).json(conversation);
        }
        this.qa.assertAvailable();
        const conversation = await this.qa.createConversation(userId, placeId, dto.content);
        const sse = openSse(req, res);
        sse.send('conversation', conversation);
        await this.pipe(sse, this.qa.ask(userId, conversation, dto.content, dto.lang, sse.signal));
    }

    @Get('conversations')
    @ApiOperation({ summary: 'All conversations (Conversations screen), searchable by place name' })
    list(@CurrentUser('id') userId: string, @Query(new ZodValidationPipe(ConversationsQuerySchema)) q: ConversationsQueryType) {
        return this.conversations.list(userId, q);
    }

    @Delete('conversations')
    @ApiOperation({ summary: 'Delete all of the user’s conversations' })
    removeAll(@CurrentUser('id') userId: string) {
        return this.conversations.removeAll(userId);
    }

    @Get('conversations/:id')
    get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.conversations.get(userId, id);
    }

    @Get('conversations/:id/messages')
    messages(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(MessagesQuerySchema)) q: MessagesQueryType) {
        return this.conversations.messages(userId, id, q);
    }

    @Post('conversations/:id/messages')
    @PerHourAndDay(Limits.qa.perHour, Limits.qa.perDay)
    @ApiOperation({ summary: 'Ask a question; the answer streams as Server-Sent Events' })
    async ask(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AskQuestionDto, @Req() req: Request, @Res() res: Response) {
        const conversation = await this.qa.ownedConversation(userId, id);
        this.qa.assertAvailable();
        this.qa.assertCapacity(conversation);
        const sse = openSse(req, res);
        await this.pipe(sse, this.qa.ask(userId, conversation, dto.content, dto.lang, sse.signal));
    }

    @Post('conversations/:id/messages/:messageId/retry')
    @PerHourAndDay(Limits.qa.perHour, Limits.qa.perDay)
    @ApiOperation({ summary: 'Retry a failed or stopped answer (replaces it)' })
    async retry(
        @CurrentUser('id') userId: string,
        @Param('id', ParseUUIDPipe) id: string,
        @Param('messageId', ParseUUIDPipe) messageId: string,
        @Body() dto: RetryDto,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        const conversation = await this.qa.ownedConversation(userId, id);
        this.qa.assertAvailable();
        const sse = openSse(req, res);
        await this.pipe(sse, this.qa.retry(userId, conversation, messageId, dto.lang, sse.signal));
    }

    @Delete('conversations/:id')
    remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.conversations.remove(userId, id);
    }

    private async pipe(sse: ReturnType<typeof openSse>, events: AsyncGenerator<QaEvent>) {
        try {
            for await (const e of events) sse.send(e.event, e.data);
        } catch (e) {
            const err = e as { response?: { message?: string; code?: string }; message?: string };
            sse.send('error', { message: err.response?.message ?? 'Something went wrong. Try again.', code: err.response?.code });
        } finally {
            sse.close();
        }
    }
}
