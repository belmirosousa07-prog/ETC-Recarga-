export type GameCategory = 'free-fire' | 'roblox' | 'dream-league-soccer';

export type OrderStatus =
  | 'Aguardando pagamento'
  | 'Comprovativo recebido'
  | 'Em verificação'
  | 'Pagamento confirmado'
  | 'Em processamento'
  | 'Entregue'
  | 'Rejeitado'
  | 'Cancelado';

export type PaymentMethodCode =
  | 'multicaixa-1'
  | 'multicaixa-2'
  | 'paypay'
  | 'afrimoney'
  | 'unitel-money'
  | 'visa'
  | 'mastercard';

export type AppView =
  | 'home'
  | 'catalog'
  | 'checkout'
  | 'account'
  | 'admin'
  | 'master-login'
  | 'support';

export type AccountStatus = 'active' | 'inactive' | 'suspended' | 'blocked';

export interface Product {
  id: string;
  category: GameCategory;
  name: string;
  amountLabel: string;
  priceKz: number;
  originalPriceKz?: number;
  imageUrl: string;
  description: string;
  available: boolean;
  active: boolean;
  featured: boolean;
  popular: boolean;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentMethod {
  id: string;
  code: PaymentMethodCode;
  name: string;
  accountLabel?: string;
  number: string;
  reference: string;
  holder: string;
  instructions: string;
  feePercent: number;
  enabled: boolean;
  isCardGateway: boolean;
  sortOrder: number;
  updatedAt?: unknown;
}

export interface StoreSettings {
  paypayFeePercent: number;
  afrimoneyFeePercent: number;
  unitelFeePercent: number;
  mastercardRateKz: number;
  visaRateKz: number;
  whatsappNumber: string;
  supportEmail: string;
  tiktokUrl: string;
  facebookUrl: string;
  platformCommissionPercent?: number;
  maintenanceMode?: boolean;
  checkoutEnabled?: boolean;
  registrationsEnabled?: boolean;
  globalNoticeText?: string;
  updatedAt?: unknown;
}

export interface PlayerDetails {
  playerId: string;
  nicknameOrUsername: string;
  extraAccountId?: string;
}

export interface CartItem {
  cartKey: string;
  productId: string;
  productName: string;
  category: GameCategory;
  amountLabel: string;
  imageUrl: string;
  unitPriceKz: number;
  quantity: number;
  playerDetails: PlayerDetails;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  role: 'customer' | 'admin';
  accountStatus?: AccountStatus;
  suspensionReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  id?: string;
  productId: string;
  productName: string;
  category: GameCategory;
  amountLabel: string;
  quantity: number;
  unitPriceKz: number;
  lineTotalKz: number;
  playerId: string;
  nicknameOrUsername: string;
  extraAccountId: string;
  userId: string;
}

export interface OrderHistoryEntry {
  id?: string;
  orderId: string;
  userId: string;
  fromStatus: string;
  toStatus: string;
  note: string;
  changedByUid: string;
  changedByEmail: string;
  createdAt?: unknown;
}

export interface OrderReceipt {
  id?: string;
  orderId: string;
  userId: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/jpg' | 'image/png' | 'application/pdf';
  sizeBytes: number;
  storagePath: string;
  downloadUrl: string;
  uploadedToStorage: boolean;
  storageMode?: 'storage' | 'firestore';
  chunkCount?: number;
  verificationStatus: 'Pendente de verificação' | 'Aprovado' | 'Rejeitado';
  createdAt?: unknown;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  itemsSummary: string;
  playerSummary: string;
  itemCount: number;
  subtotalKz: number;
  feeKz: number;
  feePercentApplied: number;
  totalKz: number;
  totalUsd: number;
  exchangeRateUsed: number;
  paymentMethodId: string;
  paymentMethodName: string;
  status: OrderStatus;
  receiptFileName?: string;
  receiptStoragePath?: string;
  receiptMimeType?: string;
  receiptSizeBytes?: number;
  receiptUploaded: boolean;
  idempotencyKey: string;
  notes?: string;
  promoCode?: string;
  discountKz?: number;
  refundStatus?: 'none' | 'requested' | 'approved' | 'rejected';
  refundAmountKz?: number;
  refundNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType:
    | 'order'
    | 'product'
    | 'payment_method'
    | 'settings'
    | 'receipt'
    | 'seed'
    | 'user'
    | 'admin'
    | 'announcement'
    | 'promo'
    | 'refund'
    | 'backup'
    | 'session';
  targetId: string;
  details: string;
  createdAt?: unknown;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'promo' | 'warning';
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PromoCodeRecord {
  id: string;
  code: string;
  discountPercent: number;
  description: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SystemErrorRecord {
  id: string;
  source: string;
  message: string;
  userEmail: string;
  resolved: boolean;
  createdAt?: unknown;
}

export interface AdminRoleRecord {
  id: string;
  uid: string;
  email: string;
  createdAt?: unknown;
}

export interface MasterSessionInfo {
  id: string;
  email: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  revoked: boolean;
  isCurrent: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
