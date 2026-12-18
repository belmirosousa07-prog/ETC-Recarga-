import React, { useEffect, useState } from 'react';
import { Lock, Minus, Plus, ShoppingCart, X } from 'lucide-react';
import { CATEGORY_INFO } from '../lib/constants';
import { formatKz } from '../lib/formatters';
import { PlayerDetails, Product } from '../types';

interface ProductFormModalProps {
  product: Product | null;
  mode: 'buy' | 'cart';
  onClose: () => void;
  onConfirm: (
    product: Product,
    quantity: number,
    playerDetails: PlayerDetails,
    mode: 'buy' | 'cart'
  ) => void;
}

export function ProductFormModal({
  product,
  mode,
  onClose,
  onConfirm,
}: ProductFormModalProps) {
  const [playerId, setPlayerId] = useState('');
  const [nicknameOrUsername, setNicknameOrUsername] = useState('');
  const [extraAccountId, setExtraAccountId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    setPlayerId('');
    setNicknameOrUsername('');
    setExtraAccountId('');
    setQuantity(1);
    setError('');
  }, [product?.id]);

  if (!product) return null;

  const isRoblox = product.category === 'roblox';
  const isFreeFire = product.category === 'free-fire';
  const categoryMeta = CATEGORY_INFO[product.category];
  const lineTotal = product.priceKz * quantity;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isFreeFire) {
      const cleanUid = playerId.trim();
      if (!/^\d{5,15}$/.test(cleanUid)) {
        setError('Insere um ID do jogador (UID) Free Fire válido (apenas números, entre 5 e 15 dígitos).');
        return;
      }
      if (nicknameOrUsername.trim().length < 2) {
        setError('Insere o teu Nickname no Free Fire para confirmação.');
        return;
      }
    } else if (isRoblox) {
      if (nicknameOrUsername.trim().length < 3) {
        setError('Insere um Username do Roblox válido (mínimo 3 caracteres).');
        return;
      }
      if (extraAccountId.trim() && !/^\d{4,20}$/.test(extraAccountId.trim())) {
        setError('O ID da conta Roblox (opcional) deve conter apenas números.');
        return;
      }
    } else {
      if (playerId.trim().length < 3) {
        setError('Insere o ID do jogador no Dream League Soccer.');
        return;
      }
      if (nicknameOrUsername.trim().length < 2) {
        setError('Insere o teu Nickname no Dream League Soccer.');
        return;
      }
    }

    onConfirm(
      product,
      quantity,
      {
        playerId: isRoblox ? extraAccountId.trim() : playerId.trim(),
        nicknameOrUsername: nicknameOrUsername.trim(),
        extraAccountId: isRoblox ? extraAccountId.trim() : '',
      },
      mode
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#02050d]/80 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#071024] border border-white/[0.12] shadow-2xl overflow-hidden animate-view-in max-h-[92vh] flex flex-col">
        {/* Grab handle on mobile */}
        <div className="sm:hidden pt-3 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-white/20" />
        </div>

        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-4 sm:pt-6 pb-4 border-b border-white/[0.08]">
          <div>
            <p className="text-xs text-cyan-300 font-medium mb-1">
              {categoryMeta.name} · {product.amountLabel}
            </p>
            <h2 id="product-modal-title" className="font-display text-xl font-bold text-white">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 -m-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
            aria-label="Fechar formulário"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-cyan-500/[0.08] border border-cyan-400/20 text-xs text-cyan-100 leading-relaxed">
            <Lock className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
            <span>
              Nunca pedimos palavras-passe de jogos nem acesso à tua conta. Preenche apenas os dados públicos de identificação.
            </span>
          </div>

          {!isRoblox && (
            <div>
              <label className="block text-sm font-medium text-slate-200 mb-1.5">
                {isFreeFire ? 'ID do jogador (UID)' : 'ID do jogador'}
                <span className="text-rose-400 ml-1">*</span>
              </label>
              <input
                type="text"
                inputMode={isFreeFire ? 'numeric' : 'text'}
                value={playerId}
                onChange={(e) => setPlayerId(e.target.value)}
                placeholder={isFreeFire ? 'Ex: 1234567890' : 'Ex: DLS-459201'}
                maxLength={50}
                className="w-full h-11 px-3.5 rounded-xl bg-[#040915] border border-white/[0.14] text-white placeholder:text-slate-500 text-sm focus:border-cyan-400"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-200 mb-1.5">
              {isRoblox ? 'Username do Roblox' : 'Nickname'}
              <span className="text-rose-400 ml-1">*</span>
            </label>
            <input
              type="text"
              value={nicknameOrUsername}
              onChange={(e) => setNicknameOrUsername(e.target.value)}
              placeholder={isRoblox ? 'Ex: JoaoAngola_07' : 'Ex: KingPlayerAO'}
              maxLength={80}
              className="w-full h-11 px-3.5 rounded-xl bg-[#040915] border border-white/[0.14] text-white placeholder:text-slate-500 text-sm focus:border-cyan-400"
              required
            />
          </div>

          {isRoblox && (
            <div>
              <label className="block text-sm font-medium text-slate-200 mb-1.5">
                ID da conta (opcional, se pedido pelo fornecedor)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={extraAccountId}
                onChange={(e) => setExtraAccountId(e.target.value)}
                placeholder="Ex: 583920194"
                maxLength={30}
                className="w-full h-11 px-3.5 rounded-xl bg-[#040915] border border-white/[0.14] text-white placeholder:text-slate-500 text-sm focus:border-cyan-400"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-sm font-medium text-slate-200 mb-1.5">
                Pacote escolhido
              </label>
              <div className="h-11 px-3.5 rounded-xl bg-[#0b1733] border border-white/[0.08] flex items-center text-sm text-slate-200 truncate">
                {product.name}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-200 mb-1.5">
                Quantidade
              </label>
              <div className="flex items-center justify-between h-11 px-2 rounded-xl bg-[#040915] border border-white/[0.14]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/[0.08]"
                  aria-label="Diminuir quantidade"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="font-mono tabular-nums text-sm font-semibold text-white">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-300 hover:bg-white/[0.08]"
                  aria-label="Aumentar quantidade"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
            <span className="text-sm text-slate-400">Subtotal do pacote</span>
            <span className="font-mono tabular-nums text-xl font-bold text-cyan-300">
              {formatKz(lineTotal)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile h-12 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-slate-200 text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-tactile h-12 rounded-xl bg-electric-500 hover:bg-electric-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25"
            >
              <ShoppingCart className="w-4 h-4" />
              {mode === 'buy' ? 'Continuar para compra' : 'Adicionar ao carrinho'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
