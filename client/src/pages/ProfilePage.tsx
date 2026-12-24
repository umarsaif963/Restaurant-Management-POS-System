import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  CalendarDays,
  Camera,
  Mail,
  Pencil,
  Phone,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { AuthUser } from '@restaurant/shared';
import { Badge } from '@/components/ui/Badge';
import { FormField } from '@/components/ui/FormField';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/Spinner';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { ROLE_BADGE, ROLE_LABELS } from '@/constants/user';
import { useToast } from '@/hooks/useToast';
import { extractApiError } from '@/services/api';
import {
  useGetMeQuery,
  useUpdateProfileMutation,
  useUploadAvatarMutation,
} from '@/store/api/authApi';
import { formatDateTime } from '@/utils/format';
import { formatJoinedDate } from '@/utils/user';

const AVATAR_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

const editProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  phone: z.string().trim().max(30, 'Phone must be at most 30 characters'),
});

type EditProfileFormValues = z.infer<typeof editProfileSchema>;

const OUTLINE_BRAND_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-clay-200 bg-white px-4 py-2 text-sm font-semibold text-clay-700 shadow-sm transition hover:border-clay-300 hover:bg-clay-50 focus:outline-none focus:ring-2 focus:ring-clay-500/30 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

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

function ProfileContent({ user }: { user: AuthUser }) {
  const toast = useToast();
  const [updateProfile, { isLoading: updatingProfile }] = useUpdateProfileMutation();
  const [uploadAvatar, { isLoading: uploadingAvatar }] = useUploadAvatarMutation();

  const [editOpen, setEditOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors },
  } = useForm<EditProfileFormValues>({
    resolver: zodResolver(editProfileSchema),
    defaultValues: { name: user.name, phone: user.phone ?? '' },
  });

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

  const joinedDate = formatJoinedDate(user.createdAt);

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
        <div className="theme-panel relative h-24 bg-gradient-to-r from-forest-800 via-forest-700 to-forest-600 sm:h-28">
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

      <div className="mt-5">
        {/* Personal information */}
        <section className="rounded-2xl border border-slate-200/70 bg-white shadow-card">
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
            <InfoRow icon={CalendarDays} label="Last Login">
              <span className="tabular-nums">
                {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}
              </span>
            </InfoRow>
          </div>
        </section>
      </div>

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
            hint="Email is read-only here. Change it in Settings under Privacy & Security."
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
