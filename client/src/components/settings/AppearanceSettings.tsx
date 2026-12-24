import { useState } from 'react';
import { Check, Moon, Sun, type LucideIcon } from 'lucide-react';
import type { ThemePreference } from '@restaurant/shared';
import { useUpdatePreferencesMutation } from '@/store/api/authApi';
import { extractApiError } from '@/services/api';
import { useToast } from '@/hooks/useToast';
import { setThemePreference, useThemePreference } from '@/utils/theme';
import { SettingsCard, SettingsRow } from './SettingsPrimitives';

const THEME_OPTIONS: {
  value: ThemePreference;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    value: 'LIGHT',
    title: 'Light mode',
    description: 'Warm paper background with dark text.',
    icon: Sun,
  },
  {
    value: 'DARK',
    title: 'Dark mode',
    description: 'Low-light palette with light text.',
    icon: Moon,
  },
];

export function AppearanceSettings() {
  const toast = useToast();
  const preference = useThemePreference();
  const [updatePreferences, { isLoading: saving }] = useUpdatePreferencesMutation();
  const [saveError, setSaveError] = useState<string | null>(null);

  async function chooseTheme(next: ThemePreference) {
    if (next === preference || saving) return;
    const previous = preference;
    setSaveError(null);
    setThemePreference(next);
    try {
      await updatePreferences({ themePreference: next }).unwrap();
      toast.success('Appearance updated', 'Your theme is saved to your account.');
    } catch (error) {
      setThemePreference(previous);
      const message = extractApiError(error).message;
      setSaveError(message);
      toast.error('Could not save appearance', message);
    }
  }

  return (
    <SettingsCard>
      <SettingsRow
        title="Theme"
        description="Choose how OrderRail looks across the application. The change applies to every page and is saved to your account."
        divided={false}
      >
        <div>
          <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Theme">
            {THEME_OPTIONS.map((option) => {
              const active = preference === option.value;
              const Icon = option.icon;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={saving}
                  onClick={() => chooseTheme(option.value)}
                  className={`rounded-xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-70 ${
                    active
                      ? 'border-clay-500 bg-clay-50 ring-1 ring-clay-500/25'
                      : 'border-forest-900/10 bg-cream hover:border-clay-300'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-forest-950">
                      <Icon className="h-4 w-4 text-clay-600" aria-hidden="true" />
                      {option.title}
                    </span>
                    {active && <Check className="h-4 w-4 text-clay-600" aria-hidden="true" />}
                  </span>
                  <span className="mt-0.5 block text-xs text-forest-900/55">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
          {saveError && (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600">
              {saveError}
            </p>
          )}
        </div>
      </SettingsRow>
    </SettingsCard>
  );
}
