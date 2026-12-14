// src/components/landing/Mockups.tsx
// Miniature, faithful slices of the real Antigravity screens, used on the
// landing page. They use the app's own state colours: grey calm, amber watch,
// red act. Figures come from the demo event and are labelled as such.
import React, { useState } from 'react';
import { CheckCircle, XCircle, Siren, WarningCircle, Minus, Plus, QrCode, DeviceMobile } from '@phosphor-icons/react';

const zoneColors = {
  calm: 'bg-[#1A1F27] text-[#C9CED6] border-[#262C35]',
  watch: 'bg-[#3A2C12] text-[#F5D9A3] border-[#8A6420]',
  act: 'bg-[#4A1C1C] text-[#FFD7D5] border-[#F0524F]',
};

export const WindowChrome: React.FC<{ title: string; children: React.ReactNode; className?: string }> = ({ title, children, className = '' }) => (
  <div className={`w-full min-w-0 rounded-2xl border border-white/10 bg-[#0B0D10] overflow-hidden ${className}`}>
    <div className="flex items-center gap-2 px-4 h-10 border-b border-white/10">
      <span className="w-2 h-2 rounded-full bg-[#313131]" />
      <span className="w-2 h-2 rounded-full bg-[#313131]" />
      <span className="w-2 h-2 rounded-full bg-[#313131]" />
      <span className="ml-2 caption-4 text-[#A3ACB7] truncate">{title}</span>
    </div>
    {children}
  </div>
);

/** The control room in miniature. With `interactive`, the main action works. */
export const ControlRoomMock: React.FC<{ interactive?: boolean }> = ({ interactive = false }) => {
  const [acted, setActed] = useState(false);
  const zones: { name: string; value: string; tone: keyof typeof zoneColors; cls: string }[] = [
    { name: 'Gate A', value: '46/min', tone: 'calm', cls: 'col-span-2' },
    { name: 'Stage pit', value: acted ? '4.6/m²' : '4.7/m²', tone: acted ? 'watch' : 'act', cls: 'col-span-2' },
    { name: 'Exits', value: 'Clear', tone: 'calm', cls: 'col-span-2' },
    { name: 'VIP west', value: '1.4/m²', tone: 'calm', cls: 'col-span-1 row-span-2' },
    { name: 'Floor north', value: '3.6/m²', tone: 'watch', cls: 'col-span-4' },
    { name: 'VIP east', value: '1.7/m²', tone: 'calm', cls: 'col-span-1 row-span-2' },
    { name: 'Floor south', value: '2.4/m²', tone: 'calm', cls: 'col-span-4' },
  ];
  return (
    <WindowChrome title="Antigravity · Nairobi Sounds Live · Nyayo Stadium">
      <div className="p-4 flex flex-col gap-3 text-[#E8EAED]">
        <div
          className={`rounded-xl border px-4 py-3 flex items-center gap-3 transition-colors duration-500 ease-out-soft ${
            acted ? 'bg-[#241C0E] border-[#5C4518]' : 'bg-[#2A1414] border-[#6B2A2A]'
          }`}
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${acted ? 'bg-[#F2A93B]' : 'bg-[#F0524F]'}`} />
          <span className="title-4 text-white">
            {acted ? 'Relief lane open at Stage pit. Watching it ease.' : 'Act now: Stage pit reaches critical in about 6 min.'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            ['Inside', '14,286'],
            ['Arriving', '147/min'],
            ['Incidents', acted ? '1' : '2'],
            ['Counted', '6/6'],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0 rounded-lg border border-white/10 bg-[#12151A] px-3 py-2">
              <div className="caption-5 text-[#A3ACB7]">{k}</div>
              <div className="title-3 tabular text-white">{v}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1.4fr_1fr] gap-3">
          <div className="grid grid-cols-6 auto-rows-[44px] gap-2 rounded-xl bg-[#0E1115] p-2">
            {zones.map((z) => (
              <div key={z.name} className={`rounded-lg border flex flex-col items-center justify-center text-center ${zoneColors[z.tone]} ${z.cls} transition-colors duration-500 ease-out-soft`}>
                <span className="caption-3 leading-tight">{z.name}</span>
                <span className="caption-5 tabular opacity-90">{z.value}</span>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-white/10 bg-[#12151A] p-3 flex flex-col gap-2">
            <div className={`caption-3 ${acted ? 'text-[#A3ACB7]' : 'text-[#F4B7B5]'}`}>{acted ? 'Done · 22:14 · Stage pit' : 'Act now · Stage pit'}</div>
            <div className="body-5 text-white">{acted ? 'Relief lane 2 opened. Stewards told.' : '4.7 people/m², rising 0.3 every 5 min.'}</div>
            <div className="flex items-end gap-1 h-8" aria-hidden="true">
              {[1.2, 1.6, 2.0, 2.4, 2.7, 3.0, 3.3, 3.6, 3.9, 4.1, 4.4, acted ? 4.6 : 4.7].map((v, i) => (
                <div key={i} className="flex-1 rounded-sm" style={{ height: `${(v / 5.5) * 32}px`, background: v >= 4.5 ? '#F0524F' : v >= 3 ? '#F2A93B' : '#2A3039' }} />
              ))}
            </div>
            {interactive ? (
              <button
                type="button"
                onClick={() => setActed((a) => !a)}
                className="h-10 rounded-lg bg-[#4C8DFF] text-white button-sm hover:bg-[#3D7CF0] active:scale-[0.98] transition duration-300 ease-out-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                {acted ? 'Undo' : 'Open relief lane'}
              </button>
            ) : (
              <div className="h-10 rounded-lg bg-[#4C8DFF] text-white button-sm flex items-center justify-center">Open relief lane</div>
            )}
          </div>
        </div>
      </div>
    </WindowChrome>
  );
};

export const PhoneFrame: React.FC<{ children: React.ReactNode; light?: boolean; className?: string }> = ({ children, light = true, className = '' }) => (
  <div className={`rounded-3xl border-4 border-[#272727] bg-[#272727] w-[230px] ${className}`}>
    <div className={`rounded-2xl overflow-hidden ${light ? 'bg-[#F6F7F9] text-[#111418]' : 'bg-[#0B0D10] text-[#E8EAED]'}`}>
      <div className={`flex justify-between px-4 pt-2 pb-1 caption-4 ${light ? 'text-[#5B6470]' : 'text-[#A3ACB7]'}`}>
        <span>22:14</span>
        <span>4G</span>
      </div>
      {children}
    </div>
  </div>
);

export const StewardPhoneMock: React.FC = () => (
  <PhoneFrame>
    <div className="px-3 pb-3 flex flex-col gap-2">
      <div>
        <div className="caption-5 text-[#5B6470]">Evans Mutua · Security</div>
        <div className="title-3 font-semibold">Stage pit</div>
      </div>
      <div className="rounded-xl border-2 border-[#D93B37] bg-white p-3 flex flex-col gap-2">
        <div className="caption-3 text-[#B42520]">Your task · from control</div>
        <div className="body-5 font-semibold leading-snug">Open relief lane 2. Move people left, away from the barrier.</div>
        <div className="h-9 rounded-lg bg-[#1F5FD6] text-white button-sm flex items-center justify-center">Done</div>
      </div>
      <div className="rounded-xl border border-[#DDE1E6] bg-white p-3 flex flex-col gap-2">
        <div className="caption-3">Count people here</div>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-lg border border-[#C9CFD6] flex items-center justify-center"><Minus size={14} /></div>
          <div className="flex-1 text-center title-2 font-semibold tabular">3,050</div>
          <div className="w-9 h-9 rounded-lg border border-[#C9CFD6] flex items-center justify-center"><Plus size={14} /></div>
        </div>
        <div className="caption-4 rounded-md bg-[#FDECEC] text-[#B42520] px-2 py-1">4.7 people/m² · Too full. Control alerted.</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="h-12 rounded-xl border border-[#C9CFD6] bg-white caption-3 flex items-center justify-center gap-1"><WarningCircle size={16} />Report</div>
        <div className="h-12 rounded-xl bg-[#D93B37] text-white caption-3 flex items-center justify-center gap-1"><Siren size={16} />SOS</div>
      </div>
    </div>
  </PhoneFrame>
);

export const ScannerMock: React.FC<{ ok?: boolean }> = ({ ok = true }) => (
  <PhoneFrame light={false}>
    <div className={`h-[300px] flex flex-col items-center justify-center gap-2 text-white text-center ${ok ? 'bg-[#1E8A57]' : 'bg-[#C3312E]'}`}>
      {ok ? <CheckCircle size={56} weight="bold" /> : <XCircle size={56} weight="bold" />}
      <div className="heading-5">{ok ? 'Go in' : 'Already used'}</div>
      <div className="body-6">{ok ? 'VIP' : 'Scanned at Gate B, 21:52'}</div>
    </div>
  </PhoneFrame>
);

export const GuestTicketMock: React.FC = () => (
  <PhoneFrame light={false}>
    <div className="px-3 pb-3 flex flex-col gap-2">
      <div className="caption-4 text-[#A3ACB7]">Signed pass · single entry</div>
      <div className="title-3 font-semibold text-white">Nairobi Sounds Live</div>
      <div className="caption-5 text-[#A3ACB7]">Nyayo National Stadium · VIP</div>
      <div className="mx-auto my-1 w-36 h-36 rounded-xl bg-white flex items-center justify-center text-[#0B0D10]">
        <QrCode size={110} weight="regular" />
      </div>
      <div className="rounded-lg border border-white/10 bg-[#12151A] p-2">
        <div className="caption-3 text-[#E9CE9A]">Calmest way out</div>
        <div className="caption-5 text-[#E8EAED]">Gate C, 2 min walk. Floor north is busy.</div>
      </div>
    </div>
  </PhoneFrame>
);

export const MpesaMock: React.FC = () => (
  <PhoneFrame>
    <div className="px-3 pb-3 flex flex-col gap-2">
      <div className="title-4 font-semibold">M-Pesa request</div>
      <div className="rounded-xl border border-[#DDE1E6] bg-white p-3">
        <div className="body-6">Pay <span className="font-semibold">KES 5,000</span> to Pulse Events Kenya</div>
        <div className="caption-5 text-[#5B6470] mt-1">Nairobi Sounds Live · VIP ticket</div>
        <div className="caption-5 text-[#5B6470] mt-2">Prompt sent to 0712 ••• 448. You enter your PIN on your own phone.</div>
      </div>
      <div className="rounded-xl bg-[#EAF6EF] border border-[#BFE3CD] p-3">
        <div className="caption-3 text-[#17703C]">Payment received</div>
        <div className="caption-5 text-[#17703C] tabular">SLK4H7Q2XP · 19:44</div>
      </div>
      <div className="rounded-xl border border-[#DDE1E6] bg-white p-3 flex items-center gap-2">
        <DeviceMobile size={18} />
        <div className="caption-4">Your ticket is on your phone. No app to download.</div>
      </div>
    </div>
  </PhoneFrame>
);

export const PlanMock: React.FC = () => (
  <WindowChrome title="Afro Fusion Festival 2027 · 24 days to go">
    <div className="p-4 flex flex-col gap-3 text-[#E8EAED]">
      <div className="title-3 text-white">3 things block a safe opening</div>
      {[
        ['Fireworks licence', 'Wanjiru Kamau', 'In progress', '#F2A93B'],
        ['Two ambulances, both days', 'Dr. Amina Abdi', 'In progress', '#F2A93B'],
        ['Zone areas measured for density limits', 'Evans Mutua', 'Not started', '#F0524F'],
        ['Stage barrier load test', 'Evans Mutua', 'Ready', '#3FB27F'],
      ].map(([t, o, s, c]) => (
        <div key={t} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#12151A] px-3 py-2">
          <div className="min-w-0">
            <div className="body-5 text-white truncate">{t}</div>
            <div className="caption-5 text-[#A3ACB7]">{o}</div>
          </div>
          <span className="caption-3 shrink-0" style={{ color: c }}>{s}</span>
        </div>
      ))}
    </div>
  </WindowChrome>
);

export const MedicMock: React.FC = () => (
  <PhoneFrame>
    <div className="px-3 pb-3 flex flex-col gap-2">
      <div className="caption-5 text-[#5B6470]">Dr. Amina Abdi · Medical</div>
      <div className="rounded-xl border-2 border-[#D93B37] bg-white p-3 flex flex-col gap-1">
        <div className="caption-3 text-[#B42520]">Your task · from control</div>
        <div className="body-5 font-semibold">Guest fainted near bar court. Conscious.</div>
        <div className="caption-5 text-[#5B6470]">Reported by Faith A. · 2 min ago</div>
        <div className="mt-1 h-9 rounded-lg bg-[#1F5FD6] text-white button-sm flex items-center justify-center">On my way</div>
      </div>
      <div className="rounded-xl border border-[#DDE1E6] bg-white p-3">
        <div className="caption-3">Medical post Alpha</div>
        <div className="caption-5 text-[#5B6470]">2 guests resting · 1 bed free</div>
      </div>
    </div>
  </PhoneFrame>
);
