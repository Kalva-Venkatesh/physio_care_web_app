import { Router, Request, Response } from 'express';
import {
  askClinicAssistant,
  ChatHistoryTurn,
  getGroqConfigStatus,
  RagServiceError,
} from '../services/ragService';

const router = Router();

// Lightweight sliding-window rate limiter per IP (20 requests / minute)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;
const requestLog = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (requestLog.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    requestLog.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  requestLog.set(ip, timestamps);
  return false;
}

router.get('/status', (_req: Request, res: Response) => {
  const status = getGroqConfigStatus();
  res.json(status);
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Too many messages sent in a short time. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const { message, history } = req.body || {};

    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }

    const trimmedMessage = message.trim();
    if (trimmedMessage.length > 1000) {
      res.status(400).json({ error: 'Message is too long (maximum 1000 characters).' });
      return;
    }

    const sanitizedHistory: ChatHistoryTurn[] = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-10)) {
        if (
          item &&
          typeof item === 'object' &&
          (item.role === 'user' || item.role === 'assistant') &&
          typeof item.content === 'string' &&
          item.content.trim().length > 0
        ) {
          sanitizedHistory.push({
            role: item.role,
            content: item.content.trim().slice(0, 1200),
          });
        }
      }
    }

    const result = await askClinicAssistant(trimmedMessage, sanitizedHistory);
    res.json(result);
  } catch (err) {
    if (err instanceof RagServiceError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Chat Route Error]', err);
    res.status(500).json({ error: 'Failed to process your question. Please try again.' });
  }
});

export default router;
