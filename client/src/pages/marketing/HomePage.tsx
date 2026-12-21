import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Check,
  ChefHat,
  CreditCard,
  LayoutGrid,
  MonitorPlay,
  ShieldCheck,
  Timer,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { Reveal } from '@/components/marketing/Reveal';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { CtaBand } from '@/components/marketing/CtaBand';
import {
  CartChip,
  KdsPreview,
  OrderToast,
  PosPreview,
  ReportsPreview,
  StatChip,
} from '@/components/marketing/Previews';

const CAPABILITIES = [
  'Point of sale',
  'Kitchen display',
  'Tables & reservations',
  'Inventory & recipes',
  'Suppliers & purchasing',
  'Reports & analytics',
  'Roles & audit trail',
];

const MODULES = [
  {
    icon: UtensilsCrossed,
    title: 'Point of sale',
    description:
      'Ring up orders, split bills, take card or cash payments and print receipts without leaving the counter.',
  },
  {
    icon: ChefHat,
    title: 'Kitchen display',
    description:
      'Tickets flow from the till straight to the kitchen screen, with live status updates for every station.',
  },
  {
    icon: LayoutGrid,
    title: 'Floor & tables',
    description:
      'Map your room, track occupancy and keep reservations and seating in sync with the order flow.',
  },
  {
    icon: Boxes,
    title: 'Inventory & recipes',
    description:
      'Recipes deduct ingredients automatically, so stock levels and theoretical usage always agree.',
  },
  {
    icon: CreditCard,
    title: 'Suppliers & purchasing',
    description:
      'Raise purchase orders, record deliveries and keep the cost of every ingredient under control.',
  },
  {
    icon: BarChart3,
    title: 'Reports & analytics',
    description:
      'Know which dishes sell, when you are busiest and what your margins really are - per venue.',
  },
];

const SHOWCASE = [
  {
    eyebrow: 'At the counter',
    title: 'Take the order once. It runs itself from there.',
    body: 'The POS screen is built for the rush: big touch targets, instant search across the menu, dine-in, takeaway and delivery on the same ticket, and payment in two taps. Every completed order is printed or fired to the kitchen automatically.',
    points: [
      'Split, merge and void with a full audit trail',
      'Card, cash and other payments recorded per order',
      'Receipts print for the guest and the kitchen',
    ],
    preview: <PosPreview variant="compact" />,
    tone: 'plain' as const,
  },
  {
    eyebrow: 'In the kitchen',
    title: 'Tickets land on the pass before the server turns around.',
    body: 'The kitchen display shows every open ticket with its elapsed time, so the expo knows what is cooking, what is ready and what is about to go late - without anyone shouting across the line.',
    points: [
      'Live ticket board grouped by status',
      'Elapsed timers flag slow tickets in amber',
      'Works on any screen already in the kitchen',
    ],
    preview: <KdsPreview />,
    tone: 'sage' as const,
  },
  {
    eyebrow: 'After service',
    title: 'Close the day knowing exactly what happened.',
    body: 'Sales by hour, payment mix, best sellers and table turn - computed for your venue only. Reports update as orders are taken, so the morning-after conversation starts from facts instead of guesses.',
    points: [
      'Net sales, covers and average ticket at a glance',
      'Best sellers and payment mix per venue',
      'Never mixed with another restaurant\u2019s numbers',
    ],
    preview: <ReportsPreview />,
    tone: 'plain' as const,
  },
];

const STEPS = [
  {
    number: '01',
    title: 'Create your workspace',
    body: 'Register your restaurant and get your owner account, settings and workspace in a single step.',
  },
  {
    number: '02',
    title: 'Load your menu',
    body: 'Add categories, dishes, prices and recipes once. Everything downstream - POS, kitchen, inventory - reads from the same menu.',
  },
  {
    number: '03',
    title: 'Open service',
    body: 'Take orders on the counter, fire them to the kitchen, and watch the day come together on the dashboard.',
  },
];

const TRUST_POINTS = [
  {
    icon: ShieldCheck,
    title: 'Permission-checked requests',
    body: 'Every request is checked against the permission the signed-in employee actually holds - not against a role name.',
  },
  {
    icon: LayoutGrid,
    title: 'Venue-scoped data',
    body: 'Data is scoped to the restaurant of the signed-in account. A query cannot reach another venue\u2019s rows.',
  },
  {
    icon: Users,
    title: 'Instant off-boarding',
    body: 'Deactivating an employee signs them out everywhere immediately, and every action lands in the audit log.',
  },
  {
    icon: MonitorPlay,
    title: 'Full audit trail',
    body: 'An audit log records every request that reached the API: who, what, when and how long it took.',
  },
];

export function HomePage() {
  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* Hero                                                                */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative overflow-hidden bg-paper">
        <div className="relative mx-auto max-w-7xl px-5 pb-0 pt-12 sm:px-6 lg:px-8 lg:pt-16">
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-6">
            <Reveal className="lg:col-span-6">
              <span className="inline-flex items-center gap-2 rounded-full bg-forest-200/80 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-forest-700">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-clay-500" />
                Multi-tenant by design
              </span>
              <h1 className="mt-6 font-display text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.035em] text-forest-700 sm:text-5xl lg:text-[3.65rem]">
                The restaurant platform that runs{' '}
                <span className="relative inline-block italic text-clay-500">
                  every venue
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 220 12"
                    preserveAspectRatio="none"
                    className="absolute -bottom-1.5 left-0 h-2.5 w-full text-clay-500"
                  >
                    <path
                      d="M2 7C60 4 160 4 218 6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>{' '}
                in one place.
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-forest-900/65 sm:text-lg">
                Point of sale, kitchen, inventory, purchasing and staff management - with strict
                separation between restaurants, so nobody ever sees another venue&apos;s numbers.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  to="/register"
                  className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-clay-500 px-6 py-3 text-base font-semibold text-white shadow-sm shadow-clay-600/20 transition hover:bg-clay-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-clay-500/40 focus-visible:ring-offset-2 sm:w-auto"
                >
                  Create your workspace
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  to="/features"
                  className="inline-flex w-full items-center justify-center rounded-full border border-forest-900/10 bg-white px-6 py-3 text-base font-semibold text-forest-700 shadow-sm transition hover:border-forest-200 hover:bg-forest-50 sm:w-auto"
                >
                  Explore the features
                </Link>
              </div>

              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-forest-900/60">
                {['No credit card', 'No setup fee', 'Ready in minutes'].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <Check className="h-4 w-4 text-clay-500" />
                    {item}
                  </li>
                ))}
              </ul>
            </Reveal>

            {/* Photo composition with floating product chips */}
            <Reveal delay={120} className="lg:col-span-6">
              <div className="relative mx-auto max-w-xl lg:max-w-none">
                <div
                  aria-hidden="true"
                  className="absolute -right-4 -top-8 h-[82%] w-[88%] rounded-full bg-forest-200 sm:-right-8 lg:-right-14 lg:-top-10 lg:h-[90%] lg:w-[92%]"
                />
                <div className="relative overflow-hidden rounded-2xl shadow-stage ring-1 ring-forest-900/10 lg:ml-2">
                  <img
                    src="/img/bistro-interior.webp"
                    alt="Warm bistro dining room ready for evening service"
                    width={1200}
                    height={900}
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-forest-950/80 via-forest-950/10 to-transparent"
                  />
                  <div className="absolute bottom-4 left-4 right-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-clay-300">
                      Tonight&rsquo;s service
                    </p>
                    <p className="mt-1 font-display text-lg font-semibold text-white">
                      86 covers seated &middot; 3 tickets on the pass
                    </p>
                  </div>
                </div>

                <StatChip
                  icon={<Timer className="h-4 w-4" />}
                  label="Avg ticket time"
                  value="6m 12s"
                  className="absolute -left-3 -top-5 hidden sm:flex lg:-left-8"
                />
                <CartChip className="absolute -bottom-10 left-4 hidden sm:flex lg:left-8" />
                <OrderToast className="absolute -bottom-10 -right-2 hidden sm:flex lg:-right-4" />
              </div>
            </Reveal>
          </div>

          {/* Product-first preview */}
          <Reveal delay={100} className="relative z-10 mt-14 lg:mt-16">
            <PosPreview className="mx-auto max-w-5xl" />
            <p className="mt-4 text-center text-xs text-forest-900/45">
              Illustrative preview of the counter screen - your venue, your menu, your prices.
            </p>
          </Reveal>
        </div>

        {/* Capability strip */}
        <div className="relative mt-16 border-y border-forest-900/[0.07] bg-[#f6f1e7]/70">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-7 gap-y-3 px-5 py-5 sm:px-6 lg:px-8">
            {CAPABILITIES.map((capability) => (
              <span
                key={capability}
                className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-900/50"
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-clay-500" />
                {capability}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Product showcase (alternating previews)                             */}
      {/* ------------------------------------------------------------------ */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionHeading
            eyebrow="One connected system"
            title="From the first order of the morning to the end-of-day report."
            lede="Every module reads the same menu, the same orders and the same permission model - so the story never changes between the counter, the kitchen and the office."
            align="center"
          />
        </Reveal>

        <div className="mt-16 space-y-20 lg:space-y-24">
          {SHOWCASE.map((block, index) => {
            const sage = block.tone === 'sage';
            const previewFirst = index % 2 === 1;

            const content = (
              <Reveal className="lg:col-span-1">
                <p
                  className={`inline-flex items-center rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] ${
                    sage ? 'bg-white/60 text-forest-700' : 'bg-forest-200/80 text-forest-700'
                  }`}
                >
                  {block.eyebrow}
                </p>
                <h3 className="mt-5 font-display text-3xl font-bold leading-[1.1] tracking-[-0.025em] text-forest-700 sm:text-4xl lg:text-[2.35rem]">
                  {block.title}
                </h3>
                <p className="mt-4 text-base leading-relaxed text-forest-900/65">{block.body}</p>
                <ul className="mt-6 space-y-3">
                  {block.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-3 text-sm text-forest-900/75"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-clay-600 ${
                          sage ? 'bg-white/60' : 'bg-forest-100'
                        }`}
                      >
                        <Check className="h-3 w-3" />
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  to="/features"
                  className={`group mt-7 inline-flex items-center gap-1.5 text-sm font-semibold ${
                    sage
                      ? 'text-clay-700 hover:text-clay-800'
                      : 'text-clay-600 hover:text-clay-700'
                  }`}
                >
                  See all features
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Reveal>
            );

            const preview = (
              <Reveal
                delay={120}
                className={`lg:col-span-1 ${previewFirst ? 'lg:order-1' : 'lg:order-2'}`}
              >
                {block.preview}
              </Reveal>
            );

            const grid = (
              <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-14">
                {previewFirst ? (
                  <>
                    {preview}
                    {content}
                  </>
                ) : (
                  <>
                    {content}
                    {preview}
                  </>
                )}
              </div>
            );

            if (sage) {
              return (
                <div
                  key={block.eyebrow}
                  className="rounded-[32px] bg-forest-200 px-5 py-10 sm:px-8 lg:px-14 lg:py-16"
                >
                  {grid}
                </div>
              );
            }

            return <div key={block.eyebrow}>{grid}</div>;
          })}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Imagery / atmosphere band                                           */}
      {/* ------------------------------------------------------------------ */}
      <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-6 lg:px-8 lg:pb-24">
        <div className="rounded-[32px] bg-[#f3eee2] px-5 py-12 sm:px-10 lg:px-14 lg:py-16">
          <Reveal>
            <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
              <div>
                <p className="eyebrow-plain">Built for service</p>
                <h2 className="mt-4 max-w-xl font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] text-forest-700 sm:text-4xl lg:text-[2.75rem]">
                  Software that keeps up with the rhythm of the room.
                </h2>
              </div>
              <p className="max-w-lg text-base leading-relaxed text-forest-900/65 lg:justify-self-end lg:pb-1">
                Lunch rush, Friday night, private dining, the morning stock take - the product is
                shaped around how restaurants actually work, not around how spreadsheets do.
              </p>
            </div>
          </Reveal>

          <div className="mt-10 grid gap-4 md:grid-cols-12">
            <Reveal className="md:col-span-7">
              <figure className="relative h-full min-h-[280px] overflow-hidden rounded-2xl">
                <img
                  src="/img/dining-room.webp"
                  alt="Busy restaurant dining room during service"
                  width={1400}
                  height={933}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest-950/85 via-forest-950/30 to-transparent p-6 pt-16">
                  <p className="font-display text-lg font-semibold text-white sm:text-xl">
                    The floor, the pass and the office - one source of truth.
                  </p>
                </figcaption>
              </figure>
            </Reveal>

            <div className="grid gap-4 md:col-span-5">
              <Reveal delay={80}>
                <figure className="relative overflow-hidden rounded-2xl">
                  <img
                    src="/img/kitchen-prep.webp"
                    alt="Cook chopping vegetables during kitchen prep"
                    width={900}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/9] w-full object-cover"
                  />
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest-950/85 via-forest-950/25 to-transparent p-4 pt-12">
                    <p className="text-sm font-medium text-white">
                      Recipes cost every plate before service starts.
                    </p>
                  </figcaption>
                </figure>
              </Reveal>
              <Reveal delay={160}>
                <figure className="relative overflow-hidden rounded-2xl">
                  <img
                    src="/img/payment-counter.webp"
                    alt="Guest paying at the restaurant counter"
                    width={900}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/9] w-full object-cover"
                  />
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest-950/85 via-forest-950/25 to-transparent p-4 pt-12">
                    <p className="text-sm font-medium text-white">
                      Card or cash, split or single - closed in two taps.
                    </p>
                  </figcaption>
                </figure>
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Modules grid                                                        */}
      {/* ------------------------------------------------------------------ */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionHeading
            eyebrow="Everything a service needs"
            title="Six modules. One workspace. No integration tax."
            lede="Buy the whole product, not a bundle of add-ons. Each module is included in every plan and shares the same data model."
          />
        </Reveal>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((module, index) => {
            const Icon = module.icon;
            return (
              <Reveal key={module.title} delay={index * 60} as="article">
                <div className="group h-full rounded-2xl border border-forest-900/[0.08] bg-white p-6 shadow-[0_1px_2px_rgba(22,43,36,0.03)] transition-all duration-300 hover:-translate-y-0.5 hover:border-forest-200 hover:shadow-lifted">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-forest-100 text-forest-600 transition-colors group-hover:bg-forest-200">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 text-[17px] font-bold tracking-tight text-forest-700">
                    {module.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-forest-900/60">
                    {module.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* How it works                                                        */}
      {/* ------------------------------------------------------------------ */}
      <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-6 lg:px-8 lg:pb-24">
        <div className="rounded-[32px] bg-forest-200 px-5 py-16 sm:px-10 lg:px-14 lg:py-20">
          <Reveal>
            <SectionHeading
              eyebrow="Get started"
              title="Open on the platform in an afternoon."
              lede="No implementation project, no data-entry marathon. Registering creates your restaurant, its settings and your owner account in one go."
              align="center"
            />
          </Reveal>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <Reveal key={step.number} delay={index * 90} as="article">
                <div className="h-full rounded-2xl bg-[#f7f3ea] p-7">
                  <span className="font-display text-4xl font-bold tracking-tight text-forest-300">
                    {step.number}
                  </span>
                  <h3 className="mt-5 text-lg font-bold tracking-tight text-forest-700">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-forest-900/60">{step.body}</p>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delay={150} className="mt-10 text-center">
            <Link
              to="/register"
              className="group inline-flex items-center justify-center gap-2 rounded-full bg-forest-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-forest-800"
            >
              Start with your venue
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Access control / trust band                                         */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative overflow-hidden bg-forest-800">
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 py-20 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <Reveal>
            <p className="eyebrow-dark">
              <ShieldCheck className="h-3.5 w-3.5" />
              Access control
            </p>
            <h2 className="mt-5 font-display text-3xl font-bold leading-[1.08] tracking-[-0.025em] text-white sm:text-4xl lg:text-[2.6rem]">
              Access control you can actually reason about.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-forest-100/70 sm:text-lg">
              Job roles give everybody the right default. Custom roles let you hand out exactly the
              capabilities a colleague needs - nothing more, nothing less.
            </p>
            <div className="mt-8">
              <Link
                to="/features"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-clay-300 hover:text-clay-200"
              >
                How permissions work
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <ul className="space-y-4">
              {TRUST_POINTS.map((item) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.title}
                    className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-5 transition hover:border-white/20 hover:bg-white/[0.08]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-clay-200/15 text-clay-200">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-white">{item.title}</p>
                      <p className="mt-1 text-sm leading-relaxed text-forest-100/60">{item.body}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Closing CTA                                                         */}
      {/* ------------------------------------------------------------------ */}
      <CtaBand
        title="Run your whole service on one platform."
        lede="Registering creates your restaurant, its settings and your owner account in a single step. No card, no sales call, no setup fee."
        secondaryLabel="Talk to us first"
        secondaryTo="/contact"
      />
    </>
  );
}
