import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  AccountStatus,
  AdminLogRecord,
  AdminRoleRecord,
  AnnouncementRecord,
  CartItem,
  OrderHistoryEntry,
  OrderItem,
  OrderReceipt,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  Product,
  PromoCodeRecord,
  StoreSettings,
  SystemErrorRecord,
  UserProfile,
} from '../types';
import {
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SETTINGS,
  INITIAL_PRODUCTS,
} from './constants';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import { sanitizeId, summarizeCartItems } from './formatters';

const SETTINGS_DOC_ID = 'store_config';

export async function fetchPublicProducts(): Promise<Product[]> {
  try {
    const q = query(
      collection(db, 'products'),
      orderBy('sortOrder', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }
}

export async function fetchStoreSettings(): Promise<StoreSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', SETTINGS_DOC_ID));
    if (!snap.exists()) return null;
    return snap.data() as StoreSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `settings/${SETTINGS_DOC_ID}`);
  }
}

export async function fetchPaymentMethods(): Promise<PaymentMethod[]> {
  try {
    const q = query(
      collection(db, 'paymentMethods'),
      orderBy('sortOrder', 'asc'),
      limit(20)
    );
    const snap = await getDocs(q);
    if (snap.empty) return [];
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentMethod, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'paymentMethods');
  }
}

export async function checkIsAdminDoc(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', sanitizeId(uid)));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function upsertUserProfile(profile: {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
}): Promise<UserProfile> {
  const safeUid = sanitizeId(profile.uid);
  const userRef = doc(db, 'users', safeUid);
  try {
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      const payload = {
        uid: safeUid,
        displayName: profile.displayName.slice(0, 120) || 'Cliente ETC',
        email: profile.email.slice(0, 200),
        phone: (profile.phone ?? '').slice(0, 32),
        role: 'customer' as const,
        accountStatus: 'active' as AccountStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      return { ...payload };
    }
    return existingSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${safeUid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; phone: string }
): Promise<void> {
  const safeUid = sanitizeId(uid);
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      displayName: updates.displayName.trim().slice(0, 120) || 'Cliente ETC',
      phone: updates.phone.trim().slice(0, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${safeUid}`);
  }
}

export async function seedInitialStoreData(actor: {
  uid: string;
  email: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);

    for (const product of INITIAL_PRODUCTS) {
      batch.set(doc(db, 'products', product.id), {
        ...product,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const method of DEFAULT_PAYMENT_METHODS) {
      batch.set(doc(db, 'paymentMethods', method.id), {
        ...method,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'settings', SETTINGS_DOC_ID), {
      ...DEFAULT_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    const logRef = doc(collection(db, 'adminLogs'));
    batch.set(logRef, {
      actorUid: sanitizeId(actor.uid),
      actorEmail: actor.email.slice(0, 200),
      action: 'Inicialização do catálogo e configurações padrão',
      targetType: 'seed',
      targetId: SETTINGS_DOC_ID,
      details: `${INITIAL_PRODUCTS.length} produtos e ${DEFAULT_PAYMENT_METHODS.length} métodos sincronizados.`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products/paymentMethods/settings');
  }
}

export async function saveProduct(
  product: Product,
  actor: { uid: string; email: string },
  isNew: boolean
): Promise<void> {
  const safeId = sanitizeId(product.id);
  try {
    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      id: safeId,
      category: product.category,
      name: product.name.trim().slice(0, 140),
      amountLabel: product.amountLabel.trim().slice(0, 80),
      priceKz: Math.max(1, Math.round(Number(product.priceKz))),
      imageUrl: product.imageUrl.trim().slice(0, 500),
      description: product.description.trim().slice(0, 400),
      available: Boolean(product.available),
      active: Boolean(product.active),
      featured: Boolean(product.featured),
      popular: Boolean(product.popular),
      sortOrder: Math.max(0, Math.round(Number(product.sortOrder || 0))),
      updatedAt: serverTimestamp(),
    };
    if (product.originalPriceKz && product.originalPriceKz > 0) {
      payload.originalPriceKz = Math.round(product.originalPriceKz);
    }
    if (isNew) {
      payload.createdAt = serverTimestamp();
    }

    batch.set(doc(db, 'products', safeId), payload, { merge: !isNew });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(actor.uid),
      actorEmail: actor.email.slice(0, 200),
      action: isNew ? 'Produto criado' : 'Produto atualizado',
      targetType: 'product',
      targetId: safeId,
      details: `${product.name} — ${Math.round(product.priceKz)} Kz`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${safeId}`);
  }
}

export async function removeProduct(
  productId: string,
  productName: string,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeId(productId);
  try {
    await deleteDoc(doc(db, 'products', safeId));
    await setDoc(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(actor.uid),
      actorEmail: actor.email.slice(0, 200),
      action: 'Produto eliminado',
      targetType: 'product',
      targetId: safeId,
      details: `Removido: ${productName}`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${safeId}`);
  }
}

export async function savePaymentMethod(
  method: PaymentMethod,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeId(method.id);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'paymentMethods', safeId), {
      id: safeId,
      code: method.code,
      name: method.name.trim().slice(0, 100),
      accountLabel: (method.accountLabel ?? '').trim().slice(0, 100),
      number: method.number.trim().slice(0, 80),
      reference: method.reference.trim().slice(0, 80),
      holder: method.holder.trim().slice(0, 120),
      instructions: method.instructions.trim().slice(0, 600),
      feePercent: Math.max(0, Math.min(50, Number(method.feePercent || 0))),
      enabled: Boolean(method.enabled),
      isCardGateway: Boolean(method.isCardGateway),
      sortOrder: Math.max(0, Math.round(Number(method.sortOrder || 0))),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(actor.uid),
      actorEmail: actor.email.slice(0, 200),
      action: 'Método de pagamento atualizado',
      targetType: 'payment_method',
      targetId: safeId,
      details: `${method.name} (${method.enabled ? 'Ativo' : 'Desativo'}, taxa ${method.feePercent}%)`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `paymentMethods/${safeId}`);
  }
}

export async function saveStoreSettings(
  settings: StoreSettings,
  actor: { uid: string; email: string }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', SETTINGS_DOC_ID), {
      paypayFeePercent: Math.max(0, Math.min(50, Number(settings.paypayFeePercent))),
      afrimoneyFeePercent: Math.max(0, Math.min(50, Number(settings.afrimoneyFeePercent))),
      unitelFeePercent: Math.max(0, Math.min(50, Number(settings.unitelFeePercent))),
      mastercardRateKz: Math.max(1, Number(settings.mastercardRateKz)),
      visaRateKz: Math.max(1, Number(settings.visaRateKz)),
      whatsappNumber: settings.whatsappNumber.trim().slice(0, 30),
      supportEmail: settings.supportEmail.trim().slice(0, 200),
      tiktokUrl: settings.tiktokUrl.trim().slice(0, 300),
      facebookUrl: settings.facebookUrl.trim().slice(0, 300),
      platformCommissionPercent: Math.max(0, Math.min(50, Number(settings.platformCommissionPercent ?? 0))),
      maintenanceMode: Boolean(settings.maintenanceMode ?? false),
      checkoutEnabled: Boolean(settings.checkoutEnabled ?? true),
      registrationsEnabled: Boolean(settings.registrationsEnabled ?? true),
      globalNoticeText: (settings.globalNoticeText ?? '').trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(actor.uid),
      actorEmail: actor.email.slice(0, 200),
      action: 'Configurações globais atualizadas',
      targetType: 'settings',
      targetId: SETTINGS_DOC_ID,
      details: `PayPay ${settings.paypayFeePercent}% · Afrimoney ${settings.afrimoneyFeePercent}% · Unitel ${settings.unitelFeePercent}% · Comissão ${settings.platformCommissionPercent ?? 0}% · Manutenção: ${settings.maintenanceMode ? 'ON' : 'OFF'}`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `settings/${SETTINGS_DOC_ID}`);
  }
}

export async function createOrderWithItems(params: {
  orderNumber: string;
  idempotencyKey: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  items: CartItem[];
  subtotalKz: number;
  feeKz: number;
  feePercentApplied: number;
  totalKz: number;
  totalUsd: number;
  exchangeRateUsed: number;
  paymentMethodId: string;
  paymentMethodName: string;
  promoCode?: string;
  discountKz?: number;
}): Promise<OrderRecord> {
  const safeUid = sanitizeId(params.userId);
  const { itemsSummary, playerSummary, itemCount } = summarizeCartItems(params.items);
  const orderRef = doc(db, 'orders', sanitizeId(params.idempotencyKey));
  try {
    const existing = await getDoc(orderRef);
    if (existing.exists()) {
      return { id: existing.id, ...(existing.data() as Omit<OrderRecord, 'id'>) };
    }
  } catch (error) {
    // Only surface unexpected permission/network errors on the pre-create check
    const msg = error instanceof Error ? error.message : String(error);
    if (!msg.toLowerCase().includes('not-found')) {
      handleFirestoreError(error, OperationType.GET, `orders/${orderRef.id}`);
    }
  }

  try {
    const batch = writeBatch(db);
    const orderData: Record<string, unknown> = {
      orderNumber: params.orderNumber,
      userId: safeUid,
      customerName: params.customerName.trim().slice(0, 120) || 'Cliente',
      customerEmail: params.customerEmail.trim().slice(0, 200),
      customerPhone: params.customerPhone.trim().slice(0, 32),
      itemsSummary,
      playerSummary,
      itemCount,
      subtotalKz: Math.round(params.subtotalKz),
      feeKz: Math.round(params.feeKz),
      feePercentApplied: Number(params.feePercentApplied),
      totalKz: Math.max(0, Math.round(params.totalKz)),
      totalUsd: Number(params.totalUsd.toFixed(2)),
      exchangeRateUsed: Number(params.exchangeRateUsed),
      paymentMethodId: sanitizeId(params.paymentMethodId),
      paymentMethodName: params.paymentMethodName.trim().slice(0, 100),
      status: 'Aguardando pagamento' as OrderStatus,
      receiptUploaded: false,
      idempotencyKey: sanitizeId(params.idempotencyKey),
      refundStatus: 'none',
      refundAmountKz: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.promoCode && params.promoCode.trim()) {
      orderData.promoCode = params.promoCode.trim().toUpperCase().slice(0, 40);
      orderData.discountKz = Math.max(0, Math.round(params.discountKz || 0));
    }

    batch.set(orderRef, orderData);

    for (const item of params.items) {
      const itemRef = doc(collection(db, 'orders', orderRef.id, 'items'));
      batch.set(itemRef, {
        productId: sanitizeId(item.productId),
        productName: item.productName.slice(0, 140),
        category: item.category,
        amountLabel: item.amountLabel.slice(0, 80),
        quantity: item.quantity,
        unitPriceKz: Math.round(item.unitPriceKz),
        lineTotalKz: Math.round(item.unitPriceKz * item.quantity),
        playerId: (item.playerDetails.playerId || '').slice(0, 100),
        nicknameOrUsername: (item.playerDetails.nicknameOrUsername || '').slice(0, 100),
        extraAccountId: (item.playerDetails.extraAccountId || '').slice(0, 100),
        userId: safeUid,
      });
    }

    const histRef = doc(collection(db, 'orders', orderRef.id, 'history'));
    batch.set(histRef, {
      orderId: orderRef.id,
      userId: safeUid,
      fromStatus: 'Novo',
      toStatus: 'Aguardando pagamento',
      note: 'Encomenda registada pelo cliente. A aguardar pagamento e comprovativo.',
      changedByUid: safeUid,
      changedByEmail: params.customerEmail.slice(0, 200),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      id: orderRef.id,
      ...(orderData as Omit<OrderRecord, 'id'>),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderRef.id}`);
  }
}

let storageMarkedUnavailable = false;
const CHUNK_SIZE_CHARS = 200000;

function detectReceiptMime(file: File): OrderReceipt['mimeType'] {
  if (file.type === 'application/pdf') return 'application/pdf';
  if (file.type === 'image/png') return 'image/png';
  if (file.type === 'image/jpeg' || file.type === 'image/jpg') return 'image/jpeg';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  return 'image/jpeg';
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler o ficheiro selecionado.'));
    reader.readAsDataURL(file);
  });
}

async function prepareReceiptBase64(
  file: File,
  mimeType: OrderReceipt['mimeType']
): Promise<{ base64: string; finalMime: OrderReceipt['mimeType']; finalSize: number }> {
  if (mimeType === 'application/pdf') {
    const dataUrl = await readFileAsDataUrl(file);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    return { base64, finalMime: mimeType, finalSize: file.size };
  }

  // Compress large camera photos/screenshots to keep private storage fast and sharp
  if (file.size <= 350 * 1024) {
    const dataUrl = await readFileAsDataUrl(file);
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      finalMime: mimeType,
      finalSize: file.size,
    };
  }

  try {
    const dataUrl = await readFileAsDataUrl(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Imagem inválida.'));
      el.src = dataUrl;
    });
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const compressedUrl = canvas.toDataURL('image/jpeg', 0.78);
    const commaIdx = compressedUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? compressedUrl.slice(commaIdx + 1) : compressedUrl;
    const estimatedBytes = Math.round((base64.length * 3) / 4);
    return { base64, finalMime: 'image/jpeg', finalSize: estimatedBytes };
  } catch {
    const dataUrl = await readFileAsDataUrl(file);
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      finalMime: mimeType,
      finalSize: file.size,
    };
  }
}

export async function uploadOrderReceipt(params: {
  orderId: string;
  userId: string;
  userEmail: string;
  file: File;
  previousStatus?: OrderStatus;
}): Promise<{ uploadedToStorage: boolean; storageError?: string; receipt: OrderReceipt }> {
  const safeOrderId = sanitizeId(params.orderId);
  const safeUid = sanitizeId(params.userId);
  const safeFileName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || 'comprovativo';
  const storagePath = `receipts/${safeUid}/${safeOrderId}/${Date.now()}_${safeFileName}`;
  const detectedMime = detectReceiptMime(params.file);
  const fromStatus = params.previousStatus || 'Aguardando pagamento';

  let uploadedToStorage = false;
  let downloadUrl = '';
  let storageMode: 'storage' | 'firestore' = 'firestore';
  let chunkCount = 0;
  let finalMime: OrderReceipt['mimeType'] = detectedMime;
  let finalSize = params.file.size;
  let base64Chunks: string[] = [];

  // Attempt Firebase Storage first when not already known unavailable in this session
  if (!storageMarkedUnavailable) {
    try {
      const fileRef = ref(storage, storagePath);
      await Promise.race([
        uploadBytes(fileRef, params.file, { contentType: detectedMime }),
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('storage-timeout')), 4500)
        ),
      ]);
      downloadUrl = await getDownloadURL(fileRef);
      uploadedToStorage = true;
      storageMode = 'storage';
    } catch {
      storageMarkedUnavailable = true;
      uploadedToStorage = false;
      storageMode = 'firestore';
    }
  }

  // Fallback: store actual receipt bytes securely in private Firestore chunks (owner & admin only)
  if (!uploadedToStorage) {
    const prepared = await prepareReceiptBase64(params.file, detectedMime);
    finalMime = prepared.finalMime;
    finalSize = prepared.finalSize;
    for (let i = 0; i < prepared.base64.length; i += CHUNK_SIZE_CHARS) {
      base64Chunks.push(prepared.base64.slice(i, i + CHUNK_SIZE_CHARS));
    }
    if (base64Chunks.length === 0) {
      throw new Error('O ficheiro selecionado está vazio.');
    }
    if (base64Chunks.length >= 40) {
      throw new Error('O ficheiro PDF é demasiado grande para envio direto. Comprime o PDF (máx. ~4 MB) ou envia uma captura de ecrã JPG/PNG.');
    }
    chunkCount = base64Chunks.length;
  }

  try {
    const batch = writeBatch(db);
    const receiptRef = doc(collection(db, 'orders', safeOrderId, 'receipts'));
    const receiptPayload = {
      orderId: safeOrderId,
      userId: safeUid,
      fileName: safeFileName,
      mimeType: finalMime,
      sizeBytes: Math.min(5242880, Math.max(1, finalSize)),
      storagePath,
      downloadUrl: downloadUrl.slice(0, 1000),
      uploadedToStorage,
      storageMode,
      chunkCount,
      verificationStatus: 'Pendente de verificação' as const,
      createdAt: serverTimestamp(),
    };
    batch.set(receiptRef, receiptPayload);

    if (storageMode === 'firestore') {
      base64Chunks.forEach((chunkData, index) => {
        const chunkRef = doc(
          db,
          'orders',
          safeOrderId,
          'receipts',
          receiptRef.id,
          'chunks',
          `chunk_${index}`
        );
        batch.set(chunkRef, {
          orderId: safeOrderId,
          receiptId: receiptRef.id,
          userId: safeUid,
          chunkIndex: index,
          data: chunkData,
        });
      });
    }

    batch.update(doc(db, 'orders', safeOrderId), {
      status: 'Comprovativo recebido' as OrderStatus,
      receiptFileName: safeFileName,
      receiptStoragePath: storageMode === 'storage' ? storagePath : `firestore:${receiptRef.id}`,
      receiptMimeType: finalMime,
      receiptSizeBytes: Math.min(5242880, Math.max(1, finalSize)),
      receiptUploaded: true,
      updatedAt: serverTimestamp(),
    });

    const histRef = doc(collection(db, 'orders', safeOrderId, 'history'));
    batch.set(histRef, {
      orderId: safeOrderId,
      userId: safeUid,
      fromStatus,
      toStatus: 'Comprovativo recebido',
      note: `Comprovativo carregado e guardado com segurança (${safeFileName}). Não confirma pagamento automaticamente.`,
      changedByUid: safeUid,
      changedByEmail: params.userEmail.slice(0, 200),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      uploadedToStorage: true,
      receipt: { id: receiptRef.id, ...receiptPayload, createdAt: new Date() },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${safeOrderId}`);
  }
}

export async function fetchReceiptFileUrl(
  orderId: string,
  receipt: OrderReceipt
): Promise<string | null> {
  if (receipt.downloadUrl) {
    return receipt.downloadUrl;
  }
  if (!receipt.id) return null;
  const safeOrderId = sanitizeId(orderId);
  const safeReceiptId = sanitizeId(receipt.id);
  try {
    const q = query(
      collection(db, 'orders', safeOrderId, 'receipts', safeReceiptId, 'chunks'),
      orderBy('chunkIndex', 'asc'),
      limit(40)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const base64 = snap.docs.map((d) => String(d.data().data || '')).join('');
    const binaryStr = window.atob(base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: receipt.mimeType || 'image/jpeg' });
    return URL.createObjectURL(blob);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `orders/${safeOrderId}/receipts/${safeReceiptId}/chunks`
    );
  }
}

export async function cancelCustomerOrder(params: {
  orderId: string;
  userId: string;
  userEmail: string;
  reason?: string;
}): Promise<void> {
  const safeOrderId = sanitizeId(params.orderId);
  const safeUid = sanitizeId(params.userId);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', safeOrderId), {
      status: 'Cancelado' as OrderStatus,
      notes: (params.reason || 'Cancelado pelo cliente antes da confirmação.').slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'orders', safeOrderId, 'history')), {
      orderId: safeOrderId,
      userId: safeUid,
      fromStatus: 'Aguardando pagamento',
      toStatus: 'Cancelado',
      note: (params.reason || 'Encomenda cancelada pelo cliente.').slice(0, 400),
      changedByUid: safeUid,
      changedByEmail: params.userEmail.slice(0, 200),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${safeOrderId}`);
  }
}

export async function fetchOrderDetails(orderId: string): Promise<{
  items: OrderItem[];
  history: OrderHistoryEntry[];
  receipts: OrderReceipt[];
}> {
  const safeOrderId = sanitizeId(orderId);
  try {
    const [itemsSnap, historySnap, receiptsSnap] = await Promise.all([
      getDocs(query(collection(db, 'orders', safeOrderId, 'items'), limit(50))),
      getDocs(query(collection(db, 'orders', safeOrderId, 'history'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'orders', safeOrderId, 'receipts'), orderBy('createdAt', 'desc'), limit(10))),
    ]);
    return {
      items: itemsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderItem, 'id'>) })),
      history: historySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderHistoryEntry, 'id'>) })),
      receipts: receiptsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderReceipt, 'id'>) })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `orders/${safeOrderId}`);
  }
}

export async function fetchAllOrdersAdmin(): Promise<OrderRecord[]> {
  try {
    const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fetchCustomerOrders(uid: string): Promise<OrderRecord[]> {
  const safeUid = sanitizeId(uid);
  try {
    const q = query(
      collection(db, 'orders'),
      where('userId', '==', safeUid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function updateOrderStatusAdmin(params: {
  order: OrderRecord;
  newStatus: OrderStatus;
  note: string;
  actor: { uid: string; email: string };
}): Promise<void> {
  const safeOrderId = sanitizeId(params.order.id);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', safeOrderId), {
      status: params.newStatus,
      notes: params.note.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'orders', safeOrderId, 'history')), {
      orderId: safeOrderId,
      userId: sanitizeId(params.order.userId),
      fromStatus: params.order.status,
      toStatus: params.newStatus,
      note: params.note.trim().slice(0, 400) || `Estado atualizado para ${params.newStatus}.`,
      changedByUid: sanitizeId(params.actor.uid),
      changedByEmail: params.actor.email.slice(0, 200),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(params.actor.uid),
      actorEmail: params.actor.email.slice(0, 200),
      action: `Estado alterado: ${params.newStatus}`,
      targetType: 'order',
      targetId: params.order.orderNumber,
      details: `${params.order.status} → ${params.newStatus}. ${params.note}`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${safeOrderId}`);
  }
}

export async function updateReceiptVerificationAdmin(params: {
  orderId: string;
  receiptId: string;
  verificationStatus: 'Aprovado' | 'Rejeitado';
  actor: { uid: string; email: string };
}): Promise<void> {
  const safeOrderId = sanitizeId(params.orderId);
  const safeReceiptId = sanitizeId(params.receiptId);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', safeOrderId, 'receipts', safeReceiptId), {
      verificationStatus: params.verificationStatus,
    });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(params.actor.uid),
      actorEmail: params.actor.email.slice(0, 200),
      action: `Comprovativo ${params.verificationStatus.toLowerCase()}`,
      targetType: 'receipt',
      targetId: safeReceiptId,
      details: `Encomenda ${safeOrderId} — verificação de comprovativo: ${params.verificationStatus}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${safeOrderId}/receipts/${safeReceiptId}`);
  }
}

export async function fetchAdminLogs(): Promise<AdminLogRecord[]> {
  try {
    const q = query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLogRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'adminLogs');
  }
}

export async function addAdminLog(params: {
  actor: { uid: string; email: string };
  action: string;
  targetType: AdminLogRecord['targetType'];
  targetId: string;
  details: string;
}): Promise<void> {
  try {
    await setDoc(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(params.actor.uid),
      actorEmail: params.actor.email.slice(0, 200),
      action: params.action.slice(0, 120),
      targetType: params.targetType,
      targetId: params.targetId.slice(0, 128),
      details: params.details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking secondary audit write
  }
}

export async function updateUserAdmin(params: {
  targetUser: UserProfile;
  accountStatus: AccountStatus;
  suspensionReason: string;
  actor: { uid: string; email: string };
}): Promise<void> {
  const safeUid = sanitizeId(params.targetUser.uid);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', safeUid), {
      accountStatus: params.accountStatus,
      suspensionReason: params.suspensionReason.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(params.actor.uid),
      actorEmail: params.actor.email.slice(0, 200),
      action: `Estado da conta alterado: ${params.accountStatus}`,
      targetType: 'user',
      targetId: safeUid,
      details: `${params.targetUser.email} → ${params.accountStatus}. ${params.suspensionReason}`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${safeUid}`);
  }
}

export async function processOrderRefundAdmin(params: {
  order: OrderRecord;
  refundStatus: 'requested' | 'approved' | 'rejected';
  refundAmountKz: number;
  refundNote: string;
  actor: { uid: string; email: string };
}): Promise<void> {
  const safeOrderId = sanitizeId(params.order.id);
  const amount = Math.max(0, Math.min(params.order.totalKz, Math.round(params.refundAmountKz)));
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', safeOrderId), {
      refundStatus: params.refundStatus,
      refundAmountKz: amount,
      refundNote: params.refundNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'orders', safeOrderId, 'history')), {
      orderId: safeOrderId,
      userId: sanitizeId(params.order.userId),
      fromStatus: params.order.status,
      toStatus: params.order.status,
      note: `Reembolso (${params.refundStatus}): ${amount} Kz. ${params.refundNote}`.slice(0, 400),
      changedByUid: sanitizeId(params.actor.uid),
      changedByEmail: params.actor.email.slice(0, 200),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(params.actor.uid),
      actorEmail: params.actor.email.slice(0, 200),
      action: `Reembolso ${params.refundStatus}`,
      targetType: 'refund',
      targetId: params.order.orderNumber,
      details: `${amount} Kz · ${params.refundNote}`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${safeOrderId}`);
  }
}

export async function addSecondaryAdmin(params: {
  uid: string;
  email: string;
  actor: { uid: string; email: string };
}): Promise<void> {
  const safeUid = sanitizeId(params.uid);
  const safeEmail = params.email.trim().toLowerCase().slice(0, 200);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins', safeUid), {
      uid: safeUid,
      email: safeEmail,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(params.actor.uid),
      actorEmail: params.actor.email.slice(0, 200),
      action: 'Administrador secundário adicionado',
      targetType: 'admin',
      targetId: safeUid,
      details: `Permissão administrativa concedida a ${safeEmail}`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${safeUid}`);
  }
}

export async function removeSecondaryAdmin(params: {
  admin: AdminRoleRecord;
  actor: { uid: string; email: string };
}): Promise<void> {
  const safeUid = sanitizeId(params.admin.uid);
  try {
    await deleteDoc(doc(db, 'admins', safeUid));
    await addAdminLog({
      actor: params.actor,
      action: 'Administrador secundário removido',
      targetType: 'admin',
      targetId: safeUid,
      details: `Permissão revogada de ${params.admin.email}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${safeUid}`);
  }
}

export async function saveAnnouncement(
  item: Omit<AnnouncementRecord, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeId(item.id);
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      title: item.title.trim().slice(0, 120),
      message: item.message.trim().slice(0, 400),
      severity: item.severity,
      active: Boolean(item.active),
      updatedAt: serverTimestamp(),
    };
    if (isNew) payload.createdAt = serverTimestamp();
    const batch = writeBatch(db);
    batch.set(doc(db, 'announcements', safeId), payload, { merge: !isNew });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(actor.uid),
      actorEmail: actor.email.slice(0, 200),
      action: isNew ? 'Aviso global criado' : 'Aviso global atualizado',
      targetType: 'announcement',
      targetId: safeId,
      details: `${item.title} (${item.active ? 'Ativo' : 'Inativo'})`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `announcements/${safeId}`);
  }
}

export async function deleteAnnouncement(
  id: string,
  title: string,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'announcements', safeId));
    await addAdminLog({
      actor,
      action: 'Aviso global eliminado',
      targetType: 'announcement',
      targetId: safeId,
      details: `Removido: ${title}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${safeId}`);
  }
}

export async function savePromoCode(
  promo: Omit<PromoCodeRecord, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeId(promo.id);
  try {
    const cleanCode = promo.code.trim().toUpperCase().slice(0, 40);
    const payload: Record<string, unknown> = {
      id: safeId,
      code: cleanCode,
      discountPercent: Math.max(1, Math.min(90, Number(promo.discountPercent))),
      description: promo.description.trim().slice(0, 240),
      active: Boolean(promo.active),
      updatedAt: serverTimestamp(),
    };
    if (isNew) payload.createdAt = serverTimestamp();
    const batch = writeBatch(db);
    batch.set(doc(db, 'promotions', safeId), payload, { merge: !isNew });
    batch.set(doc(collection(db, 'adminLogs')), {
      actorUid: sanitizeId(actor.uid),
      actorEmail: actor.email.slice(0, 200),
      action: isNew ? 'Código promocional criado' : 'Código promocional atualizado',
      targetType: 'promo',
      targetId: cleanCode,
      details: `${cleanCode} (-${payload.discountPercent}%, ${promo.active ? 'Ativo' : 'Inativo'})`.slice(0, 500),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `promotions/${safeId}`);
  }
}

export async function deletePromoCode(
  id: string,
  code: string,
  actor: { uid: string; email: string }
): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'promotions', safeId));
    await addAdminLog({
      actor,
      action: 'Código promocional eliminado',
      targetType: 'promo',
      targetId: code,
      details: `Código ${code} removido.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promotions/${safeId}`);
  }
}

export async function logSystemError(params: {
  source: string;
  message: string;
  userEmail?: string;
}): Promise<void> {
  try {
    await setDoc(doc(collection(db, 'systemErrors')), {
      source: params.source.slice(0, 80),
      message: params.message.slice(0, 600),
      userEmail: (params.userEmail || 'desconhecido').slice(0, 200),
      resolved: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Never cascade failures while logging an error
  }
}

export async function resolveSystemError(id: string, resolved: boolean): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await updateDoc(doc(db, 'systemErrors', safeId), { resolved });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `systemErrors/${safeId}`);
  }
}

export async function deleteSystemError(id: string): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'systemErrors', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `systemErrors/${safeId}`);
  }
}

export interface FullBackupPayload {
  version: number;
  exportedAt: string;
  products: Product[];
  paymentMethods: PaymentMethod[];
  settings: StoreSettings;
  announcements: AnnouncementRecord[];
  promotions: PromoCodeRecord[];
  orders: OrderRecord[];
  users: UserProfile[];
}

export async function exportFullBackupData(): Promise<FullBackupPayload> {
  const [prodSnap, pmSnap, setSnap, annSnap, promoSnap, ordSnap, usrSnap] = await Promise.all([
    getDocs(collection(db, 'products')),
    getDocs(collection(db, 'paymentMethods')),
    getDoc(doc(db, 'settings', SETTINGS_DOC_ID)),
    getDocs(collection(db, 'announcements')),
    getDocs(collection(db, 'promotions')),
    getDocs(query(collection(db, 'orders'), limit(500))),
    getDocs(query(collection(db, 'users'), limit(500))),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    products: prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })),
    paymentMethods: pmSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentMethod, 'id'>) })),
    settings: setSnap.exists() ? (setSnap.data() as StoreSettings) : DEFAULT_SETTINGS,
    announcements: annSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) })),
    promotions: promoSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PromoCodeRecord, 'id'>) })),
    orders: ordSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderRecord, 'id'>) })),
    users: usrSnap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })),
  };
}

export async function restoreCatalogFromBackup(
  backup: Partial<FullBackupPayload>,
  actor: { uid: string; email: string }
): Promise<{ restoredProducts: number; restoredMethods: number; restoredPromos: number }> {
  const batch = writeBatch(db);
  let restoredProducts = 0;
  let restoredMethods = 0;
  let restoredPromos = 0;

  if (Array.isArray(backup.products)) {
    for (const p of backup.products.slice(0, 150)) {
      if (!p.id || !p.name || !p.priceKz) continue;
      const safeId = sanitizeId(p.id);
      batch.set(doc(db, 'products', safeId), {
        id: safeId,
        category: p.category || 'free-fire',
        name: String(p.name).slice(0, 140),
        amountLabel: String(p.amountLabel || p.name).slice(0, 80),
        priceKz: Math.max(1, Math.round(Number(p.priceKz))),
        imageUrl: String(p.imageUrl || '').slice(0, 500),
        description: String(p.description || '').slice(0, 400),
        available: Boolean(p.available ?? true),
        active: Boolean(p.active ?? true),
        featured: Boolean(p.featured ?? false),
        popular: Boolean(p.popular ?? false),
        sortOrder: Math.max(0, Math.round(Number(p.sortOrder || 0))),
        updatedAt: serverTimestamp(),
      });
      restoredProducts += 1;
    }
  }

  if (Array.isArray(backup.paymentMethods)) {
    for (const m of backup.paymentMethods.slice(0, 20)) {
      if (!m.id || !m.code || !m.name) continue;
      const safeId = sanitizeId(m.id);
      batch.set(doc(db, 'paymentMethods', safeId), {
        id: safeId,
        code: m.code,
        name: String(m.name).slice(0, 100),
        accountLabel: String(m.accountLabel || '').slice(0, 100),
        number: String(m.number || '').slice(0, 80),
        reference: String(m.reference || '').slice(0, 80),
        holder: String(m.holder || '').slice(0, 120),
        instructions: String(m.instructions || '').slice(0, 600),
        feePercent: Math.max(0, Math.min(50, Number(m.feePercent || 0))),
        enabled: Boolean(m.enabled ?? true),
        isCardGateway: Boolean(m.isCardGateway ?? false),
        sortOrder: Math.max(0, Math.round(Number(m.sortOrder || 0))),
        updatedAt: serverTimestamp(),
      });
      restoredMethods += 1;
    }
  }

  if (backup.settings) {
    const s = backup.settings;
    batch.set(doc(db, 'settings', SETTINGS_DOC_ID), {
      paypayFeePercent: Math.max(0, Math.min(50, Number(s.paypayFeePercent ?? 3))),
      afrimoneyFeePercent: Math.max(0, Math.min(50, Number(s.afrimoneyFeePercent ?? 3))),
      unitelFeePercent: Math.max(0, Math.min(50, Number(s.unitelFeePercent ?? 3))),
      mastercardRateKz: Math.max(1, Number(s.mastercardRateKz ?? 9030)),
      visaRateKz: Math.max(1, Number(s.visaRateKz ?? 9030)),
      whatsappNumber: String(s.whatsappNumber ?? DEFAULT_SETTINGS.whatsappNumber).slice(0, 30),
      supportEmail: String(s.supportEmail ?? DEFAULT_SETTINGS.supportEmail).slice(0, 200),
      tiktokUrl: String(s.tiktokUrl ?? DEFAULT_SETTINGS.tiktokUrl).slice(0, 300),
      facebookUrl: String(s.facebookUrl ?? DEFAULT_SETTINGS.facebookUrl).slice(0, 300),
      platformCommissionPercent: Math.max(0, Math.min(50, Number(s.platformCommissionPercent ?? 0))),
      maintenanceMode: Boolean(s.maintenanceMode ?? false),
      checkoutEnabled: Boolean(s.checkoutEnabled ?? true),
      registrationsEnabled: Boolean(s.registrationsEnabled ?? true),
      globalNoticeText: String(s.globalNoticeText ?? '').slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  }

  if (Array.isArray(backup.promotions)) {
    for (const pr of backup.promotions.slice(0, 50)) {
      if (!pr.id || !pr.code) continue;
      const safeId = sanitizeId(pr.id);
      batch.set(doc(db, 'promotions', safeId), {
        id: safeId,
        code: String(pr.code).toUpperCase().slice(0, 40),
        discountPercent: Math.max(1, Math.min(90, Number(pr.discountPercent || 5))),
        description: String(pr.description || '').slice(0, 240),
        active: Boolean(pr.active ?? true),
        updatedAt: serverTimestamp(),
      });
      restoredPromos += 1;
    }
  }

  batch.set(doc(collection(db, 'adminLogs')), {
    actorUid: sanitizeId(actor.uid),
    actorEmail: actor.email.slice(0, 200),
    action: 'Restauro de backup aplicado',
    targetType: 'backup',
    targetId: 'catalog-settings',
    details: `${restoredProducts} produtos, ${restoredMethods} métodos, ${restoredPromos} promoções restaurados.`.slice(0, 500),
    createdAt: serverTimestamp(),
  });

  await batch.commit();
  return { restoredProducts, restoredMethods, restoredPromos };
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  try {
    const q = query(collection(db, 'users'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchAdminRoles(): Promise<AdminRoleRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRoleRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function fetchSystemErrors(): Promise<SystemErrorRecord[]> {
  try {
    const q = query(collection(db, 'systemErrors'), orderBy('createdAt', 'desc'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SystemErrorRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'systemErrors');
  }
}
