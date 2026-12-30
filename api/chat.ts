import {
  createRateLimiter,
  isSecretaryConfigured,
  runSecretaryChat,
} from '../server/secretary.ts';

interface VercelReq {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const allowRequest = createRateLimiter(20, 60_000);

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ available: isSecretaryConfigured() });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed. Use GET or POST.' });
    return;
  }

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : 'unknown';

  if (!allowRequest(clientIp)) {
    res.status(429).json({
      error: 'Too many messages sent in a short time. Please wait a moment and try again.',
    });
    return;
  }

  const parsedBody =
    typeof req.body === 'string'
      ? (() => {
          try {
            return JSON.parse(req.body);
          } catch {
            return null;
          }
        })()
      : req.body;

  const result = await runSecretaryChat(parsedBody);
  res.status(result.status).json(result.body);
}
