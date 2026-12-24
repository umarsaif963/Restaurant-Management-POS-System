import {
  useEffect,
  useState,
  type ComponentPropsWithRef,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { EmailChangeStep } from '@restaurant/shared';
import { FormField } from '@/components/ui/FormField';
import { Spinner } from '@/components/ui/Spinner';
import {
  useChangePasswordMutation,
  useGetMeQuery,
  useResendEmailChangeOtpMutation,
  useStartEmailChangeMutation,
  useVerifyEmailChangeMutation,
} from '@/store/api/authApi';
import { extractApiError } from '@/services/api';
import { useToast } from '@/hooks/useToast';
import { SettingsCard, SettingsRow } from './SettingsPrimitives';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must include a letter')
  .regex(/[0-9]/, 'Password must include a number');

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'New passwords do not match',
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

const newEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(255, 'Email is too long');

type EmailStep = 'NEW_EMAIL' | EmailChangeStep;

function PasswordInput({
  visible,
  onToggle,
  ...props
}: Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  visible: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className="input pr-11" />
      <button
        type="button"
        onClick={onToggle}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-xl text-slate-400 transition hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-clay-500/40"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'•'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function Notice({
  tone,
  children,
}: {
  tone: 'success' | 'error';
  children: ReactNode;
}) {
  const success = tone === 'success';
  return (
    <div
      role={success ? 'status' : 'alert'}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
        success
          ? 'border-forest-300/60 bg-forest-50 text-forest-800'
          : 'border-red-200 bg-red-50 text-red-800'
      }`}
    >
      {success ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <p>{children}</p>
    </div>
  );
}

export function PrivacySecuritySettings() {
  const toast = useToast();
  const { data: user } = useGetMeQuery();
  const currentEmail = user?.email ?? '';

  // ---- Password change ---------------------------------------------------
  const [changePassword, { isLoading: changingPassword }] = useChangePasswordMutation();
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [visiblePasswords, setVisiblePasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPasswordForm,
    formState: { errors: passwordErrors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  function togglePassword(field: keyof typeof visiblePasswords) {
    setVisiblePasswords((previous) => ({ ...previous, [field]: !previous[field] }));
  }

  async function onPasswordSubmit(values: ChangePasswordValues) {
    if (changingPassword) return;
    setPasswordError(null);
    setPasswordSuccess(null);
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      }).unwrap();
      setPasswordSuccess(
        'Password updated. Your other devices have been signed out. You are still signed in here.',
      );
      toast.success('Password changed', 'Your account is still signed in on this device.');
      resetPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setVisiblePasswords({ current: false, next: false, confirm: false });
    } catch (error) {
      const message = extractApiError(error).message;
      setPasswordError(message);
      toast.error('Could not change password', message);
    }
  }

  // ---- Email change (two-step OTP) --------------------------------------
  const [startEmailChange, { isLoading: startingEmailChange }] = useStartEmailChangeMutation();
  const [verifyEmailChange, { isLoading: verifyingEmailChange }] = useVerifyEmailChangeMutation();
  const [resendEmailChange, { isLoading: resendingEmailChange }] =
    useResendEmailChangeOtpMutation();

  const [emailStep, setEmailStep] = useState<EmailStep>('NEW_EMAIL');
  const [newEmailInput, setNewEmailInput] = useState('');
  const [pendingNewEmail, setPendingNewEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const emailBusy = startingEmailChange || verifyingEmailChange || resendingEmailChange;

  useEffect(() => {
    if (emailStep === 'NEW_EMAIL') return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [emailStep]);

  const otpExpired = emailStep !== 'NEW_EMAIL' && expiresAt > 0 && now >= expiresAt;
  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const expirySeconds = Math.max(0, Math.ceil((expiresAt - now) / 1000));

  function applyDispatch(
    step: EmailChangeStep,
    newEmail: string,
    dispatch: { expiresInSeconds: number; resendAfterSeconds: number },
  ) {
    setEmailStep(step);
    setPendingNewEmail(newEmail);
    setOtpCode('');
    setEmailError(null);
    const stamp = Date.now();
    setExpiresAt(stamp + dispatch.expiresInSeconds * 1000);
    setResendAt(stamp + dispatch.resendAfterSeconds * 1000);
    setNow(stamp);
  }

  function resetEmailFlow() {
    setEmailStep('NEW_EMAIL');
    setNewEmailInput('');
    setPendingNewEmail('');
    setOtpCode('');
    setEmailError(null);
    setExpiresAt(0);
    setResendAt(0);
  }

  async function submitNewEmail(event: FormEvent) {
    event.preventDefault();
    if (startingEmailChange) return;
    setEmailSuccess(null);
    const parsed = newEmailSchema.safeParse(newEmailInput);
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? 'Enter a valid email address');
      return;
    }
    setEmailError(null);
    try {
      const dispatch = await startEmailChange({ newEmail: parsed.data }).unwrap();
      applyDispatch('VERIFY_CURRENT', dispatch.newEmail, dispatch);
      toast.success('Code sent', `We sent a code to ${currentEmail}.`);
    } catch (error) {
      setEmailError(extractApiError(error).message);
    }
  }

  async function submitOtp(event: FormEvent) {
    event.preventDefault();
    if (verifyingEmailChange) return;
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setEmailError('Enter the 6-digit code from your email');
      return;
    }
    setEmailError(null);
    try {
      const result = await verifyEmailChange({ code: otpCode.trim() }).unwrap();
      if (result.completed) {
        setEmailSuccess(`Email updated. Your login email is now ${result.newEmail}.`);
        toast.success('Email updated', `Your login email is now ${result.newEmail}.`);
        resetEmailFlow();
        setEmailSuccess(`Email updated. Your login email is now ${result.newEmail}.`);
      } else {
        applyDispatch(result.step as EmailChangeStep, result.newEmail, result);
        toast.success('Current email confirmed', `We sent a code to ${result.newEmail}.`);
      }
    } catch (error) {
      setEmailError(extractApiError(error).message);
    }
  }

  async function resendOtp() {
    if (emailStep === 'NEW_EMAIL' || resendingEmailChange) return;
    if (Date.now() < resendAt) return;
    setEmailError(null);
    try {
      const dispatch = await resendEmailChange({ step: emailStep }).unwrap();
      applyDispatch(emailStep, dispatch.newEmail, dispatch);
      toast.success('New code sent', 'The previous code no longer works.');
    } catch (error) {
      setEmailError(extractApiError(error).message);
    }
  }

  return (
    <div className="space-y-5">
      <SettingsCard>
        <SettingsRow
          title="Change password"
          description="Update the password you use to sign in. Changing it signs out every other device; you stay signed in here."
          divided={false}
        >
          <form onSubmit={handlePasswordSubmit(onPasswordSubmit)} noValidate className="max-w-xl space-y-4">
            {passwordError && <Notice tone="error">{passwordError}</Notice>}
            {passwordSuccess && <Notice tone="success">{passwordSuccess}</Notice>}
            <FormField
              label="Current password"
              htmlFor="security-current-password"
              error={passwordErrors.currentPassword?.message}
              required
            >
              <PasswordInput
                id="security-current-password"
                autoComplete="current-password"
                visible={visiblePasswords.current}
                onToggle={() => togglePassword('current')}
                disabled={changingPassword}
                {...registerPassword('currentPassword')}
              />
            </FormField>
            <FormField
              label="New password"
              htmlFor="security-new-password"
              error={passwordErrors.newPassword?.message}
              hint="At least 8 characters, one letter and one number."
              required
            >
              <PasswordInput
                id="security-new-password"
                autoComplete="new-password"
                visible={visiblePasswords.next}
                onToggle={() => togglePassword('next')}
                disabled={changingPassword}
                {...registerPassword('newPassword')}
              />
            </FormField>
            <FormField
              label="Confirm new password"
              htmlFor="security-confirm-password"
              error={passwordErrors.confirmPassword?.message}
              required
            >
              <PasswordInput
                id="security-confirm-password"
                autoComplete="new-password"
                visible={visiblePasswords.confirm}
                onToggle={() => togglePassword('confirm')}
                disabled={changingPassword}
                {...registerPassword('confirmPassword')}
              />
            </FormField>
            <div className="flex justify-end pt-1">
              <button type="submit" className="btn-primary" disabled={changingPassword}>
                {changingPassword && <Spinner className="h-4 w-4" />}
                {changingPassword ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </SettingsRow>

        <SettingsRow
          title="Change email"
          description="Move your sign-in email to a new address. We verify your current email first, then the new one."
        >
          <div className="max-w-xl space-y-4">
            {emailSuccess && <Notice tone="success">{emailSuccess}</Notice>}
            {emailStep === 'NEW_EMAIL' ? (
              <form onSubmit={submitNewEmail} noValidate className="space-y-4">
                <FormField label="Current email" htmlFor="security-current-email">
                  <input
                    id="security-current-email"
                    type="email"
                    value={currentEmail}
                    readOnly
                    aria-readonly="true"
                    className="input cursor-not-allowed bg-slate-50 text-slate-500"
                  />
                </FormField>
                <FormField
                  label="New email address"
                  htmlFor="security-new-email"
                  error={emailError ?? undefined}
                  hint="We send a 6-digit code to your current email, then another to the new address."
                  required
                >
                  <div className="relative">
                    <input
                      id="security-new-email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@newdomain.com"
                      className="input"
                      value={newEmailInput}
                      onChange={(event) => setNewEmailInput(event.target.value)}
                      disabled={startingEmailChange}
                    />
                  </div>
                </FormField>
                <div className="flex items-start gap-2.5 rounded-xl bg-clay-50/50 px-3.5 py-3 text-xs leading-relaxed text-slate-600 ring-1 ring-inset ring-clay-100/80">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-clay-600" aria-hidden="true" />
                  <p>
                    Your login email does not change until both codes are verified. Codes expire
                    after 5 minutes and allow a limited number of attempts.
                  </p>
                </div>
                <div className="flex justify-end pt-1">
                  <button type="submit" className="btn-primary" disabled={startingEmailChange}>
                    {startingEmailChange && <Spinner className="h-4 w-4" />}
                    {startingEmailChange ? 'Sending…' : 'Send Code'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={submitOtp} noValidate className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl bg-clay-50/50 px-3.5 py-3 text-xs leading-relaxed text-slate-600 ring-1 ring-inset ring-clay-100/80">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-clay-600" aria-hidden="true" />
                  <p>
                    {emailStep === 'VERIFY_CURRENT' ? (
                      <>
                        Enter the 6-digit code sent to your current email{' '}
                        <span className="font-semibold text-slate-700">
                          {maskEmail(currentEmail)}
                        </span>
                        . This authorizes the change.
                      </>
                    ) : (
                      <>
                        Enter the 6-digit code sent to your new email{' '}
                        <span className="font-semibold text-slate-700">{pendingNewEmail}</span>.
                        Your login email changes after this step.
                      </>
                    )}
                  </p>
                </div>
                <FormField
                  label="Verification code"
                  htmlFor="security-email-code"
                  error={emailError ?? undefined}
                  hint={
                    otpExpired
                      ? 'This code has expired. Request a new one.'
                      : `Code expires in ${formatCountdown(expirySeconds)}.`
                  }
                  required
                >
                  <input
                    id="security-email-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="••••••"
                    className="input text-center text-lg font-semibold tracking-[0.4em]"
                    value={otpCode}
                    onChange={(event) =>
                      setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    disabled={verifyingEmailChange}
                  />
                </FormField>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {emailStep === 'VERIFY_CURRENT' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEmailStep('NEW_EMAIL');
                        setOtpCode('');
                        setEmailError(null);
                      }}
                      disabled={emailBusy}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-60"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Use a different email
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={resendOtp}
                    disabled={emailBusy || resendSeconds > 0}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-clay-700 transition hover:bg-clay-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${resendingEmailChange ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    {resendSeconds > 0 ? `Resend code in ${resendSeconds}s` : 'Resend code'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-forest-900/[0.06] pt-4">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={resetEmailFlow}
                    disabled={emailBusy}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={verifyingEmailChange || otpExpired}
                  >
                    {verifyingEmailChange && <Spinner className="h-4 w-4" />}
                    {verifyingEmailChange
                      ? 'Verifying…'
                      : emailStep === 'VERIFY_CURRENT'
                        ? 'Verify & Continue'
                        : 'Verify & Update'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </SettingsRow>
      </SettingsCard>
    </div>
  );
}
