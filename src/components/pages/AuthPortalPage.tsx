import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { validateLoginPayload, validateSignUpPayload } from '../../../shared/validation';
import { useLanguage } from '../../i18n/useLanguage';
import { ApiClientError, apiClient } from '../../services/apiClient';
import type { UserAccount } from '../../types/domain';

interface AuthPortalPageProps {
  onAuthenticated: (user: UserAccount) => void;
}

type AuthMode = 'login' | 'signup' | 'bootstrap';

export function AuthPortalPage({ onAuthenticated }: AuthPortalPageProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>('login');
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .getBootstrapStatus()
      .then((res) => {
        if (active) {
          setNeedsBootstrap(res.needsAdminBootstrap);
        }
      })
      .catch(() => {
        // Ignore transient bootstrap check failures
      });
    return () => {
      active = false;
    };
  }, []);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
  };

  const resolveErrorText = (err: unknown): string => {
    if (err instanceof ApiClientError) {
      if (err.code === 'VALIDATION_ERROR' && err.issues && err.issues.length > 0) {
        const firstCode = err.issues[0].code;
        return t.auth.validation[firstCode] ?? err.issues[0].message;
      }
      if (err.code && t.auth.errors[err.code]) {
        return t.auth.errors[err.code];
      }
      return err.message || t.auth.errors.DEFAULT;
    }
    return t.auth.errors.DEFAULT;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    if (mode === 'login') {
      const check = validateLoginPayload({ email, password });
      if (!check.valid) {
        const code = check.issues[0]?.code ?? 'DEFAULT';
        setErrorMessage(t.auth.validation[code] ?? t.auth.errors.DEFAULT);
        return;
      }
    } else {
      const check = validateSignUpPayload({
        full_name: fullName,
        email,
        phone,
        password,
      });
      if (!check.valid) {
        const code = check.issues[0]?.code ?? 'DEFAULT';
        setErrorMessage(t.auth.validation[code] ?? t.auth.errors.DEFAULT);
        return;
      }
    }

    setSubmitting(true);
    try {
      let response: { user: UserAccount };
      if (mode === 'login') {
        response = await apiClient.login({ email, password });
      } else if (mode === 'bootstrap') {
        response = await apiClient.bootstrapAdmin({
          full_name: fullName,
          email,
          phone,
          password,
        });
      } else {
        response = await apiClient.signUp({
          full_name: fullName,
          email,
          phone,
          password,
        });
      }
      onAuthenticated(response.user);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'BOOTSTRAP_ALREADY_COMPLETED') {
        setNeedsBootstrap(false);
        setMode('login');
      }
      setErrorMessage(resolveErrorText(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="space-y-1.5">
          <h2 className="text-2xl font-bold text-[#102A43]">{t.auth.pageTitle}</h2>
          <p className="text-sm text-slate-600 leading-relaxed">{t.auth.pageSubtitle}</p>
        </div>

        <div
          role="tablist"
          aria-label={t.auth.pageTitle}
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#F5F8F6] border border-slate-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-[#087A4B] text-white'
                : 'text-[#102A43] hover:text-[#064E3B]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t.auth.signInTab}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => switchMode('signup')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
              mode === 'signup'
                ? 'bg-[#087A4B] text-white'
                : 'text-[#102A43] hover:text-[#064E3B]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t.auth.signUpTab}</span>
          </button>

          {needsBootstrap && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'bootstrap'}
              onClick={() => switchMode('bootstrap')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                mode === 'bootstrap'
                  ? 'bg-[#102A43] text-white'
                  : 'text-[#102A43] hover:text-[#064E3B]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.auth.bootstrapTab}</span>
            </button>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {mode !== 'login' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-semibold text-[#102A43] mb-1.5"
                >
                  {t.auth.fullNameLabel}
                </label>
                <input
                  id="auth-fullname"
                  name="full_name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t.auth.fullNamePlaceholder}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-phone"
                  className="block text-xs font-semibold text-[#102A43] mb-1.5"
                >
                  {t.auth.phoneLabel}
                </label>
                <input
                  id="auth-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.auth.phonePlaceholder}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm font-mono-tabular text-[#102A43] focus:outline-none focus:border-[#087A4B]"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {t.auth.emailLabel}
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.auth.emailPlaceholder}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-[#102A43] mb-1.5"
              >
                {t.auth.passwordLabel}
              </label>
              <input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.auth.passwordPlaceholder}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-[#F5F8F6] text-sm text-[#102A43] focus:outline-none focus:border-[#087A4B]"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center h-10 px-5 rounded-lg bg-[#087A4B] hover:bg-[#064E3B] text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {submitting
                ? t.auth.submittingBtn
                : mode === 'login'
                  ? t.auth.signInBtn
                  : mode === 'bootstrap'
                    ? t.auth.bootstrapBtn
                    : t.auth.signUpBtn}
            </button>
          </div>
        </form>

        <div className="pt-4 border-t border-slate-200 text-xs text-slate-600 leading-relaxed">
          {mode === 'bootstrap' ? t.auth.bootstrapNotice : t.auth.citizenRoleRuleNotice}
        </div>
      </section>
    </div>
  );
}
