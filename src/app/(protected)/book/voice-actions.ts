'use server';

import { getCurrentSession } from '@/lib/session';
import { listActiveServices } from '@/lib/data/services';
import { consumeNamedThrottle, IdentityRateLimitError } from '@/lib/identity-throttle';
import { groupByFamily } from '@/app/features/servicesSection/servicesData';
import { bookingRules } from '@/app/config/business';
import {
  audioFileExtension,
  buildExtractionMessages,
  cleanTranscript,
  interpretExtraction,
  VOICE_MAX_BYTES,
  VOICE_MIN_BYTES,
  type VoiceBookingFields,
  type VoiceCatalogueEntry,
  type VoiceMissingField,
} from '@/lib/voice-booking-core';
import {
  extractBookingFields,
  transcribeAudio,
  voiceBookingConfig,
  VoiceBookingError,
} from '@/lib/voice-booking';

export type VoiceBookingResult =
  | {
      ok: true;
      transcript: string;
      fields: VoiceBookingFields;
      missing: VoiceMissingField[];
      notices: string[];
    }
  | { ok: false; error: string };

const VOICE_THROTTLE = { scope: 'voice-booking', max: 20, windowSeconds: 60 * 60 };

const ERROR_COPY = {
  UNAVAILABLE: 'Voice booking is not available right now. Please fill in the form below.',
  SIGNED_OUT: 'You must be signed in to book.',
  NOT_READY: 'Please verify your email and accept the terms before booking.',
  THROTTLED: 'You have used voice booking a lot in the last hour. Please fill in the form below.',
  BAD_AUDIO: 'We could not read that recording. Please try again.',
  TOO_SHORT: 'That recording was too short. Tap the mic and say what you would like.',
  TOO_LONG: 'That recording was too long. Keep it under 30 seconds.',
  NOTHING_HEARD: 'We did not catch anything. Please try again somewhere quieter.',
  SERVICE_BUSY: 'Our speech service is busy. Please try again, or fill in the form below.',
} as const;

export async function interpretVoiceBookingAction(formData: FormData): Promise<VoiceBookingResult> {
  const config = voiceBookingConfig();
  if (!config) return { ok: false, error: ERROR_COPY.UNAVAILABLE };

  const session = await getCurrentSession();
  if (!session) return { ok: false, error: ERROR_COPY.SIGNED_OUT };
  if (!session.user.emailVerified || !session.user.termsAccepted) {
    return { ok: false, error: ERROR_COPY.NOT_READY };
  }

  const audio = formData.get('audio');
  if (!(audio instanceof Blob)) return { ok: false, error: ERROR_COPY.BAD_AUDIO };
  const extension = audioFileExtension(audio.type);
  if (!extension) return { ok: false, error: ERROR_COPY.BAD_AUDIO };
  if (audio.size < VOICE_MIN_BYTES) return { ok: false, error: ERROR_COPY.TOO_SHORT };
  if (audio.size > VOICE_MAX_BYTES) return { ok: false, error: ERROR_COPY.TOO_LONG };

  try {
    await consumeNamedThrottle({ ...VOICE_THROTTLE, identity: session.user.id });
  } catch (error) {
    if (error instanceof IdentityRateLimitError) return { ok: false, error: ERROR_COPY.THROTTLED };
    throw error;
  }

  const services = await listActiveServices();
  const catalogue: VoiceCatalogueEntry[] = groupByFamily(services).flatMap(({ family, items }) =>
    items.map((service) => ({
      id: service.id,
      family: family.title,
      name: service.name,
      durationMinutes: service.durationMinutes,
    })),
  );

  try {
    const transcript = cleanTranscript(
      await transcribeAudio(config, audio, `booking.${extension}`),
    );
    if (!transcript) return { ok: false, error: ERROR_COPY.NOTHING_HEARD };

    const now = new Date();
    const raw = await extractBookingFields(
      config,
      buildExtractionMessages({
        transcript,
        catalogue,
        now,
        openingHours: bookingRules.openingHours,
      }),
    );
    const interpretation = interpretExtraction(raw, {
      catalogue,
      now,
      openingHours: bookingRules.openingHours,
    });
    return { ok: true, transcript, ...interpretation };
  } catch (error) {
    if (error instanceof VoiceBookingError) {
      console.error('voice booking failed', { code: error.code });
      return {
        ok: false,
        error:
          error.code === 'SPEECH_SERVICE_UNAVAILABLE'
            ? ERROR_COPY.SERVICE_BUSY
            : ERROR_COPY.BAD_AUDIO,
      };
    }
    throw error;
  }
}
