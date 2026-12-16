import 'server-only';
import type { ChatMessage } from './voice-booking-core';
import { parseModelJson } from './voice-booking-core';

const TRANSCRIBE_TIMEOUT_MS = 20_000;
const EXTRACT_TIMEOUT_MS = 20_000;

export interface VoiceBookingConfig {
  baseUrl: string;
  apiKey: string;
  transcribeModel: string;
  extractModel: string;
}

export type VoiceBookingErrorCode = 'SPEECH_SERVICE_UNAVAILABLE' | 'SPEECH_SERVICE_FAILED';

export class VoiceBookingError extends Error {
  constructor(public readonly code: VoiceBookingErrorCode) {
    super(code);
    this.name = 'VoiceBookingError';
  }
}

export function voiceBookingConfig(
  env: Record<string, string | undefined> = process.env,
): VoiceBookingConfig | null {
  if (env.VOICE_BOOKING !== 'on') return null;
  const baseUrl = env.LITELLM_BASE_URL?.trim();
  const apiKey = env.LITELLM_API_KEY?.trim();
  const transcribeModel = env.VOICE_TRANSCRIBE_MODEL?.trim();
  const extractModel = env.VOICE_EXTRACT_MODEL?.trim();
  if (!baseUrl || !apiKey || !transcribeModel || !extractModel) return null;
  return { baseUrl: baseUrl.replace(/\/$/, ''), apiKey, transcribeModel, extractModel };
}

export function isVoiceBookingAvailable(): boolean {
  return voiceBookingConfig() !== null;
}

async function callLiteLlm(
  config: VoiceBookingConfig,
  path: string,
  body: BodyInit,
  timeoutMs: number,
  contentType?: string,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        ...(contentType ? { 'Content-Type': contentType } : {}),
      },
      body,
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
  } catch {
    throw new VoiceBookingError('SPEECH_SERVICE_UNAVAILABLE');
  }
  if (!response.ok) {
    throw new VoiceBookingError(
      response.status >= 500 || response.status === 429
        ? 'SPEECH_SERVICE_UNAVAILABLE'
        : 'SPEECH_SERVICE_FAILED',
    );
  }
  try {
    return await response.json();
  } catch {
    throw new VoiceBookingError('SPEECH_SERVICE_FAILED');
  }
}

export async function transcribeAudio(
  config: VoiceBookingConfig,
  audio: Blob,
  filename: string,
): Promise<string> {
  const form = new FormData();
  form.append('file', audio, filename);
  form.append('model', config.transcribeModel);
  form.append('language', 'en');
  form.append('response_format', 'json');
  const payload = await callLiteLlm(
    config,
    '/v1/audio/transcriptions',
    form,
    TRANSCRIBE_TIMEOUT_MS,
  );
  const text = (payload as { text?: unknown } | null)?.text;
  return typeof text === 'string' ? text : '';
}

export async function extractBookingFields(
  config: VoiceBookingConfig,
  messages: ChatMessage[],
): Promise<unknown> {
  const payload = await callLiteLlm(
    config,
    '/v1/chat/completions',
    JSON.stringify({
      model: config.extractModel,
      messages,
      temperature: 0,
      max_tokens: 400,
      response_format: { type: 'json_object' },
      metadata: { trace_name: 'alora-voice-booking' },
    }),
    EXTRACT_TIMEOUT_MS,
    'application/json',
  );
  const content = (payload as { choices?: { message?: { content?: unknown } }[] } | null)
    ?.choices?.[0]?.message?.content;
  return parseModelJson(content);
}
