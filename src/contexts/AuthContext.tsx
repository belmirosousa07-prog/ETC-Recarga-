import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { ADMIN_EMAIL } from '../lib/constants';
import { auth, db, googleProvider, testConnection } from '../lib/firebase';
import { checkIsAdminDoc, upsertUserProfile } from '../lib/firestoreService';
import { sanitizeId } from '../lib/formatters';
import { MasterSessionInfo, UserProfile } from '../types';

export interface MasterStatusInfo {
  configured: boolean;
  source: 'env' | 'claimed' | 'unconfigured';
  needsSetup: boolean;
  authorizedEmailHint: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  isAccountRestricted: boolean;
  authReady: boolean;
  authLoading: boolean;
  cooldownSeconds: number;
  masterSessionToken: string | null;
  masterSession: MasterSessionInfo | null;
  masterStatus: MasterStatusInfo | null;
  masterAuthSource: 'env' | 'claimed' | 'unconfigured';
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: (next: Partial<UserProfile>) => void;
  refreshMasterStatus: () => Promise<MasterStatusInfo | null>;
  setupMasterCredentials: (email: string, password: string, accessCode: string) => Promise<MasterSessionInfo>;
  loginMaster: (email: string, password: string, accessCode: string) => Promise<MasterSessionInfo>;
  logoutMaster: () => Promise<void>;
  fetchMasterSessions: () => Promise<MasterSessionInfo[]>;
  revokeMasterSession: (sessionId: string) => Promise<void>;
  revokeOtherMasterSessions: () => Promise<number>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const MAX_ATTEMPTS = 5;
const COOLDOWN_SEC = 30;

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: string }).code)
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Janela de autenticação fechada antes de concluir.';
    case 'auth/cancelled-popup-request':
      return 'Pedido de autenticação cancelado.';
    case 'auth/operation-not-allowed':
      return 'O método de email e palavra-passe ainda precisa de ser ativado na Consola Firebase (Authentication → Sign-in method). Usa "Entrar com Google" imediatamente.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email ou palavra-passe incorretos.';
    case 'auth/email-already-in-use':
      return 'Já existe uma conta registada com este email.';
    case 'auth/weak-password':
      return 'A palavra-passe deve ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Insere um endereço de email válido.';
    case 'auth/too-many-requests':
      return 'Demasiadas tentativas falhadas. Aguarda alguns minutos e tenta novamente.';
    case 'auth/network-request-failed':
      return 'Falha de ligação. Verifica a tua internet e tenta novamente.';
    default:
      return error instanceof Error ? error.message : 'Ocorreu um erro de autenticação.';
  }
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPrimaryAdmin, setIsPrimaryAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  // Master 3-factor server session kept strictly in JS memory (never localStorage/sessionStorage)
  const [masterSessionToken, setMasterSessionToken] = useState<string | null>(null);
  const [masterSession, setMasterSession] = useState<MasterSessionInfo | null>(null);
  const [masterStatus, setMasterStatus] = useState<MasterStatusInfo | null>(null);
  const [masterAuthSource, setMasterAuthSource] = useState<'env' | 'claimed' | 'unconfigured'>('unconfigured');

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    if (!cooldownUntil) {
      setCooldownSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownSeconds(remaining);
      if (remaining === 0) {
        setCooldownUntil(0);
        setFailedAttempts(0);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  useEffect(() => {
    let profileUnsub: (() => void) | null = null;
    const authUnsub = onAuthStateChanged(auth, async (nextUser) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }
      setUser(nextUser);
      if (nextUser) {
        const verifiedBootstrappedAdmin =
          nextUser.emailVerified === true &&
          nextUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
        setIsPrimaryAdmin(verifiedBootstrappedAdmin);
        const adminDocExists = await checkIsAdminDoc(nextUser.uid);
        setIsAdmin(verifiedBootstrappedAdmin || adminDocExists);
        try {
          const synced = await upsertUserProfile({
            uid: nextUser.uid,
            displayName: nextUser.displayName || nextUser.email?.split('@')[0] || 'Cliente ETC',
            email: nextUser.email || '',
          });
          setProfile(synced);
        } catch {
          setProfile({
            uid: nextUser.uid,
            displayName: nextUser.displayName || 'Cliente ETC',
            email: nextUser.email || '',
            phone: '',
            role: verifiedBootstrappedAdmin || adminDocExists ? 'admin' : 'customer',
            accountStatus: 'active',
          });
        }

        // Real-time listener for instant suspension/blocking detection
        const safeUid = sanitizeId(nextUser.uid);
        profileUnsub = onSnapshot(
          doc(db, 'users', safeUid),
          (snap) => {
            if (snap.exists()) {
              setProfile({ ...(snap.data() as UserProfile), uid: snap.id });
            }
          },
          () => {
            // Silently ignore transient listener errors on profile
          }
        );
      } else {
        setIsAdmin(false);
        setIsPrimaryAdmin(false);
        setProfile(null);
      }
      setAuthReady(true);
    });
    return () => {
      if (profileUnsub) profileUnsub();
      authUnsub();
    };
  }, []);

  const refreshMasterStatus = useCallback(async (): Promise<MasterStatusInfo | null> => {
    try {
      const res = await fetch('/api/master/status', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = (await res.json()) as MasterStatusInfo;
      setMasterStatus(data);
      setMasterAuthSource(data.source);
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    void refreshMasterStatus();
  }, [refreshMasterStatus]);

  // Periodically verify active Master session in case it was revoked remotely
  useEffect(() => {
    if (!masterSessionToken) return;
    const interval = window.setInterval(async () => {
      try {
        const res = await fetch('/api/master/verify', {
          headers: { Authorization: `Bearer ${masterSessionToken}` },
        });
        if (!res.ok) {
          setMasterSessionToken(null);
          setMasterSession(null);
        } else {
          const data = (await res.json()) as { session?: MasterSessionInfo };
          if (data.session) setMasterSession(data.session);
        }
      } catch {
        // Ignore transient network errors
      }
    }, 60000);
    return () => window.clearInterval(interval);
  }, [masterSessionToken]);

  const setupMasterCredentials = useCallback(
    async (email: string, password: string, accessCode: string): Promise<MasterSessionInfo> => {
      const res = await fetch('/api/master/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, accessCode }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        throw new Error(String(data.error || 'Falha ao configurar credenciais administrativas.'));
      }
      const token = String(data.token || '');
      const session = data.session as MasterSessionInfo;
      setMasterSessionToken(token);
      setMasterSession(session);
      setMasterAuthSource('claimed');
      setMasterStatus((prev) =>
        prev ? { ...prev, configured: true, source: 'claimed', needsSetup: false } : prev
      );
      return session;
    },
    []
  );

  const loginMaster = useCallback(
    async (email: string, password: string, accessCode: string): Promise<MasterSessionInfo> => {
      const res = await fetch('/api/master/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, accessCode }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        if (data.needsSetup) {
          void refreshMasterStatus();
        }
        throw new Error(String(data.error || 'Credenciais administrativas inválidas.'));
      }
      const token = String(data.token || '');
      const session = data.session as MasterSessionInfo;
      setMasterSessionToken(token);
      setMasterSession(session);
      if (data.source === 'env' || data.source === 'claimed') {
        setMasterAuthSource(data.source);
      }
      return session;
    },
    [refreshMasterStatus]
  );

  const logoutMaster = useCallback(async () => {
    const token = masterSessionToken;
    setMasterSessionToken(null);
    setMasterSession(null);
    if (!token) return;
    try {
      await fetch('/api/master/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Already cleared locally
    }
  }, [masterSessionToken]);

  const fetchMasterSessions = useCallback(async (): Promise<MasterSessionInfo[]> => {
    if (!masterSessionToken) return [];
    const res = await fetch('/api/master/sessions', {
      headers: { Authorization: `Bearer ${masterSessionToken}` },
      cache: 'no-store',
    });
    if (res.status === 401) {
      setMasterSessionToken(null);
      setMasterSession(null);
      throw new Error('Sessão administrativa expirada ou encerrada remotamente.');
    }
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(String(data.error || 'Erro ao carregar sessões ativas.'));
    }
    return Array.isArray(data.sessions) ? (data.sessions as MasterSessionInfo[]) : [];
  }, [masterSessionToken]);

  const revokeMasterSession = useCallback(
    async (sessionId: string): Promise<void> => {
      if (!masterSessionToken) return;
      const res = await fetch(`/api/master/sessions/${encodeURIComponent(sessionId)}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${masterSessionToken}` },
      });
      if (res.status === 401) {
        setMasterSessionToken(null);
        setMasterSession(null);
        throw new Error('Sessão administrativa expirada ou encerrada.');
      }
      if (!res.ok) {
        const data = await parseJsonSafe(res);
        throw new Error(String(data.error || 'Erro ao revogar sessão.'));
      }
      if (masterSession?.id === sessionId) {
        setMasterSessionToken(null);
        setMasterSession(null);
      }
    },
    [masterSessionToken, masterSession]
  );

  const revokeOtherMasterSessions = useCallback(async (): Promise<number> => {
    if (!masterSessionToken) return 0;
    const res = await fetch('/api/master/sessions/revoke-others', {
      method: 'POST',
      headers: { Authorization: `Bearer ${masterSessionToken}` },
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(String(data.error || 'Erro ao encerrar outras sessões.'));
    }
    return Number(data.revokedCount || 0);
  }, [masterSessionToken]);

  const recordFailure = useCallback(() => {
    setFailedAttempts((prev) => {
      const next = prev + 1;
      if (next >= MAX_ATTEMPTS) {
        setCooldownUntil(Date.now() + COOLDOWN_SEC * 1000);
      }
      return next;
    });
  }, []);

  const ensureNotRateLimited = useCallback(() => {
    if (cooldownUntil > Date.now()) {
      const secs = Math.ceil((cooldownUntil - Date.now()) / 1000);
      throw new Error(`Limite temporário atingido. Aguarda ${secs} segundos antes de tentar novamente.`);
    }
  }, [cooldownUntil]);

  const signInWithGoogle = useCallback(async () => {
    ensureNotRateLimited();
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setFailedAttempts(0);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }, [ensureNotRateLimited]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      ensureNotRateLimited();
      setAuthLoading(true);
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setFailedAttempts(0);
      } catch (err) {
        recordFailure();
        throw new Error(mapFirebaseAuthError(err));
      } finally {
        setAuthLoading(false);
      }
    },
    [ensureNotRateLimited, recordFailure]
  );

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      ensureNotRateLimited();
      setAuthLoading(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 120) });
        }
        setFailedAttempts(0);
      } catch (err) {
        recordFailure();
        throw new Error(mapFirebaseAuthError(err));
      } finally {
        setAuthLoading(false);
      }
    },
    [ensureNotRateLimited, recordFailure]
  );

  const resetPassword = useCallback(async (email: string) => {
    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthLoading(true);
    try {
      await logoutMaster();
      await signOut(auth);
    } finally {
      setAuthLoading(false);
    }
  }, [logoutMaster]);

  const refreshProfile = useCallback((next: Partial<UserProfile>) => {
    setProfile((prev) => (prev ? { ...prev, ...next } : prev));
  }, []);

  const isAccountRestricted =
    profile?.accountStatus === 'suspended' || profile?.accountStatus === 'blocked';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        isPrimaryAdmin,
        isAccountRestricted,
        authReady,
        authLoading,
        cooldownSeconds,
        masterSessionToken,
        masterSession,
        masterStatus,
        masterAuthSource,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resetPassword,
        logout,
        refreshProfile,
        refreshMasterStatus,
        setupMasterCredentials,
        loginMaster,
        logoutMaster,
        fetchMasterSessions,
        revokeMasterSession,
        revokeOtherMasterSessions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
