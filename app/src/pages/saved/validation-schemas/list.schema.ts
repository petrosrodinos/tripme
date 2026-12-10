import { z } from "zod";

export const LIST_NAME_MAX_LENGTH = 60;

export const listFormSchema = z.object({
    name: z.string().trim().min(1, { message: "Give the list a name" }).max(LIST_NAME_MAX_LENGTH, { message: `Use at most ${LIST_NAME_MAX_LENGTH} characters` }),
    emoji: z.string().nullable(),
});

export type ListFormValues = z.infer<typeof listFormSchema>;
