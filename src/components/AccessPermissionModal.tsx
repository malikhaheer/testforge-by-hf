import { useState, useEffect, FormEvent } from 'react';
import {
  X,
  Lock,
  MessageCircle,
  Mail,
  Link2,
  Copy,
  Check,
  ArrowLeft,
  ExternalLink,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { AppAccessConfig } from '../types/quiz';
import { isValidEmailAddress } from '../lib/storage';
import { buildApproveUserUrl } from '../lib/validation';

interface AccessPermissionModalProps {
  open: boolean;
  onClose: () => void;
  config: AppAccessConfig;
  featureLabel?: string;
  isSignedIn: boolean;
  userEmail: string | null;
  userDisplayName: string | null;
  onSignIn: () => void;
  onOpenJoin: () => void;
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

type ModalStep = 'prompt' | 'form' | 'ready';
type ContactMethod = 'whatsapp' | 'email';

export function AccessPermissionModal({
  open,
  onClose,
  config,
  featureLabel,
  isSignedIn,
  userEmail,
  userDisplayName,
  onSignIn,
  onOpenJoin,
  onNotify,
}: AccessPermissionModalProps) {
  const [step, setStep] = useState<ModalStep>('prompt');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [contactMethod, setContactMethod] = useState<ContactMethod>('whatsapp');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const hasWhatsappConfigured = config.whatsappNumber.replace(/\D/g, '').length >= 7;

  useEffect(() => {
    if (!open) return;
    setStep('prompt');
    setError('');
    setCopied(false);
    if (userDisplayName && !fullName) setFullName(userDisplayName);
    if (userEmail && !email) setEmail(userEmail);
    if (!hasWhatsappConfigured) {
      setContactMethod('email');
    }
  }, [open, hasWhatsappConfigured, userDisplayName, userEmail]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmedName = fullName.trim();
  const trimmedPhone = phone.trim();
  const trimmedEmail = email.trim().toLowerCase();
  const devName = config.developerName || 'Hf';
  const cleanDevPhoneDigits = config.whatsappNumber.replace(/\D/g, '');
  const cleanDevEmail = config.contactEmail.trim();

  const hasValidApprovalEmail = isValidEmailAddress(trimmedEmail);
  const approveLink = hasValidApprovalEmail
    ? buildApproveUserUrl({
        email: trimmedEmail,
        fullName: trimmedName,
        phone: trimmedPhone,
      })
    : '';

  const messageBody = [
    `Hello ${devName},`,
    '',
    `My name is ${trimmedName}. I would like to ask permission to use all features of TestForge by Hf.`,
    '',
    `My WhatsApp number: ${trimmedPhone}`,
    `My Google email: ${trimmedEmail}`,
    ...(approveLink ? ['', 'Tap below to approve me (Admin only):', approveLink] : []),
    '',
    'Thank you!',
  ].join('\n');

  const mailSubject = `Permission Request for TestForge by Hf — ${trimmedName}`;
  const whatsappUrl =
    cleanDevPhoneDigits.length >= 7
      ? `https://wa.me/${cleanDevPhoneDigits}?text=${encodeURIComponent(messageBody)}`
      : '';
  const mailtoUrl = cleanDevEmail
    ? `mailto:${encodeURIComponent(cleanDevEmail)}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(messageBody)}`
    : '';
  const actionUrl = contactMethod === 'whatsapp' ? whatsappUrl : mailtoUrl;

  function triggerSafeExternalLink(href: string, isExternalTab: boolean) {
    if (!href) return;
    if (!href.startsWith('https://wa.me/') && !href.startsWith('mailto:')) return;
    const anchor = document.createElement('a');
    anchor.href = href;
    if (isExternalTab) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }

  function handleProceed(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (trimmedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }

    const digits = trimmedPhone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 16) {
      setError('Please enter a valid WhatsApp / phone number with country code.');
      return;
    }

    if (!isValidEmailAddress(trimmedEmail)) {
      setError('Please enter a valid Google email address.');
      return;
    }

    if (contactMethod === 'whatsapp' && !whatsappUrl) {
      setError(
        'The developer has not added a WhatsApp number yet. Please switch to Email to send your request.'
      );
      return;
    }

    if (contactMethod === 'email' && !mailtoUrl) {
      setError('Developer email is not configured.');
      return;
    }

    setStep('ready');
    triggerSafeExternalLink(actionUrl, contactMethod === 'whatsapp');
  }

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(messageBody);
      setCopied(true);
      onNotify('success', 'Permission message copied.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Could not copy message automatically.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permission-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-xl p-5 sm:p-6 pb-safe shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-slate-300 rounded-full mx-auto -mt-1"
        />

        {/* STEP 1: PERMISSION PROMPT */}
        {step === 'prompt' && (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="permission-modal-title"
                    className="font-display text-lg font-semibold text-slate-900 leading-tight"
                  >
                    Permission Required
                  </h2>
                  {featureLabel && (
                    <p className="text-xs text-slate-500 mt-0.5 truncate">{featureLabel}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close permission dialog"
                className="min-w-[40px] min-h-[40px] -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <p className="text-sm text-slate-600 leading-relaxed">
                Ask permission from the developer first for using all other features of{' '}
                <span className="font-semibold text-slate-900">TestForge by Hf</span>. You can
                still freely join and attempt shared tests using a link or code.
              </p>
              <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                This app is completely free — no payment is required.
              </p>
            </div>

            {isSignedIn && userEmail && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                Signed in as <span className="font-mono font-medium">{userEmail}</span> — waiting
                for developer approval.
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => setStep('form')}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
              >
                Ask Permission
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenJoin();
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
              >
                <Link2 className="w-4 h-4 text-[#1D4ED8]" />
                Join a Shared Test Instead
              </button>
            </div>

            {!isSignedIn && (
              <div className="pt-3 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignIn();
                  }}
                  className="text-xs font-medium text-[#1D4ED8] hover:underline min-h-[36px]"
                >
                  Already approved? Sign in with Google
                </button>
              </div>
            )}
          </>
        )}

        {/* STEP 2: REQUEST FORM (BOTH WHATSAPP & EMAIL REQUIRED) */}
        {step === 'form' && (
          <form onSubmit={handleProceed} className="space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep('prompt');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 mb-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                <h2
                  id="permission-modal-title"
                  className="font-display text-lg font-semibold text-slate-900"
                >
                  Ask Developer Permission
                </h2>
                <p className="text-xs text-slate-500">
                  Enter your full name, WhatsApp number, and Google email, then choose how to send
                  your request.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close permission form"
                className="min-w-[40px] min-h-[40px] -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
              This app is free — no payment is required.
            </p>

            <div className="space-y-1">
              <label
                htmlFor="perm-full-name"
                className="block text-xs font-medium text-slate-700"
              >
                Full Name <span className="text-red-600">*</span>
              </label>
              <input
                id="perm-full-name"
                type="text"
                required
                autoFocus
                maxLength={80}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter your full name"
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="perm-phone"
                className="block text-xs font-medium text-slate-700"
              >
                WhatsApp Number <span className="text-red-600">*</span>
              </label>
              <input
                id="perm-phone"
                type="tel"
                required
                maxLength={25}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g. +92 300 1234567"
                className="w-full px-3.5 py-2.5 text-sm font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="perm-email"
                className="block text-xs font-medium text-slate-700"
              >
                Google Email Address <span className="text-red-600">*</span>
              </label>
              <input
                id="perm-email"
                type="email"
                required
                maxLength={160}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder="you@gmail.com"
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]/25 focus:border-[#1D4ED8]"
              />
              <p className="text-[11px] text-slate-500">
                Used to unlock your account and add a one-tap Approve link for the developer.
              </p>
            </div>

            <div className="space-y-1.5 pt-0.5">
              <span className="block text-xs font-medium text-slate-700">
                Send Request Through
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setContactMethod('whatsapp');
                    setError('');
                  }}
                  className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    contactMethod === 'whatsapp'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MessageCircle className="w-4 h-4 text-emerald-700" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContactMethod('email');
                    setError('');
                  }}
                  className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                    contactMethod === 'email'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mail className="w-4 h-4 text-[#1D4ED8]" />
                  Email
                </button>
              </div>
              {contactMethod === 'whatsapp' && !hasWhatsappConfigured && (
                <p className="text-[11px] text-amber-800 pt-0.5">
                  Developer WhatsApp number is not added yet — please choose Email right now.
                </p>
              )}
            </div>

            <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
              <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
              <span>
                Note: If permission is not granted within <strong>2 hours</strong>, please try the
                other method ({contactMethod === 'whatsapp' ? 'Email' : 'WhatsApp'}). Sorry for
                the inconvenience.
              </span>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors"
            >
              Proceed to {contactMethod === 'whatsapp' ? 'WhatsApp' : 'Email'}
              <ExternalLink className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* STEP 3: PRE-FILLED MESSAGE READY / HANDOFF */}
        {step === 'ready' && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="permission-modal-title"
                  className="font-display text-lg font-semibold text-slate-900"
                >
                  Ready to Send
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your message includes your name, WhatsApp number, Google email, and a direct
                  Approve link for the developer. Just tap Send in{' '}
                  {contactMethod === 'whatsapp' ? 'WhatsApp' : 'your email app'}.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="min-w-[40px] min-h-[40px] -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed font-sans select-all">
              {messageBody}
            </div>

            <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
              <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" />
              <span>
                If permission is not granted within <strong>2 hours</strong>, please try{' '}
                {contactMethod === 'whatsapp' ? 'Email' : 'WhatsApp'} instead. Sorry for the
                inconvenience.
              </span>
            </div>

            <div className="space-y-2">
              {actionUrl && (
                <a
                  href={actionUrl}
                  target={contactMethod === 'whatsapp' ? '_blank' : undefined}
                  rel={contactMethod === 'whatsapp' ? 'noopener noreferrer' : undefined}
                  className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white rounded-xl transition-colors ${
                    contactMethod === 'whatsapp'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                  }`}
                >
                  {contactMethod === 'whatsapp' ? (
                    <MessageCircle className="w-4 h-4" />
                  ) : (
                    <Mail className="w-4 h-4" />
                  )}
                  Open {contactMethod === 'whatsapp' ? 'WhatsApp' : 'Email App'}
                </a>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Message
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
