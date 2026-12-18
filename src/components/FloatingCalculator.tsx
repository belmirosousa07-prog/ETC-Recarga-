import { useMemo, useState } from 'react';
import { Calculator, RefreshCw, X } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { calculateTotals, formatKz, formatUsd } from '../lib/formatters';

export function FloatingCalculator() {
  const {
    cartSubtotalKz,
    paymentMethods,
    settings,
    isCalculatorOpen,
    setIsCalculatorOpen,
  } = useStore();

  const [useCartAmount, setUseCartAmount] = useState(true);
  const [customAmount, setCustomAmount] = useState('5000');
  const [qty, setQty] = useState(1);
  const [selectedMethodId, setSelectedMethodId] = useState('paypay');

  const activeMethods = useMemo(
    () => paymentMethods.filter((m) => m.enabled),
    [paymentMethods]
  );

  const selectedMethod = useMemo(
    () => activeMethods.find((m) => m.id === selectedMethodId) ?? activeMethods[0],
    [activeMethods, selectedMethodId]
  );

  const unitAmountKz = useCartAmount
    ? cartSubtotalKz
    : Math.max(0, Number(customAmount.replace(/\D/g, '')) || 0);
  const computedSubtotal = useCartAmount ? unitAmountKz : unitAmountKz * qty;

  const breakdown = calculateTotals(computedSubtotal, selectedMethod, settings);

  return (
    <>
      {/* Floating accessible toggle button */}
      {!isCalculatorOpen && (
        <button
          type="button"
          onClick={() => setIsCalculatorOpen(true)}
          className="btn-tactile fixed bottom-18 right-4 md:bottom-6 md:right-6 z-40 h-12 px-4 rounded-2xl bg-[#0b1733]/95 hover:bg-[#102042] border border-cyan-400/35 text-white shadow-xl shadow-black/50 backdrop-blur-md inline-flex items-center gap-2"
          aria-label="Abrir calculadora inteligente"
        >
          <Calculator className="w-5 h-5 text-cyan-400" />
          <span className="text-xs sm:text-sm font-semibold whitespace-nowrap">
            Calculadora
          </span>
        </button>
      )}

      {/* Expandable Smart Calculator Panel */}
      {isCalculatorOpen && (
        <div
          className="fixed bottom-16 right-3 left-3 sm:left-auto sm:right-6 md:bottom-6 sm:w-[370px] z-50 rounded-2xl bg-[#071024]/98 border border-cyan-400/30 shadow-2xl shadow-black/70 backdrop-blur-xl overflow-hidden animate-view-in"
          role="dialog"
          aria-label="Calculadora inteligente ETC RECARGA"
        >
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.08] bg-[#0b1733]/70">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-cyan-400" />
              <h3 className="font-display text-sm font-bold text-white">
                Calculadora inteligente
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIsCalculatorOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
              aria-label="Fechar calculadora"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4">
            {/* Mode switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#040915] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setUseCartAmount(true)}
                className={`h-8 rounded-lg text-xs font-medium transition-colors ${
                  useCartAmount
                    ? 'bg-electric-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Usar carrinho
              </button>
              <button
                type="button"
                onClick={() => setUseCartAmount(false)}
                className={`h-8 rounded-lg text-xs font-medium transition-colors ${
                  !useCartAmount
                    ? 'bg-electric-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Simular valor
              </button>
            </div>

            {!useCartAmount && (
              <div className="grid grid-cols-[1fr_92px] gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Valor unitário (Kz)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    className="w-full h-10 px-3 rounded-xl bg-[#040915] border border-white/[0.12] font-mono tabular-nums text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Qtd.
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))}
                    className="w-full h-10 px-3 rounded-xl bg-[#040915] border border-white/[0.12] font-mono tabular-nums text-sm text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Método de pagamento
              </label>
              <select
                value={selectedMethod?.id || ''}
                onChange={(e) => setSelectedMethodId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#040915] border border-white/[0.12] text-sm text-white"
              >
                {activeMethods.map((method) => (
                  <option key={method.id} value={method.id}>
                    {method.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Clear breakdown */}
            <div className="rounded-xl bg-[#040915] border border-white/[0.08] p-3.5 space-y-2 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal produtos</span>
                <span className="font-mono tabular-nums text-white">
                  {formatKz(breakdown.subtotalKz)}
                </span>
              </div>

              <div className="flex justify-between text-slate-300">
                <span>
                  Taxa de transferência{' '}
                  {breakdown.feePercentApplied > 0
                    ? `(${breakdown.feePercentApplied}%)`
                    : '(não aplicada)'}
                </span>
                <span className="font-mono tabular-nums text-amber-300">
                  {formatKz(breakdown.feeKz)}
                </span>
              </div>

              <div className="flex justify-between items-baseline pt-2 border-t border-white/[0.08] text-sm font-bold">
                <span className="text-white">Total final</span>
                <span className="font-mono tabular-nums text-cyan-300 text-base">
                  {formatKz(breakdown.totalKz)}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <RefreshCw className="w-3 h-3" />
                  Câmbio Mastercard (1 USD = {formatKz(settings.mastercardRateKz)})
                </span>
                <span className="font-mono tabular-nums text-slate-200 font-medium">
                  {formatUsd(breakdown.totalUsd)}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Taxas iniciais configuradas: PayPay ({settings.paypayFeePercent}%), Afrimoney ({settings.afrimoneyFeePercent}%) e Unitel Money ({settings.unitelFeePercent}%). Métodos sem taxa configurada apresentam 0 Kz.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
