import { ArrowRight, Calculator, Lock, MessageCircle, ShieldCheck, Zap } from 'lucide-react';
import { MEDIA_ASSETS, WHATSAPP_SUPPORT_URL } from '../lib/constants';
import { useStore } from '../contexts/StoreContext';
import { AppView } from '../types';

interface HeroSectionProps {
  onNavigate: (view: AppView) => void;
  onExploreCatalog: () => void;
}

export function HeroSection({ onNavigate, onExploreCatalog }: HeroSectionProps) {
  const { setIsCalculatorOpen } = useStore();

  return (
    <section className="relative overflow-hidden border-b border-white/[0.06]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-12 md:pt-12 md:pb-16">
        <div className="relative rounded-3xl overflow-hidden border border-white/[0.09] bg-[#071024] shadow-2xl shadow-black/50">
          {/* Background generated luxury studio visual */}
          <img
            src={MEDIA_ASSETS.hero}
            alt="Diamantes digitais e moedas virtuais ETC RECARGA"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#040915]/95 via-[#040915]/80 to-[#040915]/25"
            aria-hidden="true"
          />

          <div className="relative z-10 px-6 py-12 sm:px-10 sm:py-16 lg:px-14 lg:py-20 max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-cyan-300 tracking-wide mb-4">
              Bem-vindo à ETC RECARGA · Angola
            </p>
            <h1 className="font-display font-bold text-white leading-[1.08] tracking-tight text-balance text-[clamp(2.15rem,4.5vw,3.65rem)] mb-5">
              Recargas digitais rápidas, seguras e em Kwanzas.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl mb-8">
              Escolhe o teu produto e faz a tua encomenda. Diamantes Free Fire, Robux Roblox e Dream League Soccer com cálculo transparente de taxas.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onExploreCatalog}
                className="btn-tactile inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl bg-electric-500 hover:bg-electric-400 text-white font-semibold text-sm sm:text-base shadow-lg shadow-blue-600/30 whitespace-nowrap"
              >
                <span>Ver catálogo</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsCalculatorOpen(true)}
                className="btn-tactile inline-flex items-center justify-center gap-2 px-5 h-12 rounded-xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.14] text-white font-medium text-sm whitespace-nowrap backdrop-blur-sm"
              >
                <Calculator className="w-4 h-4 text-cyan-300" />
                <span>Calculadora Kz</span>
              </button>

              <a
                href={WHATSAPP_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-tactile inline-flex items-center justify-center gap-2 px-4 h-12 rounded-xl text-slate-200 hover:text-white text-sm font-medium whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>Suporte WhatsApp</span>
              </a>
            </div>
          </div>
        </div>

        {/* Full-width 4-column advantages strip below hero */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="rounded-2xl bg-[#071024]/90 border border-white/[0.07] p-5">
            <Zap className="w-5 h-5 text-cyan-400 mb-3" />
            <h2 className="text-sm font-semibold text-white mb-1">Verificação ágil</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Acompanha cada etapa da tua encomenda em tempo real, do pagamento à entrega.
            </p>
          </div>
          <div className="rounded-2xl bg-[#071024]/90 border border-white/[0.07] p-5">
            <Lock className="w-5 h-5 text-cyan-400 mb-3" />
            <h2 className="text-sm font-semibold text-white mb-1">Sem palavras-passe</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Pedimos apenas o UID, ID de jogador ou Username necessário para enviar a recarga.
            </p>
          </div>
          <div className="rounded-2xl bg-[#071024]/90 border border-white/[0.07] p-5">
            <Calculator className="w-5 h-5 text-cyan-400 mb-3" />
            <h2 className="text-sm font-semibold text-white mb-1">Preços transparentes</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Taxas de transferência e câmbio discriminados antes de confirmares a compra.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('support')}
            className="text-left rounded-2xl bg-[#071024]/90 border border-white/[0.07] hover:border-cyan-400/35 p-5 transition-colors"
          >
            <ShieldCheck className="w-5 h-5 text-cyan-400 mb-3" />
            <h2 className="text-sm font-semibold text-white mb-1">Atendimento direto</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Suporte dedicado via WhatsApp e email para confirmar encomendas e dúvidas.
            </p>
          </button>
        </div>
      </div>
    </section>
  );
}
