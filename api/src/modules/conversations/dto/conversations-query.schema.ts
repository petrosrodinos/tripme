import { z } from 'zod';

export const ConversationsQuerySchema = z.object({
    cursor: z.string().max(100).optional(),
    q: z.string().trim().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
export type ConversationsQueryType = z.infer<typeof ConversationsQuerySchema>;

export const MessagesQuerySchema = z.object({
    cursor: z.string().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});
export type MessagesQueryType = z.infer<typeof MessagesQuerySchema>;

export const SuggestedQuestionsQuerySchema = z.object({ lang: z.string().max(5).optional() });
export type SuggestedQuestionsQueryType = z.infer<typeof SuggestedQuestionsQuerySchema>;
