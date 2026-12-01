import { z } from 'zod';

export const streamTokenPayloadSchema = z.object({
  userId: z.string().min(1),
  orgId: z.number().int().positive()
});

export type StreamTokenPayload = z.infer<typeof streamTokenPayloadSchema>;
