import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AnalysisMode,
  AnalyzeResponse,
  CounterpartyPersona,
  OutcomeStatus,
  PriceAnalysisRecord,
  ReceiptEvidenceType,
  SalesChannel,
  SparringMessage,
  SparringSessionRecord,
  SparringStatus,
  VerifiedReceiptRecord,
} from '../types/tawar';
import { sanitizeSafeHttpUrl } from './format';

function clampString(val: unknown, maxLen: number): string {
  const str = typeof val === 'string' ? val.trim() : '';
  return Array.from(str).slice(0, maxLen).join('');
}

function clampNonEmptyString(candidates: unknown[], fallback: string, maxLen: number): string {
  for (const candidate of candidates) {
    const cleaned = clampString(candidate, maxLen);
    if (cleaned.length >= 1) return cleaned;
  }
  return clampString(fallback, maxLen) || 'Data';
}

function clampNumber(val: unknown, min: number, max: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function clampChannel(val: unknown): SalesChannel {
  return val === 'offline' || val === 'online' || val === 'marketplace' ? val : 'marketplace';
}

function clampMode(val: unknown): AnalysisMode {
  return val === 'seller' ? 'seller' : 'buyer';
}

function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

function extractKeywords(itemName: string, category: string, city: string): string[] {
  const raw = `${itemName} ${category} ${city}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .map((w) => w.slice(0, 40));
  const unique = Array.from(new Set(raw)).slice(0, 10);
  return unique.length > 0 ? unique : ['barang'];
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    const secs = Number((val as { seconds: number }).seconds);
    if (Number.isFinite(secs)) return secs * 1000;
  }
  return Date.now();
}

export async function syncUserProfile(user: User, preferredCity?: string): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const existingSnap = await getDoc(ref);
    const safePhotoRaw = sanitizeSafeHttpUrl(user.photoURL || '', 500);
    const safePhoto = safePhotoRaw.startsWith('https://') ? safePhotoRaw : '';
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        userId: user.uid,
        displayName: clampString(user.displayName || 'Pengguna Wargain', 120),
        email: clampString(user.email || '', 200),
        photoURL: safePhoto,
        preferredCity: clampString(preferredCity || 'Jakarta Selatan', 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (preferredCity !== undefined) {
      const existingPhoto = sanitizeSafeHttpUrl(existingSnap.data().photoURL || '', 500);
      await updateDoc(ref, {
        displayName: clampString(user.displayName || existingSnap.data().displayName || '', 120),
        photoURL: safePhoto || (existingPhoto.startsWith('https://') ? existingPhoto : ''),
        preferredCity: clampString(preferredCity, 80),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserPreferredCity(uid: string): Promise<string> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return clampString(snap.data().preferredCity, 80) || 'Jakarta Selatan';
    }
    return 'Jakarta Selatan';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePriceAnalysis(
  uid: string,
  input: {
    mode: AnalysisMode;
    itemName: string;
    category: string;
    city: string;
    channel: SalesChannel;
    declaredCondition: string;
    sellerReason: string;
    askingPrice: number;
  },
  result: AnalyzeResponse,
): Promise<PriceAnalysisRecord> {
  const id = generateSafeId('anl');
  const path = `analyses/${id}`;

  const safeMode = clampMode(input.mode);
  const safeChannel = clampChannel(input.channel);
  const safeVerdict =
    result.verdictCode === 'overpriced' ||
    result.verdictCode === 'fair' ||
    result.verdictCode === 'underpriced' ||
    result.verdictCode === 'recommended_pricing'
      ? result.verdictCode
      : safeMode === 'seller'
        ? 'recommended_pricing'
        : 'fair';

  const safeFactors = (Array.isArray(result.factors) ? result.factors : []).slice(0, 10).map((f) => ({
    name: clampString(f?.name, 100),
    impactAmount: clampNumber(f?.impactAmount, -100000000000, 100000000000),
    impactPct: clampNumber(f?.impactPct, -100, 300),
    weightPct: clampNumber(f?.weightPct, 0, 100),
    rationale: clampString(f?.rationale, 320),
  }));

  const safeEvidence = (Array.isArray(result.evidence) ? result.evidence : []).slice(0, 12).map((e) => ({
    title: clampString(e?.title, 180),
    source: clampString(e?.source, 100),
    price: clampNumber(e?.price, 0, 100000000000),
    date: clampString(e?.date, 30),
    url: sanitizeSafeHttpUrl(e?.url, 1000),
    evidenceType:
      e?.evidenceType === 'verified_receipt' || e?.evidenceType === 'web_listing'
        ? e.evidenceType
        : 'market_reference',
  }));

  const safeScripts = (Array.isArray(result.negotiationPlan?.scripts) ? result.negotiationPlan.scripts : [])
    .slice(0, 5)
    .map((s) => ({
      tone: clampString(s?.tone, 60),
      label: clampString(s?.label, 80),
      message: clampString(s?.message, 500),
    }));

  const payload = {
    userId: uid,
    mode: safeMode,
    itemName: clampNonEmptyString([result.normalizedItemName, input.itemName], 'Barang', 160),
    category: clampNonEmptyString([result.category, input.category], 'Umum', 80),
    city: clampNonEmptyString([input.city], 'Jakarta', 80),
    channel: safeChannel,
    declaredCondition: clampNonEmptyString([input.declaredCondition], 'Bekas Baik', 80),
    sellerReason: clampString(input.sellerReason || '', 300),
    askingPrice: clampNumber(result.detectedAskingPrice || input.askingPrice, 0, 100000000000),
    fairMin: clampNumber(result.fairMin, 0, 100000000000),
    fairMedian: clampNumber(result.fairMedian, 0, 100000000000),
    fairMax: clampNumber(result.fairMax, 0, 100000000000),
    verdictCode: safeVerdict,
    verdictSummary: clampString(result.verdictSummary, 700),
    confidenceScore: clampNumber(result.confidenceScore, 0, 100),
    confidenceExplanation: clampString(result.confidenceExplanation, 700),
    conditionGrade: clampNonEmptyString([result.conditionAudit?.grade], 'Tidak Dinilai Foto', 40),
    conditionAdjustmentPct: clampNumber(result.conditionAudit?.adjustmentPct ?? 0, -90, 50),
    conditionFindings: clampString(result.conditionAudit?.findings || '', 700),
    factors: safeFactors,
    evidence: safeEvidence,
    negotiationPlan: {
      openingPrice: clampNumber(result.negotiationPlan?.openingPrice ?? 0, 0, 100000000000),
      targetPrice: clampNumber(result.negotiationPlan?.targetPrice ?? 0, 0, 100000000000),
      walkAwayPrice: clampNumber(result.negotiationPlan?.walkAwayPrice ?? 0, 0, 100000000000),
      scripts: safeScripts,
    },
    verifiedReceiptCount: clampNumber(result.verifiedReceiptCount, 0, 100),
    outcomeStatus: 'pending' as OutcomeStatus,
    finalDealPrice: 0,
    outcomeNotes: '',
    inspectionExtrasId: (Array.isArray(result.inspectionExtrasId)
      ? result.inspectionExtrasId
      : Array.isArray(result.inspectionExtras)
        ? result.inspectionExtras
        : []
    )
      .slice(0, 5)
      .map((s) => clampString(s, 200))
      .filter((s) => s.length > 0),
    inspectionExtrasEn: (Array.isArray(result.inspectionExtrasEn)
      ? result.inspectionExtrasEn
      : Array.isArray(result.inspectionExtras)
        ? result.inspectionExtras
        : []
    )
      .slice(0, 5)
      .map((s) => clampString(s, 200))
      .filter((s) => s.length > 0),
    checkedChecklistIds: [] as string[],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'analyses', id), payload);
    const now = Date.now();
    return {
      ...payload,
      id,
      createdAtMs: now,
      updatedAtMs: now,
    } as PriceAnalysisRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnalysisChecklist(
  analysisId: string,
  checkedChecklistIds: string[],
  inspectionExtrasId?: string[],
  inspectionExtrasEn?: string[],
): Promise<void> {
  const path = `analyses/${analysisId}`;
  const cleanChecked = Array.from(
    new Set(
      (Array.isArray(checkedChecklistIds) ? checkedChecklistIds : [])
        .map((id) => clampString(id, 64))
        .filter((id) => id.length > 0),
    ),
  ).slice(0, 20);

  const updateData: Record<string, unknown> = {
    checkedChecklistIds: cleanChecked,
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(inspectionExtrasId)) {
    updateData.inspectionExtrasId = inspectionExtrasId
      .slice(0, 5)
      .map((s) => clampString(s, 200))
      .filter((s) => s.length > 0);
  }
  if (Array.isArray(inspectionExtrasEn)) {
    updateData.inspectionExtrasEn = inspectionExtrasEn
      .slice(0, 5)
      .map((s) => clampString(s, 200))
      .filter((s) => s.length > 0);
  }

  try {
    await updateDoc(doc(db, 'analyses', analysisId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserAnalyses(uid: string): Promise<PriceAnalysisRecord[]> {
  const path = 'analyses';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          mode: data.mode,
          itemName: data.itemName,
          category: data.category,
          city: data.city,
          channel: data.channel,
          declaredCondition: data.declaredCondition,
          sellerReason: data.sellerReason,
          askingPrice: data.askingPrice,
          fairMin: data.fairMin,
          fairMedian: data.fairMedian,
          fairMax: data.fairMax,
          verdictCode: data.verdictCode,
          verdictSummary: data.verdictSummary,
          confidenceScore: data.confidenceScore,
          confidenceExplanation: data.confidenceExplanation,
          conditionGrade: data.conditionGrade,
          conditionAdjustmentPct: data.conditionAdjustmentPct,
          conditionFindings: data.conditionFindings,
          factors: Array.isArray(data.factors) ? data.factors : [],
          evidence: Array.isArray(data.evidence)
            ? data.evidence.map((ev: Record<string, unknown>) => ({
                title: clampString(ev?.title, 180),
                source: clampString(ev?.source, 100),
                price: clampNumber(ev?.price, 0, 100000000000),
                date: clampString(ev?.date, 30),
                url: sanitizeSafeHttpUrl(ev?.url),
                evidenceType:
                  ev?.evidenceType === 'verified_receipt' || ev?.evidenceType === 'web_listing'
                    ? ev.evidenceType
                    : 'market_reference',
              }))
            : [],
          negotiationPlan: data.negotiationPlan || {
            openingPrice: 0,
            targetPrice: 0,
            walkAwayPrice: 0,
            scripts: [],
          },
          verifiedReceiptCount: data.verifiedReceiptCount ?? 0,
          outcomeStatus: data.outcomeStatus || 'pending',
          finalDealPrice: data.finalDealPrice ?? 0,
          outcomeNotes: data.outcomeNotes || '',
          inspectionExtrasId: Array.isArray(data.inspectionExtrasId)
            ? data.inspectionExtrasId.map((s: unknown) => clampString(s, 200)).filter(Boolean)
            : undefined,
          inspectionExtrasEn: Array.isArray(data.inspectionExtrasEn)
            ? data.inspectionExtrasEn.map((s: unknown) => clampString(s, 200)).filter(Boolean)
            : undefined,
          checkedChecklistIds: Array.isArray(data.checkedChecklistIds)
            ? data.checkedChecklistIds.map((s: unknown) => clampString(s, 64)).filter(Boolean)
            : undefined,
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        } as PriceAnalysisRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordAnalysisOutcome(
  analysisId: string,
  outcomeStatus: 'deal' | 'walked_away',
  finalDealPrice: number,
  outcomeNotes: string,
): Promise<void> {
  const path = `analyses/${analysisId}`;
  try {
    await updateDoc(doc(db, 'analyses', analysisId), {
      outcomeStatus,
      finalDealPrice: outcomeStatus === 'deal' ? clampNumber(finalDealPrice, 0, 100000000000) : 0,
      outcomeNotes: clampString(outcomeNotes, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnalysisRecord(analysisId: string): Promise<void> {
  const path = `analyses/${analysisId}`;
  try {
    await deleteDoc(doc(db, 'analyses', analysisId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createVerifiedReceipt(
  uid: string,
  input: {
    itemName: string;
    category: string;
    finalPrice: number;
    city: string;
    channel: SalesChannel;
    merchantOrPlatform: string;
    condition: string;
    transactionDate: string;
    verificationConfidence: number;
    verificationNotes: string;
    receiptEvidenceType: ReceiptEvidenceType;
    verificationSignature?: string;
  },
): Promise<VerifiedReceiptRecord> {
  const id = generateSafeId('rcp');
  const path = `verified_receipts/${id}`;

  const dateMatch = /^\d{4}-\d{2}-\d{2}$/.test(input.transactionDate)
    ? input.transactionDate
    : new Date().toISOString().slice(0, 10);

  const safeItemName = clampNonEmptyString([input.itemName], 'Transaksi Barang', 160);
  const safeCategory = clampNonEmptyString([input.category], 'Umum', 80);
  const safeCity = clampNonEmptyString([input.city], 'Jakarta', 80);
  const safeChannel = clampChannel(input.channel);
  const safeEvidenceType: ReceiptEvidenceType =
    input.receiptEvidenceType === 'marketplace_completed' ||
    input.receiptEvidenceType === 'transfer_proof'
      ? input.receiptEvidenceType
      : 'physical_receipt';
  const safeSig =
    typeof input.verificationSignature === 'string' && /^[a-f0-9]{64}$/.test(input.verificationSignature)
      ? input.verificationSignature
      : '';

  const payload = {
    contributorUid: uid,
    visibility: 'public' as const,
    itemName: safeItemName,
    itemKeywords: extractKeywords(safeItemName, safeCategory, safeCity),
    category: safeCategory,
    finalPrice: clampNumber(input.finalPrice, 1, 100000000000),
    city: safeCity,
    channel: safeChannel,
    merchantOrPlatform: clampString(input.merchantOrPlatform || 'Toko / Platform', 120),
    condition: clampString(input.condition || 'Baru', 60),
    transactionDate: dateMatch,
    verificationConfidence: clampNumber(input.verificationConfidence, 0, 100),
    verificationNotes: clampString(input.verificationNotes || 'Diverifikasi dari bukti transaksi.', 400),
    receiptEvidenceType: safeEvidenceType,
    verificationSignature: safeSig,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'verified_receipts', id), payload);
    return {
      ...payload,
      id,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listVerifiedReceipts(): Promise<VerifiedReceiptRecord[]> {
  const path = 'verified_receipts';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          contributorUid: data.contributorUid,
          visibility: 'public',
          itemName: data.itemName,
          itemKeywords: Array.isArray(data.itemKeywords) ? data.itemKeywords : [],
          category: data.category,
          finalPrice: data.finalPrice,
          city: data.city,
          channel: data.channel,
          merchantOrPlatform: data.merchantOrPlatform,
          condition: data.condition,
          transactionDate: data.transactionDate,
          verificationConfidence: data.verificationConfidence ?? 80,
          verificationNotes: data.verificationNotes || '',
          receiptEvidenceType: data.receiptEvidenceType || 'physical_receipt',
          verificationSignature:
            typeof data.verificationSignature === 'string' && /^[a-f0-9]{64}$/.test(data.verificationSignature)
              ? data.verificationSignature
              : '',
          createdAtMs: tsToMs(data.createdAt),
        } as VerifiedReceiptRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteVerifiedReceipt(receiptId: string): Promise<void> {
  const path = `verified_receipts/${receiptId}`;
  try {
    await deleteDoc(doc(db, 'verified_receipts', receiptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSparringSession(
  uid: string,
  input: {
    analysisId?: string;
    itemName: string;
    userRole: AnalysisMode;
    counterpartyPersona: CounterpartyPersona;
    askingPrice: number;
    fairMedian: number;
    lastOfferPrice: number;
    status: SparringStatus;
    coachSummary: string;
    transcript: SparringMessage[];
  },
): Promise<SparringSessionRecord> {
  const id = generateSafeId('spr');
  const path = `sparring_sessions/${id}`;

  const safeTranscript = (Array.isArray(input.transcript) ? input.transcript : []).slice(-30).map((m) => ({
    role: m?.role === 'user' ? 'user' : 'counterparty',
    text: clampString(m?.text, 500),
    offerAmount: clampNumber(m?.offerAmount, 0, 100000000000),
    coachNote: clampString(m?.coachNote, 300),
  })) as SparringMessage[];

  const safePersona: CounterpartyPersona =
    input.counterpartyPersona === 'stubborn' ||
    input.counterpartyPersona === 'friendly' ||
    input.counterpartyPersona === 'sly' ||
    input.counterpartyPersona === 'store_clerk'
      ? input.counterpartyPersona
      : 'stubborn';
  const safeStatus: SparringStatus =
    input.status === 'deal_reached' || input.status === 'walked_away' ? input.status : 'active';

  const payload = {
    userId: uid,
    analysisId: clampString(input.analysisId || '', 128),
    itemName: clampNonEmptyString([input.itemName], 'Latihan Negosiasi', 160),
    userRole: clampMode(input.userRole),
    counterpartyPersona: safePersona,
    askingPrice: clampNumber(input.askingPrice, 0, 100000000000),
    fairMedian: clampNumber(input.fairMedian, 0, 100000000000),
    lastOfferPrice: clampNumber(input.lastOfferPrice, 0, 100000000000),
    turnCount: clampNumber(safeTranscript.length, 0, 50),
    status: safeStatus,
    coachSummary: clampString(input.coachSummary || 'Sesi latihan tersimpan.', 600),
    transcript: safeTranscript,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'sparring_sessions', id), payload);
    const now = Date.now();
    return {
      ...payload,
      id,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listUserSparringSessions(uid: string): Promise<SparringSessionRecord[]> {
  const path = 'sparring_sessions';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          analysisId: data.analysisId || '',
          itemName: data.itemName,
          userRole: data.userRole,
          counterpartyPersona: data.counterpartyPersona,
          askingPrice: data.askingPrice,
          fairMedian: data.fairMedian,
          lastOfferPrice: data.lastOfferPrice,
          turnCount: data.turnCount ?? 0,
          status: data.status || 'active',
          coachSummary: data.coachSummary || '',
          transcript: Array.isArray(data.transcript) ? data.transcript : [],
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        } as SparringSessionRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteSparringSession(sessionId: string): Promise<void> {
  const path = `sparring_sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'sparring_sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
