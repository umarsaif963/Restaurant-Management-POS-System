/**
 * Lightweight inline illustration for the login page: a cashier at a POS
 * terminal. Uses the landing-page palette (warm paper, forest greens, sage
 * and terracotta; hex values mirror tailwind.config.js because CSS variables
 * are unavailable inside SVG presentation attributes) and stays purely
 * decorative.
 */
export function LoginIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 520 400"
      role="presentation"
      aria-hidden="true"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Soft sage/cream backdrop */}
      <circle cx="374" cy="168" r="150" fill="#cfe0d3" />
      <circle cx="118" cy="236" r="92" fill="#e3ede5" />
      <circle cx="472" cy="84" r="34" fill="#abc8b5" />

      {/* Cashier */}
      <path d="M306 322v-94c0-33 27-60 60-60s60 27 60 60v94z" fill="#c65d2d" />
      <path d="M348 178l18 20 18-20" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" />
      <rect x="334" y="214" width="64" height="108" rx="12" fill="#2e5646" />
      <path d="M348 186l-6 30M384 186l6 30" stroke="#2e5646" strokeWidth="8" strokeLinecap="round" />
      <rect x="349" y="166" width="32" height="34" rx="10" fill="#f3c39c" />
      <circle cx="366" cy="140" r="40" fill="#f6c9a4" />
      <path
        d="M328 136c0-26 17-44 38-44s38 17 38 42c0 6-3 9-7 10-3-12-13-19-27-20-15-1-28-5-35-11-4 6-7 14-7 23z"
        fill="#1f2d27"
      />

      {/* POS terminal */}
      <rect x="178" y="300" width="86" height="14" rx="6" fill="#2c3a33" />
      <rect x="210" y="262" width="22" height="42" fill="#3f554b" />
      <rect x="142" y="192" width="138" height="86" rx="14" fill="#1f3a30" />
      <rect x="152" y="202" width="118" height="66" rx="8" fill="#fffdf8" />
      <rect x="164" y="214" width="46" height="7" rx="3.5" fill="#3a6553" />
      <rect x="164" y="230" width="64" height="5" rx="2.5" fill="#e6dcc9" />
      <rect x="164" y="241" width="48" height="5" rx="2.5" fill="#e6dcc9" />
      <rect x="164" y="252" width="34" height="14" rx="7" fill="#c65d2d" />

      {/* Card reader */}
      <rect x="298" y="280" width="34" height="34" rx="6" fill="#2c3a33" />
      <rect x="306" y="288" width="18" height="10" rx="2" fill="#a69680" />
      <circle cx="308" cy="305" r="2" fill="#a69680" />
      <circle cx="316" cy="305" r="2" fill="#a69680" />
      <circle cx="323" cy="305" r="2" fill="#a69680" />

      {/* Counter */}
      <rect x="48" y="310" width="424" height="90" rx="10" fill="#162b24" />
      <rect x="48" y="310" width="424" height="22" rx="8" fill="#2e5646" />
      <rect x="70" y="348" width="380" height="6" rx="3" fill="#3a6553" opacity="0.55" />

      {/* Small plant on the counter */}
      <path d="M113 280c-4-16-16-26-30-28 2 14 12 26 30 28z" fill="#7fa690" />
      <path d="M113 280c4-18 18-30 34-32-2 16-14 30-34 32z" fill="#3a6553" />
      <path d="M113 268v14" stroke="#2e5646" strokeWidth="3" strokeLinecap="round" />
      <path d="M96 280h34l-5 34H101z" fill="#c65d2d" />

      {/* Cashier's arm reaching toward the terminal */}
      <path
        d="M322 216c-8 14-18 24-34 30"
        fill="none"
        stroke="#c65d2d"
        strokeWidth="24"
        strokeLinecap="round"
      />
      <circle cx="286" cy="247" r="12" fill="#f6c9a4" />
    </svg>
  );
}
