import { ArrowRight } from 'lucide-react';
import { CATEGORY_INFO } from '../lib/constants';
import { GameCategory } from '../types';

interface CategoryShowcaseProps {
  onSelectCategory: (category: GameCategory) => void;
}

export function CategoryShowcase({ onSelectCategory }: CategoryShowcaseProps) {
  const keys: GameCategory[] = ['free-fire', 'roblox', 'dream-league-soccer'];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 md:pt-16">
      <div className="mb-7">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Categorias de produtos
        </h2>
        <p className="text-sm text-slate-400 mt-1.5">
          Seleciona o teu jogo para consultar pacotes e preços em Kwanzas.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {keys.map((catKey) => {
          const info = CATEGORY_INFO[catKey];
          return (
            <button
              key={catKey}
              type="button"
              onClick={() => onSelectCategory(catKey)}
              className="card-3d group relative text-left rounded-2xl overflow-hidden border border-white/[0.08] hover:border-cyan-400/40 bg-[#071024] aspect-[16/10]"
            >
              <img
                src={info.imageUrl}
                alt={info.name}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#040915]/95 via-[#040915]/55 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute inset-x-0 bottom-0 p-5">
                <p className="text-xs text-cyan-300 font-medium mb-1">{info.currency}</p>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-white leading-tight">
                      {info.name}
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 line-clamp-1">
                      {info.description}
                    </p>
                  </div>
                  <span className="w-9 h-9 rounded-xl bg-white/[0.1] group-hover:bg-electric-500 text-white flex items-center justify-center shrink-0 transition-colors">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
