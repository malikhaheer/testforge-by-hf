import { useState, useEffect, FormEvent } from 'react';
import {
  ShieldCheck,
  Save,
  UserPlus,
  Loader2,
  Trash2,
  Ban,
  CheckCircle2,
  MessageCircle,
  Mail,
  Megaphone,
  Send,
  ArrowDownToLine,
  RefreshCw,
} from 'lucide-react';
import {
  AppAccessConfig,
  AppReleaseConfig,
  ApprovedUserRecord,
  AdminNoteRecord,
} from '../types/quiz';
import {
  saveAppAccessConfig,
  saveAppReleaseConfig,
  listApprovedUsers,
  upsertApprovedUser,
  updateApprovedUserStatus,
  deleteApprovedUser,
  isValidEmailAddress,
  createAdminNote,
  deleteAdminNote,
} from '../lib/storage';
import { APP_VERSION_CODE, APP_VERSION_NAME, isSafeHttpsUrl } from '../lib/appVersion';
import { PendingApprovalLinkData } from '../lib/validation';

interface ApprovalsViewProps {
  config: AppAccessConfig;
  releaseConfig: AppReleaseConfig;
  onReleaseConfigChange: (next: AppReleaseConfig) => void;
  prefillApproval?: PendingApprovalLinkData | null;
  onClearPrefill?: () => void;
  onConfigChange: (next: AppAccessConfig) => void;
  adminNotes: AdminNoteRecord[];
  onNotify: (tone: 'success' | 'error' | 'info', text: string) => void;
}

export function ApprovalsView({
  config,
  releaseConfig,
  onReleaseConfigChange,
  prefillApproval,
  onClearPrefill,
  onConfigChange,
  adminNotes,
  onNotify,
}: ApprovalsViewProps) {
  // Developer contact config form
  const [devName, setDevName] = useState(config.developerName);
  const [contactEmail, setContactEmail] = useState(config.contactEmail);
  const [whatsappNumber, setWhatsappNumber] = useState(config.whatsappNumber);
  const [savingConfig, setSavingConfig] = useState(false);

  // Add/approve user form
  const [users, setUsers] = useState<ApprovedUserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [adding, setAdding] = useState(false);

  // Admin broadcast note form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteMessage, setNoteMessage] = useState('');
  const [noteApkUrl, setNoteApkUrl] = useState('');
  const [noteVersionName, setNoteVersionName] = useState('');
  const [sendingNote, setSendingNote] = useState(false);

  // Release / Mandatory Update config form
  const [relVersionName, setRelVersionName] = useState(releaseConfig.versionName);
  const [relVersionCode, setRelVersionCode] = useState(String(releaseConfig.versionCode));
  const [relApkUrl, setRelApkUrl] = useState(releaseConfig.apkUrl);
  const [relNotes, setRelNotes] = useState(releaseConfig.releaseNotes);
  const [relRequireUpdate, setRelRequireUpdate] = useState(releaseConfig.requireUpdate);
  const [savingRelease, setSavingRelease] = useState(false);

  useEffect(() => {
    setDevName(config.developerName);
    setContactEmail(config.contactEmail);
    setWhatsappNumber(config.whatsappNumber);
  }, [config]);

  useEffect(() => {
    setRelVersionName(releaseConfig.versionName);
    setRelVersionCode(String(releaseConfig.versionCode));
    setRelApkUrl(releaseConfig.apkUrl);
    setRelNotes(releaseConfig.releaseNotes);
    setRelRequireUpdate(releaseConfig.requireUpdate);
  }, [releaseConfig]);

  useEffect(() => {
    if (!prefillApproval) return;
    setNewName(prefillApproval.fullName);
    setNewEmail(prefillApproval.email);
    setNewPhone(prefillApproval.phone);
  }, [prefillApproval]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingUsers(true);
      try {
        const list = await listApprovedUsers();
        if (!cancelled) setUsers(list);
      } catch {
        if (!cancelled) onNotify('error', 'Could not load approved users list.');
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onNotify]);

  async function handleSaveConfig(e: FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const saved = await saveAppAccessConfig({
        developerName: devName,
        contactEmail,
        whatsappNumber,
      });
      onConfigChange(saved);
      onNotify('success', 'Developer contact settings saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not save contact settings.');
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleGrantAccess(e: FormEvent) {
    e.preventDefault();
    if (newName.trim().length < 2) {
      onNotify('error', 'Enter the requester’s full name.');
      return;
    }
    if (!isValidEmailAddress(newEmail)) {
      onNotify('error', 'Enter a valid Google email address to grant access.');
      return;
    }
    setAdding(true);
    try {
      const saved = await upsertApprovedUser({
        fullName: newName,
        email: newEmail,
        phone: newPhone,
        notes: newNotes,
        status: 'approved',
      });
      setUsers((prev) => [saved, ...prev.filter((u) => u.email !== saved.email)]);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewNotes('');
      if (onClearPrefill) onClearPrefill();
      onNotify('success', `Granted full access to ${saved.fullName}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not approve user.');
    } finally {
      setAdding(false);
    }
  }

  async function handleQuickApprovePrefill() {
    if (!prefillApproval) return;
    setAdding(true);
    try {
      const saved = await upsertApprovedUser({
        fullName: prefillApproval.fullName,
        email: prefillApproval.email,
        phone: prefillApproval.phone,
        notes: 'Approved via request link',
        status: 'approved',
      });
      setUsers((prev) => [saved, ...prev.filter((u) => u.email !== saved.email)]);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewNotes('');
      if (onClearPrefill) onClearPrefill();
      onNotify('success', `Approved ${saved.fullName} (${saved.email})!`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not approve user.');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggleStatus(record: ApprovedUserRecord) {
    const nextStatus = record.status === 'approved' ? 'revoked' : 'approved';
    try {
      const updated = await updateApprovedUserStatus(record, nextStatus);
      setUsers((prev) => prev.map((u) => (u.email === updated.email ? updated : u)));
      onNotify(
        'info',
        nextStatus === 'approved'
          ? `Re-approved ${record.fullName}.`
          : `Revoked access for ${record.fullName}.`
      );
    } catch {
      onNotify('error', 'Could not update user access status.');
    }
  }

  async function handleRemoveUser(record: ApprovedUserRecord) {
    try {
      await deleteApprovedUser(record.email);
      setUsers((prev) => prev.filter((u) => u.email !== record.email));
      onNotify('info', `Removed ${record.email}.`);
    } catch {
      onNotify('error', 'Could not remove user.');
    }
  }

  async function handleSaveRelease(andNotify: boolean) {
    const parsedCode = Math.round(Number(relVersionCode));
    if (!Number.isInteger(parsedCode) || parsedCode < 1 || parsedCode > 1000000) {
      onNotify('error', 'Enter a valid build number (1 or higher).');
      return;
    }
    if (!relVersionName.trim()) {
      onNotify('error', 'Enter a version name such as 1.0.8.');
      return;
    }
    setSavingRelease(true);
    try {
      const saved = await saveAppReleaseConfig({
        versionCode: parsedCode,
        versionName: relVersionName,
        apkUrl: relApkUrl,
        releaseNotes: relNotes,
        requireUpdate: relRequireUpdate,
      });
      onReleaseConfigChange(saved);

      if (andNotify) {
        const messageBody =
          saved.releaseNotes.trim() ||
          `A new version of TestForge by Hf (v${saved.versionName}) is available. Please update to keep using all extra features.`;
        await createAdminNote({
          title: `New App Update: v${saved.versionName}`,
          message: messageBody,
          authorName: config.developerName || 'Hf',
          apkUrl: saved.apkUrl,
          versionName: saved.versionName,
        });
        onNotify('success', `Release v${saved.versionName} saved and sent to all users!`);
      } else {
        onNotify('success', `Release v${saved.versionName} (Build #${saved.versionCode}) saved.`);
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not save release settings.');
    } finally {
      setSavingRelease(false);
    }
  }

  async function handlePublishNote(e: FormEvent) {
    e.preventDefault();
    if (!noteTitle.trim()) {
      onNotify('error', 'Enter a short title for the note.');
      return;
    }
    if (!noteMessage.trim()) {
      onNotify('error', 'Write the note message you want to share with all users.');
      return;
    }
    setSendingNote(true);
    try {
      await createAdminNote({
        title: noteTitle,
        message: noteMessage,
        authorName: config.developerName || 'Hf',
        apkUrl: noteApkUrl,
        versionName: noteVersionName,
      });
      setNoteTitle('');
      setNoteMessage('');
      setNoteApkUrl('');
      setNoteVersionName('');
      onNotify('success', 'Note shared! All users will receive a notification.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not send note.');
    } finally {
      setSendingNote(false);
    }
  }

  async function handleDeleteNote(noteId: string) {
    try {
      await deleteAdminNote(noteId);
      onNotify('info', 'Note deleted.');
    } catch {
      onNotify('error', 'Could not delete note.');
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6">
      <div className="pb-4 sm:pb-5 border-b border-slate-200 space-y-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
          <ShieldCheck className="w-4 h-4" />
          Developer Admin Panel
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          User Approvals &amp; Access
        </h1>
        <p className="text-sm text-slate-600">
          Control who can create tests, manage projects, and save records in TestForge by Hf.
          Unapproved visitors can always join shared tests via link or code.
        </p>
      </div>

      {prefillApproval && (
        <section className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Pending Approval Request
            </p>
            <p className="font-display text-base font-semibold text-slate-900 truncate">
              {prefillApproval.fullName}
            </p>
            <p className="text-xs font-mono text-slate-700 truncate">
              {prefillApproval.email}
              {prefillApproval.phone ? ` · ${prefillApproval.phone}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleQuickApprovePrefill}
              disabled={adding}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-xl hover:bg-emerald-800 transition-colors disabled:opacity-60"
            >
              {adding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Approve Now
            </button>
            {onClearPrefill && (
              <button
                type="button"
                onClick={onClearPrefill}
                className="min-h-[42px] px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
              >
                Dismiss
              </button>
            )}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Developer Contact Routing Settings */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Request Destination
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Where WhatsApp and email permission requests are sent.
            </p>
          </div>

          <form onSubmit={handleSaveConfig} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Developer Name
              </label>
              <input
                type="text"
                maxLength={80}
                value={devName}
                onChange={(e) => setDevName(e.target.value)}
                placeholder="Hf"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                Your WhatsApp Number (with country code)
              </label>
              <input
                type="tel"
                maxLength={25}
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="e.g. +92 300 1234567"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                <Mail className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Your Contact Email
              </label>
              <input
                type="email"
                maxLength={160}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="mh1751777@gmail.com"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
              />
            </div>

            <button
              type="submit"
              disabled={savingConfig}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
            >
              {savingConfig ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Contact Details
            </button>
          </form>
        </section>

        {/* Grant Access Form */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Approve a User
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              When someone sends you a WhatsApp or email request, add their Google email here to
              unlock all features immediately.
            </p>
          </div>

          <form onSubmit={handleGrantAccess} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Student full name"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Google Sign-In Email
                </label>
                <input
                  type="email"
                  maxLength={160}
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="student@gmail.com"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone / WhatsApp (optional)
                </label>
                <input
                  type="tel"
                  maxLength={30}
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="e.g. Batch 2026 / Chemistry"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={adding}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-xl hover:bg-emerald-800 transition-colors disabled:opacity-60"
            >
              {adding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              Grant Access
            </button>
          </form>
        </section>
      </div>

      {/* Approved Users List */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Managed Users ({users.length})
          </h2>
        </div>

        {loadingUsers ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No approved users yet. Add a Google email above once you receive a permission request.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {users.map((record) => {
              const isApproved = record.status === 'approved';
              return (
                <div
                  key={record.email}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900">
                        {record.fullName}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          isApproved ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {isApproved ? 'Approved' : 'Revoked'}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-600 truncate">{record.email}</p>
                    {(record.phone || record.notes) && (
                      <p className="text-xs text-slate-500 truncate">
                        {[record.phone, record.notes].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(record)}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        isApproved
                          ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100'
                          : 'text-emerald-800 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      {isApproved ? (
                        <>
                          <Ban className="w-3.5 h-3.5" />
                          Revoke
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Re-approve
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveUser(record)}
                      aria-label={`Remove ${record.email}`}
                      className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* App Version & Mandatory Update Control */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                App Version &amp; Mandatory Update
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                When you install a newer build on this admin device, it automatically updates the
                latest version. Outdated users keep Shared Test Join unlocked while extra features
                pause until they update.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 shrink-0">
            Admin build: v{APP_VERSION_NAME} (#{APP_VERSION_CODE})
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Latest Version Name
            </label>
            <input
              type="text"
              maxLength={40}
              value={relVersionName}
              onChange={(e) => setRelVersionName(e.target.value)}
              placeholder="e.g. 1.0.8"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Latest Build Number (versionCode)
            </label>
            <input
              type="number"
              min={1}
              max={1000000}
              value={relVersionCode}
              onChange={(e) => setRelVersionCode(e.target.value)}
              placeholder="e.g. 8"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
            <ArrowDownToLine className="w-3.5 h-3.5 text-[#1D4ED8]" />
            New APK Download Link (https://...)
          </label>
          <input
            type="url"
            maxLength={600}
            value={relApkUrl}
            onChange={(e) => setRelApkUrl(e.target.value)}
            placeholder="https://github.com/malikhaheer/testforge-by-hf/actions or Google Drive link"
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Update Notes (shown to outdated users)
          </label>
          <textarea
            rows={2}
            maxLength={1000}
            value={relNotes}
            onChange={(e) => setRelNotes(e.target.value)}
            placeholder="Describe what is new in this version..."
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8] resize-y"
          />
        </div>

        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={relRequireUpdate}
            onChange={(e) => setRelRequireUpdate(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[#1D4ED8] rounded"
          />
          <span className="text-xs text-slate-700 leading-relaxed">
            Require users on older builds to update before accessing Studio, Projects, Library,
            and Records (Shared Test Join and Settings stay unlocked).
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={savingRelease}
            onClick={() => handleSaveRelease(false)}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-60"
          >
            {savingRelease ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Release
          </button>
          <button
            type="button"
            disabled={savingRelease}
            onClick={() => handleSaveRelease(true)}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
          >
            {savingRelease ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Save &amp; Notify All Users
          </button>
        </div>
      </section>

      {/* Send Note to All Users */}
      <section className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Send Note &amp; APK Link to All Users
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Publish an announcement or share a new APK download link. Every user gets a
              notification in-app and on their device when notifications are allowed.
            </p>
          </div>
        </div>

        <form onSubmit={handlePublishNote} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Note Title</label>
            <input
              type="text"
              maxLength={120}
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="e.g. New Mock Test Added / Update v1.0.8 Ready"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
            <textarea
              rows={3}
              maxLength={1500}
              value={noteMessage}
              onChange={(e) => setNoteMessage(e.target.value)}
              placeholder="Write your note for all TestForge by Hf users..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8] resize-y"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                <ArrowDownToLine className="w-3.5 h-3.5 text-[#1D4ED8]" />
                APK Download Link (optional, https://...)
              </label>
              <input
                type="url"
                maxLength={600}
                value={noteApkUrl}
                onChange={(e) => setNoteApkUrl(e.target.value)}
                placeholder="https://... direct APK link"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Version (optional)
              </label>
              <input
                type="text"
                maxLength={40}
                value={noteVersionName}
                onChange={(e) => setNoteVersionName(e.target.value)}
                placeholder="e.g. 1.0.8"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={sendingNote}
            className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#1D4ED8] rounded-xl hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
          >
            {sendingNote ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Send Note &amp; Notify All
          </button>
        </form>

        {adminNotes.length > 0 && (
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Published Notes ({adminNotes.length})
            </h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {adminNotes.map((note) => {
                const safeApk = isSafeHttpsUrl(note.apkUrl) ? note.apkUrl : '';
                return (
                  <div
                    key={note.id}
                    className="px-4 py-3 flex items-start justify-between gap-3 bg-slate-50/60"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-slate-900">{note.title}</p>
                        {note.versionName && (
                          <span className="text-[11px] font-mono text-[#1D4ED8]">
                            v{note.versionName}
                          </span>
                        )}
                        {note.createdAt && (
                          <span className="text-[11px] text-slate-400">
                            {note.createdAt.toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 whitespace-pre-wrap break-words leading-relaxed">
                        {note.message}
                      </p>
                      {safeApk && (
                        <a
                          href={safeApk}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                        >
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                          Download APK
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      aria-label={`Delete note ${note.title}`}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
