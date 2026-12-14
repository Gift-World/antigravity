// src/routes/CleanLandingPage.tsx
// Antigravity landing page. One offer (a calmer, safer live event), one
// audience (Kenyan event organisers and venue teams), one action (book a
// walkthrough). Product screens are miniatures of the real app.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle,
  CaretDown,
  ShieldCheck,
  Lock,
  Eye,
  Translate,
  DeviceMobile,
  MapTrifold,
  Ticket,
  UsersThree,
  Broadcast,
} from '@phosphor-icons/react';
import { AntigravityLogo } from '@/components/ui/AntigravityLogo';
import { WaitlistModal } from '@/components/landing/WaitlistModal';
import {
  ControlRoomMock,
  StewardPhoneMock,
  ScannerMock,
  GuestTicketMock,
  MpesaMock,
  PlanMock,
  MedicMock,
} from '@/components/landing/Mockups';

const EASE = 'ease-out-soft';

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Rises 32px and fades in once, when it enters the viewport. */
const Reveal: React.FC<{ children: React.ReactNode; className?: string; delay?: number }> = ({ children, className = '', delay = 0 }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={`transition duration-700 ${EASE} ${className}`}
      style={{
        opacity: shown ? 1 : 0,
        transform: shown || reduced ? 'none' : 'translateY(32px)',
        transitionDelay: `${delay}ms`,
      }}
    >
      {children}
    </div>
  );
};

/** Above-the-fold entrance: plays once on load, never waits for scrolling. */
const Entrance: React.FC<{ children: React.ReactNode; delay?: number; className?: string }> = ({ children, delay = 0, className = '' }) => {
  const [shown, setShown] = useState(false);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      className={`transition duration-700 ${EASE} ${className}`}
      style={{ opacity: shown ? 1 : 0, transform: shown || reduced ? 'none' : 'translateY(32px)', transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
};

/** Big statement whose words light up one by one as it scrolls into view. */
const TaglineReveal: React.FC<{ lines: string[] }> = ({ lines }) => {
  const ref = useRef<HTMLHeadingElement>(null);
  const words = lines.join(' \n ').split(' ');
  const total = words.filter((w) => w !== '\n').length;
  const [active, setActive] = useState(0);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    if (reduced) {
      setActive(total);
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const trigger = window.innerHeight * 0.75;
      const progress = (trigger - rect.top) / (rect.height + window.innerHeight * 0.25);
      setActive((prev) => Math.max(prev, Math.min(total, Math.floor(progress * total))));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [reduced, total]);
  let i = 0;
  return (
    <h2 ref={ref} className="heading-2 max-w-[680px] text-[#0B0D10]">
      {words.map((w, idx) => {
        if (w === '\n') return <br key={idx} />;
        const on = i++ < active;
        return (
          <span key={idx} className={`transition-opacity duration-500 ${EASE}`} style={{ opacity: on ? 1 : 0.3 }}>
            {w}{' '}
          </span>
        );
      })}
    </h2>
  );
};

const NAV = [
  ['How it works', '#how'],
  ['Control room', '#control'],
  ['Your team', '#roles'],
  ['Tickets', '#tickets'],
  ['FAQ', '#faq'],
] as const;

const ROLES = [
  {
    id: 'organiser',
    label: 'Organiser',
    title: 'Plan the night you want, and see what blocks it.',
    body: 'Permits, ambulances, barrier tests and suppliers in one countdown, each with an owner. You open the gates when the blockers are cleared, not when the clock says so.',
    mock: <PlanMock />,
  },
  {
    id: 'control',
    label: 'Control room',
    title: 'One sentence says if anyone is at risk.',
    body: 'Zones stay grey while calm. Colour appears only when a zone needs you, with the minutes left and the fix, ranked by time to harm.',
    mock: <ControlRoomMock />,
  },
  {
    id: 'steward',
    label: 'Steward',
    title: 'A task, a count, and two big buttons.',
    body: 'Built for one hand in a loud crowd and bright sun. The task from control comes first. Counting is a tap. Report and SOS are always under the thumb. Kiswahili or English.',
    mock: <StewardPhoneMock />,
  },
  {
    id: 'gate',
    label: 'Gate scanner',
    title: 'Green means go in. Red says why.',
    body: 'The whole screen answers in one glance, with a buzz. A copied ticket, a used ticket or a full venue is refused at every gate at the same moment.',
    mock: <ScannerMock />,
  },
  {
    id: 'medic',
    label: 'Medic',
    title: 'The right medic hears first.',
    body: 'Medical reports go to the medical team with the zone and who reported it. Control sees who is responding without a single radio call.',
    mock: <MedicMock />,
  },
  {
    id: 'guest',
    label: 'Guest',
    title: 'A ticket that opens instantly, and the calm way out.',
    body: 'No app to download. The pass sits on the guest’s phone, and if it ever gets crowded, it points to the calmest exit.',
    mock: <GuestTicketMock />,
  },
];

const STEPS = [
  { icon: MapTrifold, title: 'Map your venue', body: 'Add gates, floors, VIP areas and exits with their real floor area. Antigravity turns headcounts into people per square metre.' },
  { icon: Ticket, title: 'Sell with M-Pesa', body: 'Guests pay from their own phone with STK push. Each ticket is signed by the server, so a screenshot cannot get two people in.' },
  { icon: UsersThree, title: 'Brief your team', body: 'Invite stewards, gate staff and medics by email. Each person sees only the screen their job needs.' },
  { icon: Broadcast, title: 'Run the night', body: 'Gates scan, stewards count, and the control room tells you what to do next and how long you have.' },
];

const FAQ = [
  ['How does Antigravity know how crowded a zone is?', 'Stewards send a headcount from their phone in two taps. Antigravity divides it by the zone’s real floor area to get people per square metre, and gate scans give arrivals and total attendance. Camera and sensor feeds can report into the same zones later.'],
  ['What does “critical in 6 minutes” actually mean?', 'Antigravity looks at how fast a zone’s density has been rising over the last counts and works out when it will cross the critical limit you set for the event. It is a trend, shown with the numbers behind it, so your team can check it.'],
  ['Do my staff need special devices?', 'No. The steward app, gate scanner and control room run in the browser on the phones and laptops your team already has.'],
  ['What happens if the network is weak?', 'The steward app shows clearly when a phone is offline. Ticket checks need a connection, because the server is what stops one ticket being used at two gates at once.'],
  ['How do guests buy and carry tickets?', 'They pay with M-Pesa STK push and enter their PIN on their own phone. The ticket appears in the browser straight away. There is nothing to download.'],
  ['Can someone copy a ticket?', 'Every ticket carries a signature only the server can make, and each ticket can enter once. A screenshot shared with a friend is refused at the gate as already used.'],
  ['Who can see our event data?', 'Your organisation’s records are isolated in the database. Staff see only what their role allows, and another organisation can never read your events, tickets or incidents.'],
  ['Is it available in Kiswahili?', 'The steward app works in Kiswahili and English, switchable with one tap.'],
] as const;

const TRUST = [
  { icon: Lock, title: 'Your data stays yours', body: 'Each organisation is isolated in the database. Another organisation can never read your events, tickets or incidents.' },
  { icon: Eye, title: 'Only what the job needs', body: 'A gate scanner cannot open the budget. A steward cannot see wallets. Roles decide what each person sees.' },
  { icon: ShieldCheck, title: 'No invented numbers', body: 'Crowd readings come only from scans, stewards and sensors. If a zone has not been counted, Antigravity says so.' },
  { icon: Translate, title: 'Made for Kenyan teams', body: 'M-Pesa built in, Kiswahili in the steward app, and designed with the Data Protection Act in mind.' },
];

const Bullets: React.FC<{ items: [string, string][] }> = ({ items }) => (
  <ul className="flex flex-col gap-3 mt-2">
    {items.map(([b, d]) => (
      <li key={b} className="flex gap-3">
        <CheckCircle size={20} weight="fill" className="text-[#1F5FD6] shrink-0 mt-0.5" />
        <span className="body-3 text-[#4A5260]">
          <span className="font-semibold text-[#0B0D10]">{b}</span> {d}
        </span>
      </li>
    ))}
  </ul>
);

export const CleanLandingPage: React.FC = () => {
  const [isWaitlistOpen, setIsWaitlistOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [role, setRole] = useState(ROLES[1].id);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeSection, setActiveSection] = useState<string>('');
  const reduced = usePrefersReducedMotion();
  const currentRole = ROLES.find((r) => r.id === role) || ROLES[0];

  useEffect(() => {
    const ids = NAV.map(([, href]) => href.slice(1));
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActiveSection(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const cta = (
    <button
      type="button"
      onClick={() => setIsWaitlistOpen(true)}
      className={`inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#4C8DFF] text-white button-md hover:bg-[#3D7CF0] active:scale-[0.98] transition duration-300 ${EASE} focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:ring-white`}
    >
      Book a walkthrough <ArrowRight size={18} weight="bold" />
    </button>
  );

  return (
    <div className="min-h-screen bg-black text-white font-sans">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-black">
        Skip to content
      </a>

      {/* Floating navigation */}
      <header className="fixed top-4 inset-x-0 z-50 px-4">
        <nav aria-label="Primary" className="mx-auto max-w-5xl flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#181818]/75 backdrop-blur-xl px-4 h-16">
          <Link to="/" aria-label="Antigravity home">
            <AntigravityLogo size="sm" />
          </Link>
          <div className="hidden lg:flex items-center gap-1">
            {NAV.map(([label, href]) => (
              <a
                key={href}
                href={href}
                aria-current={activeSection === href.slice(1) ? 'true' : undefined}
                className={`px-3 h-9 inline-flex items-center rounded-lg title-4 transition-colors duration-300 ${EASE} ${
                  activeSection === href.slice(1) ? 'text-white bg-white/10' : 'text-[#A3ACB7] hover:text-white'
                }`}
              >
                {label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Link to="/login" className="hidden sm:inline-flex px-3 h-9 items-center rounded-lg title-4 text-[#A3ACB7] hover:text-white transition-colors duration-300">
              Sign in
            </Link>
            <button
              type="button"
              onClick={() => setIsWaitlistOpen(true)}
              className={`hidden sm:inline-flex h-10 px-3 items-center rounded-xl bg-[#4C8DFF] text-white button-sm hover:bg-[#3D7CF0] active:scale-[0.98] transition duration-300 ${EASE}`}
            >
              Book a walkthrough
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              className="lg:hidden relative w-10 h-10 rounded-lg border border-white/10 flex items-center justify-center"
            >
              <span className={`absolute h-0.5 w-4 bg-white rounded-full transition-transform duration-500 ${EASE} ${menuOpen ? 'rotate-45' : '-translate-y-1'}`} />
              <span className={`absolute h-0.5 w-4 bg-white rounded-full transition-transform duration-500 ${EASE} ${menuOpen ? '-rotate-45' : 'translate-y-1'}`} />
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile menu */}
      <div
        className={`fixed inset-0 z-40 bg-black/95 backdrop-blur-2xl lg:hidden transition-opacity duration-500 ${EASE} ${menuOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        aria-hidden={!menuOpen}
      >
        <div className="pt-24 px-6 flex flex-col gap-2">
          {[...NAV, ['Sign in', '/login'] as const].map(([label, href], idx) => (
            <a
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              tabIndex={menuOpen ? 0 : -1}
              className={`heading-5 py-3 border-b border-white/10 transition duration-500 ${EASE}`}
              style={{
                opacity: menuOpen ? 1 : 0,
                transform: menuOpen || reduced ? 'none' : 'translateY(24px)',
                transitionDelay: menuOpen ? `${Math.min(idx * 60, 400)}ms` : '0ms',
              }}
            >
              {label}
            </a>
          ))}
          <button
            type="button"
            tabIndex={menuOpen ? 0 : -1}
            onClick={() => {
              setMenuOpen(false);
              setIsWaitlistOpen(true);
            }}
            className="mt-6 h-12 rounded-xl bg-[#4C8DFF] text-white button-md"
          >
            Book a walkthrough
          </button>
        </div>
      </div>

      <main id="main">
        {/* Hero */}
        <section className="relative pt-32 pb-24 px-4 sm:px-6 overflow-hidden">
          <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-16 items-center">
            <div className="flex flex-col gap-6">
              <span className="self-start inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#181818] px-3 py-1 caption-4 text-[#C9CED6]">
                <span className="w-2 h-2 rounded-full bg-[#3FB27F]" aria-hidden="true" />
                Built in Nairobi for live events
              </span>
              <h1 className="heading-1 max-w-[680px] hero-gradient-dark pb-1">
                See crowd pressure <br className="hidden sm:block" />
                building, and act <br className="hidden sm:block" />
                minutes earlier.
              </h1>
              <p className="body-3 max-w-[680px] text-[#A3ACB7]">
                Tickets, gates, stewards and the control room in one calm system. Antigravity reads every scan and headcount as it happens, and tells your team what to do next and how long they have.
              </p>
              <div className="flex flex-col gap-4">
                <div>{cta}</div>
                <ul className="flex flex-wrap gap-x-6 gap-y-2 body-6 text-[#A3ACB7]">
                  {['Runs on the phones your team already has', 'M-Pesa tickets that cannot be copied', 'Kiswahili and English'].map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <CheckCircle size={16} weight="fill" className="text-[#3FB27F]" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Product collage with depth */}
            <div className="relative min-w-0" style={{ perspective: '1600px' }}>
              <Entrance delay={100}>
                <div
                  className={`transition-transform duration-700 ${EASE}`}
                  style={{ transform: reduced ? 'none' : 'rotateY(-10deg) rotateX(6deg)', transformStyle: 'preserve-3d' }}
                >
                  <ControlRoomMock />
                </div>
              </Entrance>
              <div className="hidden sm:block absolute -bottom-16 right-0 xl:-right-8">
                <Entrance delay={300}>
                  <StewardPhoneMock />
                </Entrance>
              </div>
              <div className="hidden md:flex absolute -top-8 left-4 items-center gap-3 rounded-2xl bg-white text-[#0B0D10] px-4 py-3 border border-black/5">
                <span className="w-8 h-8 rounded-lg bg-[#FDECEC] text-[#B42520] flex items-center justify-center" aria-hidden="true">
                  <Broadcast size={18} weight="bold" />
                </span>
                <div>
                  <div className="title-4">Stage pit · critical in ~6 min</div>
                  <div className="caption-5 text-[#5B6470]">4.7 people/m², rising</div>
                </div>
              </div>
              <div className="hidden md:flex absolute -bottom-10 left-0 items-center gap-3 rounded-2xl bg-white text-[#0B0D10] px-4 py-3 border border-black/5">
                <span className="w-8 h-8 rounded-lg bg-[#EAF6EF] text-[#17703C] flex items-center justify-center" aria-hidden="true">
                  <CheckCircle size={18} weight="bold" />
                </span>
                <div>
                  <div className="title-4">KES 1,500 received</div>
                  <div className="caption-5 text-[#5B6470]">M-Pesa · ticket sent to guest</div>
                </div>
              </div>
            </div>
          </div>
          <p className="mx-auto max-w-6xl mt-24 caption-5 text-[#7E8794]">Product screens illustrated with a demo event.</p>
        </section>

        {/* Event types */}
        <section aria-label="Made for" className="border-y border-white/10 bg-[#181818] px-4 sm:px-6 py-8">
          <div className="mx-auto max-w-6xl flex flex-wrap items-center gap-x-8 gap-y-3">
            <span className="caption-3 text-[#7E8794]">Made for</span>
            {['Stadium concerts', 'Festivals', 'Football matches', 'Church crusades', 'Conferences', 'Campus events'].map((t) => (
              <span key={t} className="title-3 text-[#C9CED6]">{t}</span>
            ))}
          </div>
        </section>

        {/* Light sections */}
        <div className="bg-[#F7F7F5] text-[#0B0D10]">
          {/* 01 Control room */}
          <section id="control" className="px-4 sm:px-6 py-24 scroll-mt-24">
            <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <Reveal className="flex flex-col gap-4">
                <span className="caption-3 text-[#5B6470]">01 · The control room</span>
                <h2 className="heading-2 max-w-[680px]">An answer, not a dashboard.</h2>
                <p className="body-3 text-[#4A5260] max-w-xl">
                  At 11pm nobody has time to read charts. The control room says in one sentence whether anyone is at risk, then lists what to do next, ranked by how soon someone could get hurt. Try it: open the relief lane.
                </p>
                <Bullets
                  items={[
                    ['Minutes, not percentages.', 'It works out when a zone will cross its critical limit from the way it has been filling.'],
                    ['A fix with every alert.', 'Each card carries the action and sends it to the stewards in that zone.'],
                    ['Blind spots count as risk.', 'A zone nobody has counted for 15 minutes becomes a task.'],
                  ]}
                />
              </Reveal>
              <Reveal delay={150}>
                <ControlRoomMock interactive />
              </Reveal>
            </div>
          </section>

          {/* Tagline reveal */}
          <section aria-label="Why it matters" className="px-4 sm:px-6 py-24 bg-white border-y border-black/5">
            <div className="mx-auto max-w-6xl">
              <TaglineReveal lines={['A crush builds for minutes', 'before it happens.', 'We give you those', 'minutes back.']} />
            </div>
          </section>

          {/* 02 Roles */}
          <section id="roles" className="px-4 sm:px-6 py-24 scroll-mt-24">
            <div className="mx-auto max-w-6xl flex flex-col gap-12">
              <Reveal className="flex flex-col gap-4 max-w-2xl">
                <span className="caption-3 text-[#5B6470]">02 · Your whole team</span>
                <h2 className="heading-2">One event, six very different nights.</h2>
                <p className="body-3 text-[#4A5260]">Each person gets a screen built for their job and sees only what their role allows.</p>
              </Reveal>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
                <div className="flex flex-col gap-6 min-w-0">
                  <div role="tablist" aria-label="Roles" className="flex flex-wrap gap-2">
                    {ROLES.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        role="tab"
                        id={`tab-${r.id}`}
                        aria-selected={role === r.id}
                        aria-controls="role-panel"
                        onClick={() => setRole(r.id)}
                        className={`h-10 px-4 rounded-xl button-sm transition-colors duration-300 ${EASE} focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5FD6] ${
                          role === r.id ? 'bg-[#0B0D10] text-white' : 'bg-white text-[#4A5260] border border-black/10 hover:border-black/30'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <div key={currentRole.id} className="flex flex-col gap-3">
                    <h3 className="heading-5">{currentRole.title}</h3>
                    <p className="body-3 text-[#4A5260]">{currentRole.body}</p>
                  </div>
                </div>
                <div id="role-panel" role="tabpanel" aria-labelledby={`tab-${currentRole.id}`} className="min-w-0 rounded-3xl bg-[#0B0D10] p-4 sm:p-8 min-h-[420px] flex items-center justify-center overflow-hidden">
                  <div key={currentRole.id} className="w-full flex justify-center">{currentRole.mock}</div>
                </div>
              </div>
            </div>
          </section>

          {/* 03 How it works */}
          <section id="how" className="px-4 sm:px-6 py-24 bg-white border-y border-black/5 scroll-mt-24">
            <div className="mx-auto max-w-6xl flex flex-col gap-12">
              <Reveal className="flex flex-col gap-4 max-w-2xl">
                <span className="caption-3 text-[#5B6470]">03 · How it works</span>
                <h2 className="heading-2">From venue map to doors open.</h2>
              </Reveal>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {STEPS.map((s, idx) => (
                  <Reveal key={s.title} delay={idx * 80}>
                    <article className="h-full rounded-2xl border border-black/10 bg-[#F7F7F5] p-6 flex flex-col gap-4">
                      <div className="flex items-center justify-between">
                        <span className="w-10 h-10 rounded-xl bg-white border border-black/10 flex items-center justify-center text-[#0B0D10]">
                          <s.icon size={20} />
                        </span>
                        <span className="caption-3 text-[#7E8794] tabular">0{idx + 1}</span>
                      </div>
                      <h3 className="heading-6">{s.title}</h3>
                      <p className="body-6 text-[#4A5260]">{s.body}</p>
                    </article>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* 04 Tickets */}
          <section id="tickets" className="px-4 sm:px-6 py-24 scroll-mt-24">
            <div className="mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <Reveal className="order-2 lg:order-1">
                <div className="flex flex-wrap justify-center gap-6 rounded-3xl bg-[#0B0D10] p-8">
                  <MpesaMock />
                  <div className="hidden sm:block">
                    <ScannerMock ok={false} />
                  </div>
                </div>
              </Reveal>
              <Reveal className="order-1 lg:order-2 flex flex-col gap-4" delay={120}>
                <span className="caption-3 text-[#5B6470]">04 · Tickets and M-Pesa</span>
                <h2 className="heading-2">Tickets that cannot get two people in.</h2>
                <p className="body-3 text-[#4A5260]">
                  Guests pay from the phone in their hand. The price comes from your event, not the browser. The ticket lands on the guest’s phone, and every gate refuses it the second time.
                </p>
                <Bullets
                  items={[
                    ['M-Pesa STK push.', 'The guest enters their own PIN. Antigravity never sees it.'],
                    ['Signed by the server.', 'A screenshot shared on WhatsApp is refused as already used.'],
                    ['Capacity enforced at the gate.', 'When the venue reaches its safe limit, every scanner holds entry.'],
                  ]}
                />
              </Reveal>
            </div>
          </section>

          {/* 05 Trust */}
          <section aria-labelledby="trust-title" className="px-4 sm:px-6 py-24 bg-white border-y border-black/5">
            <div className="mx-auto max-w-6xl flex flex-col gap-12">
              <Reveal className="flex flex-col gap-4 max-w-2xl">
                <span className="caption-3 text-[#5B6470]">05 · Trust</span>
                <h2 id="trust-title" className="heading-2">Built to be relied on when it matters.</h2>
              </Reveal>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {TRUST.map((t, idx) => (
                  <Reveal key={t.title} delay={idx * 80}>
                    <article className="h-full rounded-2xl border border-black/10 bg-[#F7F7F5] p-6 flex flex-col gap-3">
                      <t.icon size={22} className="text-[#0B0D10]" />
                      <h3 className="heading-6">{t.title}</h3>
                      <p className="body-6 text-[#4A5260]">{t.body}</p>
                    </article>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* FAQ */}
          <section id="faq" className="px-4 sm:px-6 py-24 scroll-mt-24">
            <div className="mx-auto max-w-3xl flex flex-col gap-8">
              <Reveal className="flex flex-col gap-4">
                <span className="caption-3 text-[#5B6470]">Questions</span>
                <h2 className="heading-2">What organisers ask us.</h2>
              </Reveal>
              <div className="flex flex-col gap-2">
                {FAQ.map(([q, a], idx) => {
                  const open = openFaq === idx;
                  return (
                    <div key={q} className="rounded-2xl border border-black/10 bg-white">
                      <h3>
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-controls={`faq-${idx}`}
                          onClick={() => setOpenFaq(open ? null : idx)}
                          className="w-full flex items-center justify-between gap-4 text-left px-6 py-4 title-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5FD6] rounded-2xl"
                        >
                          {q}
                          <CaretDown size={18} className={`shrink-0 transition-transform duration-500 ${EASE} ${open ? 'rotate-180' : ''}`} />
                        </button>
                      </h3>
                      <div id={`faq-${idx}`} hidden={!open} className="px-6 pb-6 body-3 text-[#4A5260]">
                        {a}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Final call to action */}
        <section className="px-4 sm:px-6 py-24 bg-black">
          <div className="mx-auto max-w-6xl rounded-3xl border border-white/10 bg-[#181818] px-6 sm:px-12 py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="flex flex-col gap-4 max-w-[680px]">
              <h2 className="heading-2 hero-gradient-dark pb-1">Run your next event with minutes to spare.</h2>
              <p className="body-3 text-[#A3ACB7]">
                We walk you through it on your own venue, then you try every screen in demo mode before a single guest arrives.
              </p>
            </div>
            <div className="flex flex-col gap-3 shrink-0">
              {cta}
              <span className="caption-5 text-[#7E8794] flex items-center gap-2">
                <DeviceMobile size={14} />
                No hardware to buy
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-black px-4 sm:px-6 py-12">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <AntigravityLogo size="sm" />
          <nav aria-label="Footer" className="flex flex-wrap gap-6 body-6 text-[#A3ACB7]">
            <Link to="/privacy" className="hover:text-white transition-colors duration-300">Privacy</Link>
            <Link to="/terms" className="hover:text-white transition-colors duration-300">Terms</Link>
            <Link to="/login" className="hover:text-white transition-colors duration-300">Sign in</Link>
            <button type="button" onClick={() => setIsWaitlistOpen(true)} className="hover:text-white transition-colors duration-300">
              Contact
            </button>
          </nav>
          <p className="caption-5 text-[#7E8794]">© 2026 Antigravity · Nairobi</p>
        </div>
      </footer>

      <WaitlistModal isOpen={isWaitlistOpen} onClose={() => setIsWaitlistOpen(false)} />
    </div>
  );
};
