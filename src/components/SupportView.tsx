import { ExternalLink, Lock, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';
import { WHATSAPP_SUPPORT_URL } from '../lib/constants';

export function SupportView() {
  const { settings } = useStore();

  const faqs = [
    {
      q: 'Precisam da palavra-passe do meu jogo?',
      a: 'Nunca. Todas as recargas de Free Fire, Roblox e Dream League Soccer são efetuadas apenas com dados públicos (UID, ID de jogador ou Username).',
    },
    {
      q: 'Quanto tempo demora a verificação do pagamento?',
      a: 'Depois de carregares o comprovativo e confirmares pelo WhatsApp, a equipa verifica manualmente o pagamento e atualiza o estado em tempo real na área "Minha conta".',
    },
    {
      q: 'Quais são as taxas de transferência?',
      a: `PayPay: ${settings.paypayFeePercent}% (30 Kz por cada 1.000 Kz) · Afrimoney: ${settings.afrimoneyFeePercent}% · Unitel Money: ${settings.unitelFeePercent}%. Métodos sem taxa configurada não recebem cobrança adicional. Câmbio Mastercard: 1 USD = ${settings.mastercardRateKz.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} Kz.`,
    },
    {
      q: 'Carregar o comprovativo confirma automaticamente a encomenda?',
      a: 'Não. O estado muda para "Comprovativo recebido", mas o pagamento só fica "Pagamento confirmado" após validação manual do administrador.',
    },
  ];

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-16 animate-view-in">
      <div className="max-w-2xl mb-10">
        <h1 className="font-display text-3xl font-bold text-white mb-2">
          Suporte e contactos
        </h1>
        <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
          Fala diretamente com a equipa ETC RECARGA para esclarecer dúvidas, confirmar encomendas ou receber apoio técnico.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
        <a
          href={WHATSAPP_SUPPORT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="card-3d rounded-2xl bg-[#071024] border border-emerald-400/25 hover:border-emerald-400/60 p-5 flex flex-col justify-between gap-4"
        >
          <MessageCircle className="w-6 h-6 text-emerald-400" />
          <div>
            <p className="text-sm font-bold text-white">WhatsApp</p>
            <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">+244 965 540 506</p>
          </div>
          <span className="text-xs text-emerald-300 inline-flex items-center gap-1">
            Abrir conversa <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </a>

        <a
          href={`mailto:${settings.supportEmail}`}
          className="card-3d rounded-2xl bg-[#071024] border border-white/[0.08] hover:border-cyan-400/40 p-5 flex flex-col justify-between gap-4"
        >
          <Mail className="w-6 h-6 text-cyan-400" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">Email</p>
            <p className="text-xs text-slate-400 mt-0.5 truncate">{settings.supportEmail}</p>
          </div>
          <span className="text-xs text-cyan-300 inline-flex items-center gap-1">
            Enviar email <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </a>

        <a
          href={settings.tiktokUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="card-3d rounded-2xl bg-[#071024] border border-white/[0.08] hover:border-cyan-400/40 p-5 flex flex-col justify-between gap-4"
        >
          <ShieldCheck className="w-6 h-6 text-cyan-400" />
          <div>
            <p className="text-sm font-bold text-white">TikTok</p>
            <p className="text-xs text-slate-400 mt-0.5">Novidades e promoções</p>
          </div>
          <span className="text-xs text-cyan-300 inline-flex items-center gap-1">
            Visitar perfil <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </a>

        <a
          href={settings.facebookUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="card-3d rounded-2xl bg-[#071024] border border-white/[0.08] hover:border-blue-400/40 p-5 flex flex-col justify-between gap-4"
        >
          <Lock className="w-6 h-6 text-blue-400" />
          <div>
            <p className="text-sm font-bold text-white">Facebook</p>
            <p className="text-xs text-slate-400 mt-0.5">Página oficial</p>
          </div>
          <span className="text-xs text-blue-300 inline-flex items-center gap-1">
            Visitar página <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </a>
      </div>

      <div className="rounded-2xl bg-[#071024] border border-white/[0.08] p-6 sm:p-8">
        <h2 className="font-display text-xl font-bold text-white mb-6">
          Perguntas frequentes
        </h2>
        <div className="space-y-5 divide-y divide-white/[0.06]">
          {faqs.map((faq, idx) => (
            <div key={idx} className={idx > 0 ? 'pt-5' : ''}>
              <h3 className="text-sm sm:text-base font-semibold text-white mb-1.5">
                {faq.q}
              </h3>
              <p className="text-sm text-slate-400 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
