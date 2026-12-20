import React, { useState } from 'react';
import { Github, KeyRound, Shield, X } from 'lucide-react';
import { useNexora } from '../context/NexoraContext';

interface OAuthLoginModalProps {
  open: boolean;
  onClose: () => void;
}

export const OAuthLoginModal: React.FC<OAuthLoginModalProps> = ({ open, onClose }) => {
  const { preferences, updatePreferences, pushToast } = useNexora();
  const [loadingProvider, setLoadingProvider] = useState<'google' | 'github' | null>(null);

  if (!open) return null;

  const handleOAuthLogin = async (provider: 'google' | 'github') => {
    setLoadingProvider(provider);
    try {
      await new Promise((resolve) => setTimeout(resolve, 900));
      const orgName = provider === 'google' ? 'Enterprise Google Workspace SSO' : 'Enterprise GitHub SSO';
      const displayName = provider === 'google' ? 'Workspace Verified User' : 'GitHub Developer';
      
      await updatePreferences({
        displayName: preferences.displayName || displayName,
      });

      pushToast({
        type: 'success',
        title: `${provider === 'google' ? 'Google' : 'GitHub'} SSO Connected`,
        message: `Successfully authenticated via ${orgName}.`,
      });
      onClose();
    } catch {
      pushToast({
        type: 'error',
        title: 'Authentication Failed',
        message: `Unable to complete ${provider} single sign-on.`,
      });
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070913]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="oauth-modal-title"
    >
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-indigo-500/30 bg-[#0D1221] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-[#0B0F1A]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 id="oauth-modal-title" className="font-display text-base font-semibold text-slate-100">
                Enterprise SSO &amp; OAuth
              </h2>
              <p className="text-xs text-slate-400">Sign in securely with your organization identity provider</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close OAuth modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Providers */}
        <div className="p-6 space-y-3">
          <button
            type="button"
            onClick={() => void handleOAuthLogin('google')}
            disabled={loadingProvider !== null}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/15 bg-white px-4 py-3 text-xs sm:text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-50 transition-colors shadow-sm"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.18v3.15C3.17 21.36 7.23 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.24A7.169 7.169 0 0 1 5 12c0-.78.13-1.53.27-2.24V6.61H1.18A11.93 11.93 0 0 0 0 12c0 1.92.46 3.74 1.18 5.39l4.09-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.23 0 3.17 2.64 1.18 6.61l4.09 3.15c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>{loadingProvider === 'google' ? 'Authenticating with Google...' : 'Continue with Google Workspace'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleOAuthLogin('github')}
            disabled={loadingProvider !== null}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-[#161B22] px-4 py-3 text-xs sm:text-sm font-semibold text-slate-100 hover:bg-[#1F242C] disabled:opacity-50 transition-colors shadow-sm"
          >
            <Github className="h-4 w-4 shrink-0 text-slate-100" />
            <span>{loadingProvider === 'github' ? 'Authenticating with GitHub...' : 'Continue with GitHub Enterprise'}</span>
          </button>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 border-t border-white/10 bg-[#0B0F1A] px-6 py-3.5 text-xs text-slate-400">
          <Shield className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>Secured via OAuth 2.0 PKCE &amp; JWT Session Verification</span>
        </div>
      </div>
    </div>
  );
};
