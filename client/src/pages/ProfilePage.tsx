import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentPropsWithRef,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  Settings2,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { AuthUser, EmailChangeStep } from '@restaurant/shared';
import { Badge } from '@/components/ui/Badge';
import { FormField } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { APP_BASE_PATH } from '@/constants/routes';
import { ROLE_BADGE, ROLE_LABELS } from '@/constants/user';
import { useToast } from '@/hooks/useToast';
import { extractApiError } from '@/services/api';
import {
  useChangePasswordMutation,
  useGetMeQuery,
  useResendEmailChangeOtpMutation,
  useStartEmailChangeMutation,
  useUpdateProfileMutation,
  useUploadAvatarMutation,
  useVerifyEmailChangeMutation,
} from '@/store/api/authApi';
import { formatDateTime } from '@/utils/format';
import { formatJoinedDate } from '@/utils/user';

const AVATAR_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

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
    message: 'Passwords do not match',
  });

type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

const editProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  phone: z.string().trim().max(30, 'Phone must be at most 30 characters'),
});

type EditProfileFormValues = z.infer<typeof editProfileSchema>;

const newEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(255, 'Email is too long');

const OUTLINE_BRAND_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-clay-200 bg-white px-4 py-2 text-sm font-semibold text-clay-700 shadow-sm transition hover:border-clay-300 hover:bg-clay-50 focus:outline-none focus:ring-2 focus:ring-clay-500/30 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const OUTLINE_NEUTRAL_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

type EmailChangeView = 'NEW_EMAIL' | EmailChangeStep;

function SectionHeading({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-clay-50 text-clay-600 ring-1 ring-inset ring-clay-100">
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold tracking-tight text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-[13px]">{subtitle}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 sm:items-center">
      <span className="flex shrink-0 items-center gap-2.5 text-sm text-slate-500">
        <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        {label}
      </span>
      <div className="min-w-0 text-right text-sm font-medium text-slate-800">{children}</div>
    </div>
  );
}

function PasswordInput({
  visible,
  onToggle,
  className = '',
  ...props
}: Omit<ComponentPropsWithRef<'input'>, 'type'> & {
  visible: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`input pr-11 ${className}`}
      />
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

function ProfileContent({ user }: { user: AuthUser }) {
  const toast = useToast();
  const location = useLocation();
  const [updateProfile, { isLoading: updatingProfile }] = useUpdateProfileMutation();
  const [changePassword, { isLoading: changingPassword }] = useChangePasswordMutation();
  const [uploadAvatar, { isLoading: uploadingAvatar }] = useUploadAvatarMutation();
  const [startEmailChange, { isLoading: startingEmailChange }] = useStartEmailChangeMutation();
  const [verifyEmailChange, { isLoading: verifyingEmailChange }] = useVerifyEmailChangeMutation();
  const [resendEmailChange, { isLoading: resendingEmailChange }] =
    useResendEmailChangeOtpMutation();

  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [emailChangeOpen, setEmailChangeOpen] = useState(false);
  const [emailStep, setEmailStep] = useState<EmailChangeView>('NEW_EMAIL');
  const [newEmailInput, setNewEmailInput] = useState('');
  const [pendingNewEmail, setPendingNewEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [resendAt, setResendAt] = useState<number>(0);
  const [now, setNow] = useState<number>(() => Date.now());

  const [visiblePasswords, setVisiblePasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors },
  } = useForm<EditProfileFormValues>({
    resolver: zodResolver(editProfileSchema),
    defaultValues: { name: user.name, phone: user.phone ?? '' },
  });

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPassword,
    formState: { errors: passwordErrors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  // Deep links from the topbar ("Account Security") land on the security card.
  useEffect(() => {
    if (location.hash !== '#account-security') return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById('account-security');
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.hash, location.key]);

  // Countdown ticker while an OTP step is open.
  useEffect(() => {
    if (!emailChangeOpen) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [emailChangeOpen]);

  // Revoke the local preview URL when the avatar dialog closes or unmounts.
  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  function openEditModal() {
    resetEdit({ name: user.name, phone: user.phone ?? '' });
    setEditOpen(true);
  }

  function closeEditModal() {
    if (!updatingProfile) setEditOpen(false);
  }

  function openPasswordModal() {
    resetPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setVisiblePasswords({ current: false, next: false, confirm: false });
    setPasswordOpen(true);
  }

  function closePasswordModal() {
    if (!changingPassword) setPasswordOpen(false);
  }

  function togglePassword(field: keyof typeof visiblePasswords) {
    setVisiblePasswords((current) => ({ ...current, [field]: !current[field] }));
  }

  async function onEditSubmit(values: EditProfileFormValues) {
    const phone = values.phone.trim();
    try {
      await updateProfile({
        name: values.name.trim(),
        phone: phone === '' ? null : phone,
      }).unwrap();
      toast.success('Profile updated', 'Your personal information has been saved.');
      setEditOpen(false);
    } catch (error) {
      toast.error('Could not update profile', extractApiError(error).message);
    }
  }

  async function onPasswordSubmit(values: ChangePasswordFormValues) {
    try {
      await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      }).unwrap();
      toast.success('Password changed', 'Your account is still signed in on this device.');
      setPasswordOpen(false);
      resetPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setVisiblePasswords({ current: false, next: false, confirm: false });
    } catch (error) {
      toast.error('Could not change password', extractApiError(error).message);
    }
  }

  // ---- Profile picture ---------------------------------------------------

  function chooseAvatarFile() {
    avatarInputRef.current?.click();
  }

  function onAvatarSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type.toLowerCase())) {
      toast.error('Unsupported image', 'Choose a JPG, PNG or WEBP image.');
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error('Image too large', 'Choose an image smaller than 2 MB.');
      return;
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setAvatarOpen(true);
  }

  function closeAvatarModal() {
    if (uploadingAvatar) return;
    setAvatarOpen(false);
    setAvatarFile(null);
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview(null);
  }

  async function saveAvatar() {
    if (!avatarFile) return;
    try {
      await uploadAvatar(avatarFile).unwrap();
      toast.success('Profile picture updated', 'Your new photo is now on your account.');
      closeAvatarModal();
    } catch (error) {
      toast.error('Could not upload picture', extractApiError(error).message);
    }
  }

  // ---- Email change (two-step OTP) ---------------------------------------

  function openEmailChangeModal() {
    setEmailStep('NEW_EMAIL');
    setNewEmailInput('');
    setPendingNewEmail('');
    setOtpCode('');
    setEmailError(null);
    setExpiresAt(0);
    setResendAt(0);
    setEmailChangeOpen(true);
  }

  function closeEmailChangeModal() {
    if (startingEmailChange || verifyingEmailChange || resendingEmailChange) return;
    setEmailChangeOpen(false);
  }

  function applyDispatch(step: EmailChangeStep, newEmail: string, dispatch: {
    expiresInSeconds: number;
    resendAfterSeconds: number;
  }) {
    setEmailStep(step);
    setPendingNewEmail(newEmail);
    setOtpCode('');
    setEmailError(null);
    const stamp = Date.now();
    setExpiresAt(stamp + dispatch.expiresInSeconds * 1000);
    setResendAt(stamp + dispatch.resendAfterSeconds * 1000);
  }

  async function submitNewEmail(event: FormEvent) {
    event.preventDefault();
    if (startingEmailChange) return;
    const parsed = newEmailSchema.safeParse(newEmailInput);
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? 'Enter a valid email address');
      return;
    }
    setEmailError(null);
    try {
      const dispatch = await startEmailChange({ newEmail: parsed.data }).unwrap();
      applyDispatch('VERIFY_CURRENT', dispatch.newEmail, dispatch);
      toast.success('Code sent', `We sent a code to ${user.email}.`);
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
        toast.success('Email updated', `Your login email is now ${result.newEmail}.`);
        setEmailChangeOpen(false);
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

  const joinedDate = formatJoinedDate(user.createdAt);
  const canOpenSettings = user.permissions.includes('SETTINGS_READ');
  const otpExpired = emailStep !== 'NEW_EMAIL' && expiresAt > 0 && now >= expiresAt;
  const resendSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const expirySeconds = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const emailBusy = startingEmailChange || verifyingEmailChange || resendingEmailChange;

  return (
    <div className="mx-auto w-full max-w-6xl">
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="sr-only"
        onChange={onAvatarSelected}
        aria-label="Choose profile picture"
        tabIndex={-1}
      />

      {/* Main profile card */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
        <div className="relative h-24 bg-gradient-to-r from-forest-800 via-forest-700 to-forest-600 sm:h-28">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-16 h-48 w-48 rounded-full border border-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-16 top-6 h-24 w-24 rounded-full border border-clay-400/30"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 left-1/3 h-32 w-32 rounded-full bg-clay-500/20 blur-2xl"
          />
        </div>

        <div className="relative px-5 pb-5 sm:px-6 sm:pb-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-end">
              <div className="-mt-12 shrink-0 sm:-mt-14">
                <div className="relative">
                  <UserAvatar
                    name={user.name}
                    avatarUrl={user.avatarUrl}
                    className="h-24 w-24 text-2xl sm:h-28 sm:w-28 sm:text-3xl"
                    ringClassName="ring-4 ring-white shadow-lg"
                  />
                  <button
                    type="button"
                    onClick={chooseAvatarFile}
                    className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-clay-600 text-white shadow-md transition hover:bg-clay-700 focus:outline-none focus:ring-2 focus:ring-clay-500/40 focus:ring-offset-2"
                    aria-label="Upload or change profile picture"
                    title="Change profile picture"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="min-w-0 pb-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="break-words text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">
                    {user.name}
                  </h2>
                  <Badge variant={ROLE_BADGE[user.role]}>{ROLE_LABELS[user.role]}</Badge>
                </div>
                <div className="mt-2 flex flex-col gap-1.5 text-sm text-slate-600 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
                  <p className="flex min-w-0 items-start gap-2">
                    <Mail
                      className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 sm:mt-0"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 break-all">{user.email}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>
                      {joinedDate === '—' ? 'Join date unavailable' : `Joined ${joinedDate}`}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row lg:shrink-0">
              <button
                type="button"
                onClick={chooseAvatarFile}
                className={`${OUTLINE_NEUTRAL_BUTTON} w-full sm:w-auto`}
              >
                <Camera className="h-4 w-4 text-slate-400" aria-hidden="true" />
                {user.avatarUrl ? 'Change Photo' : 'Upload Photo'}
              </button>
              <button
                type="button"
                onClick={openEditModal}
                className={`${OUTLINE_BRAND_BUTTON} w-full sm:w-auto`}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit Profile
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Personal information */}
        <section className="rounded-2xl border border-slate-200/70 bg-white shadow-card lg:col-span-7">
          <div className="px-5 pb-2 pt-5 sm:px-6 sm:pt-6">
            <SectionHeading
              icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
              title="Personal Information"
              subtitle="Your personal details"
            />
          </div>
          <div className="divide-y divide-slate-100 px-5 pb-2 sm:px-6">
            <InfoRow icon={UserRound} label="Full Name">
              <span className="break-words">{user.name}</span>
            </InfoRow>
            <InfoRow icon={Mail} label="Email Address">
              <div className="flex flex-col items-end gap-1.5">
                <span className="break-all">{user.email}</span>
                <button
                  type="button"
                  onClick={openEmailChangeModal}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-clay-700 transition hover:bg-clay-50 focus:outline-none focus:ring-2 focus:ring-clay-500/30"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  Change Email
                </button>
              </div>
            </InfoRow>
            <InfoRow icon={Phone} label="Phone Number">
              {user.phone ? (
                <span>{user.phone}</span>
              ) : (
                <span className="font-normal text-slate-400">Not added</span>
              )}
            </InfoRow>
            <InfoRow icon={ShieldCheck} label="Role">
              <Badge variant={ROLE_BADGE[user.role]}>{ROLE_LABELS[user.role]}</Badge>
            </InfoRow>
            <InfoRow icon={CalendarDays} label="Last Login">
              <span className="tabular-nums">
                {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}
              </span>
            </InfoRow>
          </div>
        </section>

        {/* Account security */}
        <section
          id="account-security"
          className="scroll-mt-6 rounded-2xl border border-slate-200/70 bg-white shadow-card lg:col-span-5"
        >
          <div className="px-5 pb-3 pt-5 sm:px-6 sm:pt-6">
            <SectionHeading
              icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
              title="Account Security"
              subtitle="Keep your account protected"
            />
          </div>
          <div className="px-5 pb-5 sm:px-6 sm:pb-6">
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200/70 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-clay-600 shadow-sm ring-1 ring-slate-200/80">
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">Change Password</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                    Update the password you use to sign in.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={openPasswordModal}
                className={`${OUTLINE_NEUTRAL_BUTTON} w-full shrink-0 sm:w-auto`}
              >
                <KeyRound className="h-4 w-4 text-slate-400" aria-hidden="true" />
                Change Password
              </button>
            </div>

            <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-clay-50/50 px-3.5 py-3 text-xs leading-relaxed text-slate-600 ring-1 ring-inset ring-clay-100/80">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-clay-600"
                aria-hidden="true"
              />
              <p>
                For your security, changing your password signs out every other device. You will
                stay signed in here.
              </p>
            </div>
          </div>
        </section>
      </div>

      {canOpenSettings && (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200/70 bg-white px-5 py-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
              <Settings2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">Restaurant settings</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                Restaurant details, currency, tax, receipts and opening hours are managed in
                Settings.
              </p>
            </div>
          </div>
          <Link to={`${APP_BASE_PATH}/settings`} className={`${OUTLINE_NEUTRAL_BUTTON} shrink-0`}>
            Open Settings
          </Link>
        </div>
      )}

      {/* Profile picture upload modal */}
      <Modal
        open={avatarOpen}
        title={user.avatarUrl ? 'Change Profile Picture' : 'Upload Profile Picture'}
        onClose={closeAvatarModal}
        footer={
          <>
            <button
              type="button"
              onClick={closeAvatarModal}
              disabled={uploadingAvatar}
              className="btn-secondary w-full sm:w-auto"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveAvatar}
              disabled={uploadingAvatar || !avatarFile}
              className="btn-primary w-full sm:w-auto"
            >
              {uploadingAvatar && <Spinner className="h-4 w-4" />}
              Save Photo
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-slate-500">
            Preview your new picture before saving. JPG, PNG or WEBP, up to 2 MB.
          </p>
          <div className="flex justify-center rounded-2xl bg-gradient-to-br from-forest-50 to-clay-50 px-4 py-6">
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt="New profile picture preview"
                className="h-32 w-32 rounded-full object-cover shadow-lg ring-4 ring-white sm:h-36 sm:w-36"
              />
            ) : (
              <UserAvatar
                name={user.name}
                avatarUrl={user.avatarUrl}
                className="h-32 w-32 text-4xl sm:h-36 sm:w-36"
                ringClassName="ring-4 ring-white shadow-lg"
              />
            )}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={chooseAvatarFile}
              disabled={uploadingAvatar}
              className={`${OUTLINE_NEUTRAL_BUTTON} w-full sm:w-auto`}
            >
              <Camera className="h-4 w-4 text-slate-400" aria-hidden="true" />
              Choose another image
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit profile modal */}
      <Modal
        open={editOpen}
        title="Edit Profile"
        onClose={closeEditModal}
        footer={
          <>
            <button
              type="button"
              onClick={closeEditModal}
              disabled={updatingProfile}
              className="btn-secondary w-full sm:w-auto"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-profile-form"
              disabled={updatingProfile}
              className="btn-primary w-full sm:w-auto"
            >
              {updatingProfile && <Spinner className="h-4 w-4" />}
              Save Changes
            </button>
          </>
        }
      >
        <form
          id="edit-profile-form"
          onSubmit={handleEditSubmit(onEditSubmit)}
          className="space-y-4"
          noValidate
        >
          <p className="text-sm leading-relaxed text-slate-500">
            Update your personal details. Your role and permissions are managed by a restaurant
            administrator.
          </p>
          <FormField label="Full name" htmlFor="edit-name" error={editErrors.name?.message} required>
            <input
              id="edit-name"
              type="text"
              autoComplete="name"
              className="input"
              {...registerEdit('name')}
            />
          </FormField>
          <FormField
            label="Email address"
            htmlFor="edit-email"
            hint="Email is read-only here. Use Change Email to update it securely."
          >
            <input
              id="edit-email"
              type="email"
              value={user.email}
              readOnly
              aria-readonly="true"
              className="input cursor-not-allowed bg-slate-50 text-slate-500"
            />
          </FormField>
          <FormField
            label="Phone number"
            htmlFor="edit-phone"
            error={editErrors.phone?.message}
            hint="Optional"
          >
            <input
              id="edit-phone"
              type="tel"
              autoComplete="tel"
              placeholder="+1 555 010 0000"
              className="input"
              {...registerEdit('phone')}
            />
          </FormField>
        </form>
      </Modal>

      {/* Change email modal (two-step OTP) */}
      <Modal
        open={emailChangeOpen}
        title="Change Email"
        onClose={closeEmailChangeModal}
        footer={
          emailStep === 'NEW_EMAIL' ? (
            <>
              <button
                type="button"
                onClick={closeEmailChangeModal}
                disabled={emailBusy}
                className="btn-secondary w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="email-change-start-form"
                disabled={startingEmailChange}
                className="btn-primary w-full sm:w-auto"
              >
                {startingEmailChange && <Spinner className="h-4 w-4" />}
                Send Code
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={closeEmailChangeModal}
                disabled={emailBusy}
                className="btn-secondary w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="email-change-verify-form"
                disabled={verifyingEmailChange || otpExpired}
                className="btn-primary w-full sm:w-auto"
              >
                {verifyingEmailChange && <Spinner className="h-4 w-4" />}
                {emailStep === 'VERIFY_CURRENT' ? 'Verify & Continue' : 'Verify & Update'}
              </button>
            </>
          )
        }
      >
        {emailStep === 'NEW_EMAIL' ? (
          <form
            id="email-change-start-form"
            onSubmit={submitNewEmail}
            className="space-y-4"
            noValidate
          >
            <p className="text-sm leading-relaxed text-slate-500">
              Enter your new email address. To keep your account safe, we first send a code to
              your current email, then a code to the new one.
            </p>
            <FormField label="Current email" htmlFor="current-email-readonly">
              <input
                id="current-email-readonly"
                type="email"
                value={user.email}
                readOnly
                className="input cursor-not-allowed bg-slate-50 text-slate-500"
              />
            </FormField>
            <FormField label="New email address" htmlFor="new-email" error={emailError ?? undefined} required>
              <input
                id="new-email"
                type="email"
                autoComplete="email"
                placeholder="you@newdomain.com"
                className="input"
                value={newEmailInput}
                onChange={(event) => setNewEmailInput(event.target.value)}
                disabled={startingEmailChange}
              />
            </FormField>
            <ol className="space-y-1.5 rounded-xl bg-clay-50/50 px-3.5 py-3 text-xs leading-relaxed text-slate-600 ring-1 ring-inset ring-clay-100/80">
              <li>1. We send a 6-digit code to your current email ({maskEmail(user.email)}).</li>
              <li>2. We send a second code to your new email.</li>
              <li>3. Your email changes only after both codes are verified.</li>
            </ol>
          </form>
        ) : (
          <form id="email-change-verify-form" onSubmit={submitOtp} className="space-y-4" noValidate>
            <p className="text-sm leading-relaxed text-slate-500">
              {emailStep === 'VERIFY_CURRENT' ? (
                <>
                  Enter the 6-digit code sent to your current email{' '}
                  <span className="font-semibold text-slate-700">{maskEmail(user.email)}</span>.
                  This authorizes the change.
                </>
              ) : (
                <>
                  Enter the 6-digit code sent to your new email{' '}
                  <span className="font-semibold text-slate-700">{pendingNewEmail}</span>. Your
                  login email changes after this step.
                </>
              )}
            </p>

            <FormField
              label="Verification code"
              htmlFor="email-change-code"
              error={emailError ?? undefined}
              hint={
                otpExpired
                  ? 'This code has expired. Request a new one.'
                  : `Code expires in ${formatCountdown(expirySeconds)}.`
              }
              required
            >
              <input
                id="email-change-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="••••••"
                className="input text-center text-lg font-semibold tracking-[0.4em]"
                value={otpCode}
                onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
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
          </form>
        )}
      </Modal>

      {/* Change password modal */}
      <Modal
        open={passwordOpen}
        title="Change Password"
        onClose={closePasswordModal}
        footer={
          <>
            <button
              type="button"
              onClick={closePasswordModal}
              disabled={changingPassword}
              className="btn-secondary w-full sm:w-auto"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="change-password-form"
              disabled={changingPassword}
              className="btn-primary w-full sm:w-auto"
            >
              {changingPassword && <Spinner className="h-4 w-4" />}
              Update Password
            </button>
          </>
        }
      >
        <form
          id="change-password-form"
          onSubmit={handlePasswordSubmit(onPasswordSubmit)}
          className="space-y-4"
          noValidate
        >
          <p className="text-sm leading-relaxed text-slate-500">
            Choose a strong password. Changing it signs out all other devices.
          </p>
          <FormField
            label="Current password"
            htmlFor="currentPassword"
            error={passwordErrors.currentPassword?.message}
            required
          >
            <PasswordInput
              id="currentPassword"
              autoComplete="current-password"
              visible={visiblePasswords.current}
              onToggle={() => togglePassword('current')}
              {...registerPassword('currentPassword')}
            />
          </FormField>
          <FormField
            label="New password"
            htmlFor="newPassword"
            error={passwordErrors.newPassword?.message}
            hint="At least 8 characters, one letter and one number."
            required
          >
            <PasswordInput
              id="newPassword"
              autoComplete="new-password"
              visible={visiblePasswords.next}
              onToggle={() => togglePassword('next')}
              {...registerPassword('newPassword')}
            />
          </FormField>
          <FormField
            label="Confirm new password"
            htmlFor="confirmPassword"
            error={passwordErrors.confirmPassword?.message}
            required
          >
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              visible={visiblePasswords.confirm}
              onToggle={() => togglePassword('confirm')}
              {...registerPassword('confirmPassword')}
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

export function ProfilePage() {
  const { data: user } = useGetMeQuery();

  if (!user) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-6 w-6 text-slate-400" />
      </div>
    );
  }

  return <ProfileContent user={user} />;
}
