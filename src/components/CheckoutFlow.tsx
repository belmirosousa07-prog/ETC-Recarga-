import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Lock,
  MessageCircle,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { createOrderWithItems, logSystemError, uploadOrderReceipt } from '../lib/firestoreService';
import { ReceiptPreviewModal } from './ReceiptPreviewModal';
import {
  buildWhatsAppOrderUrl,
  calculateTotals,
  formatFileSize,
  formatKz,
  formatUsd,
  generateIdempotencyKey,
  generateOrderNumber,
  validateFileForReceipt,
} from '../lib/formatters';
import { AppView, OrderReceipt, OrderRecord } from '../types';

interface CheckoutFlowProps {
  onNavigate: (view: AppView) => void;
}

export function CheckoutFlow({ onNavigate }: CheckoutFlowProps) {
  const { user, profile, isAdmin, isAccountRestricted, signInWithGoogle, authLoading } = useAuth();
  const {
    cart,
    cartSubtotalKz,
    paymentMethods,
    promotions,
    settings,
    clearCart,
    pushToast,
  } = useStore();

  const [step, setStep] = useState<'confirm' | 'payment' | 'complete'>('confirm');
  const [customerName, setCustomerName] = useState(profile?.displayName || user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState(profile?.phone || '');
  const [selectedMethodId, setSelectedMethodId] = useState<string>('');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>('');
  const [promoFeedback, setPromoFeedback] = useState<string>('');
  const [idempotencyKey] = useState<string>(() => generateIdempotencyKey());
  const [orderNumber] = useState<string>(() => generateOrderNumber());

  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [receiptInfo, setReceiptInfo] = useState<OrderReceipt | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<OrderReceipt | null>(null);
  const [receiptError, setReceiptError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const enabledMethods = useMemo(
    () => paymentMethods.filter((m) => m.enabled),
    [paymentMethods]
  );

  const selectedMethod = useMemo(
    () => enabledMethods.find((m) => m.id === selectedMethodId) ?? null,
    [enabledMethods, selectedMethodId]
  );

  const activePromo = useMemo(
    () =>
      appliedPromoCode
        ? promotions.find((p) => p.active && p.code.toUpperCase() === appliedPromoCode.toUpperCase()) ?? null
        : null,
    [appliedPromoCode, promotions]
  );

  const discountKz = useMemo(
    () => (activePromo ? Math.round((cartSubtotalKz * activePromo.discountPercent) / 100) : 0),
    [activePromo, cartSubtotalKz]
  );

  const discountedSubtotalKz = Math.max(0, cartSubtotalKz - discountKz);
  const totals = calculateTotals(discountedSubtotalKz, selectedMethod ?? undefined, settings);

  const checkoutBlockedReason =
    settings.maintenanceMode && !isAdmin
      ? 'A plataforma está temporariamente em manutenção. Tenta novamente em breve.'
      : settings.checkoutEnabled === false && !isAdmin
        ? 'O registo de novas encomendas está temporariamente desativado pela administração.'
        : isAccountRestricted
          ? `A tua conta encontra-se ${profile?.accountStatus === 'blocked' ? 'bloqueada' : 'suspensa'}. Contacta o suporte.`
          : null;

  const handleApplyPromo = () => {
    const clean = promoInput.trim().toUpperCase();
    if (!clean) {
      setAppliedPromoCode('');
      setPromoFeedback('');
      return;
    }
    const found = promotions.find((p) => p.active && p.code.toUpperCase() === clean);
    if (!found) {
      setAppliedPromoCode('');
      setPromoFeedback('Código promocional inválido ou expirado.');
      return;
    }
    setAppliedPromoCode(found.code.toUpperCase());
    setPromoFeedback(`Cupão ${found.code.toUpperCase()} aplicado (-${found.discountPercent}%).`);
  };

  const handleCopy = async (label: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      pushToast({ type: 'success', title: `${label} copiado`, description: value });
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      pushToast({ type: 'error', title: 'Não foi possível copiar automaticamente' });
    }
  };

  const handleCreateOrder = async () => {
    if (!user) {
      pushToast({
        type: 'info',
        title: 'Inicia sessão para confirmar',
        description: 'Precisas de uma conta para guardar a encomenda e acompanhar o estado.',
      });
      return;
    }
    if (!selectedMethod) {
      pushToast({ type: 'error', title: 'Escolhe um método de pagamento' });
      return;
    }
    if (cart.length === 0) {
      pushToast({ type: 'error', title: 'O carrinho está vazio' });
      return;
    }

    if (checkoutBlockedReason) {
      pushToast({ type: 'error', title: 'Checkout indisponível', description: checkoutBlockedReason });
      return;
    }
    const safeName = customerName.trim() || user.displayName || user.email?.split('@')[0] || 'Cliente ETC';
    setSubmitting(true);
    try {
      const order = await createOrderWithItems({
        orderNumber,
        idempotencyKey,
        userId: user.uid,
        customerName: safeName,
        customerEmail: user.email || '',
        customerPhone: customerPhone.trim(),
        items: cart,
        subtotalKz: cartSubtotalKz,
        feeKz: totals.feeKz,
        feePercentApplied: totals.feePercentApplied,
        totalKz: totals.totalKz,
        totalUsd: totals.totalUsd,
        exchangeRateUsed: totals.exchangeRateUsed,
        paymentMethodId: selectedMethod.id,
        paymentMethodName: selectedMethod.name,
        promoCode: activePromo?.code,
        discountKz: discountKz > 0 ? discountKz : undefined,
      });
      setCreatedOrder(order);
      clearCart();
      setStep('complete');
      pushToast({
        type: 'success',
        title: 'Encomenda registada',
        description: `Referência ${order.orderNumber} criada. Envia o comprovativo para verificação.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro desconhecido ao criar encomenda';
      void logSystemError({ source: 'CheckoutFlow.createOrder', message, userEmail: user.email || '' });
      pushToast({
        type: 'error',
        title: 'Erro ao registar encomenda',
        description: message.slice(0, 140),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !createdOrder || !user) return;
    setReceiptError('');
    const validationErr = validateFileForReceipt(file);
    if (validationErr) {
      setReceiptError(validationErr);
      e.target.value = '';
      return;
    }

    setUploadingReceipt(true);
    try {
      const result = await uploadOrderReceipt({
        orderId: createdOrder.id,
        userId: user.uid,
        userEmail: user.email || '',
        file,
        previousStatus: createdOrder.status,
      });
      setReceiptInfo(result.receipt);
      setCreatedOrder((prev) =>
        prev
          ? {
              ...prev,
              status: 'Comprovativo recebido',
              receiptUploaded: true,
              receiptFileName: result.receipt.fileName,
            }
          : prev
      );
      pushToast({
        type: 'success',
        title: 'Comprovativo guardado com sucesso',
        description: 'Estado atualizado para "Comprovativo recebido" (aguarda verificação manual).',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro ao enviar comprovativo.';
      void logSystemError({ source: 'CheckoutFlow.uploadReceipt', message, userEmail: user.email || '' });
      setReceiptError(message.slice(0, 180));
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  if (cart.length === 0 && !createdOrder) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-10">
          <h1 className="font-display text-2xl font-bold text-white mb-2">
            O teu carrinho está vazio
          </h1>
          <p className="text-sm text-slate-400 mb-6">
            Escolhe um pacote no catálogo para avançar com a finalização da encomenda.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="btn-tactile h-11 px-6 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold"
          >
            Ir para o catálogo
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12 animate-view-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Finalização da encomenda
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Confirma os teus dados, escolhe o método de pagamento e envia o comprovativo para verificação.
          </p>
        </div>
        {step !== 'complete' && (
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-cyan-300 self-start"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao catálogo
          </button>
        )}
      </div>

      {/* Clean horizontal step indicator */}
      <div className="grid grid-cols-3 gap-2 mb-8">
        {[
          { id: 'confirm', label: '1. Confirmar dados' },
          { id: 'payment', label: '2. Pagamento' },
          { id: 'complete', label: '3. Comprovativo e WhatsApp' },
        ].map((item, idx) => {
          const activeIndex = step === 'confirm' ? 0 : step === 'payment' ? 1 : 2;
          const isCurrent = idx === activeIndex;
          const isDone = idx < activeIndex;
          return (
            <div
              key={item.id}
              className={`rounded-xl px-3 py-2.5 border text-xs sm:text-sm font-medium text-center transition-colors ${
                isCurrent
                  ? 'bg-electric-500/15 border-cyan-400/45 text-cyan-200'
                  : isDone
                    ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300'
                    : 'bg-[#071024] border-white/[0.06] text-slate-500'
              }`}
            >
              {item.label}
            </div>
          );
        })}
      </div>

      {/* STEP 1: Confirm items & auth */}
      {step === 'confirm' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
          <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 sm:p-6 space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-white mb-4">
                Resumo dos produtos e contas de jogo
              </h2>
              <div className="space-y-3">
                {cart.map((item) => (
                  <div
                    key={item.cartKey}
                    className="rounded-xl bg-[#0b1733] border border-white/[0.07] p-4 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">
                        {item.quantity}x {item.productName}
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {item.playerDetails.playerId && `ID: ${item.playerDetails.playerId} · `}
                        Nickname/Username: <span className="text-slate-200">{item.playerDetails.nicknameOrUsername}</span>
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-bold text-cyan-300 shrink-0">
                      {formatKz(item.unitPriceKz * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-bold text-white mb-4">
                Dados de contacto do cliente
              </h2>
              {!user ? (
                <div className="rounded-xl bg-[#0b1733] border border-cyan-400/25 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <Lock className="w-5 h-5 text-cyan-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        Inicia sessão para proteger a tua encomenda
                      </p>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        Assim apenas tu e a equipa ETC RECARGA podem consultar os dados, o comprovativo e a evolução do estado da encomenda.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() =>
                        signInWithGoogle().catch((e) =>
                          pushToast({
                            type: 'error',
                            title: 'Erro no login Google',
                            description: e instanceof Error ? e.message : 'Tenta novamente.',
                          })
                        )
                      }
                      className="btn-tactile h-11 px-5 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold inline-flex items-center gap-2"
                    >
                      {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      Entrar com Google
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('account')}
                      className="btn-tactile h-11 px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-slate-100 text-sm font-medium"
                    >
                      Usar email e palavra-passe
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Nome completo
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={user.displayName || 'O teu nome'}
                      maxLength={120}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#040915] border border-white/[0.14] text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Telefone / WhatsApp (opcional)
                    </label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Ex: 923 000 000"
                      maxLength={32}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#040915] border border-white/[0.14] text-sm text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 text-xs text-slate-400">
                    Sessão iniciada como <span className="text-slate-200">{user.email}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Summary */}
          <aside className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white">
              Discriminação inicial
            </h3>
            {checkoutBlockedReason && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3 text-xs text-rose-200">
                {checkoutBlockedReason}
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
              <label className="text-xs text-slate-400 block">Código promocional (opcional)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="EX: ETC10"
                  className="flex-1 h-9 px-3 rounded-lg bg-[#040915] border border-white/[0.12] text-xs text-white font-mono uppercase"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="h-9 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white"
                >
                  Aplicar
                </button>
              </div>
              {promoFeedback && (
                <p className={`text-[11px] ${activePromo ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {promoFeedback}
                </p>
              )}
            </div>

            <div className="space-y-2 text-sm pt-2 border-t border-white/[0.08]">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal produtos</span>
                <span className="font-mono tabular-nums text-white">{formatKz(cartSubtotalKz)}</span>
              </div>
              {discountKz > 0 && (
                <div className="flex justify-between text-emerald-300 text-xs">
                  <span>Desconto ({activePromo?.code})</span>
                  <span className="font-mono tabular-nums">-{formatKz(discountKz)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-slate-400">
                <span>Taxa de transferência</span>
                <span>Definida no próximo passo</span>
              </div>
              <div className="flex justify-between text-base font-bold text-white pt-3 border-t border-white/[0.08]">
                <span>Total base</span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {formatKz(discountedSubtotalKz)}
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={!user || Boolean(checkoutBlockedReason)}
              onClick={() => setStep('payment')}
              className="btn-tactile w-full h-12 rounded-xl bg-electric-500 hover:bg-electric-400 disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <span>Escolher método de pagamento</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </aside>
        </div>
      )}

      {/* STEP 2: Select Payment Method & Show ONLY its Instructions */}
      {step === 'payment' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
          <div className="space-y-5">
            <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 sm:p-6">
              <h2 className="font-display text-lg font-bold text-white mb-1">
                Escolhe o método de pagamento
              </h2>
              <p className="text-xs text-slate-400 mb-5">
                Os dados de transferência só aparecem depois de selecionares o método pretendido.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {enabledMethods.map((method) => {
                  const active = selectedMethod?.id === method.id;
                  const methodTotals = calculateTotals(discountedSubtotalKz, method, settings);
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setSelectedMethodId(method.id)}
                      className={`text-left rounded-xl p-4 border transition-colors ${
                        active
                          ? 'bg-electric-500/15 border-cyan-400/55 shadow-lg shadow-blue-900/30'
                          : 'bg-[#0b1733] border-white/[0.08] hover:border-white/[0.22]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">{method.name}</span>
                        {method.isCardGateway && (
                          <CreditCard className="w-4 h-4 text-cyan-300 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5">
                        {methodTotals.feePercentApplied > 0
                          ? `Taxa: ${methodTotals.feePercentApplied}% (${formatKz(methodTotals.feeKz)})`
                          : method.isCardGateway
                            ? `Ref. USD: ${formatUsd(methodTotals.totalUsd)}`
                            : 'Sem taxa adicional configurada'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Only instructions for SELECTED method */}
            {selectedMethod && (
              <div className="rounded-2xl bg-[#071024] border border-cyan-400/30 p-5 sm:p-6 space-y-5 animate-view-in">
                <div>
                  <p className="text-xs text-cyan-300 font-medium mb-1">
                    Instruções exclusivas do método selecionado
                  </p>
                  <h3 className="font-display text-xl font-bold text-white">
                    {selectedMethod.name}
                  </h3>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    {selectedMethod.instructions}
                  </p>
                </div>

                {selectedMethod.isCardGateway ? (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-4 flex items-start gap-3 text-xs text-amber-100 leading-relaxed">
                    <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-amber-200 mb-1">
                        Integração externa de cartões necessária
                      </p>
                      <p>
                        Por segurança e conformidade PCI-DSS, esta plataforma não recolhe números de cartão, CVV, PIN ou códigos OTP. O equivalente aproximado é{' '}
                        <strong className="font-mono tabular-nums text-white">
                          {formatUsd(totals.totalUsd)}
                        </strong>{' '}
                        (1 USD = {formatKz(totals.exchangeRateUsed)}). Para concluir por cartão, regista a encomenda e solicita o link de pagamento certificado via WhatsApp.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedMethod.number && (
                      <CopyRow
                        label="Número"
                        buttonLabel="Copiar número"
                        value={selectedMethod.number}
                        copied={copiedKey === 'Número'}
                        onCopy={() => void handleCopy('Número', selectedMethod.number)}
                      />
                    )}
                    {selectedMethod.reference && (
                      <CopyRow
                        label="Referência"
                        buttonLabel="Copiar referência"
                        value={selectedMethod.reference}
                        copied={copiedKey === 'Referência'}
                        onCopy={() => void handleCopy('Referência', selectedMethod.reference)}
                      />
                    )}
                    {selectedMethod.holder && (
                      <CopyRow
                        label="Titular"
                        buttonLabel="Copiar titular"
                        value={selectedMethod.holder}
                        copied={copiedKey === 'Titular'}
                        onCopy={() => void handleCopy('Titular', selectedMethod.holder)}
                      />
                    )}
                    <CopyRow
                      label="Valor total a transferir"
                      buttonLabel="Copiar valor"
                      value={formatKz(totals.totalKz)}
                      copied={copiedKey === 'Valor'}
                      onCopy={() => void handleCopy('Valor', String(totals.totalKz))}
                      highlight
                    />
                    {!selectedMethod.number && !selectedMethod.reference && (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 p-4 text-xs text-amber-200 leading-relaxed">
                        Os dados de conta para <strong>{selectedMethod.name}</strong> ainda não foram configurados no painel administrativo. Podes registar a encomenda e confirmar os dados de envio através do WhatsApp.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Summary */}
          <aside className="rounded-2xl bg-[#071024] border border-white/[0.08] p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white">
              Resumo final antes da confirmação
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal produtos</span>
                <span className="font-mono tabular-nums text-white">{formatKz(cartSubtotalKz)}</span>
              </div>
              {discountKz > 0 && (
                <div className="flex justify-between text-emerald-300 text-xs">
                  <span>Desconto ({activePromo?.code})</span>
                  <span className="font-mono tabular-nums">-{formatKz(discountKz)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-300">
                <span>
                  Taxa {totals.feePercentApplied > 0 ? `(${totals.feePercentApplied}%)` : '(0%)'}
                </span>
                <span className="font-mono tabular-nums text-amber-300">{formatKz(totals.feeKz)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-white pt-3 border-t border-white/[0.08]">
                <span>Total final</span>
                <span className="font-mono tabular-nums text-cyan-300 text-lg">
                  {formatKz(totals.totalKz)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Equivalente USD</span>
                <span className="font-mono tabular-nums">{formatUsd(totals.totalUsd)}</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={!selectedMethod || submitting || Boolean(checkoutBlockedReason)}
                onClick={() => void handleCreateOrder()}
                className="btn-tactile w-full h-12 rounded-xl bg-electric-500 hover:bg-electric-400 disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Confirmar encomenda</span>
              </button>
              <button
                type="button"
                onClick={() => setStep('confirm')}
                className="w-full h-10 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.05]"
              >
                Voltar à confirmação de dados
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* STEP 3: Order Created -> Upload Receipt & WhatsApp Pre-filled Redirect */}
      {step === 'complete' && createdOrder && (
        <div className="max-w-3xl mx-auto space-y-6 animate-view-in">
          <div className="rounded-2xl bg-[#071024] border border-emerald-400/30 p-6 sm:p-8 text-center">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <p className="text-xs font-medium text-emerald-300 mb-1">
              Encomenda registada · {createdOrder.status}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mb-2 font-mono tabular-nums">
              {createdOrder.orderNumber}
            </h2>
            <p className="text-sm text-slate-300 max-w-lg mx-auto">
              O pagamento só será confirmado após verificação manual pela equipa ETC RECARGA. Envia o teu comprovativo abaixo e confirma no WhatsApp.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 text-left rounded-xl bg-[#040915] border border-white/[0.08] p-4 text-xs">
              <div>
                <p className="text-slate-500">Método</p>
                <p className="text-white font-medium mt-0.5 truncate">{createdOrder.paymentMethodName}</p>
              </div>
              <div>
                <p className="text-slate-500">Quantidade</p>
                <p className="text-white font-mono tabular-nums font-medium mt-0.5">{createdOrder.itemCount}</p>
              </div>
              <div>
                <p className="text-slate-500">Total final</p>
                <p className="text-cyan-300 font-mono tabular-nums font-bold mt-0.5">{formatKz(createdOrder.totalKz)}</p>
              </div>
              <div>
                <p className="text-slate-500">Estado</p>
                <p className="text-amber-300 font-medium mt-0.5">{createdOrder.status}</p>
              </div>
            </div>
          </div>

          {/* Receipt Upload Section */}
          <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Enviar comprovativo de pagamento
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Formatos aceites: JPG, JPEG, PNG ou PDF (máximo 5 MB). O carregamento não confirma automaticamente o pagamento.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              onChange={(e) => void handleReceiptChange(e)}
              className="hidden"
            />

            <button
              type="button"
              disabled={uploadingReceipt}
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-2xl border-2 border-dashed border-cyan-400/30 hover:border-cyan-400/60 bg-[#040915] p-6 flex flex-col items-center justify-center gap-2 transition-colors"
            >
              {uploadingReceipt ? (
                <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
              ) : (
                <Upload className="w-7 h-7 text-cyan-400" />
              )}
              <span className="text-sm font-semibold text-white">
                {uploadingReceipt
                  ? 'A validar e enviar comprovativo...'
                  : receiptInfo
                    ? 'Substituir comprovativo'
                    : 'Selecionar ficheiro de comprovativo'}
              </span>
              <span className="text-xs text-slate-400">JPG, JPEG, PNG ou PDF até 5 MB</span>
            </button>

            {receiptError && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5 text-xs text-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{receiptError}</span>
              </div>
            )}

            {receiptInfo && (
              <div className="rounded-xl bg-[#0b1733] border border-emerald-400/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-sm text-white">
                    <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="font-medium truncate">{receiptInfo.fileName}</span>
                    <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                      ({formatFileSize(receiptInfo.sizeBytes)})
                    </span>
                  </div>
                  <p className="text-xs text-emerald-300">
                    Comprovativo armazenado de forma privada e associado à encomenda {createdOrder.orderNumber}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewReceipt(receiptInfo)}
                  className="btn-tactile h-9 px-3.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Eye className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Ver comprovativo</span>
                </button>
              </div>
            )}
          </div>

          {/* WhatsApp Confirmation Action */}
          <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              Confirmar encomenda via WhatsApp
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              O botão abaixo abre o WhatsApp com os detalhes da tua encomenda pré-preenchidos.{' '}
              <strong>A mensagem e o comprovativo não são enviados automaticamente:</strong> confirma o envio no WhatsApp e anexa o comprovativo na conversa, caso necessário.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <a
                href={buildWhatsAppOrderUrl(createdOrder, settings.whatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile flex-1 h-12 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Abrir WhatsApp com pedido preparado</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className="btn-tactile h-12 px-5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-white text-sm font-medium"
              >
                Ver as minhas encomendas
              </button>
            </div>
          </div>
        </div>
      )}
      {createdOrder && (
        <ReceiptPreviewModal
          orderId={createdOrder.id}
          receipt={previewReceipt}
          onClose={() => setPreviewReceipt(null)}
        />
      )}
    </section>
  );
}

function CopyRow({
  label,
  buttonLabel,
  value,
  copied,
  onCopy,
  highlight = false,
}: {
  label: string;
  buttonLabel: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        highlight
          ? 'bg-cyan-500/[0.08] border-cyan-400/35'
          : 'bg-[#040915] border-white/[0.08]'
      }`}
    >
      <div className="min-w-0">
        <p className="text-[11px] text-slate-400">{label}</p>
        <p
          className={`font-mono tabular-nums text-sm sm:text-base font-semibold mt-0.5 break-all ${
            highlight ? 'text-cyan-300' : 'text-white'
          }`}
        >
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={onCopy}
        className="btn-tactile h-9 px-3.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span>Copiado</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5 text-cyan-300" />
            <span>{buttonLabel}</span>
          </>
        )}
      </button>
    </div>
  );
}
