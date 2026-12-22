import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { LoginShell } from '@/components/auth/LoginShell';
import { LoginIllustration } from '@/components/auth/LoginIllustration';
import { FormField } from '@/components/ui/FormField';
import { Spinner } from '@/components/ui/Spinner';
import { useGetMeQuery, useLoginMutation } from '@/store/api/authApi';
import { useToast } from '@/hooks/useToast';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

interface LoginLocationState {
  from?: { pathname?: string };
}

/**
 * Map a failed login attempt to an inline form message. Login failures never
 * toast — the rejection is the typed payload from `axiosBaseQuery`, where
 * `status: 0` means the request never reached the server (offline, connection
 * refused, DNS failure or timeout), so network, credential and server failures
 * are classified by HTTP status instead of falling through to a generic error.
 */
function loginErrorMessage(error: unknown): string {
  const payload = (typeof error === 'object' && error !== null ? error : {}) as {
    status?: number;
    message?: string;
  };
  if (!payload.status) {
    return 'Unable to connect to the server. Please check your internet connection and try again.';
  }
  if (payload.status === 401) {
    return 'Incorrect email or password.';
  }
  if (payload.status >= 500) {
    return 'Server error. Please try again later.';
  }
  // Other 4xx responses carry a meaningful message (e.g. a suspended
  // restaurant); surface it rather than a generic "Unexpected error".
  return payload.message?.trim() || 'Unable to sign in. Please try again.';
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const { data: currentUser, isLoading: meLoading, isFetching: meFetching, isUninitialized: meUninitialized } = useGetMeQuery();
  const [login, { isLoading }] = useLoginMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  const state = location.state as LoginLocationState | null;
  const from = state?.from?.pathname ?? '/app';

  async function onSubmit(values: LoginFormValues) {
    // Clear any inline error left over from a previous failed attempt.
    setFormError(null);
    try {
      await login(values).unwrap();
      // Success is the only login event that produces a toast; the Toaster
      // mounts with the app layout, so it appears right after navigation.
      setFormError(null);
      toast.success('Login successful', 'Welcome back.');
      navigate(from, { replace: true });
    } catch (error) {
      setFormError(loginErrorMessage(error));
    }
  }

  if (currentUser && !meLoading && !meUninitialized && !meFetching) {
    return <Navigate to={currentUser.role === 'SUPER_ADMIN' ? '/platform' : '/app'} replace />;
  }

  return (
    <LoginShell illustration={<LoginIllustration className="h-full w-full max-w-[460px]" />}>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome Back</h1>
      <p className="mt-1.5 text-sm text-slate-500">Sign in to access your restaurant workspace.</p>
      <form className="mt-6 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <FormField label="Email address" htmlFor="email" error={errors.email?.message}>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="email"
              type="email"
              autoComplete="email"
              className="input py-2.5 pl-10"
              placeholder="you@restaurant.com"
              {...register('email')}
            />
          </div>
        </FormField>
        <FormField label="Password" htmlFor="password" error={errors.password?.message}>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className="input py-2.5 pl-10 pr-10"
              placeholder="••••••••"
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-clay-500/30"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </FormField>
        <div className="flex justify-end">
          <Link
            to="/forgot-password"
            className="text-sm font-medium text-clay-600 hover:text-clay-700"
          >
            Forgot password?
          </Link>
        </div>
        {formError && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {formError}
          </p>
        )}
        <button type="submit" className="btn-primary w-full py-2.5" disabled={isLoading}>
          {isLoading ? (
            <>
              <Spinner className="h-4 w-4" />
              Signing in…
            </>
          ) : (
            'Sign In'
          )}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500">
        Don&apos;t have an account?{' '}
        <Link
          to="/register"
          className="font-medium text-clay-600 hover:text-clay-700"
        >
          Create your restaurant account
        </Link>
      </p>
    </LoginShell>
  );
}
