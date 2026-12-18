import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  LogOut,
  MessageCircle,
  Package,
  Save,
  ShieldCheck,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { STATUS_META } from '../lib/constants';
import {
  cancelCustomerOrder,
  fetchCustomerOrders,
  fetchOrderDetails,
  updateUserProfile,
  uploadOrderReceipt,
} from '../lib/firestoreService';
import { ReceiptPreviewModal } from './ReceiptPreviewModal';
import {
  buildWhatsAppOrderUrl,
  formatDateTimePt,
  formatFileSize,
  formatKz,
  validateFileForReceipt,
} from '../lib/formatters';
import {
  AppView,
  OrderHistoryEntry,
  OrderItem,
  OrderReceipt,
  OrderRecord,
} from '../types';

interface AccountViewProps {
  onNavigate: (view: AppView) => void;
}

export function AccountView({ onNavigate }: AccountViewProps) {
  const {
    user,
    profile,
    isAdmin,
    isAccountRestricted,
    authReady,
    authLoading,
    cooldownSeconds,
    signInWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
    logout,
    refreshProfile,
  } = useAuth();
  const { settings, pushToast } = useStore();

  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  // Profile edit
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Orders
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [orderDetails, setOrderDetails] = useState<{
    items: OrderItem[];
    history: OrderHistoryEntry[];
    receipts: OrderReceipt[];
  } | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<OrderReceipt | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setEditName(profile.displayName || '');
      setEditPhone(profile.phone || '');
    }
  }, [profile]);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    setLoadingOrders(true);
    try {
      const list = await fetchCustomerOrders(user.uid);
      setOrders(list);
    } catch {
      setOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  }, [user]);

  useEffect(() => {
    if (authReady && user) {
      void loadOrders();
    } else {
      setOrders([]);
    }
  }, [authReady, user, loadOrders]);

  const openOrder = async (order: OrderRecord) => {
    setSelectedOrder(order);
    setOrderDetails(null);
    setLoadingDetails(true);
    try {
      const details = await fetchOrderDetails(order.id);
      setOrderDetails(details);
    } catch {
      pushToast({ type: 'error', title: 'Erro ao carregar detalhes da encomenda' });
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleReceiptUploadInAccount = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedOrder || !user) return;
    const errMsg = validateFileForReceipt(file);
    if (errMsg) {
      pushToast({ type: 'error', title: 'Comprovativo inválido', description: errMsg });
      e.target.value = '';
      return;
    }
    setUploadingReceipt(true);
    try {
      await uploadOrderReceipt({
        orderId: selectedOrder.id,
        userId: user.uid,
        userEmail: user.email || '',
        file,
        previousStatus: selectedOrder.status,
      });
      pushToast({
        type: 'success',
        title: 'Comprovativo guardado com sucesso',
        description: 'Estado atualizado para "Comprovativo recebido".',
      });
      const updated = { ...selectedOrder, status: 'Comprovativo recebido' as const, receiptUploaded: true };
      setSelectedOrder(updated);
      const [details] = await Promise.all([fetchOrderDetails(selectedOrder.id), loadOrders()]);
      setOrderDetails(details);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao enviar comprovativo',
        description: err instanceof Error ? err.message.slice(0, 140) : undefined,
      });
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    try {
      if (authTab === 'login') {
        await loginWithEmail(email, password);
        pushToast({ type: 'success', title: 'Sessão iniciada com sucesso' });
      } else if (authTab === 'register') {
        if (settings.registrationsEnabled === false) {
          setAuthError('Os novos registos estão temporariamente suspensos pela administração.');
          return;
        }
        await registerWithEmail(name, email, password);
        pushToast({ type: 'success', title: 'Conta criada com sucesso' });
      } else {
        await resetPassword(email);
        setAuthSuccess('Email de recuperação enviado. Verifica a tua caixa de entrada e spam.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erro de autenticação.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    try {
      await updateUserProfile(user.uid, { displayName: editName, phone: editPhone });
      refreshProfile({ displayName: editName, phone: editPhone });
      pushToast({ type: 'success', title: 'Perfil atualizado' });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erro ao atualizar perfil',
        description: err instanceof Error ? err.message.slice(0, 120) : undefined,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelOrder = async (order: OrderRecord) => {
    if (!user) return;
    if (!window.confirm(`Tens a certeza que queres cancelar a encomenda ${order.orderNumber}?`)) {
      return;
    }
    try {
      await cancelCustomerOrder({
        orderId: order.id,
        userId: user.uid,
        userEmail: user.email || '',
      });
      pushToast({ type: 'success', title: 'Encomenda cancelada' });
      setSelectedOrder(null);
      await loadOrders();
    } catch {
      pushToast({ type: 'error', title: 'Não foi possível cancelar a encomenda' });
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400 mx-auto" />
      </div>
    );
  }

  if (!user) {
    return (
      <section className="max-w-md mx-auto px-4 sm:px-6 py-12 md:py-16 animate-view-in">
        <div className="rounded-2xl bg-[#071024] border border-white/[0.1] p-6 sm:p-8 shadow-2xl">
          <h1 className="font-display text-2xl font-bold text-white mb-1.5">
            {authTab === 'login'
              ? 'Entrar na conta'
              : authTab === 'register'
                ? 'Criar conta'
                : 'Recuperar palavra-passe'}
          </h1>
          <p className="text-sm text-slate-400 mb-6">
            Acede ao histórico privado das tuas encomendas e acompanha cada estado em tempo real.
          </p>

          {/* Google Sign-In (Active out-of-the-box) */}
          <button
            type="button"
            disabled={authLoading || cooldownSeconds > 0}
            onClick={() => {
              setAuthError('');
              signInWithGoogle().catch((err) =>
                setAuthError(err instanceof Error ? err.message : 'Erro no login Google.')
              );
            }}
            className="btn-tactile w-full h-11 rounded-xl bg-white hover:bg-slate-100 text-[#040915] font-semibold text-sm flex items-center justify-center gap-2.5 disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continuar com Google
          </button>

          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-white/[0.1]" />
            <span className="text-xs text-slate-500">ou com email</span>
            <div className="flex-1 h-px bg-white/[0.1]" />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#040915] border border-white/[0.08] mb-5">
            {[
              { id: 'login', label: 'Login' },
              { id: 'register', label: 'Registo' },
              { id: 'reset', label: 'Recuperar' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setAuthTab(t.id as 'login' | 'register' | 'reset');
                  setAuthError('');
                  setAuthSuccess('');
                }}
                className={`h-8 rounded-lg text-xs font-medium ${
                  authTab === t.id
                    ? 'bg-electric-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {authTab === 'register' && (
              <div>
                <label className="block text-xs text-slate-300 mb-1">Nome completo</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#040915] border border-white/[0.14] text-sm text-white"
                  placeholder="O teu nome"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-300 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#040915] border border-white/[0.14] text-sm text-white"
                placeholder="nome@exemplo.com"
              />
            </div>

            {authTab !== 'reset' && (
              <div>
                <label className="block text-xs text-slate-300 mb-1">Palavra-passe</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#040915] border border-white/[0.14] text-sm text-white"
                  placeholder="Mínimo 6 caracteres"
                />
              </div>
            )}

            {authError && (
              <p className="text-xs text-rose-200 bg-rose-500/10 border border-rose-400/30 rounded-xl p-3 leading-relaxed">
                {authError}
              </p>
            )}
            {authSuccess && (
              <p className="text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-400/30 rounded-xl p-3 leading-relaxed">
                {authSuccess}
              </p>
            )}
            {cooldownSeconds > 0 && (
              <p className="text-xs text-amber-300">
                Por segurança, aguarda {cooldownSeconds}s antes de tentar novamente.
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading || cooldownSeconds > 0}
              className="btn-tactile w-full h-11 rounded-xl bg-electric-500 hover:bg-electric-400 disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {authTab === 'login'
                  ? 'Iniciar sessão'
                  : authTab === 'register'
                    ? 'Criar conta'
                    : 'Enviar link de recuperação'}
              </span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-white/[0.08] text-center">
            <button
              type="button"
              onClick={() => onNavigate('master-login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Entrar como Administrador</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-12 animate-view-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Minha conta
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {user.email} · {isAdmin ? 'Administrador verificado' : 'Cliente ETC RECARGA'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('master-login')}
              className="btn-tactile h-10 px-4 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-sm font-semibold inline-flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              Painel Master
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="btn-tactile h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-slate-200 text-sm font-medium inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </div>
      </div>

      {isAccountRestricted && (
        <div className="mb-6 rounded-2xl bg-rose-500/10 border border-rose-400/35 p-4 text-sm text-rose-100">
          <p className="font-semibold text-rose-200">
            Conta {profile?.accountStatus === 'blocked' ? 'bloqueada' : 'suspensa'} pela administração
          </p>
          <p className="text-xs text-rose-200/80 mt-1">
            {profile?.suspensionReason || 'Contacta o suporte via WhatsApp para mais informações.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
        {/* Profile Card */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-white/[0.07]">
            <User className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display text-base font-bold text-white">Perfil</h2>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Nome</label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={120}
              className="w-full h-10 px-3 rounded-xl bg-[#040915] border border-white/[0.12] text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Telefone / WhatsApp</label>
            <input
              type="tel"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              maxLength={32}
              placeholder="Ex: 923 000 000"
              className="w-full h-10 px-3 rounded-xl bg-[#040915] border border-white/[0.12] text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <div className="h-10 px-3 rounded-xl bg-[#0b1733] border border-white/[0.06] flex items-center text-xs text-slate-300 truncate">
              {user.email}
            </div>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="btn-tactile w-full h-10 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar perfil
          </button>
        </form>

        {/* Private Order History */}
        <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 pb-4 mb-4 border-b border-white/[0.07]">
            <div className="flex items-center gap-2.5">
              <Package className="w-5 h-5 text-cyan-400" />
              <h2 className="font-display text-lg font-bold text-white">
                Histórico de encomendas
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadOrders()}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              Atualizar
            </button>
          </div>

          {loadingOrders ? (
            <div className="py-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400 mx-auto" />
            </div>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-semibold text-white mb-1">
                Ainda não tens encomendas registadas
              </p>
              <p className="text-xs text-slate-400 mb-5">
                Quando fizeres uma compra, ela aparecerá aqui com o estado em tempo real.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="btn-tactile h-10 px-5 rounded-xl bg-electric-500 text-white text-sm font-semibold"
              >
                Explorar catálogo
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => {
                const meta = STATUS_META[order.status];
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => void openOrder(order)}
                    className="w-full text-left rounded-xl bg-[#0b1733] border border-white/[0.08] hover:border-cyan-400/35 p-4 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                      <span className="font-mono tabular-nums text-sm font-bold text-white">
                        {order.orderNumber}
                      </span>
                      <span className={`text-xs font-medium ${meta.color}`}>
                        {meta.label}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 truncate">{order.itemsSummary}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2.5 border-t border-white/[0.06] text-xs text-slate-400">
                      <span>
                        {order.paymentMethodName} · {formatDateTimePt(order.createdAt)}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-cyan-300 text-sm">
                        {formatKz(order.totalKz)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050d]/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-[#071024] border border-white/[0.12] shadow-2xl overflow-hidden animate-view-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <div>
                <p className="text-xs text-cyan-300">{selectedOrder.status}</p>
                <h3 className="font-display text-lg font-bold text-white font-mono tabular-nums">
                  {selectedOrder.orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#040915] border border-white/[0.08] p-4 text-xs">
                <div>
                  <span className="text-slate-500">Pagamento</span>
                  <p className="text-white font-medium mt-0.5">{selectedOrder.paymentMethodName}</p>
                </div>
                <div>
                  <span className="text-slate-500">Total</span>
                  <p className="text-cyan-300 font-mono tabular-nums font-bold mt-0.5">
                    {formatKz(selectedOrder.totalKz)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Conta de jogo</span>
                  <p className="text-slate-200 mt-0.5">{selectedOrder.playerSummary}</p>
                </div>
                <div>
                  <span className="text-slate-500">Data</span>
                  <p className="text-slate-200 mt-0.5">{formatDateTimePt(selectedOrder.createdAt)}</p>
                </div>
              </div>

              {loadingDetails ? (
                <div className="py-6 text-center">
                  <Loader2 className="w-5 h-5 animate-spin text-cyan-400 mx-auto" />
                </div>
              ) : orderDetails ? (
                <>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-2">Itens</h4>
                    <div className="space-y-2">
                      {orderDetails.items.map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="flex justify-between items-center text-xs rounded-lg bg-[#0b1733] p-3"
                        >
                          <span className="text-slate-200">
                            {item.quantity}x {item.productName}
                          </span>
                          <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                            {formatKz(item.lineTotalKz)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h4 className="text-xs font-semibold text-slate-300">Comprovativos</h4>
                      {(selectedOrder.status === 'Aguardando pagamento' ||
                        selectedOrder.status === 'Comprovativo recebido') && (
                        <>
                          <input
                            ref={receiptInputRef}
                            type="file"
                            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                            onChange={(e) => void handleReceiptUploadInAccount(e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploadingReceipt}
                            onClick={() => receiptInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 disabled:opacity-50"
                          >
                            {uploadingReceipt ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {orderDetails.receipts.length > 0 ? 'Enviar outro' : 'Enviar comprovativo'}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                    {orderDetails.receipts.length === 0 ? (
                      <p className="text-xs text-slate-500 rounded-lg bg-[#0b1733]/60 p-3">
                        Nenhum comprovativo enviado ainda.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {orderDetails.receipts.map((rec) => (
                          <div
                            key={rec.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg bg-[#0b1733] p-3"
                          >
                            <span className="inline-flex items-center gap-2 text-slate-200 min-w-0 truncate">
                              <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                              <span className="truncate">{rec.fileName}</span>
                              <span className="text-slate-500 shrink-0">({formatFileSize(rec.sizeBytes)})</span>
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewReceipt(rec)}
                                className="px-2.5 py-1 rounded bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/35 inline-flex items-center gap-1"
                              >
                                <Eye className="w-3 h-3" />
                                Ver
                              </button>
                              <span className="text-cyan-300">{rec.verificationStatus}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-slate-300 mb-2 inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Histórico de estados
                    </h4>
                    <div className="space-y-2">
                      {orderDetails.history.map((entry, idx) => (
                        <div key={entry.id || idx} className="rounded-lg bg-[#040915] border border-white/[0.06] p-3 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold text-white">{entry.toStatus}</span>
                            <span className="text-slate-500">{formatDateTimePt(entry.createdAt)}</span>
                          </div>
                          <p className="text-slate-400 mt-1">{entry.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}

              <div className="flex flex-wrap gap-2.5 pt-2 border-t border-white/[0.08]">
                <a
                  href={buildWhatsAppOrderUrl(selectedOrder, settings.whatsappNumber)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-tactile flex-1 h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Contactar no WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {selectedOrder.status === 'Aguardando pagamento' && (
                  <button
                    type="button"
                    onClick={() => void handleCancelOrder(selectedOrder)}
                    className="btn-tactile h-11 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs font-semibold"
                  >
                    Cancelar encomenda
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {selectedOrder && (
        <ReceiptPreviewModal
          orderId={selectedOrder.id}
          receipt={previewReceipt}
          onClose={() => setPreviewReceipt(null)}
        />
      )}
    </section>
  );
}
