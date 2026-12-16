import { z } from 'zod';

export const SocketHandshakeSchema = z.object({ token: z.string().min(1).max(8192) });
