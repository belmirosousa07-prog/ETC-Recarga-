import { CartItem, OrderRecord, PaymentMethod, StoreSettings } from '../types';

export function formatKz(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} Kz`;
}

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${safe.toFixed(2)} USD`;
}

export function formatDateTimePt(value: unknown): string {
  if (!value) return 'Agora';
  let date: Date | null = null;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return 'Recente';
  return new Intl.DateTimeFormat('pt-AO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `ETC-${y}${m}${d}-${rand}`;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idemp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Calculates applicable fee strictly for methods with a configured feePercent > 0.
 * Never applies fees automatically to unconfigured methods.
 */
export function getFeePercentForMethod(
  method: PaymentMethod | undefined,
  settings: StoreSettings
): number {
  if (!method) return 0;
  if (method.code === 'paypay') return Math.max(0, Number(settings.paypayFeePercent ?? method.feePercent ?? 0));
  if (method.code === 'afrimoney') return Math.max(0, Number(settings.afrimoneyFeePercent ?? method.feePercent ?? 0));
  if (method.code === 'unitel-money') return Math.max(0, Number(settings.unitelFeePercent ?? method.feePercent ?? 0));
  return Math.max(0, Number(method.feePercent || 0));
}

export function calculateTotals(
  subtotalKz: number,
  method: PaymentMethod | undefined,
  settings: StoreSettings
): {
  subtotalKz: number;
  feePercentApplied: number;
  feeKz: number;
  totalKz: number;
  exchangeRateUsed: number;
  totalUsd: number;
} {
  const safeSubtotal = Math.max(0, Math.round(subtotalKz));
  const feePercentApplied = getFeePercentForMethod(method, settings);
  const feeKz = feePercentApplied > 0 ? Math.round((safeSubtotal * feePercentApplied) / 100) : 0;
  const totalKz = safeSubtotal + feeKz;
  const rawRate =
    method?.code === 'visa' ? settings.visaRateKz : settings.mastercardRateKz;
  const exchangeRateUsed = rawRate && rawRate > 0 ? rawRate : 9030;
  const totalUsd = Number((totalKz / exchangeRateUsed).toFixed(2));
  return {
    subtotalKz: safeSubtotal,
    feePercentApplied,
    feeKz,
    totalKz,
    exchangeRateUsed,
    totalUsd,
  };
}

export function summarizeCartItems(items: CartItem[]): {
  itemsSummary: string;
  playerSummary: string;
  itemCount: number;
} {
  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const itemsSummary = items
    .map((item) => `${item.quantity}x ${item.productName}`)
    .join(' | ')
    .slice(0, 500);
  const uniquePlayers = Array.from(
    new Set(
      items.map((item) => {
        const parts = [item.playerDetails.playerId, item.playerDetails.nicknameOrUsername].filter(Boolean);
        return parts.join(' / ');
      })
    )
  );
  const playerSummary = uniquePlayers.join(' | ').slice(0, 300) || 'Não especificado';
  return { itemsSummary, playerSummary, itemCount };
}

export function buildWhatsAppOrderUrl(
  order: Pick<
    OrderRecord,
    | 'orderNumber'
    | 'customerName'
    | 'itemsSummary'
    | 'itemCount'
    | 'playerSummary'
    | 'paymentMethodName'
    | 'totalKz'
    | 'status'
    | 'createdAt'
  >,
  whatsappNumber: string
): string {
  const cleanPhone = whatsappNumber.replace(/\D/g, '') || '244965540506';
  const message = [
    'Olá, ETC RECARGA! Quero confirmar a minha encomenda.',
    '',
    `Número da encomenda: ${order.orderNumber}`,
    `Cliente: ${order.customerName}`,
    `Produto: ${order.itemsSummary}`,
    `Quantidade: ${order.itemCount}`,
    `ID/Username: ${order.playerSummary}`,
    `Método de pagamento: ${order.paymentMethodName}`,
    `Valor total: ${formatKz(order.totalKz)}`,
    `Data e hora: ${formatDateTimePt(order.createdAt)}`,
    `Estado: ${order.status}`,
    '',
    'Vou enviar o comprovativo para verificação.',
  ].join('\n');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function validateFileForReceipt(file: File): string | null {
  const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const allowedExt = ['jpg', 'jpeg', 'png', 'pdf'];
  if (!allowedMime.includes(file.type) && !allowedExt.includes(ext)) {
    return 'Formato inválido. Apenas JPG, JPEG, PNG ou PDF são aceites.';
  }
  if (file.size === 0) {
    return 'O ficheiro está vazio. Seleciona um comprovativo válido.';
  }
  if (file.size > 5 * 1024 * 1024) {
    return 'O ficheiro excede o limite de 5 MB.';
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function csvEscape(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
