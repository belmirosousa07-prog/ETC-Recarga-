import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { ADMIN_EMAIL } from '../lib/constants';
import { AppView } from '../types';

interface MasterLoginViewProps {
  onNavigate: (view: AppView) => void;
}

export function MasterLoginView({ onNavigate }: MasterLoginViewProps) {
  const {
    user,
    isAdmin,
    authLoading,
    masterSessionToken,
    masterStatus,
    masterAuthSource,
    refreshMasterStatus,
    setupMasterCredentials,
    loginMaster,
    signInWithGoogle,
    logoutMaster,
  } = useAuth();
  const { pushToast } = useStore();

  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loadingStatus, setLoadingStatus] = useState(true);

  useEffect(() => {
    let active = true;
    void refreshMasterStatus().finally(() => {
      if (active) setLoadingStatus(false);
    });
    return () => {
      active = false;
    };
  }, [refreshMasterStatus]);

  useEffect(() => {
    if (masterSessionToken && user && isAdmin) {
      onNavigate('admin');
    }
  }, [masterSessionToken, user, isAdmin, onNavigate]);

  const needsSetup = Boolean(masterStatus?.needsSetup);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !password || !accessCode.trim()) {
      setErrorMsg('Preenche o email autorizado, a palavra-passe e o código de acesso.');
      return;
    }

    if (needsSetup) {
      if (password.length < 8) {
        setErrorMsg('A palavra-passe administrativa deve ter pelo menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As palavras-passe não coincidem.');
        return;
      }
      if (accessCode.trim().length < 4) {
        setErrorMsg('O código de acesso deve ter pelo menos 4 caracteres.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (needsSetup) {
        await setupMasterCredentials(email.trim(), password, accessCode.trim());
        pushToast({
          type: 'success',
          title: 'Credenciais Master configuradas',
          description: 'Sessão administrativa validada no servidor.',
        });
      } else {
        await loginMaster(email.trim(), password, accessCode.trim());
        pushToast({
          type: 'success',
          title: 'Autenticação de 3 fatores concluída',
          description: 'Acesso ao Painel Master autorizado pelo servidor.',
        });
      }
      setPassword('');
      setConfirmPassword('');
      setAccessCode('');
      if (user && isAdmin) {
        onNavigate('admin');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Falha na autenticação administrativa.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleComplete = async () => {
    setErrorMsg('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao iniciar sessão Google.');
    }
  };

  return (
    <section className="max-w-lg mx-auto px-4 sm:px-6 py-10 md:py-16 animate-view-in">
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-cyan-300 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Voltar à loja
      </button>

      <div className="rounded-2xl bg-[#071024] border border-cyan-400/25 p-6 sm:p-8 shadow-2xl shadow-blue-950/50 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 w-56 h-56 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none"
        />

        <div className="relative">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-electric-500/30 to-cyan-500/20 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wider uppercase text-cyan-300">
                Acesso Exclusivo · Painel Master
              </p>
              <h1 className="font-display text-2xl font-bold text-white leading-tight">
                Entrar como Administrador
              </h1>
            </div>
          </div>

          {loadingStatus ? (
            <div className="py-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400 mx-auto" />
              <p className="text-xs text-slate-400 mt-3">
                A verificar estado de segurança do servidor...
              </p>
            </div>
          ) : masterSessionToken && (!user || !isAdmin) ? (
            <div className="space-y-5">
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-100 leading-relaxed">
                  <p className="font-semibold text-emerald-200 mb-1">
                    Passo 1 concluído: 3 fatores validados no servidor
                  </p>
                  <p>
                    Agora conclui o passo 2 autenticando a tua conta Google verificada de administrador ({ADMIN_EMAIL}) para aceder aos dados protegidos em tempo real.
                  </p>
                </div>
              </div>

              {user && !isAdmin && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5 text-xs text-rose-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                  <span>
                    A conta atual ({user.email}) não possui permissões administrativas. Inicia sessão com uma conta autorizada.
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleGoogleComplete()}
                className="btn-tactile w-full h-11 rounded-xl bg-white hover:bg-slate-100 text-[#040915] font-semibold text-sm flex items-center justify-center gap-2.5 disabled:opacity-50"
              >
                {authLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                )}
                <span>Confirmar identidade Google ({ADMIN_EMAIL})</span>
              </button>

              <button
                type="button"
                onClick={() => void logoutMaster()}
                className="w-full h-10 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.05]"
              >
                Encerrar sessão Master atual
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {needsSetup ? (
                <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-3.5 text-xs text-amber-100 leading-relaxed flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-amber-200 mb-0.5">
                      Configuração Inicial Única
                    </p>
                    <p>
                      As variáveis <code className="font-mono text-amber-200">ADMIN_PASSWORD</code> e{' '}
                      <code className="font-mono text-amber-200">ADMIN_ACCESS_CODE</code> ainda não foram definidas nos segredos do servidor. Define-as agora para este ambiente ou configura-as permanentemente em Settings → Secrets.
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">
                  Validação segura de 3 fatores no servidor com proteção contra tentativas excessivas (5 tentativas / 15 min). A sessão é mantida apenas em memória e pode ser encerrada remotamente.
                  {masterAuthSource === 'claimed' && (
                    <span className="block mt-1.5 text-amber-300/90">
                      Credenciais temporárias em memória ativas neste arranque do servidor.
                    </span>
                  )}
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Email autorizado do administrador
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="username"
                    placeholder={ADMIN_EMAIL}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#040915] border border-white/[0.14] focus:border-cyan-400 text-sm text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {needsSetup ? 'Definir palavra-passe administrativa' : 'Palavra-passe administrativa'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={needsSetup ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    placeholder={needsSetup ? 'Mínimo 8 caracteres' : '••••••••'}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#040915] border border-white/[0.14] focus:border-cyan-400 text-sm text-white outline-none"
                  />
                </div>
              </div>

              {needsSetup && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Confirmar palavra-passe administrativa
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Repete a palavra-passe"
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#040915] border border-white/[0.14] focus:border-cyan-400 text-sm text-white outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {needsSetup ? 'Definir código de acesso administrativo' : 'Código de acesso administrativo'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={needsSetup ? 4 : 1}
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value)}
                    autoComplete="one-time-code"
                    placeholder={needsSetup ? 'Mínimo 4 caracteres' : 'Código secreto'}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#040915] border border-white/[0.14] focus:border-cyan-400 text-sm text-white font-mono outline-none"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5 text-xs text-rose-200 leading-relaxed">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-tactile w-full h-12 rounded-xl bg-gradient-to-r from-electric-500 to-cyan-500 hover:from-electric-400 hover:to-cyan-400 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>
                  {needsSetup
                    ? 'Configurar e entrar no Painel Master'
                    : 'Validar e entrar no Painel Master'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
