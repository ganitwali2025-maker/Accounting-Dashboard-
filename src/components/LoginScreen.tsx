import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightCircle,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  Headphones,
  Home,
  LayoutGrid,
  Lock,
  Menu,
  Rocket,
  Settings,
  ShieldCheck,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USER_ID,
} from '../utils/userAccess.ts';

const REMEMBER_USER_ID_KEY = 'rashmiRememberedUserIdV1';

type NavPanelKey = 'about' | 'sheets' | 'contact';

const NAV_DROPDOWNS: Record<
  'modules' | 'features' | 'access',
  Array<{ title: string; detail: string }>
> = {
  modules: [
    {
      title: 'Dashboard Overview',
      detail: 'Stock-style revenue analytics, ICICI collection card, calendar & To-Do list',
    },
    {
      title: 'Vendor & Customer, PO & BG',
      detail: 'Create parties, Purchase Orders (PO), Bank Guarantees (BG) & copies',
    },
    {
      title: 'Sales Account (17-Col Ledger)',
      detail: 'Full invoice register with PO Date, CGST/SGST/IGST & TDS @ 0.10%',
    },
    {
      title: 'Payment Receivable & Received',
      detail: 'PO-wise dues, 30+ overdue tracker & + Add Payment settlement',
    },
  ],
  features: [
    {
      title: 'Automated GST & TDS Compliance',
      detail: 'Accurate CGST, SGST, IGST & 0.10% TDS computation across all bills',
    },
    {
      title: 'FY & Multi-Currency Tools',
      detail: 'Financial Year filter and indicative FX rates (USD, GBP, EUR, AED)',
    },
    {
      title: 'CSV & JSON Backups',
      detail: 'Instant ledger export and complete workspace backup recovery',
    },
  ],
  access: [
    {
      title: 'Custom User ID Creation',
      detail: 'Admins create separate login IDs with hashed passwords & designations',
    },
    {
      title: 'Page-Level Access Control',
      detail: 'Assign exact pages per User ID — sidebar & routes enforce permissions',
    },
    {
      title: 'Active / Disabled Locking',
      detail: 'Enable or disable any staff User ID anytime inside Settings',
    },
  ],
};

const INFO_PANELS: Record<
  NavPanelKey,
  {
    eyebrow: string;
    title: string;
    summary: string;
    points: string[];
  }
> = {
  about: {
    eyebrow: 'Workspace Overview',
    title: 'Precision Billing & Payment Control Suite',
    summary:
      'Built to streamline daily invoicing, GST/TDS accuracy, PO-wise follow-ups, and accountable multi-user access from one place.',
    points: [
      'Unifies Dashboard, Client, Sale A/C, Company Group, Pending Payment, and Payment Received.',
      'Reconciles PO references, GST splits (CGST/SGST/IGST), and TDS @ 0.10% against bank receipts.',
      'Restricts every User ID strictly to the pages permitted by Admin.',
    ],
  },
  sheets: {
    eyebrow: 'Live Integration',
    title: 'Backend-Secured Google Sheets Sync',
    summary:
      'Two-way Google Apps Script integration syncs all 17 Sale A/C columns securely through server-side environment settings.',
    points: [
      'Deployment Web App URL stays protected in backend .env (never exposed to browser).',
      'Synchronizes all 17 Sale A/C columns including PO Date and IGST.',
      'Supports instant pull refresh from Sale A/C and silent auto-sync on invoice/payment updates.',
    ],
  },
  contact: {
    eyebrow: 'Admin & 24/7 Support',
    title: 'Need a User ID or Password Reset?',
    summary:
      'User IDs, login passwords, and page-level permissions are managed centrally by the Workspace Administrator.',
    points: [
      'Ask your Admin to open Settings → ID Management → Create User ID.',
      'Admin can pick exact pages (Dashboard, Client, Sale A/C, Pending Payment, Payment Received, Settings).',
      'If your ID is disabled or password needs updating, Admin can reset it immediately.',
    ],
  },
};

const LEFT_HIGHLIGHTS = [
  'Stay Ahead on GST, TDS & Compliance',
  'Manage Smartly with Advanced Tools',
  'Follow-up and Track Payments Easily',
] as const;

function AccountingDeskIllustration() {
  return (
    <svg
      viewBox="0 0 270 155"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="w-[225px] sm:w-[250px] h-auto select-none pointer-events-none"
    >
      <defs>
        <linearGradient id="potGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#cfc7f7" />
        </linearGradient>
        <linearGradient id="calcBody" x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#353f64" />
          <stop offset="100%" stopColor="#1b213a" />
        </linearGradient>
        <linearGradient id="calcScreen" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8ba4d6" />
          <stop offset="100%" stopColor="#b7ccf2" />
        </linearGradient>
        <linearGradient id="coinGold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f8cf54" />
          <stop offset="50%" stopColor="#ffea8a" />
          <stop offset="100%" stopColor="#d99a1e" />
        </linearGradient>
        <linearGradient id="leafGreen" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#4ade80" />
          <stop offset="100%" stopColor="#15803d" />
        </linearGradient>
      </defs>

      {/* Soft floor shadow */}
      <ellipse cx="132" cy="144" rx="112" ry="9" fill="#1b114d" fillOpacity="0.45" />

      {/* Plant Leaves */}
      <path d="M56 102 C54 74 36 52 22 44 C37 42 56 54 60 88 Z" fill="url(#leafGreen)" />
      <path d="M62 100 C62 62 64 34 62 18 C74 36 74 66 66 100 Z" fill="#22c55e" />
      <path d="M64 98 C72 68 88 52 104 48 C96 64 80 78 68 100 Z" fill="url(#leafGreen)" />
      <path d="M58 102 C48 84 32 76 18 76 C28 88 44 96 56 104 Z" fill="#16a34a" />
      <path d="M67 101 C78 85 95 79 107 82 C95 92 80 98 67 103 Z" fill="#16a34a" />

      {/* White Ceramic Pot */}
      <path d="M36 96 H88 L81 138 C80.4 141.5 77.2 144 73.5 144 H50.5 C46.8 144 43.6 141.5 43 138 L36 96 Z" fill="url(#potGrad)" />
      <ellipse cx="62" cy="96" rx="26" ry="5" fill="#463390" />

      {/* White GST Sheet / Invoice Behind Coins */}
      <g transform="translate(154 62) rotate(5)">
        <rect x="0" y="0" width="76" height="78" rx="6" fill="#ffffff" stroke="#d8d2f5" strokeWidth="1.5" />
        <rect x="1" y="1" width="74" height="22" rx="5" fill="#ede9fe" />
        <text x="38" y="16" textAnchor="middle" fill="#292056" fontSize="11.5" fontWeight="800" fontFamily="Inter, sans-serif">
          GST
        </text>
        <rect x="11" y="31" width="54" height="4.5" rx="2.2" fill="#8b96ba" />
        <rect x="11" y="42" width="44" height="4.5" rx="2.2" fill="#b9c2dc" />
        <rect x="11" y="53" width="50" height="4.5" rx="2.2" fill="#b9c2dc" />
        <rect x="11" y="64" width="32" height="4.5" rx="2.2" fill="#6b52db" fillOpacity="0.6" />
      </g>

      {/* Dark 3D Calculator */}
      <g transform="translate(88 54) rotate(-6)">
        {/* 3D Side depth */}
        <rect x="3" y="4" width="66" height="86" rx="9" fill="#11162b" />
        {/* Calculator body */}
        <rect x="0" y="0" width="66" height="86" rx="9" fill="url(#calcBody)" stroke="#586494" strokeWidth="1" />
        {/* Solar/LCD screen */}
        <rect x="8" y="8" width="50" height="17" rx="3.5" fill="url(#calcScreen)" />
        <rect x="29" y="12" width="24" height="3.5" rx="1.5" fill="#202a49" fillOpacity="0.55" />
        <rect x="38" y="18" width="15" height="3.5" rx="1.5" fill="#202a49" fillOpacity="0.7" />
        {/* Calculator Keypad */}
        {[0, 1, 2, 3].map((row) =>
          [0, 1, 2, 3].map((col) => {
            const isAccent = col === 3 && row >= 2;
            return (
              <rect
                key={`${row}-${col}`}
                x={8 + col * 13}
                y={31 + row * 12}
                width="10"
                height="9"
                rx="2"
                fill={isAccent ? '#f97316' : col === 3 || row === 0 ? '#5b6796' : '#8592bd'}
              />
            );
          }),
        )}
      </g>

      {/* Stacked Gold Coins Foreground */}
      {[0, 1, 2, 3, 4, 5].map((idx) => {
        const y = 135 - idx * 6.5;
        return (
          <g key={idx}>
            <rect x="148" y={y} width="32" height="5.5" rx="2.5" fill="#c78714" />
            <ellipse cx="164" cy={y} rx="16" ry="4" fill="url(#coinGold)" stroke="#fff1a8" strokeWidth="0.6" />
          </g>
        );
      })}
    </svg>
  );
}

interface LoginScreenProps {
  organizationName: string;
  tagline: string;
  initials: string;
  userId: string;
  password: string;
  showPassword: boolean;
  error: string;
  showDefaultAdminHint: boolean;
  onUserIdChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onToggleShowPassword: () => void;
  onFillDefaultAdmin: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** Exact HD violet split-panel login screen with crisp white top navigation bar. */
export function LoginScreen({
  organizationName,
  initials,
  userId,
  password,
  showPassword,
  error,
  showDefaultAdminHint,
  onUserIdChange,
  onPasswordChange,
  onToggleShowPassword,
  onFillDefaultAdmin,
  onSubmit,
}: LoginScreenProps) {
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem(REMEMBER_USER_ID_KEY));
    } catch {
      return false;
    }
  });
  const [forgotOpen, setForgotOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<
    'modules' | 'features' | 'access' | null
  >(null);
  const [activeInfoPanel, setActiveInfoPanel] = useState<NavPanelKey | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (userId) return;
    try {
      const remembered = window.localStorage.getItem(REMEMBER_USER_ID_KEY);
      if (remembered) onUserIdChange(remembered);
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        openDropdown &&
        navRef.current &&
        e.target instanceof Node &&
        !navRef.current.contains(e.target)
      ) {
        setOpenDropdown(null);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setActiveInfoPanel(null);
        setMobileNavOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openDropdown]);

  function handleFormSubmit(e: React.FormEvent) {
    try {
      if (rememberMe && userId.trim()) {
        window.localStorage.setItem(REMEMBER_USER_ID_KEY, userId.trim());
      } else {
        window.localStorage.removeItem(REMEMBER_USER_ID_KEY);
      }
    } catch {
      // ignore storage errors
    }
    onSubmit(e);
  }

  const infoContent = activeInfoPanel ? INFO_PANELS[activeInfoPanel] : null;

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-hidden bg-[#f5f3fe] text-[#171a38]">
      {/* Subtle Wavy Lavender Background Ribbons */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 w-full h-full opacity-75"
      >
        <defs>
          <linearGradient id="bgRibbonA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ebe5fd" />
            <stop offset="100%" stopColor="#f7f5fe" />
          </linearGradient>
          <linearGradient id="bgRibbonB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e3dafc" />
            <stop offset="100%" stopColor="#f4f1fe" />
          </linearGradient>
        </defs>
        <rect width="1440" height="900" fill="#f7f5fe" />
        <path
          d="M0 190 C280 90 480 280 780 180 C1060 90 1240 210 1440 130 V900 H0 Z"
          fill="url(#bgRibbonA)"
        />
        <path
          d="M0 540 C340 430 620 690 980 510 C1190 400 1330 480 1440 430 V900 H0 Z"
          fill="url(#bgRibbonB)"
        />
      </svg>

      {/* Clean White Top Navigation Bar (without redundant left brand box) */}
      <header
        ref={navRef}
        className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-[#e8e3f7] shadow-[0_2px_12px_-4px_rgba(30,18,86,0.08)]"
      >
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-end lg:justify-between gap-4">
          <nav
            aria-label="Portal navigation menu"
            className="hidden lg:flex flex-1 items-center justify-center gap-6 text-[12px] font-semibold text-[#1d2144]"
          >
            <button
              type="button"
              onClick={() => {
                setOpenDropdown(null);
                setActiveInfoPanel('about');
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#5539d0] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5 text-[#3a2a8c]" aria-hidden="true" />
              <span>About Us</span>
            </button>

            <div className="relative">
              <button
                type="button"
                aria-expanded={openDropdown === 'modules'}
                onClick={() =>
                  setOpenDropdown((prev) => (prev === 'modules' ? null : 'modules'))
                }
                className="inline-flex items-center gap-1.5 hover:text-[#5539d0] transition-colors cursor-pointer whitespace-nowrap"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#5539d0]" aria-hidden="true" />
                <span>Ledger Modules</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              </button>
              {openDropdown === 'modules' && (
                <div className="absolute left-0 mt-3 w-72 rounded-xl bg-white border border-[#e3dcf8] shadow-2xl p-2 space-y-1 text-left">
                  {NAV_DROPDOWNS.modules.map((item) => (
                    <div
                      key={item.title}
                      className="px-3 py-2 rounded-lg hover:bg-[#f4f1fd] transition-colors"
                    >
                      <div className="text-[12px] font-bold text-[#171a38]">
                        {item.title}
                      </div>
                      <div className="text-[10.5px] text-[#5c6382] mt-0.5 leading-snug">
                        {item.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setOpenDropdown(null);
                setActiveInfoPanel('sheets');
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#5539d0] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 text-[#5539d0]" aria-hidden="true" />
              <span>Sheets Sync</span>
            </button>

            <div className="relative">
              <button
                type="button"
                aria-expanded={openDropdown === 'features'}
                onClick={() =>
                  setOpenDropdown((prev) => (prev === 'features' ? null : 'features'))
                }
                className="inline-flex items-center gap-1.5 hover:text-[#5539d0] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#3a2a8c]" aria-hidden="true" />
                <span>Capabilities</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              </button>
              {openDropdown === 'features' && (
                <div className="absolute left-0 mt-3 w-72 rounded-xl bg-white border border-[#e3dcf8] shadow-2xl p-2 space-y-1 text-left">
                  {NAV_DROPDOWNS.features.map((item) => (
                    <div
                      key={item.title}
                      className="px-3 py-2 rounded-lg hover:bg-[#f4f1fd] transition-colors"
                    >
                      <div className="text-[12px] font-bold text-[#171a38]">
                        {item.title}
                      </div>
                      <div className="text-[10.5px] text-[#5c6382] mt-0.5 leading-snug">
                        {item.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                aria-expanded={openDropdown === 'access'}
                onClick={() =>
                  setOpenDropdown((prev) => (prev === 'access' ? null : 'access'))
                }
                className="inline-flex items-center gap-1.5 hover:text-[#5539d0] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[#3a2a8c]" aria-hidden="true" />
                <span>ID Access</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
              </button>
              {openDropdown === 'access' && (
                <div className="absolute right-0 mt-3 w-72 rounded-xl bg-white border border-[#e3dcf8] shadow-2xl p-2 space-y-1 text-left">
                  {NAV_DROPDOWNS.access.map((item) => (
                    <div
                      key={item.title}
                      className="px-3 py-2 rounded-lg hover:bg-[#f4f1fd] transition-colors"
                    >
                      <div className="text-[12px] font-bold text-[#171a38]">
                        {item.title}
                      </div>
                      <div className="text-[10.5px] text-[#5c6382] mt-0.5 leading-snug">
                        {item.detail}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </nav>

          {/* Right CTA Pill */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpenDropdown(null);
                setActiveInfoPanel('contact');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#6c47e5] to-[#4e2cb8] hover:from-[#5e3ad6] hover:to-[#41229f] text-white text-[12px] font-bold shadow-[0_6px_16px_-4px_rgba(94,58,214,0.5)] transition-all cursor-pointer whitespace-nowrap"
            >
              <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Get In Touch</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((p) => !p)}
              aria-label={mobileNavOpen ? 'Close portal menu' : 'Open portal menu'}
              className="lg:hidden p-2 rounded-xl bg-[#f4f1fc] hover:bg-[#eae3fa] border border-[#dfd7f5] text-[#221a4d] cursor-pointer"
            >
              {mobileNavOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Nav Menu */}
        {mobileNavOpen && (
          <div className="lg:hidden px-4 pb-3 pt-1 border-t border-[#e8e3f7] flex flex-wrap gap-2 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setActiveInfoPanel('about');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#f4f1fc] text-[#1d2144] cursor-pointer"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setActiveInfoPanel('sheets');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#f4f1fc] text-[#1d2144] cursor-pointer"
            >
              Sheets Sync
            </button>
          </div>
        )}
      </header>

      {/* Main Centered Split Showcase Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[960px] min-h-[505px] rounded-[24px] bg-white border border-[#e3dbf9] shadow-[0_28px_80px_-16px_rgba(44,24,116,0.28)] overflow-hidden grid grid-cols-1 lg:grid-cols-[1.14fr_1fr] animate-panel-in">
          {/* Left Panel: Royal Violet Illustrated Showcase */}
          <section
            aria-label="Workspace overview"
            style={{
              background:
                'linear-gradient(135deg, #472ec7 0%, #5b3ad9 44%, #7a5bf0 82%, #a28bfa 100%)',
            }}
            className="relative px-6 pt-7 pb-5 sm:px-8 sm:pt-8 sm:pb-6 flex flex-col justify-between text-white overflow-hidden"
          >
            {/* Soft Ambient Wave & Rising Growth Chart Watermark */}
            <svg
              viewBox="0 0 520 500"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full"
            >
              <path
                d="M-30 140 C120 40 240 240 520 110 V500 H-30 Z"
                fill="#ffffff"
                fillOpacity="0.06"
              />
              {/* Rising translucent bars bottom-right */}
              {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
                const h = 26 + idx * 17;
                return (
                  <rect
                    key={idx}
                    x={270 + idx * 27}
                    y={442 - h}
                    width="18"
                    height={h}
                    rx="3"
                    fill="#ffffff"
                    fillOpacity="0.14"
                  />
                );
              })}
              {/* Upward growth arrow curve */}
              <path
                d="M250 426 Q358 395 456 266"
                stroke="#ffffff"
                strokeOpacity="0.22"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M442 264 L462 258 L458 279 Z"
                fill="#ffffff"
                fillOpacity="0.24"
              />
            </svg>

            {/* Centerpiece Monogram Badge, Heading & Highlights */}
            <div className="relative z-10 flex flex-col items-center text-center">
              {/* White Rounded-Square Monogram Crest Card */}
              <div className="w-[68px] h-[68px] rounded-[18px] bg-white shadow-[0_14px_30px_-8px_rgba(22,10,74,0.45)] grid place-items-center mb-3.5">
                <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
                  <defs>
                    <linearGradient id="badgeArrowGrad" x1="0" y1="1" x2="1" y2="0">
                      <stop offset="0%" stopColor="#6c47e5" />
                      <stop offset="100%" stopColor="#3b82f6" />
                    </linearGradient>
                  </defs>
                  <text
                    x="13"
                    y="33"
                    fill="#14183a"
                    fontSize="21"
                    fontWeight="900"
                    fontFamily="Inter, sans-serif"
                  >
                    {initials}
                  </text>
                  <rect x="29" y="42" width="5" height="9" rx="1.5" fill="#60a5fa" />
                  <rect x="36" y="38" width="5" height="13" rx="1.5" fill="#4f46e5" />
                  <rect x="43" y="33" width="5" height="18" rx="1.5" fill="#3b269c" />
                  <path
                    d="M14 46 Q33 43 50 18"
                    stroke="url(#badgeArrowGrad)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path d="M42 18 L53 14 L51 26 Z" fill="#5539d0" />
                </svg>
              </div>

              <h1 className="text-[21px] sm:text-[23px] font-extrabold tracking-tight text-white leading-tight">
                {organizationName}
              </h1>

              <p className="mt-1 text-[12px] font-medium tracking-wide text-white/90">
                Precision Billing&nbsp;&nbsp;|&nbsp;&nbsp;Clear Data&nbsp;&nbsp;|&nbsp;&nbsp;Effortless Control
              </p>

              <ul className="mt-4 space-y-2 text-left max-w-[295px]">
                {LEFT_HIGHLIGHTS.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2.5 text-[12px] font-medium text-white/95"
                  >
                    <CheckCircle2
                      className="w-4 h-4 text-white/85 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Bottom Accounting Desk Illustration + 3 Frosted Pills */}
            <div className="relative z-10 mt-3 pt-2 flex flex-col">
              <div className="-ml-2 -mb-2 flex justify-start">
                <AccountingDeskIllustration />
              </div>

              <div className="relative z-20 flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#e6dfff]/95 text-[#1f1747] text-[11px] font-bold shadow-sm">
                  <Zap className="w-3.5 h-3.5 text-[#3b269c]" aria-hidden="true" />
                  Fast Access
                </span>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#e6dfff]/95 text-[#1f1747] text-[11px] font-bold shadow-sm">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#3b269c]" aria-hidden="true" />
                  Secure Login
                </span>
                <button
                  type="button"
                  onClick={() => setActiveInfoPanel('contact')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#e6dfff]/95 hover:bg-white text-[#1f1747] text-[11px] font-bold shadow-sm transition-colors cursor-pointer"
                >
                  <Headphones className="w-3.5 h-3.5 text-[#3b269c]" aria-hidden="true" />
                  24/7 Support
                </button>
              </div>
            </div>
          </section>

          {/* Right Panel: Crisp Pure White Log In Form */}
          <section
            aria-label="User login form"
            className="bg-white px-7 py-9 sm:px-10 sm:py-10 flex flex-col items-center justify-center text-[#181c3a]"
          >
            <div className="w-full max-w-[330px]">
              <div className="text-center mb-5">
                <div className="w-11 h-11 rounded-full bg-[#ddd4fc] text-[#4e30c9] grid place-items-center mx-auto mb-2.5 shadow-2xs">
                  <Lock className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-[20px] font-extrabold tracking-tight text-[#141838]">
                  Log In
                </h2>
                <p className="text-[11.5px] text-[#606785] mt-0.5">
                  Sign in with your assigned User ID &amp; Password
                </p>
              </div>

              <form onSubmit={handleFormSubmit} className="space-y-3">
                {error && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-700 text-[12px] font-semibold"
                  >
                    {error}
                  </div>
                )}

                <div className="relative">
                  <User
                    className="w-4 h-4 text-[#5e6685] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-user-id"
                    type="text"
                    aria-label="User ID"
                    value={userId}
                    onChange={(e) => onUserIdChange(e.target.value)}
                    placeholder="User ID (e.g. ADMIN)"
                    autoComplete="username"
                    autoFocus
                    className="w-full bg-white border border-[#cfd6e6] rounded-xl pl-10 pr-3.5 py-2.5 text-[12.5px] font-mono font-semibold text-[#141838] placeholder:font-sans placeholder:font-normal placeholder:text-[#7c839e] focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-[#5d33d6]/30 focus:border-[#5d33d6]"
                  />
                </div>

                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-[#5e6685] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    aria-label="Password"
                    value={password}
                    onChange={(e) => onPasswordChange(e.target.value)}
                    placeholder="Password"
                    autoComplete="current-password"
                    className="w-full bg-white border border-[#cfd6e6] rounded-xl pl-10 pr-10 py-2.5 text-[12.5px] text-[#141838] placeholder:text-[#7c839e] focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-[#5d33d6]/30 focus:border-[#5d33d6]"
                  />
                  <button
                    type="button"
                    onClick={onToggleShowPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5e6685] hover:text-[#141838] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11.5px] pt-0.5">
                  <label className="inline-flex items-center gap-2 text-[#1e2342] font-semibold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-[#5d33d6] cursor-pointer"
                    />
                    Remember me
                  </label>

                  <button
                    type="button"
                    onClick={() => setForgotOpen((prev) => !prev)}
                    className="text-[#5d33d6] hover:underline font-bold cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>

                {forgotOpen && (
                  <div className="px-3.5 py-2 rounded-xl bg-[#f1ecfd] border border-[#dad0f6] text-[11px] text-[#3a2594] leading-snug">
                    Ask your Admin to update your password in{' '}
                    <strong>Settings → ID Management</strong>.
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full mt-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#754be9] via-[#5d33d6] to-[#4724a8] hover:from-[#673cd9] hover:via-[#5129c4] hover:to-[#3b1c8f] text-white text-[13px] font-bold shadow-[0_10px_24px_-8px_rgba(93,51,214,0.65)] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowRightCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Login</span>
                </button>
              </form>

              {showDefaultAdminHint && (
                <>
                  <div className="my-3.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#434a66]">
                    <span className="flex-1 h-px bg-[#dfe3ef]" />
                    <span>OR</span>
                    <span className="flex-1 h-px bg-[#dfe3ef]" />
                  </div>

                  <button
                    type="button"
                    onClick={onFillDefaultAdmin}
                    className="w-full py-2.5 px-3 rounded-xl border border-[#b9c1d9] bg-white hover:bg-[#f6f3fd] text-[#171c3e] text-[12px] font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 text-[#171c3e]" aria-hidden="true" />
                    <span>
                      Fill Default Admin ({DEFAULT_ADMIN_USER_ID} / {DEFAULT_ADMIN_PASSWORD})
                    </span>
                  </button>
                </>
              )}

              <div className="mt-4 rounded-xl bg-[#ebe6fc] border border-[#ddd4f7] px-3.5 py-2.5 flex items-center gap-2.5 text-[11px] font-medium text-[#2c2556] leading-snug">
                <ShieldCheck
                  className="w-4 h-4 text-[#4e30c9] shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Role-based page permissions active. Keep network active for live Sheets sync.
                </span>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Top Navigation / Support Info Modal */}
      {infoContent &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="nav-info-title"
            onClick={() => setActiveInfoPanel(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#140e2b]/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white border border-[#dfd9f4] p-6 shadow-2xl text-[#171a38] animate-panel-in"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#efeafd] text-[#5539b0] text-[10px] font-bold uppercase tracking-wider">
                    {infoContent.eyebrow}
                  </span>
                  <h3 id="nav-info-title" className="mt-2 text-[17px] font-bold leading-snug">
                    {infoContent.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveInfoPanel(null)}
                  aria-label="Close information dialog"
                  className="p-1.5 rounded-lg hover:bg-[#f2effb] text-[#6d7491] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-2.5 text-[12.5px] text-[#4c5270] leading-relaxed">
                {infoContent.summary}
              </p>

              <ul className="mt-4 space-y-2 text-[12px] text-[#2d3250]">
                {infoContent.points.map((pt) => (
                  <li
                    key={pt}
                    className="flex items-start gap-2 rounded-xl bg-[#f7f5fc] border border-[#e7e2f8] px-3 py-2"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5539b0] mt-1.5 shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveInfoPanel(null)}
                  className="px-4 py-2 rounded-xl bg-[#5539b0] hover:bg-[#442b96] text-white text-[12px] font-bold cursor-pointer"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
