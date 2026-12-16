'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { LoaderCircle, Mic, Square } from 'lucide-react';
import { routes } from '@/app/config/routes';
import { formatBookingDate, formatBookingTime } from '@/lib/format';
import { parseSastLocalDateTime } from '@/lib/booking-rules';
import {
  VOICE_MAX_SECONDS,
  type VoiceBookingFields,
  type VoiceMissingField,
} from '@/lib/voice-booking-core';
import { interpretVoiceBookingAction } from './voice-actions';
import styles from './voice.module.css';

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];
const MIN_RECORDING_MS = 1_000;

const MISSING_COPY: Record<VoiceMissingField, string> = {
  service: 'Choose the service below.',
  time: 'Choose the date and time below.',
};

function pickMimeType(): string {
  if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function subscribeToNothing(): () => void {
  return () => {};
}

function canRecord(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  );
}

function cannotRecordOnServer(): boolean {
  return false;
}

function formatSeconds(total: number): string {
  return `0:${String(total).padStart(2, '0')}`;
}

type Phase = 'idle' | 'requesting' | 'recording' | 'processing';

type Outcome =
  | {
      kind: 'result';
      transcript: string;
      filled: string[];
      missing: VoiceMissingField[];
      notices: string[];
    }
  | { kind: 'error'; message: string };

export interface VoiceServiceOption {
  id: string;
  name: string;
}

interface VoiceBookingProps {
  services: VoiceServiceOption[];
  onApply: (fields: VoiceBookingFields) => void;
}

export function VoiceBooking({ services, onApply }: VoiceBookingProps) {
  const supported = useSyncExternalStore(subscribeToNothing, canRecord, cannotRecordOnServer);
  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const releaseDevices = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(
    () => () => {
      if (recorderRef.current?.state === 'recording') {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  if (!supported) return null;

  const describeFilled = (fields: VoiceBookingFields): string[] => {
    const filled: string[] = [];
    const service = services.find((option) => option.id === fields.serviceId);
    if (service) filled.push(service.name);
    if (fields.startsAt) {
      const when = parseSastLocalDateTime(fields.startsAt);
      if (when instanceof Date) {
        filled.push(`${formatBookingDate(when)} at ${formatBookingTime(when)}`);
      }
    }
    if (fields.notes) filled.push('your notes');
    return filled;
  };

  const submit = async (audio: Blob) => {
    setPhase('processing');
    const form = new FormData();
    form.append('audio', audio, 'booking');
    try {
      const result = await interpretVoiceBookingAction(form);
      if (!result.ok) {
        setOutcome({ kind: 'error', message: result.error });
        return;
      }
      onApply(result.fields);
      setOutcome({
        kind: 'result',
        transcript: result.transcript,
        filled: describeFilled(result.fields),
        missing: result.missing,
        notices: result.notices,
      });
    } catch {
      setOutcome({
        kind: 'error',
        message: 'Something went wrong. Please try again, or fill in the form below.',
      });
    } finally {
      setPhase('idle');
    }
  };

  const start = async () => {
    setOutcome(null);
    setPhase('requesting');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      setPhase('idle');
      const blocked = error instanceof DOMException && error.name === 'NotAllowedError';
      setOutcome({
        kind: 'error',
        message: blocked
          ? 'Microphone access is blocked. Allow it in your browser settings, or fill in the form below.'
          : 'We could not use your microphone. Please fill in the form below.',
      });
      return;
    }

    const mimeType = pickMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setPhase('idle');
      setOutcome({
        kind: 'error',
        message: 'Your browser cannot record audio here. Please fill in the form below.',
      });
      return;
    }

    const chunks: Blob[] = [];
    const startedAt = Date.now();
    streamRef.current = stream;
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      releaseDevices();
      recorderRef.current = null;
      if (Date.now() - startedAt < MIN_RECORDING_MS) {
        setPhase('idle');
        setOutcome({
          kind: 'error',
          message: 'That was too short. Tap the mic, then say the service, day and time.',
        });
        return;
      }
      void submit(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }));
    };

    recorder.start();
    setElapsed(0);
    setPhase('recording');
    timerRef.current = setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1_000);
      setElapsed(Math.min(seconds, VOICE_MAX_SECONDS));
      if (seconds >= VOICE_MAX_SECONDS && recorder.state === 'recording') recorder.stop();
    }, 250);
  };

  const stop = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const example = services[0]?.name ?? 'Your service';

  return (
    <section className={styles.panel} aria-labelledby="voice-booking-title">
      <div className={styles.header}>
        <button
          type="button"
          className={`${styles.micButton} ${phase === 'recording' ? styles.micButtonLive : ''}`}
          onClick={phase === 'recording' ? stop : start}
          disabled={phase === 'processing' || phase === 'requesting'}
          aria-label={phase === 'recording' ? 'Stop recording' : 'Start recording'}
        >
          {phase === 'processing' || phase === 'requesting' ? (
            <LoaderCircle className={styles.spin} size={20} aria-hidden="true" />
          ) : phase === 'recording' ? (
            <Square size={16} aria-hidden="true" />
          ) : (
            <Mic size={20} aria-hidden="true" />
          )}
        </button>
        <div>
          <h2 id="voice-booking-title" className={styles.title}>
            Book by voice
          </h2>
          <p className={styles.hint} aria-live="polite">
            {phase === 'recording'
              ? `Listening… ${formatSeconds(elapsed)} of ${formatSeconds(VOICE_MAX_SECONDS)}. Tap again when you are done.`
              : phase === 'requesting'
                ? 'Allow microphone access in your browser to start.'
                : phase === 'processing'
                  ? 'Filling in your booking…'
                  : `Tap the mic and say the service, day and time, like “${example} next Friday at 10”.`}
          </p>
        </div>
      </div>

      {outcome?.kind === 'error' && (
        <p className={styles.error} role="alert">
          {outcome.message}
        </p>
      )}

      {outcome?.kind === 'result' && (
        <div className={styles.result} role="status">
          <p className={styles.heard}>
            We heard: <q>{outcome.transcript}</q>
          </p>
          {outcome.filled.length > 0 && (
            <p>
              Filled in {outcome.filled.join(', ')}. Check everything below before you continue.
            </p>
          )}
          {outcome.notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
          {outcome.missing.map((field) => (
            <p key={field}>{MISSING_COPY[field]}</p>
          ))}
        </div>
      )}

      <p className={styles.privacy}>
        We send your recording to our speech provider to fill in this form and do not save it. It
        never books for you. See our{' '}
        <Link href={routes.privacy.path} target="_blank">
          privacy policy
        </Link>
        .
      </p>
    </section>
  );
}
