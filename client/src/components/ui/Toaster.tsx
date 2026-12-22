import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { dismissToast, type ToastAction, type ToastType } from '@/store/slices/toastSlice';

const STYLES: Record<ToastType, { container: string; accent: string; icon: typeof Info; iconClass: string }> = {
  success: {
    container: 'bg-white text-slate-900',
    accent: 'border-l-forest-500',
    icon: CheckCircle2,
    iconClass: 'text-forest-500',
  },
  error: {
    container: 'bg-white text-slate-900',
    accent: 'border-l-red-500',
    icon: AlertCircle,
    iconClass: 'text-red-500',
  },
  info: {
    container: 'bg-white text-slate-900',
    accent: 'border-l-sky-500',
    icon: Info,
    iconClass: 'text-sky-500',
  },
};

function ToastItem({
  id,
  type,
  title,
  message,
  action,
  durationMs,
}: {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  action?: ToastAction;
  durationMs?: number;
}) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const Icon = STYLES[type].icon;

  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        dispatch(dismissToast(id));
      },
      durationMs ?? 5000,
    );
    return () => window.clearTimeout(timer);
  }, [dispatch, durationMs, id]);

  return (
    <div
      role="status"
      className={`pointer-events-auto flex w-full animate-slide-in-right items-start gap-3 rounded-xl border border-slate-100 border-l-4 p-3.5 shadow-pop sm:w-80 ${STYLES[type].container} ${STYLES[type].accent}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${STYLES[type].iconClass}`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        {message && <p className="mt-0.5 text-sm text-slate-500">{message}</p>}
        {action && (
          <button
            type="button"
            onClick={() => {
              dispatch(dismissToast(id));
              navigate(action.to);
            }}
            className="mt-1.5 text-xs font-semibold text-clay-700 hover:underline"
          >
            {action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => dispatch(dismissToast(id))}
        className="shrink-0 rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useAppSelector((state) => state.toasts.toasts);

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-4">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} {...toast} />
      ))}
    </div>
  );
}
