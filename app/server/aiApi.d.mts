import type { IncomingMessage, ServerResponse } from 'node:http';
export function aiMiddleware(): (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
