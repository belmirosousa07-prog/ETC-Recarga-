import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { calculateTotals, formatKz } from '../lib/formatters';

interface CartDrawerProps {
  onCheckout: () => void;
  onContinueShopping: () => void;
}

export function CartDrawer({ onCheckout, onContinueShopping }: CartDrawerProps) {
  const {
    cart,
    cartSubtotalKz,
    isCartOpen,
    setIsCartOpen,
    updateCartQuantity,
    removeFromCart,
    paymentMethods,
    settings,
  } = useStore();

  if (!isCartOpen) return null;

  const paypayPreview = paymentMethods.find((m) => m.code === 'paypay');
  const preview = calculateTotals(cartSubtotalKz, paypayPreview, settings);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#02050d]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Carrinho de compras"
    >
      <div className="flex-1" onClick={() => setIsCartOpen(false)} aria-hidden="true" />
      <aside className="relative w-full max-w-md bg-[#071024] border-l border-white/[0.1] h-full flex flex-col shadow-2xl animate-view-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display text-lg font-bold text-white">
              O teu carrinho
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
            aria-label="Fechar carrinho"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center mb-4">
                <ShoppingBag className="w-6 h-6 text-slate-500" />
              </div>
              <p className="text-base font-semibold text-white mb-1">
                O carrinho está vazio
              </p>
              <p className="text-sm text-slate-400 max-w-xs mb-6">
                Escolhe o teu produto no catálogo e preenche os dados do jogador para começar.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  onContinueShopping();
                }}
                className="btn-tactile px-5 h-11 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold"
              >
                Explorar produtos
              </button>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.cartKey}
                className="rounded-2xl bg-[#0b1733] border border-white/[0.08] p-3.5 flex gap-3.5"
              >
                <img
                  src={item.imageUrl}
                  alt={item.productName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#040915]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white leading-snug">
                      {item.productName}
                    </h3>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.cartKey)}
                      className="text-slate-500 hover:text-rose-400 p-1 -m-1 shrink-0"
                      aria-label={`Remover ${item.productName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 truncate">
                    {item.playerDetails.playerId && `ID: ${item.playerDetails.playerId} · `}
                    {item.playerDetails.nicknameOrUsername}
                  </p>
                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center gap-1 rounded-lg bg-[#040915] border border-white/[0.1] p-0.5">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.cartKey, item.quantity - 1)}
                        className="w-7 h-7 flex items-center justify-center rounded text-slate-300 hover:bg-white/[0.08]"
                        aria-label="Diminuir quantidade"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono tabular-nums text-xs font-semibold text-white w-6 text-center">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.cartKey, item.quantity + 1)}
                        className="w-7 h-7 flex items-center justify-center rounded text-slate-300 hover:bg-white/[0.08]"
                        aria-label="Aumentar quantidade"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-bold text-cyan-300">
                      {formatKz(item.unitPriceKz * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.length > 0 && (
          <div className="border-t border-white/[0.08] p-5 space-y-3 bg-[#050c1d]">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums font-medium text-white">
                  {formatKz(cartSubtotalKz)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Taxa (varia por método)</span>
                <span className="font-mono tabular-nums">
                  0 Kz a {formatKz(preview.feeKz)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-white pt-2 border-t border-white/[0.06]">
                <span>Total base</span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {formatKz(cartSubtotalKz)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsCartOpen(false);
                onCheckout();
              }}
              className="btn-tactile w-full h-12 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25"
            >
              <span>Finalizar encomenda</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsCartOpen(false);
                onContinueShopping();
              }}
              className="w-full h-10 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.05]"
            >
              Continuar a comprar
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
