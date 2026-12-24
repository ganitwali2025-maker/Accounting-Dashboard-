import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Lock,
  LogIn,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USER_ID,
} from '../utils/userAccess.ts';

const REMEMBER_USER_ID_KEY = 'rashmiRememberedUserIdV1';

function DataOrbitMark({ className = 'h-10 w-auto' }: { className?: string }) {
  return (
    <img
      src="/dataorbit-logo.png?v=5"
      alt="DataOrbit"
      className={`${className} object-contain shrink-0 select-none`}
    />
  );
}

interface LoginScreenProps {
  organizationName: string;
  tagline?: string;
  initials?: string;
  userId: string;
  password: string;
  showPassword: boolean;
  error: string;
  showDefaultAdminHint?: boolean;
  onUserIdChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onToggleShowPassword: () => void;
  onFillDefaultAdmin?: () => void;
  rememberedActiveUser?: {
    userId: string;
    name: string;
    designation: string;
  } | null;
  onStartYourData?: () => void;
  onSwitchAccount?: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** 2-panel Dark Purple (left) & White (right) Login screen matching the DataOrbit mockup. */
export function LoginScreen({
  organizationName,
  userId,
  password,
  showPassword,
  error,
  showDefaultAdminHint,
  onUserIdChange,
  onPasswordChange,
  onToggleShowPassword,
  rememberedActiveUser,
  onStartYourData,
  onSwitchAccount,
  onSubmit,
}: LoginScreenProps) {
  const [forgotOpen, setForgotOpen] = useState(false);
  const [supportDialog, setSupportDialog] = useState<'support' | 'register' | null>(null);
  const [language, setLanguage] = useState<'English' | 'हिन्दी'>('English');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const userIdInputRef = useRef<HTMLInputElement>(null);
  const langRef = useRef<HTMLDivElement>(null);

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
    const timer = window.setTimeout(() => {
      userIdInputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        langMenuOpen &&
        langRef.current &&
        e.target instanceof Node &&
        !langRef.current.contains(e.target)
      ) {
        setLangMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setLangMenuOpen(false);
        setSupportDialog(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [langMenuOpen]);

  function handleFormSubmit(e: React.FormEvent) {
    try {
      if (userId.trim()) {
        window.localStorage.setItem(REMEMBER_USER_ID_KEY, userId.trim());
      }
    } catch {
      // ignore storage errors
    }
    onSubmit(e);
  }

  function handleClearForm() {
    onUserIdChange('');
    onPasswordChange('');
    setForgotOpen(false);
    userIdInputRef.current?.focus();
  }

  return (
    <div className="min-h-screen w-full bg-white flex flex-col overflow-x-hidden">
      <style>{`
        @keyframes dataorbitMarquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        .dataorbit-marquee-track {
          display: flex;
          width: max-content;
          animation: dataorbitMarquee 32s linear infinite;
        }
        .dataorbit-marquee-wrap:hover .dataorbit-marquee-track {
          animation-play-state: paused;
        }
      `}</style>
      <div className="flex-1 w-full grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Panel: Dark Purple Showcase with Accountant Illustration */}
      <div
        className="lg:col-span-6 relative overflow-hidden pt-5 sm:pt-6 pb-8 sm:pb-10 px-7 sm:px-12 lg:px-14 flex flex-col justify-between text-white"
        style={{
          background:
            'linear-gradient(150deg, #16053a 0%, #2a0e68 55%, #1d074b 100%)',
        }}
      >
        {/* Subtle Tech Grid & Golden Wave Lines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <svg
          viewBox="0 0 600 600"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
        >
          <path
            d="M360,-20 C420,90 540,120 620,70"
            stroke="#f5b82e"
            strokeWidth="1.2"
            fill="none"
          />
          <path
            d="M340,-10 C410,115 545,145 620,95"
            stroke="#f5b82e"
            strokeWidth="0.9"
            fill="none"
          />
          <path
            d="M320,0 C400,140 550,170 620,120"
            stroke="#f5b82e"
            strokeWidth="0.7"
            fill="none"
          />
          <path
            d="M-20,380 C80,340 120,420 200,390"
            stroke="#a78bfa"
            strokeWidth="1"
            fill="none"
          />
          <path
            d="M-20,405 C90,365 130,445 210,415"
            stroke="#a78bfa"
            strokeWidth="0.7"
            fill="none"
          />
        </svg>

        {/* Top Brand Header Template: DataOrbit | Connect • Grow • Succeed */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/15">
          <div className="flex flex-wrap items-center gap-3.5">
            <div className="flex items-center gap-2.5">
              <DataOrbitMark className="h-10 w-auto" />
              <span className="text-[20px] font-extrabold tracking-tight text-white">
                DataOrbit
              </span>
            </div>
            <span className="h-5 w-px bg-white/30 hidden sm:inline-block" aria-hidden="true" />
            <div className="relative inline-flex flex-col">
              <span className="text-[13px] font-semibold italic tracking-wide text-white/90">
                Connect • Grow • Succeed
              </span>
              <svg
                viewBox="0 0 180 8"
                fill="none"
                aria-hidden="true"
                className="w-full h-2 -mt-0.5"
              >
                <path
                  d="M2 6C52 1 128 1 178 5"
                  stroke="#f5b82e"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
          <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-bold uppercase tracking-wider text-[#f5b82e]">
            ERP &amp; Ledger
          </span>
        </div>

        {/* Hero Copy */}
        <div className="relative z-10 text-left mt-5 sm:mt-6">
          <h1 className="text-[32px] sm:text-[40px] xl:text-[44px] font-extrabold tracking-[-0.025em] leading-[1.12] text-white">
            Control Your
            <span className="block text-[#f5b82e] mt-0.5">
              Accounting Operations
            </span>
          </h1>

          <p className="mt-3.5 text-[14px] sm:text-[15px] text-white/85 leading-relaxed max-w-[440px]">
            Streamline taxation, compliance, and financial workflows in one powerful platform.
          </p>
        </div>

        {/* Bottom Accountant Illustration + Rising Growth Bars (Lifted up cleanly) */}
        <div className="relative z-10 mt-3 mb-4 sm:mb-6 flex items-end justify-center">
          {/* Decorative Rising Chart Behind Left Side of Desk */}
          <svg
            viewBox="0 0 220 170"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute left-0 bottom-16 w-[180px] sm:w-[210px] opacity-85"
          >
            <defs>
              <linearGradient id="chartBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fde047" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.25" />
              </linearGradient>
            </defs>
            <rect x="20" y="122" width="16" height="40" rx="3" fill="url(#chartBarGrad)" />
            <rect x="46" y="104" width="16" height="58" rx="3" fill="url(#chartBarGrad)" />
            <rect x="72" y="88" width="16" height="74" rx="3" fill="url(#chartBarGrad)" />
            <rect x="98" y="68" width="16" height="94" rx="3" fill="url(#chartBarGrad)" />
            <rect x="124" y="46" width="16" height="116" rx="3" fill="url(#chartBarGrad)" />
            <path
              d="M16 112 C60 95 100 62 152 24"
              stroke="#f5b82e"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <polygon points="158,16 142,20 153,34" fill="#f5b82e" />
          </svg>

          <img
            src="/login-accountant.png"
            alt="DataOrbit Accounting Operations — GST, TDS, and Finance"
            className="relative z-10 w-full max-w-[540px] h-auto object-contain select-none drop-shadow-[0_14px_30px_rgba(10,3,28,0.45)]"
          />
        </div>
      </div>

      {/* Right Panel: Elevated Modern Login Card on Soft Lavender-White Backdrop */}
      <div
        className="lg:col-span-6 relative px-6 sm:px-10 lg:px-14 pt-5 sm:pt-6 pb-6 sm:pb-7 flex flex-col justify-between text-[#0f172a]"
        style={{
          background:
            'linear-gradient(145deg, #fbfaff 0%, #ffffff 48%, #f1ecfe 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: 'radial-gradient(#290e68 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />

        {/* Top Header Template Utility Row: Workspace Name | Help & Support | Language | Clear */}
        <div className="relative z-10 flex items-center justify-between gap-4 pb-4 border-b border-[#ebe6fa] text-[12.5px] font-semibold text-[#475569]">
          <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#290e68]">
            <span className="w-2 h-2 rounded-full bg-[#f5b82e]" aria-hidden="true" />
            {organizationName}
          </span>
          <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setSupportDialog('support')}
            className="hover:text-[#290e68] transition-colors cursor-pointer"
          >
            Help &amp; Support
          </button>

          <span className="h-3.5 w-px bg-[#cbd5e1]" aria-hidden="true" />

          <div ref={langRef} className="relative">
            <button
              type="button"
              onClick={() => setLangMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 hover:text-[#290e68] transition-colors cursor-pointer"
            >
              <span>{language === 'English' ? 'Language' : 'हिन्दी'}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-75" aria-hidden="true" />
            </button>
            {langMenuOpen && (
              <div className="absolute right-0 mt-2 w-32 rounded-xl bg-white border border-[#e2e8f0] shadow-lg py-1 z-30 text-left">
                {(['English', 'हिन्दी'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      setLanguage(lang);
                      setLangMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-[12px] font-semibold hover:bg-[#f5f3ff] cursor-pointer ${
                      language === lang ? 'text-[#290e68]' : 'text-[#334155]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleClearForm}
            title="Clear form"
            aria-label="Clear form"
            className="p-1.5 rounded-lg bg-white/80 border border-[#e5e0f7] hover:bg-[#f5f3ff] text-[#475569] hover:text-[#290e68] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          </div>
        </div>

        {/* Center Elevated Sign In Card */}
        <div className="relative z-10 w-full max-w-[440px] mx-auto my-6 rounded-3xl bg-white border border-[#e3dbfa] shadow-[0_24px_60px_-15px_rgba(41,14,104,0.14)] p-7 sm:p-9">
          <div className="text-center">
            <div className="h-1 w-14 rounded-full bg-gradient-to-r from-[#290e68] to-[#f5b82e] mx-auto mb-4" />
            <span className="inline-block px-3.5 py-1 rounded-full bg-[#ede9fe] text-[#4c1d95] text-[10.5px] font-extrabold uppercase tracking-[0.14em]">
              {language === 'English' ? 'Welcome Back' : 'स्वागत है'}
            </span>

            {rememberedActiveUser && onStartYourData ? (
              <>
                <h2 className="mt-3 text-[26px] sm:text-[29px] font-extrabold text-[#0f172a] tracking-tight leading-tight">
                  {rememberedActiveUser.name}
                </h2>
                <p className="mt-1.5 text-[13px] font-semibold text-[#5b21b6]">
                  ID: {rememberedActiveUser.userId} · {rememberedActiveUser.designation}
                </p>
              </>
            ) : (
              <>
                <h2 className="mt-3 text-[26px] sm:text-[29px] font-extrabold text-[#0f172a] tracking-tight leading-tight">
                  {language === 'English' ? 'Sign In to Your Account' : 'अपने खाते में साइन इन करें'}
                </h2>
                <p className="mt-1.5 text-[13px] text-[#64748b]">
                  {language === 'English'
                    ? 'Enter your credentials to manage your accounting operations'
                    : 'अपने अकाउंटिंग डैशबोर्ड को मैनेज करने के लिए विवरण दर्ज करें'}
                </p>
              </>
            )}
          </div>

          {rememberedActiveUser && onStartYourData ? (
            <div className="mt-7 space-y-3 text-center">
              <button
                type="button"
                onClick={onStartYourData}
                className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#3d1794] to-[#240a5c] hover:from-[#491cab] hover:to-[#2e0e75] text-white text-[14.5px] font-extrabold tracking-wide shadow-[0_14px_28px_-8px_rgba(36,10,92,0.55)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{language === 'English' ? 'Start Your Data' : 'अपना डेटा शुरू करें'}</span>
              </button>

              {onSwitchAccount && (
                <button
                  type="button"
                  onClick={onSwitchAccount}
                  className="text-[12px] font-bold text-[#4c1d95] hover:text-[#290e68] underline underline-offset-4 cursor-pointer"
                >
                  {language === 'English'
                    ? 'Sign in with a different User ID'
                    : 'दूसरे यूज़र आईडी से लॉगिन करें'}
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleFormSubmit} className="mt-6 space-y-4 text-left">
            {error && (
              <div
                role="alert"
                className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[12.5px] font-semibold text-center"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="login-user-id"
                className="block text-[11.5px] font-bold uppercase tracking-wider text-[#475569] mb-1.5"
              >
                {language === 'English' ? 'User ID' : 'यूज़र आईडी'}
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[#2e1073] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={userIdInputRef}
                  id="login-user-id"
                  type="text"
                  value={userId}
                  onChange={(e) => onUserIdChange(e.target.value)}
                  placeholder={
                    language === 'English'
                      ? 'Type Your User ID Number'
                      : 'अपना यूज़र आईडी दर्ज करें'
                  }
                  autoComplete="username"
                  className="w-full bg-[#f8f7fc] border border-[#dcd4f5] rounded-xl pl-11 pr-4 py-3 text-[13.5px] font-semibold text-[#0f172a] placeholder:font-normal placeholder:text-[#94a3b8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b168f]/20 focus:border-[#3b168f] transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[11.5px] font-bold uppercase tracking-wider text-[#475569] mb-1.5"
              >
                {language === 'English' ? 'Password' : 'पासवर्ड'}
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[#2e1073] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  placeholder={
                    language === 'English'
                      ? 'Type Your Password'
                      : 'अपना पासवर्ड दर्ज करें'
                  }
                  autoComplete="current-password"
                  className="w-full bg-[#f8f7fc] border border-[#dcd4f5] rounded-xl pl-11 pr-11 py-3 text-[13.5px] font-medium text-[#0f172a] placeholder:font-normal placeholder:text-[#94a3b8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b168f]/20 focus:border-[#3b168f] transition-all"
                />
                <button
                  type="button"
                  onClick={onToggleShowPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#290e68] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[12.5px] pt-0.5">
              <button
                type="button"
                onClick={() => setForgotOpen((prev) => !prev)}
                className="text-[#290e68] hover:text-[#1a0747] font-semibold underline underline-offset-4 cursor-pointer"
              >
                {language === 'English' ? 'Forgot Password?' : 'पासवर्ड भूल गए?'}
              </button>

              <span className="text-[#64748b]">
                {language === 'English' ? 'New user? ' : 'नया यूज़र? '}
                <button
                  type="button"
                  onClick={() => setSupportDialog('register')}
                  className="text-[#290e68] hover:text-[#1a0747] font-bold underline underline-offset-4 cursor-pointer"
                >
                  {language === 'English' ? 'Register' : 'रजिस्टर'}
                </button>
              </span>
            </div>

            {forgotOpen && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-[11.5px] text-[#334155] leading-snug">
                Ask your Admin to reset your password in{' '}
                <strong>System Management → ID Management</strong>.
                {showDefaultAdminHint && (
                  <div className="mt-1 text-[#290e68] font-semibold">
                    Default Admin: {DEFAULT_ADMIN_USER_ID} / {DEFAULT_ADMIN_PASSWORD}
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              className="w-full mt-2 py-3.5 rounded-full bg-gradient-to-r from-[#3d1794] to-[#240a5c] hover:from-[#491cab] hover:to-[#2e0e75] text-white text-[14.5px] font-extrabold tracking-wide shadow-[0_14px_28px_-8px_rgba(36,10,92,0.55)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>{language === 'English' ? 'LOGIN' : 'लॉगिन'}</span>
            </button>
          </form>
          )}

          {/* Compact Trust & Feature Strip inside Card */}
          <div className="mt-6 pt-4 border-t border-[#f1effa] flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-[#475569]">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f3ff] text-[#290e68]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#290e68]" aria-hidden="true" />
              Role-Based Access
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f5f3ff] text-[#290e68]">
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#290e68]" aria-hidden="true" />
              Live Sheet Sync
            </span>
          </div>
        </div>

        {/* Bottom Security Footer */}
        <div className="relative z-10 text-center text-[12px] text-[#64748b]">
          Powered by <strong className="text-[#334155]">DataOrbit</strong> • Secure 256-bit Encryption
          <span className="hidden sm:inline"> • {organizationName}</span>
        </div>
      </div>
      </div>

      {/* Running Right-to-Left Tagline Ticker Bar */}
      <div className="dataorbit-marquee-wrap w-full bg-[#130430] border-t border-[#3b168f]/60 text-white py-2.5 overflow-hidden select-none">
        <div className="dataorbit-marquee-track items-center gap-8 text-[12px] font-semibold tracking-wide">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-8 pr-8 shrink-0">
              {[
                '17-Column Sale A/C Ledger',
                'CGST, SGST, IGST & TDS @ 0.10%',
                'PO-Wise Billing & Payment Control',
                '30+ Overdue Follow-Up Alerts',
                'Bank Guarantee (BG) & FD Register',
                'Backend-Secured Google Sheets Sync',
                'Role-Based Multi-User Access',
                'DataOrbit — Complete Data Solutions',
              ].map((tagline) => (
                <span key={`${dup}-${tagline}`} className="inline-flex items-center gap-2.5 text-white/90">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f5b82e] shrink-0" aria-hidden="true" />
                  <span>{tagline}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Help & Support / Register Modal */}
      {supportDialog &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-dialog-title"
            onClick={() => setSupportDialog(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#0d0424]/60 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-white border border-[#d4dce9] p-6 shadow-2xl text-[#0f172a]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#361888]">
                    {supportDialog === 'register' ? 'New Account Request' : 'Help & Support'}
                  </span>
                  <h3
                    id="support-dialog-title"
                    className="mt-1 text-[17px] font-bold leading-snug text-[#180942]"
                  >
                    {supportDialog === 'register'
                      ? 'Request a Staff User ID'
                      : 'Need Login Help or Password Reset?'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSupportDialog(null)}
                  aria-label="Close dialog"
                  className="p-1.5 rounded-lg hover:bg-[#f5f7fb] text-[#606f85] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-2.5 text-[12.5px] text-[#334155] leading-relaxed">
                User IDs, login passwords, and module permissions are managed centrally by your Workspace Administrator ({organizationName}).
              </p>

              <ul className="mt-4 space-y-2 text-[12px] text-[#334155]">
                <li className="flex items-start gap-2 rounded-xl bg-[#f5f7fb] border border-[#d4dce9] px-3 py-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#361888] mt-1.5 shrink-0" />
                  <span>Ask your Admin to open System Management → ID Management → Create User ID.</span>
                </li>
                <li className="flex items-start gap-2 rounded-xl bg-[#f5f7fb] border border-[#d4dce9] px-3 py-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#361888] mt-1.5 shrink-0" />
                  <span>Admin can assign exact pages per User ID and reset passwords anytime.</span>
                </li>
              </ul>

              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSupportDialog(null)}
                  className="px-4 py-2 rounded-full bg-[#2e1573] hover:bg-[#361888] text-white text-[12px] font-semibold cursor-pointer"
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
