import { useState } from 'react';
import { Diamond, ShoppingCart } from 'lucide-react';
import { CATEGORY_INFO } from '../lib/constants';
import { formatKz } from '../lib/formatters';
import { Product } from '../types';

interface ProductCardProps {
  product: Product;
  onBuyNow: (product: Product) => void;
  onAddToCart: (product: Product) => void;
}

export function ProductCard({ product, onBuyNow, onAddToCart }: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const categoryMeta = CATEGORY_INFO[product.category];

  return (
    <article className="card-3d group flex flex-col h-full rounded-2xl bg-[#071024] border border-white/[0.08] hover:border-cyan-400/35 overflow-hidden">
      {/* Uniform 4:3 product image with resilient CSS fallback */}
      <div className="relative aspect-[4/3] w-full bg-[#050c1d] overflow-hidden shrink-0">
        {!imgFailed && product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={`${product.name} — ${categoryMeta.name}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0b1733] via-[#071024] to-[#0a2342] text-cyan-300 p-4 text-center">
            <Diamond className="w-10 h-10 mb-2 opacity-80" />
            <span className="text-xs font-medium text-slate-300">{categoryMeta.name}</span>
          </div>
        )}
        <div
          className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#071024] to-transparent pointer-events-none"
          aria-hidden="true"
        />
      </div>

      {/* Card body: clean unboxed metadata, aligned price baseline */}
      <div className="flex flex-col flex-1 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1.5">
          <span className="truncate">{categoryMeta.shortName}</span>
          <span className={product.available ? 'text-emerald-300 shrink-0' : 'text-rose-300 shrink-0'}>
            {product.available ? 'Disponível' : 'Esgotado'}
          </span>
        </div>

        <h3 className="font-display text-base sm:text-lg font-semibold text-white leading-snug mb-1">
          {product.name}
        </h3>

        <p className="text-xs text-slate-400 leading-relaxed mb-4 line-clamp-2">
          {product.amountLabel} · {product.description}
        </p>

        <div className="mt-auto pt-3 border-t border-white/[0.06]">
          <div className="flex items-baseline justify-between gap-2 mb-3.5">
            <span className="font-mono tabular-nums text-lg sm:text-xl font-bold text-cyan-300">
              {formatKz(product.priceKz)}
            </span>
            {product.originalPriceKz && product.originalPriceKz > product.priceKz && (
              <span className="font-mono tabular-nums text-xs text-slate-500 line-through">
                {formatKz(product.originalPriceKz)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
            <button
              type="button"
              disabled={!product.available}
              onClick={() => onBuyNow(product)}
              className="btn-tactile h-11 px-4 rounded-xl bg-electric-500 hover:bg-electric-400 disabled:bg-slate-800 disabled:text-slate-500 text-white text-sm font-semibold whitespace-nowrap"
            >
              Comprar
            </button>
            <button
              type="button"
              disabled={!product.available}
              onClick={() => onAddToCart(product)}
              className="btn-tactile h-11 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] disabled:opacity-40 text-slate-100 text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              aria-label={`Adicionar ${product.name} ao carrinho`}
              title="Adicionar ao carrinho"
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Adicionar ao carrinho</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
