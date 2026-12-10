import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import type { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditActions, AuditService } from '@/core/audit/audit.service';
import { AiService } from '@/integrations/ai/ai.service';
import { CATEGORIES } from '@/shared/config/categories/categories.config';
import { languageName, normalizeLanguage } from '@/shared/config/languages/languages.config';
import { CacheService } from '@/shared/services/cache/cache.service';
import { PlaceStoreService } from '@/modules/places/services/place-store.service';
import { PlaceSourcesService } from '@/modules/places/services/place-sources.service';
import { QaService } from './qa.service';
import type { ConversationsQueryType, MessagesQueryType } from '../dto/conversations-query.schema';

const encodeCursor = (d: Date, id: string) => Buffer.from(`${d.toISOString()}|${id}`).toString('base64url');
const decodeCursor = (c?: string): { at: Date; id: string } | null => {
    if (!c) return null;
    try {
        const [iso, id] = Buffer.from(c, 'base64url').toString().split('|');
        const at = new Date(iso);
        return isNaN(at.getTime()) || !id ? null : { at, id };
    } catch {
        return null;
    }
};

const SuggestionsSchema = z.object({ questions: z.array(z.string().max(90)).min(3).max(4) });

/** Fallback starter questions per category, used when the AI is unavailable. */
const FALLBACK_QUESTIONS: Record<string, string[]> = {
    default: ["What's the history?", 'How long should I spend here?', 'Is it accessible?', 'Best time to visit?'],
    MUSEUM: ['What are the highlights?', 'How long should I spend here?', 'Is it accessible?', 'Do I need tickets in advance?'],
    RELIGIOUS: ["What's the history?", 'Is there a dress code?', 'Can I go inside?', 'Best time to visit?'],
    NATURE: ['What can I see here?', 'How long should I spend here?', 'Is it accessible?', 'Best time to visit?'],
    VIEWPOINT: ['What can I see from here?', 'Best time for photos?', 'How do I get up there?', 'Is it accessible?'],
};

@Injectable()
export class ConversationsService {
    private readonly logger = new Logger(ConversationsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly qa: QaService,
        private readonly ai: AiService,
        private readonly store: PlaceStoreService,
        private readonly sources: PlaceSourcesService,
        private readonly cache: CacheService,
        private readonly audit: AuditService,
    ) {}

    /** All conversations, newest first, with the place and the last question (keyset paginated). */
    async list(userId: string, q: ConversationsQueryType, placeId?: string) {
        const cursor = decodeCursor(q.cursor);
        const where: Prisma.PlaceConversationWhereInput = {
            user_uuid: userId,
            ...(placeId ? { place_uuid: placeId } : {}),
            ...(q.q ? { place: { name: { contains: q.q, mode: 'insensitive' } } } : {}),
            ...(cursor ? { OR: [{ last_message_at: { lt: cursor.at } }, { last_message_at: cursor.at, id: { lt: cursor.id } }] } : {}),
        };
        const rows = await this.prisma.placeConversation.findMany({
            where,
            orderBy: [{ last_message_at: 'desc' }, { id: 'desc' }],
            take: q.limit + 1,
            include: {
                place: { select: { id: true, name: true, primary_category: true, lat: true, lng: true } },
                messages: { where: { role: 'USER' }, orderBy: { created_at: 'desc' }, take: 1, select: { content: true, created_at: true } },
            },
        });
        const page = rows.slice(0, q.limit);
        const last = page[page.length - 1];
        return {
            data: page.map(({ messages, place, ...c }) => ({
                ...c,
                place: { id: place.id, name: place.name, category: place.primary_category, lat: place.lat, lng: place.lng },
                last_question: messages[0]?.content ?? null,
                last_question_at: messages[0]?.created_at ?? null,
            })),
            meta: { next_cursor: rows.length > q.limit && last ? encodeCursor(last.last_message_at, last.id) : null },
        };
    }

    async get(userId: string, id: string) {
        const c = await this.qa.ownedConversation(userId, id);
        const place = await this.prisma.place.findUnique({ where: { id: c.place_uuid }, select: { id: true, name: true, primary_category: true, lat: true, lng: true } });
        return { ...c, place: place && { id: place.id, name: place.name, category: place.primary_category, lat: place.lat, lng: place.lng } };
    }

    /** Messages in chronological order; `cursor` pages backwards to older messages. */
    async messages(userId: string, id: string, q: MessagesQueryType) {
        await this.qa.ownedConversation(userId, id);
        const cursor = decodeCursor(q.cursor);
        const rows = await this.prisma.placeConversationMessage.findMany({
            where: { conversation_uuid: id, ...(cursor ? { OR: [{ created_at: { lt: cursor.at } }, { created_at: cursor.at, id: { lt: cursor.id } }] } : {}) },
            orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
            take: q.limit + 1,
        });
        const page = rows.slice(0, q.limit);
        const oldest = page[page.length - 1];
        return {
            data: page.reverse().map((m) => this.qa.toMessage(m)),
            meta: { next_cursor: rows.length > q.limit && oldest ? encodeCursor(oldest.created_at, oldest.id) : null },
        };
    }

    async remove(userId: string, id: string) {
        await this.qa.ownedConversation(userId, id);
        await this.prisma.placeConversation.delete({ where: { id } });
        return { message: 'Conversation deleted' };
    }

    async removeAll(userId: string) {
        const res = await this.prisma.placeConversation.deleteMany({ where: { user_uuid: userId } });
        this.audit.log({ action: AuditActions.CONVERSATIONS_DELETED_ALL, actorId: userId, targetType: 'user', targetId: userId, metadata: { count: res.count } });
        return { message: 'All conversations deleted', count: res.count };
    }

    /** 3–4 starter questions from the place's category and sources (cached per place + language). */
    async suggested(placeId: string, rawLang?: string) {
        const language = normalizeLanguage(rawLang);
        const place = await this.store.getOrThrow(placeId);
        const fallback = FALLBACK_QUESTIONS[place.primary_category] ?? FALLBACK_QUESTIONS.default;
        if (!this.ai.isAvailable()) return { data: fallback, source: 'fallback' };
        try {
            const data = await this.cache.wrap(`qa:suggested:${placeId}:${language}`, 24 * 3600_000, async () => {
                const b = await this.sources.ensure(place, language, { skipGoogle: true });
                const facts = [b.wikipedia?.data.extract?.slice(0, 1200), b.wikidata?.data.description].filter(Boolean).join('\n');
                const { object } = await this.ai.generateObject({
                    model: this.ai.models.summary,
                    sku: 'qa_suggestions',
                    schema: SuggestionsSchema,
                    system: 'You suggest short questions a traveller standing at a place might ask a guide. Each question ≤ 8 words, practical or historical, answerable about this specific place. No numbering.',
                    prompt: `Place: ${place.name} (${CATEGORIES[place.primary_category as keyof typeof CATEGORIES]?.label ?? place.primary_category}).\nLanguage: ${languageName(language)}.\n${facts ? `Known facts:\n${facts}` : ''}\nReturn 4 questions.`,
                    maxOutputTokens: 200,
                    timeoutMs: 8000,
                });
                return object.questions.slice(0, 4);
            });
            return { data, source: 'ai' };
        } catch (e) {
            this.logger.warn(`Suggested questions fell back for ${placeId}: ${(e as Error).message}`);
            return { data: fallback, source: 'fallback' };
        }
    }
}
