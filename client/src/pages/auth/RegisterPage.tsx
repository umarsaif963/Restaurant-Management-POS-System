import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { DEFAULT_CURRENCY, isSupportedCurrency } from '@restaurant/shared';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { LoginShell } from '@/components/auth/LoginShell';
import { LoginIllustration } from '@/components/auth/LoginIllustration';
import { CurrencySelect } from '@/components/ui/CurrencySelect';
import { FormField } from '@/components/ui/FormField';
import { Spinner } from '@/components/ui/Spinner';
import { useGetMeQuery } from '@/store/api/authApi';
import {
  useRequestSignupOtpMutation,
  useResendSignupOtpMutation,
  useVerifySignupOtpMutation,
} from '@/store/api/publicApi';
import { extractApiError } from '@/services/api';
import { useToast } from '@/hooks/useToast';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must include a letter')
  .regex(/[0-9]/, 'Password must include a number');

const registerSchema = z
  .object({
    restaurantName: z.string().trim().min(2, 'Enter the name of your restaurant').max(120),
    ownerName: z.string().trim().min(2, 'Enter your name').max(100),
    email: z.string().trim().toLowerCase().email('Enter a valid email address'),
    phone: z.string().trim().max(30).optional(),
    address: z.string().trim().max(240).optional(),
    currency: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase())
      .refine(isSupportedCurrency, 'Select a supported currency')
      .optional(),
    password: passwordSchema,
    confirmPassword: z.string().trim(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

/** The four wizard steps; step 4 is the emailed-code screen. */
type Step = 1 | 2 | 3 | 4;

const STEP_META: Record<Step, { label: string; title: string; subtitle: string }> = {
  1: {
    label: 'Restaurant details',
    title: 'Restaurant details',
    subtitle: 'Name and location of your venue.',
  },
  2: {
    label: 'Owner details',
    title: 'Owner details',
    subtitle: 'Who owns and manages this workspace?',
  },
  3: {
    label: 'Account security',
    title: 'Account security',
    subtitle: 'Choose a password for your new account.',
  },
  4: {
    label: 'Email verification',
    title: 'Verify your email',
    subtitle: 'Enter the 6-digit code we emailed you.',
  },
};

/** Field groups validated before each forward move. */
const STEP_FIELDS: Record<1 | 2 | 3, (keyof RegisterFormValues)[]> = {
  1: ['restaurantName', 'address', 'currency'],
  2: ['ownerName', 'email', 'phone'],
  3: ['password', 'confirmPassword'],
};

const ALL_FIELDS = [
  'restaurantName',
  'address',
  'currency',
  'ownerName',
  'email',
  'phone',
  'password',
  'confirmPassword',
] as const;

/**
 * The pending sign-up between "code sent" and "code verified". Kept in
 * sessionStorage so a refresh lands back on the verification step — the
 * registration details themselves live server-side until the code confirms
 * the email, and no secret is stored here.
 */
interface PendingSignup {
  email: string;
  /** Epoch ms at which a resend becomes allowed. */
  resendAt: number;
  /** Epoch ms at which the current code stops working. */
  expiresAt: number;
}

const PENDING_KEY = 'restaurant-pos:signup-otp';

/** A stored session older than this is stale enough to start over. */
const PENDING_MAX_AGE_MS = 30 * 60 * 1000;

function loadPendingSignup(): PendingSignup | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingSignup> | null;
    if (
      parsed &&
      typeof parsed.email === 'string' &&
      typeof parsed.resendAt === 'number' &&
      typeof parsed.expiresAt === 'number'
    ) {
      if (Date.now() - parsed.expiresAt > PENDING_MAX_AGE_MS) {
        clearPendingSignup();
        return null;
      }
      return parsed as PendingSignup;
    }
    return null;
  } catch {
    // sessionStorage can be unavailable (private mode); the flow still works.
    return null;
  }
}

function savePendingSignup(pending: PendingSignup): void {
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Non-fatal: worst case a refresh returns to the details form.
  }
}

function clearPendingSignup(): void {
  try {
    window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Nothing to clean up.
  }
}

/** `42`, `1:05`, … for the expiry and resend countdowns. */
function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

function buildPayload(values: RegisterFormValues) {
  return {
    restaurantName: values.restaurantName.trim(),
    ownerName: values.ownerName.trim(),
    email: values.email.trim().toLowerCase(),
    phone: values.phone?.trim() || undefined,
    address: values.address?.trim() || undefined,
    currency: values.currency?.trim().toUpperCase() || undefined,
    password: values.password,
    confirmPassword: values.confirmPassword,
  };
}

/** Progress bar + "Step X of 4"; filled segments mark completed/current steps. */
function StepProgress({ step }: { step: Step }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <div className="flex flex-1 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((position) => (
          <span
            key={position}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${
              position <= step ? 'bg-brand-600' : 'bg-slate-200'
            }`}
          />
        ))}
      </div>
      <span className="shrink-0 text-xs font-medium text-slate-500">Step {step} of 4</span>
    </div>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { data: currentUser, isLoading: meLoading, isUninitialized } = useGetMeQuery();
  const [requestOtp, { isLoading: sendingOtp }] = useRequestSignupOtpMutation();
  const [verifyOtp, { isLoading: verifyingOtp }] = useVerifySignupOtpMutation();
  const [resendOtp, { isLoading: resendingOtp }] = useResendSignupOtpMutation();

  const [initialPending] = useState(() => loadPendingSignup());
  const [pending, setPending] = useState<PendingSignup | null>(initialPending);
  const [step, setStep] = useState<Step>(initialPending ? 4 : 1);

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  /**
   * True whenever the visible form no longer matches the details staged for
   * the emailed code (an edit after dispatch, or a restored session). Going
   * Back and forth unchanged reuses the existing code; any edit re-sends so
   * the account can never be created from stale details.
   */
  const [payloadStale, setPayloadStale] = useState(true);

  const {
    register,
    control,
    trigger,
    getValues,
    watch,
    setError,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { currency: DEFAULT_CURRENCY },
  });

  // Any field edit after a code was staged invalidates the staged payload.
  useEffect(() => {
    const subscription = watch(() => setPayloadStale(true));
    return () => subscription.unsubscribe();
  }, [watch]);

  // Drives the expiry / resend countdowns while the verification step shows.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (step !== 4) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  const resendIn = pending ? Math.max(0, Math.ceil((pending.resendAt - now) / 1000)) : 0;
  const expiresIn = pending ? Math.max(0, Math.ceil((pending.expiresAt - now) / 1000)) : 0;

  const busy = sendingOtp || verifyingOtp || resendingOtp;
  const meta = STEP_META[step];

  /**
   * Move forward: validate only the current step's fields (plus everything
   * again on the final jump, so a stale value can never slip through), then
   * either advance or — from step 3 — email the code and open step 4.
   */
  async function handleNext(): Promise<void> {
    if (sendingOtp || verifyingOtp) return;

    if (step === 1) {
      if (await trigger(STEP_FIELDS[1])) setStep(2);
      return;
    }
    if (step === 2) {
      if (await trigger(STEP_FIELDS[2])) setStep(3);
      return;
    }

    // Final move: re-check earlier steps in order and jump back if any failed.
    if (!(await trigger(STEP_FIELDS[1]))) {
      setStep(1);
      return;
    }
    if (!(await trigger(STEP_FIELDS[2]))) {
      setStep(2);
      return;
    }
    if (!(await trigger(STEP_FIELDS[3]))) return;

    const values = getValues();
    const payload = buildPayload(values);

    // Nothing changed since the code was emailed (e.g. Back then Next):
    // reuse it instead of asking for a resend.
    if (pending && !payloadStale && pending.email === payload.email) {
      setStep(4);
      return;
    }

    setFormError(null);
    try {
      const data = await requestOtp(payload).unwrap();

      // Detect edits made while the request was in flight.
      const current = getValues();
      const unchanged = ALL_FIELDS.every((field) => current[field] === values[field]);
      setPayloadStale(!unchanged);

      const next: PendingSignup = {
        email: data.email,
        resendAt: Date.now() + data.resendAfterSeconds * 1000,
        expiresAt: Date.now() + data.expiresInSeconds * 1000,
      };
      setPending(next);
      savePendingSignup(next);
      setCode('');
      setCodeError(null);
      setResendError(null);
      setNow(Date.now());
      setStep(4);
    } catch (error) {
      const { message } = extractApiError(error);
      if (message.toLowerCase().includes('already exists')) {
        // Duplicate email: surface it on the email field itself.
        setError('email', { message });
        setStep(2);
        return;
      }
      setFormError(message);
      toast.error('Could not send the verification code', message);
    }
  }

  /** Step 4 — confirm the code; the server creates the account on success. */
  async function handleVerify(): Promise<void> {
    if (!pending || verifyingOtp) return;
    if (code.length !== 6) {
      setCodeError('Enter the 6-digit code from your email');
      return;
    }
    setCodeError(null);
    try {
      await verifyOtp({ email: pending.email, code }).unwrap();
      clearPendingSignup();
      toast.success('Welcome aboard', 'Your restaurant workspace is ready.');
      navigate('/app', { replace: true });
    } catch (error) {
      const { message } = extractApiError(error);
      setCodeError(message);
    }
  }

  /** Fresh code, subject to the per-address cooldown. */
  async function onResend(): Promise<void> {
    if (!pending || resendIn > 0 || resendingOtp) return;
    setResendError(null);
    try {
      const data = await resendOtp({ email: pending.email }).unwrap();
      const next: PendingSignup = {
        email: data.email,
        resendAt: Date.now() + data.resendAfterSeconds * 1000,
        expiresAt: Date.now() + data.expiresInSeconds * 1000,
      };
      setPending(next);
      savePendingSignup(next);
      setCode('');
      setCodeError(null);
      setNow(Date.now());
      toast.success('New code sent', `We sent a fresh code to ${data.email}.`);
    } catch (error) {
      const { message } = extractApiError(error);
      setResendError(message);
    }
  }

  function handleBack() {
    if (step > 1 && !busy) setStep((step - 1) as Step);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void (step === 4 ? handleVerify() : handleNext());
  }

  if (currentUser && !meLoading && !isUninitialized) {
    return <Navigate to="/app" replace />;
  }

  return (
    <LoginShell illustration={<LoginIllustration className="h-full w-full max-w-[460px]" />}>
      <StepProgress step={step} />
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{meta.title}</h1>
      <p className="mt-1.5 text-sm text-slate-500">
        {step === 4 && pending ? (
          <>
            We sent a 6-digit code to{' '}
            <span className="font-medium text-slate-700">{pending.email}</span>. It expires in{' '}
            {formatClock(expiresIn)}.
          </>
        ) : (
          meta.subtitle
        )}
      </p>

      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        {step === 1 && (
          <>
            <FormField
              label="Restaurant name"
              htmlFor="restaurantName"
              error={errors.restaurantName?.message}
              required
            >
              <input
                id="restaurantName"
                className="input py-2.5"
                autoComplete="organization"
                placeholder="Bella Vista"
                {...register('restaurantName')}
              />
            </FormField>
            <FormField label="Address" htmlFor="address" error={errors.address?.message}>
              <input
                id="address"
                className="input py-2.5"
                autoComplete="street-address"
                placeholder="12 Market Street"
                {...register('address')}
              />
            </FormField>
            <FormField
              label="Currency"
              htmlFor="currency"
              error={errors.currency?.message}
              hint="Search by country, currency name or code. You can change this later."
              required
            >
              <Controller
                control={control}
                name="currency"
                render={({ field }) => (
                  <CurrencySelect
                    id="currency"
                    value={field.value ?? DEFAULT_CURRENCY}
                    onChange={field.onChange}
                    invalid={Boolean(errors.currency)}
                  />
                )}
              />
            </FormField>
          </>
        )}

        {step === 2 && (
          <>
            <FormField
              label="Your name"
              htmlFor="ownerName"
              error={errors.ownerName?.message}
              required
            >
              <input
                id="ownerName"
                className="input py-2.5"
                autoComplete="name"
                placeholder="Alex Morgan"
                {...register('ownerName')}
              />
            </FormField>
            <FormField
              label="Email address"
              htmlFor="email"
              error={errors.email?.message}
              required
            >
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  type="email"
                  className="input py-2.5 pl-10"
                  autoComplete="email"
                  placeholder="you@restaurant.com"
                  {...register('email')}
                />
              </div>
            </FormField>
            <FormField label="Phone" htmlFor="phone" error={errors.phone?.message}>
              <input
                id="phone"
                className="input py-2.5"
                autoComplete="tel"
                {...register('phone')}
              />
            </FormField>
          </>
        )}

        {step === 3 && (
          <>
            <FormField
              label="Password"
              htmlFor="password"
              error={errors.password?.message}
              hint="At least 8 characters with a letter and a number."
              required
            >
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input py-2.5 pl-10 pr-10"
                  autoComplete="new-password"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </FormField>
            <FormField
              label="Repeat password"
              htmlFor="confirmPassword"
              error={errors.confirmPassword?.message}
              required
            >
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  className="input py-2.5 pl-10 pr-10"
                  autoComplete="new-password"
                  {...register('confirmPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </FormField>
          </>
        )}

        {step === 4 && pending && (
          <>
            <FormField
              label="Verification code"
              htmlFor="otp"
              required
              error={codeError ?? undefined}
              hint={
                expiresIn > 0
                  ? `Code expires in ${formatClock(expiresIn)}.`
                  : 'This code has expired — resend to get a new one.'
              }
            >
              <input
                id="otp"
                className="input py-2.5 text-center font-mono text-xl tracking-[0.45em]"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                  setCodeError(null);
                }}
              />
            </FormField>
            {resendError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                {resendError}
              </p>
            )}
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-slate-500">Didn&apos;t get the email?</span>
              <button
                type="button"
                onClick={onResend}
                disabled={resendIn > 0 || resendingOtp}
                className="font-medium text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-slate-400"
              >
                {resendingOtp
                  ? 'Sending…'
                  : resendIn > 0
                    ? `Resend code in ${formatClock(resendIn)}`
                    : 'Resend code'}
              </button>
            </div>
          </>
        )}

        {formError && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {formError}
          </p>
        )}

        <div className="flex items-center gap-3 pt-1">
          {step > 1 ? (
            <button
              type="button"
              className="btn-secondary flex-1 py-2.5"
              onClick={handleBack}
              disabled={busy}
            >
              Back
            </button>
          ) : (
            <span className="flex-1" aria-hidden="true" />
          )}
          <button
            type="submit"
            className="btn-primary flex-1 py-2.5"
            disabled={busy || (step === 4 && code.length !== 6)}
          >
            {sendingOtp || verifyingOtp ? (
              <Spinner className="h-4 w-4" />
            ) : step === 1 || step === 2 ? (
              'Next'
            ) : step === 3 ? (
              'Send verification code'
            ) : (
              'Verify and create'
            )}
          </button>
        </div>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">
          Sign In
        </Link>
      </p>
    </LoginShell>
  );
}
