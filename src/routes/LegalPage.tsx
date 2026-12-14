// src/routes/LegalPage.tsx
// Plain-language privacy and terms pages, plus the branded 404.
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from '@phosphor-icons/react';
import { AntigravityLogo } from '@/components/ui/AntigravityLogo';

const Shell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="min-h-screen bg-[#F7F7F5] text-[#0B0D10] font-sans">
    <header className="px-4 sm:px-6 py-6 border-b border-black/5 bg-white">
      <div className="mx-auto max-w-3xl flex items-center justify-between">
        <Link to="/" aria-label="Antigravity home" className="[&_*]:!text-[#0B0D10]">
          <AntigravityLogo size="sm" />
        </Link>
        <Link to="/" className="inline-flex items-center gap-2 body-5 text-[#4A5260] hover:text-[#0B0D10]">
          <ArrowLeft size={16} /> Back to home
        </Link>
      </div>
    </header>
    <main id="main" className="px-4 sm:px-6 py-16">
      <article className="mx-auto max-w-3xl flex flex-col gap-6">
        <h1 className="heading-2 hero-gradient-light pb-1">{title}</h1>
        {children}
      </article>
    </main>
  </div>
);

const Block: React.FC<{ heading: string; children: React.ReactNode }> = ({ heading, children }) => (
  <section className="flex flex-col gap-2">
    <h2 className="heading-6">{heading}</h2>
    <div className="body-3 text-[#4A5260] flex flex-col gap-2">{children}</div>
  </section>
);

export const PrivacyPage: React.FC = () => (
  <Shell title="Privacy">
    <p className="body-3 text-[#4A5260]">How Antigravity handles information, in plain words. Contact us for the full data processing terms for your organisation.</p>
    <Block heading="Who controls the data">
      <p>The organisation running an event controls its event data. Antigravity processes it on that organisation’s instructions, in line with the Kenya Data Protection Act, 2019.</p>
    </Block>
    <Block heading="What we keep">
      <p>Organiser and staff accounts, events and venues, tickets and M-Pesa receipts, gate scans, headcounts, incidents and messages sent during an event.</p>
      <p>We never see M-Pesa PINs. Guests enter them on their own phones.</p>
    </Block>
    <Block heading="Who can see it">
      <p>Each organisation is isolated in the database. Inside an organisation, people see only what their role allows. Guests see their own tickets and wallet.</p>
    </Block>
    <Block heading="Selling data">
      <p>We do not sell personal data.</p>
    </Block>
  </Shell>
);

export const TermsPage: React.FC = () => (
  <Shell title="Terms">
    <p className="body-3 text-[#4A5260]">A short summary. The agreement signed with each organisation is the one that applies.</p>
    <Block heading="What Antigravity does">
      <p>Antigravity helps event teams sell tickets, check them at the gate, count crowds and coordinate staff. It supports the people responsible for safety. It does not replace them, their judgement or the law.</p>
    </Block>
    <Block heading="Predictions">
      <p>Time to critical figures are trends calculated from the counts your team sends. They are only as good as those counts, and are shown with the numbers behind them so your team can check.</p>
    </Block>
    <Block heading="Payments">
      <p>Ticket payments run through Safaricom M-Pesa using the organiser’s own Daraja account.</p>
    </Block>
  </Shell>
);

export const NotFoundPage: React.FC = () => (
  <div className="min-h-screen bg-black text-white font-sans flex items-center justify-center px-4">
    <main id="main" className="max-w-[680px] flex flex-col items-start gap-6">
      <AntigravityLogo size="sm" />
      <h1 className="heading-2 hero-gradient-dark pb-1">This page is not here.</h1>
      <p className="body-3 text-[#A3ACB7]">The link may be old, or the address may have a typo.</p>
      <div className="flex flex-wrap gap-3">
        <Link to="/" className="inline-flex items-center h-12 px-6 rounded-xl bg-[#4C8DFF] text-white button-md hover:bg-[#3D7CF0]">
          Go to the home page
        </Link>
        <Link to="/login" className="inline-flex items-center h-12 px-6 rounded-xl border border-white/10 text-white button-md hover:border-white/30">
          Sign in
        </Link>
      </div>
    </main>
  </div>
);
