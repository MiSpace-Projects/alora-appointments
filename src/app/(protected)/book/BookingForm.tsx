'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import type { z } from 'zod';
import { createBookingSchema, type CreateBookingInput } from '@/lib/validation';
import {
  formatBookingDate,
  formatBookingTime,
  formatPrice,
  formatZar,
  type PriceShape,
} from '@/lib/format';
import { routes } from '@/app/config/routes';
import { bookingRules, cancellationPolicy } from '@/app/config/business';
import { describeOpeningHours } from '@/lib/booking-rules';
import { SubmitButton } from '@/app/components/submitButton/SubmitButton';
import {
  maxRedeemablePoints,
  MAX_REDEEM_SHARE_PERCENT,
  pointsValueCents,
  REDEEM_STEP_POINTS,
} from '@/lib/rewards-core';
import type { VoiceBookingFields } from '@/lib/voice-booking-core';
import { createBookingAction } from './actions';
import { VoiceBooking } from './VoiceBooking';
import styles from './book.module.css';

const openingHoursText = describeOpeningHours(bookingRules.openingHours);

export interface FamilyOption {
  slug: string;
  title: string;
}

export interface ServiceOption {
  id: string;
  familySlug: string;
  name: string;
  priceCents: number;
  priceType: PriceShape;
  priceMaxCents: number | null;
  durationMinutes: number;
  pointsAwarded: number;
}

interface BookingFormProps {
  families: FamilyOption[];
  services: ServiceOption[];
  preselectedServiceId?: string;
  onlinePaymentAvailable: boolean;
  pointsBalance?: number;
  voiceBookingAvailable?: boolean;
}

type FormInput = z.input<typeof createBookingSchema>;

export function BookingForm({
  families,
  services,
  preselectedServiceId,
  onlinePaymentAvailable,
  pointsBalance = 0,
  voiceBookingAvailable = false,
}: BookingFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [step, setStep] = useState<'details' | 'review'>('details');
  const [reviewed, setReviewed] = useState<CreateBookingInput | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [familySlug, setFamilySlug] = useState<string>(
    () =>
      services.find((s) => s.id === preselectedServiceId)?.familySlug ??
      (families.length === 1 ? families[0].slug : ''),
  );
  const familyServices = services.filter((s) => s.familySlug === familySlug);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<FormInput, unknown, CreateBookingInput>({
    resolver: zodResolver(createBookingSchema),
    defaultValues: {
      serviceId: preselectedServiceId ?? '',
      paymentMethod: onlinePaymentAvailable ? 'PAY_NOW' : 'PAY_IN_SALON',
    },
  });

  const selectedId = useWatch({ control, name: 'serviceId' });
  const selected = services.find((s) => s.id === selectedId);
  const canPayNow = onlinePaymentAvailable && selected?.priceType === 'FIXED';

  useEffect(() => {
    if (!canPayNow) setValue('paymentMethod', 'PAY_IN_SALON');
    else if (onlinePaymentAvailable) setValue('paymentMethod', 'PAY_NOW');
  }, [canPayNow, onlinePaymentAvailable, setValue]);

  const pendingServiceId = useRef<string | null>(null);

  useEffect(() => {
    if (!pendingServiceId.current) return;
    setValue('serviceId', pendingServiceId.current, { shouldValidate: true, shouldDirty: true });
    pendingServiceId.current = null;
  }, [familySlug, setValue]);

  const applyVoice = (fields: VoiceBookingFields) => {
    const service = services.find((s) => s.id === fields.serviceId);
    if (service && service.familySlug === familySlug) {
      setValue('serviceId', service.id, { shouldValidate: true, shouldDirty: true });
    } else if (service) {
      pendingServiceId.current = service.id;
      setFamilySlug(service.familySlug);
    }
    if (fields.startsAt) {
      setValue('startsAt', fields.startsAt, { shouldValidate: true, shouldDirty: true });
    }
    if (fields.notes) {
      const existing = getValues('notes')?.trim();
      const notes = existing ? `${existing} ${fields.notes}` : fields.notes;
      setValue('notes', notes.slice(0, 500), { shouldValidate: true, shouldDirty: true });
    }
  };

  const goToReview = (data: CreateBookingInput) => {
    setServerError(null);
    setReviewed(data);
    setRedeemPoints(0);
    setStep('review');
  };

  const confirm = () => {
    if (!reviewed) return;
    setServerError(null);
    startTransition(async () => {
      const result = await createBookingAction({ ...reviewed, redeemPoints });
      if (!result.ok) {
        setServerError(result.error);
        toast.error(result.error);
        return;
      }
      if (result.redirectUrl) {
        toast.message('Taking you to secure payment…');
        window.location.assign(result.redirectUrl);
        return;
      }
      toast.success('Booking requested! We’ll confirm shortly.');
      router.push(routes.myProfile.path);
      router.refresh();
    });
  };

  const reviewedService = reviewed && services.find((s) => s.id === reviewed.serviceId);
  const reviewedFamily =
    reviewedService && families.find((family) => family.slug === reviewedService.familySlug);
  const redeemable = reviewedService
    ? maxRedeemablePoints(pointsBalance, reviewedService.priceCents)
    : 0;
  const redeemOptions = Array.from(
    { length: redeemable / REDEEM_STEP_POINTS },
    (_, index) => (index + 1) * REDEEM_STEP_POINTS,
  );
  const discountCents = pointsValueCents(redeemPoints);
  const reviewedTotal = reviewedService
    ? {
        ...reviewedService,
        priceCents: reviewedService.priceCents - discountCents,
        priceMaxCents:
          reviewedService.priceMaxCents === null
            ? null
            : reviewedService.priceMaxCents - discountCents,
      }
    : null;

  const chooseFamily = (slug: string) => {
    setFamilySlug(slug);
    if (selected?.familySlug !== slug) setValue('serviceId', '');
  };

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <h1 className={styles.title}>
          {step === 'details' ? 'Book an appointment' : 'Review your booking'}
        </h1>
        <p className={styles.subtitle}>
          {step === 'details'
            ? 'Choose a service, a time, and how you would like to pay.'
            : 'Check the details below. You can go back and change anything before confirming.'}
        </p>

        {services.length === 0 ? (
          <p className={styles.emptyState}>
            Our booking menu is being updated. Please check back shortly.
          </p>
        ) : step === 'details' ? (
          <form onSubmit={handleSubmit(goToReview)} className={styles.form}>
            {voiceBookingAvailable && <VoiceBooking services={services} onApply={applyVoice} />}
            <div className={styles.field}>
              <label className={styles.label} htmlFor="familySlug">
                Service type
              </label>
              <select
                id="familySlug"
                className={styles.select}
                value={familySlug}
                onChange={(event) => chooseFamily(event.target.value)}
              >
                <option value="" disabled>
                  Select a service type
                </option>
                {families.map((family) => (
                  <option key={family.slug} value={family.slug}>
                    {family.title}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="serviceId">
                Service
              </label>
              <select id="serviceId" className={styles.select} {...register('serviceId')}>
                <option value="" disabled>
                  {familySlug ? 'Select a service' : 'Choose a service type first'}
                </option>
                {familyServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {formatPrice(s)}
                  </option>
                ))}
              </select>
              {errors.serviceId && <span className={styles.error}>{errors.serviceId.message}</span>}
            </div>

            {selected && (
              <div className={styles.summary}>
                <span>
                  {selected.durationMinutes} min · +{selected.pointsAwarded} points
                </span>
                <span className={styles.summaryPrice}>{formatPrice(selected)}</span>
              </div>
            )}

            {selected && selected.priceType !== 'FIXED' && (
              <p className={styles.priceNote}>
                This service is priced on consultation. The amount shown is a guide; the final price
                is confirmed and settled at the salon.
              </p>
            )}

            <div className={styles.field}>
              <label className={styles.label} htmlFor="startsAt">
                Date &amp; time (South African time)
              </label>
              <input
                id="startsAt"
                type="datetime-local"
                className={styles.input}
                {...register('startsAt')}
              />
              {openingHoursText && <p className={styles.priceNote}>Open {openingHoursText}.</p>}
              {errors.startsAt && <span className={styles.error}>{errors.startsAt.message}</span>}
            </div>

            <fieldset className={styles.field}>
              <legend className={styles.label}>Payment</legend>
              <div className={styles.choiceGroup}>
                {canPayNow && (
                  <label className={styles.choice}>
                    <input type="radio" value="PAY_NOW" {...register('paymentMethod')} />
                    <span>
                      <span className={styles.choiceTitle}>Pay now</span>
                      <span className={styles.choiceHint}>
                        Card or instant EFT on Paystack&rsquo;s secure page. Confirms your slot
                        immediately. Full refund if you cancel at least{' '}
                        {cancellationPolicy.fullRefundHours} hours before.
                      </span>
                    </span>
                  </label>
                )}
                <label className={styles.choice}>
                  <input type="radio" value="PAY_IN_SALON" {...register('paymentMethod')} />
                  <span>
                    <span className={styles.choiceTitle}>Pay at the salon</span>
                    <span className={styles.choiceHint}>
                      Settle the full price when you arrive. We confirm the slot by email.
                    </span>
                  </span>
                </label>
              </div>
              {errors.paymentMethod && (
                <span className={styles.error}>{errors.paymentMethod.message}</span>
              )}
            </fieldset>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="notes">
                Notes <span className={styles.optional}>(optional)</span>
              </label>
              <textarea
                id="notes"
                className={styles.textarea}
                placeholder="Anything we should know?"
                {...register('notes')}
              />
              {errors.notes && <span className={styles.error}>{errors.notes.message}</span>}
            </div>

            <SubmitButton>Review booking</SubmitButton>
          </form>
        ) : (
          reviewed &&
          reviewedService && (
            <div className={styles.form}>
              <dl className={styles.review}>
                {reviewedFamily && (
                  <div className={styles.reviewRow}>
                    <dt>Type</dt>
                    <dd>{reviewedFamily.title}</dd>
                  </div>
                )}
                <div className={styles.reviewRow}>
                  <dt>Service</dt>
                  <dd>{reviewedService.name}</dd>
                </div>
                <div className={styles.reviewRow}>
                  <dt>When</dt>
                  <dd>
                    {formatBookingDate(reviewed.startsAt)} · {formatBookingTime(reviewed.startsAt)}
                  </dd>
                </div>
                <div className={styles.reviewRow}>
                  <dt>Duration</dt>
                  <dd>{reviewedService.durationMinutes} min</dd>
                </div>
                <div className={styles.reviewRow}>
                  <dt>Rewards</dt>
                  <dd>Points are added when your visit is completed</dd>
                </div>
                <div className={styles.reviewRow}>
                  <dt>Payment</dt>
                  <dd>
                    {reviewed.paymentMethod === 'PAY_NOW' ? 'Pay now (Paystack)' : 'At the salon'}
                  </dd>
                </div>
                {reviewed.notes && (
                  <div className={styles.reviewRow}>
                    <dt>Notes</dt>
                    <dd>{reviewed.notes}</dd>
                  </div>
                )}
                {discountCents > 0 && (
                  <div className={styles.reviewRow}>
                    <dt>Points</dt>
                    <dd>
                      {redeemPoints} points · {formatZar(discountCents)} off
                    </dd>
                  </div>
                )}
                <div className={`${styles.reviewRow} ${styles.reviewTotal}`}>
                  <dt>Total</dt>
                  <dd>{formatPrice(reviewedTotal ?? reviewedService)}</dd>
                </div>
              </dl>

              {redeemOptions.length > 0 && (
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="redeemPoints">
                    Use your points
                  </label>
                  <select
                    id="redeemPoints"
                    className={styles.select}
                    value={redeemPoints}
                    disabled={isPending}
                    onChange={(event) => setRedeemPoints(Number(event.target.value))}
                  >
                    <option value={0}>Don&rsquo;t use points</option>
                    {redeemOptions.map((points) => (
                      <option key={points} value={points}>
                        {points} points · {formatZar(pointsValueCents(points))} off
                      </option>
                    ))}
                  </select>
                  <p className={styles.priceNote}>
                    You have {pointsBalance} points, worth{' '}
                    {formatZar(pointsValueCents(pointsBalance))}. Points can pay for up to{' '}
                    {MAX_REDEEM_SHARE_PERCENT}% of a booking and come back if you cancel.
                  </p>
                </div>
              )}

              <p className={styles.legalNote}>
                By confirming you accept the{' '}
                <Link href={routes.terms.path} target="_blank">
                  Terms &amp; Booking Policy
                </Link>
                , including the cancellation rules: full refund {cancellationPolicy.fullRefundHours}
                h or more before, {Math.round(cancellationPolicy.lateRefundFraction * 100)}% inside{' '}
                {cancellationPolicy.fullRefundHours}h, none for no-shows.
              </p>

              {serverError && <span className={styles.error}>{serverError}</span>}

              <SubmitButton type="button" loading={isPending} onClick={confirm}>
                {reviewed.paymentMethod === 'PAY_NOW'
                  ? `Confirm & pay ${formatZar(reviewedService.priceCents - discountCents)}`
                  : 'Confirm booking'}
              </SubmitButton>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={isPending}
                onClick={() => setStep('details')}
              >
                Back and edit
              </button>
            </div>
          )
        )}
      </div>
    </main>
  );
}
