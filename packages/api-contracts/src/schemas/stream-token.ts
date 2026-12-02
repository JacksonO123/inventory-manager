import { z } from 'zod';

export const streamTokenPayloadSchema = z.object({
  userId: z.string().min(1),
  scopes: z.array(z.string().min(1))
});

export type StreamTokenPayload = z.infer<typeof streamTokenPayloadSchema>;
