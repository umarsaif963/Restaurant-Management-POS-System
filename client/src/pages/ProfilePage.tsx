import { useEffect, useState, type ComponentPropsWithRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  BadgeCheck,
  CalendarDays,
  ChevronRight,
  Clock3,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Pencil,
  Phone,
  Settings2,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { AuthUser } from '@restaurant/shared';
import { Badge } from '@/components/ui/Badge';
import { FormField } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { APP_BASE_PATH } from '@/constants/routes';
import { ROLE_BADGE, ROLE_LABELS, STATUS_BADGE, STATUS_LABELS } from '@/constants/user';
import { useToast } from '@/hooks/useToast';
import { extractApiError } from '@/services/api';
import {
  useChangePasswordMutation,
  useGetMeQuery,
  useUpdateProfileMutation,
} from '@/store/api/authApi';
import { formatDateTime } from '@/utils/format';
import { formatJoinedDate, getInitials } from '@/utils/user';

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
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .max(255, 'Email is too long'),
  phone: z.string().trim().max(30, 'Phone must be at most 30 characters'),
});

type EditProfileFormValues = z.infer<typeof editProfileSchema>;

const OUTLINE_BRAND_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-semibold text-brand-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const OUTLINE_NEUTRAL_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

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
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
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
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-xl text-slate-400 transition hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500/40"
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

function ProfileContent({ user }: { user: AuthUser }) {
  const toast = useToast();
  const location = useLocation();
  const [updateProfile, { isLoading: updatingProfile }] = useUpdateProfileMutation();
  const [changePassword, { isLoading: changingPassword }] = useChangePasswordMutation();

  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [visiblePasswords, setVisiblePasswords] = useState({
    current: false,
    next: false,
    confirm: false,
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    setError: setEditError,
    formState: { errors: editErrors },
  } = useForm<EditProfileFormValues>({
    resolver: zodResolver(editProfileSchema),
    defaultValues: { name: user.name, email: user.email, phone: user.phone ?? '' },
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

  function openEditModal() {
    resetEdit({ name: user.name, email: user.email, phone: user.phone ?? '' });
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
        email: values.email.trim().toLowerCase(),
        phone: phone === '' ? null : phone,
      }).unwrap();
      toast.success('Profile updated', 'Your personal information has been saved.');
      setEditOpen(false);
    } catch (error) {
      const apiError = extractApiError(error);
      if (apiError.status === 409) {
        setEditError('email', { type: 'server', message: apiError.message });
      }
      toast.error('Could not update profile', apiError.message);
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

  const joinedDate = formatJoinedDate(user.createdAt);
  const canOpenSettings = user.permissions.includes('SETTINGS_READ');

  return (
    <div className="mx-auto w-full max-w-6xl">
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs font-medium text-slate-500"
      >
        <span>Account</span>
        <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
        <span className="text-brand-700">My Profile</span>
      </nav>

      <div className="mt-3 flex items-start gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-600 shadow-card ring-1 ring-slate-200/80">
          <UserRound className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-slate-900 md:text-[1.75rem]">
            My Profile
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            Manage your personal information and account security.
          </p>
        </div>
      </div>

      {/* Profile introduction */}
      <section className="relative mt-6 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-brand-50 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-16 top-1/2 hidden h-44 w-44 -translate-y-1/2 rounded-full border border-brand-100/70 lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-28 top-1/2 hidden h-24 w-24 -translate-y-1/2 rounded-full border border-brand-100/60 lg:block"
        />

        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xl font-bold tracking-tight text-white shadow-sm ring-4 ring-brand-50 sm:h-[72px] sm:w-[72px] sm:text-2xl">
              {getInitials(user.name)}
            </span>
            <div className="min-w-0">
              <h2 className="break-words text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-2xl">
                {user.name}
              </h2>
              <div className="mt-2 space-y-1.5 text-sm text-slate-600">
                <p className="flex min-w-0 items-start gap-2">
                  <Mail
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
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

          <button
            type="button"
            onClick={openEditModal}
            className={`${OUTLINE_BRAND_BUTTON} w-full shrink-0 sm:w-auto`}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit Profile
          </button>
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
              action={
                <button
                  type="button"
                  onClick={openEditModal}
                  className={`${OUTLINE_NEUTRAL_BUTTON} px-3 py-1.5 text-xs`}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
              }
            />
          </div>
          <div className="divide-y divide-slate-100 px-5 pb-2 sm:px-6">
            <InfoRow icon={UserRound} label="Full Name">
              <span className="break-words">{user.name}</span>
            </InfoRow>
            <InfoRow icon={Mail} label="Email Address">
              <span className="break-all">{user.email}</span>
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
            <InfoRow icon={BadgeCheck} label="Status">
              <Badge variant={STATUS_BADGE[user.status]}>{STATUS_LABELS[user.status]}</Badge>
            </InfoRow>
            <InfoRow icon={Clock3} label="Last Login">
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
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm ring-1 ring-slate-200/80">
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

            <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-brand-50/50 px-3.5 py-3 text-xs leading-relaxed text-slate-600 ring-1 ring-inset ring-brand-100/80">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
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
            error={editErrors.email?.message}
            hint="You will use this email to sign in."
            required
          >
            <input
              id="edit-email"
              type="email"
              autoComplete="email"
              className="input"
              {...registerEdit('email')}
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
