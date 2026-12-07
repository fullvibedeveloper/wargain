export type Language = 'id' | 'en';
export type CurrencyCode = 'IDR' | 'USD' | 'SGD' | 'MYR' | 'EUR' | 'GBP';
export type AnalysisMode = 'buyer' | 'seller';
export type SalesChannel = 'offline' | 'online' | 'marketplace';
export type ChannelOption =
  | 'offline_store'
  | 'offline_cod'
  | 'offline_market'
  | 'marketplace'
  | 'online';
export type VerdictCode = 'overpriced' | 'fair' | 'underpriced' | 'recommended_pricing';
export type OutcomeStatus = 'pending' | 'deal' | 'walked_away';
export type ReceiptEvidenceType = 'physical_receipt' | 'marketplace_completed' | 'transfer_proof';
export type CounterpartyPersona = 'stubborn' | 'friendly' | 'sly' | 'store_clerk';
export type SparringStatus = 'active' | 'deal_reached' | 'walked_away';
export type PhotoCaptureSource = 'camera' | 'gallery' | 'none';

export interface ImageUploadPayload {
  base64: string;
  mimeType: string;
  label?: string;
  captureSource?: PhotoCaptureSource;
}

export interface FactorBreakdown {
  name: string;
  impactAmount: number;
  impactPct: number;
  weightPct: number;
  rationale: string;
}

export interface EvidenceItem {
  title: string;
  source: string;
  price: number;
  date: string;
  url: string;
  evidenceType: 'verified_receipt' | 'web_listing' | 'market_reference';
}

export interface NegotiationScript {
  tone: string;
  label: string;
  message: string;
}

export interface NegotiationPlan {
  openingPrice: number;
  targetPrice: number;
  walkAwayPrice: number;
  scripts: NegotiationScript[];
}

export interface ConditionAudit {
  grade: string;
  adjustmentPct: number;
  findings: string;
  photoInspected: boolean;
  photoSource?: PhotoCaptureSource;
}

export interface ScamAlertInfo {
  isScamRisk: boolean;
  headline: string;
  explanation: string;
  verificationSteps: string[];
}

export interface ConfidenceComponent {
  key: 'sources' | 'freshness' | 'agreement' | 'verdict_clarity';
  label: string;
  points: number;
  maxPoints: number;
}

export interface ConfidenceBreakdown {
  baseScore: number;
  receiptBonus: number;
  totalScore: number;
  label:
    | 'Kurang yakin'
    | 'Cukup yakin'
    | 'Yakin'
    | 'Not very confident'
    | 'Fairly confident'
    | 'Confident';
  hasVerifiedPrices: boolean;
  hasVerifiedReceipt: boolean;
  components: ConfidenceComponent[];
  summaryLine: string;
  honestWarning?: string;
}

export interface VerifiedReceiptSummary {
  id: string;
  itemName: string;
  finalPrice: number;
  city: string;
  channel: SalesChannel;
  merchantOrPlatform: string;
  condition: string;
  transactionDate: string;
  verificationConfidence: number;
  verificationSignature?: string;
}

export interface AnalyzeRequest {
  lang?: Language;
  currency?: CurrencyCode;
  mode: AnalysisMode;
  itemName: string;
  category: string;
  city: string;
  channel: SalesChannel;
  channelChoice?: ChannelOption;
  declaredCondition: string;
  sellerReason: string;
  askingPrice: number;
  priceTagImage?: ImageUploadPayload | null;
  itemConditionImages?: ImageUploadPayload[];
  photoSource?: PhotoCaptureSource;
  verifiedReceipts?: VerifiedReceiptSummary[];
  userHistoryContext?: string;
}

export interface PihpsBenchmarkMeta {
  commodityCode: string;
  commodityNameId: string;
  commodityNameEn: string;
  market: 'tradisional' | 'modern';
  provinceCode: string;
  provinceName: string;
  usedNationalFallback: boolean;
  provinceDidNotReport: boolean;
  unitPriceIdr: number;
  totalPriceIdr: number;
  quantityMultiplier: number;
  unitLabel: string;
  nationalPriceIdr: number | null;
  observedOn: string;
  dataAgeDays: number;
  isStaleOver10Days: boolean;
  usedStaleCacheFallback: boolean;
  sourceAttribution: string;
  sourceUrl: string;
  gradeNoteId?: string;
  gradeNoteEn?: string;
}

export interface VariantClusterInfo {
  active: boolean;
  selectedLabelId: string;
  selectedLabelEn: string;
  selectedCount: number;
  totalCount: number;
  selectedMin: number;
  selectedMax: number;
  allMin: number;
  allMax: number;
}

export type CoverageRejectionCategory =
  | 'service'
  | 'property'
  | 'tickets_travel'
  | 'ready_made_food'
  | 'wholesale_b2b'
  | 'regulated_price';

export interface CoverageRejectionInfo {
  rejected: true;
  itemName: string;
  category: CoverageRejectionCategory;
  categoryLabel: string;
  categoryLabelId: string;
  categoryLabelEn: string;
  reason: string;
  reasonId: string;
  reasonEn: string;
  guidance: string;
  guidanceId: string;
  guidanceEn: string;
}

export type CoverageWarningCode = 'gold_benchmark' | 'used_vehicle_sources' | 'thin_evidence';

export interface CoverageWarningItem {
  code: CoverageWarningCode;
  title: string;
  titleId: string;
  titleEn: string;
  message: string;
  messageId: string;
  messageEn: string;
  sourceCount?: number;
}

export interface AnalyzeResponse {
  normalizedItemName: string;
  category: string;
  detectedAskingPrice: number;
  fairMin: number;
  fairMedian: number;
  fairMax: number;
  verdictCode: VerdictCode;
  verdictSummary: string;
  confidenceScore: number;
  confidenceExplanation: string;
  confidenceBreakdown?: ConfidenceBreakdown;
  hasVerifiedPrices?: boolean;
  conditionAudit: ConditionAudit;
  factors: FactorBreakdown[];
  evidence: EvidenceItem[];
  negotiationPlan: NegotiationPlan;
  verifiedReceiptCount: number;
  groundingQueryCount: number;
  validPriceSourceCount?: number;
  scamAlert?: ScamAlertInfo;
  inspectionExtras?: string[];
  inspectionExtrasId?: string[];
  inspectionExtrasEn?: string[];
  variantClusterInfo?: VariantClusterInfo;
  variantClusterNote?: string;
  conditionMixNote?: string;
  pricingMethodNote?: string;
  regionalScopeNote?: string;
  verdictEdgeCode?: 'upper_edge' | 'lower_edge' | null;
  pihpsInfo?: PihpsBenchmarkMeta;
  coverageRejection?: CoverageRejectionInfo;
  coverageWarnings?: CoverageWarningItem[];
  cached?: boolean;
}

export interface TagScanResponse {
  itemName: string;
  askingPrice: number;
  category: string;
  detectedStoreOrPlatform: string;
  declaredCondition: string;
  rawDetectedText: string;
  confidence: number;
}

export interface ReceiptVerifyResponse {
  isAuthenticReceipt: boolean;
  verificationConfidence: number;
  verificationNotes: string;
  itemName: string;
  category: string;
  finalPrice: number;
  merchantOrPlatform: string;
  transactionDate: string;
  city: string;
  channel: SalesChannel;
  condition: string;
  receiptEvidenceType: ReceiptEvidenceType;
  verificationSignature: string;
}

export interface SparringMessage {
  role: 'user' | 'counterparty';
  text: string;
  offerAmount: number;
  coachNote: string;
}

export interface SparringTurnRequest {
  lang?: Language;
  currency?: CurrencyCode;
  userRole: AnalysisMode;
  counterpartyPersona: CounterpartyPersona;
  itemName: string;
  city: string;
  askingPrice: number;
  fairMin: number;
  fairMedian: number;
  fairMax: number;
  conditionSummary: string;
  sellerReason: string;
  history: SparringMessage[];
  userMessage: string;
  userOfferAmount?: number;
}

export interface SparringTurnResponse {
  counterpartyReply: string;
  counterpartyOffer: number;
  dealStatus: SparringStatus;
  willingnessScore: number;
  coachFeedback: string;
  suggestedNextMove: string;
}

export type ReplyProtocolMode =
  | 'normal'
  | 'fixed_price'
  | 'hard_stop'
  | 'ethical_refusal'
  | 'need_walk_away'
  | 'net_accept'
  | 'net_polite_test'
  | 'net_final_floor';

export type NetClaimKind = 'none' | 'unreasoned' | 'reasoned';

export interface PoliteTestDraft {
  id: 'calibration' | 'non_price_trade';
  label: string;
  description: string;
  message: string;
}

export interface FinalActionOption {
  id: 'accept' | 'walk_away' | 'wait_followup';
  label: string;
  note: string;
  message: string;
}

export interface UnverifiableClaimTag {
  phrase: string;
  label: string;
}

export interface NetProtocolVerification {
  detectedNetPrice: number;
  rangeRelation: 'below_fair' | 'within_fair' | 'upper_edge_fair' | 'above_fair' | 'no_evidence';
  rangeRelationLabel: string;
  walkAwayPrice: number;
  gapToWalkAway: number;
  withinWalkAway: boolean;
  isSmallGap: boolean;
  summaryLine: string;
}

export interface ReplyDissectRequest {
  lang?: Language;
  currency?: CurrencyCode;
  mode: AnalysisMode;
  itemName: string;
  city: string;
  channel?: SalesChannel;
  channelLabelText?: string;
  sellerReason?: string;
  askingPrice: number;
  fairMin: number;
  fairMedian: number;
  fairMax: number;
  confidenceScore: number;
  hasVerifiedPrices: boolean;
  openingPrice: number;
  targetPrice: number;
  walkAwayPrice: number;
  sellerReply: string;
  pushCount?: number;
  previousWasNet?: boolean;
  previousNetPrice?: number;
}

export interface ReplyDissectResponse {
  whatSellerMeans: string;
  isReasonValid: string;
  changesVerdict: boolean;
  suggestedReply: string;
  unsafePaymentWarning: string | null;
  protocolMode: ReplyProtocolMode;
  netClaimKind: NetClaimKind;
  netClaimAssessment: string | null;
  unverifiableClaims: UnverifiableClaimTag[];
  verification: NetProtocolVerification | null;
  pushCount: number;
  maxPushes: number;
  counterLabel: string;
  isPushLocked: boolean;
  walkAwayReminder: string | null;
  politeTestDrafts: PoliteTestDraft[];
  secondNetDeclaration: string | null;
  finalOptions: FinalActionOption[];
  ethicalRefusal: string | null;
  vulnerabilityNotice: string | null;
  fixedPriceNotice: string | null;
  acceptRecommendationReason: string | null;
}

export interface PriceAnalysisRecord {
  id: string;
  userId: string;
  mode: AnalysisMode;
  itemName: string;
  category: string;
  city: string;
  channel: SalesChannel;
  declaredCondition: string;
  sellerReason: string;
  askingPrice: number;
  fairMin: number;
  fairMedian: number;
  fairMax: number;
  verdictCode: VerdictCode;
  verdictSummary: string;
  confidenceScore: number;
  confidenceExplanation: string;
  conditionGrade: string;
  conditionAdjustmentPct: number;
  conditionFindings: string;
  factors: FactorBreakdown[];
  evidence: EvidenceItem[];
  negotiationPlan: NegotiationPlan;
  verifiedReceiptCount: number;
  outcomeStatus: OutcomeStatus;
  finalDealPrice: number;
  outcomeNotes: string;
  inspectionExtrasId?: string[];
  inspectionExtrasEn?: string[];
  checkedChecklistIds?: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface VerifiedReceiptRecord {
  id: string;
  contributorUid: string;
  visibility: 'public';
  itemName: string;
  itemKeywords: string[];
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
  verificationSignature: string;
  createdAtMs: number;
}

export interface SparringSessionRecord {
  id: string;
  userId: string;
  analysisId: string;
  itemName: string;
  userRole: AnalysisMode;
  counterpartyPersona: CounterpartyPersona;
  askingPrice: number;
  fairMedian: number;
  lastOfferPrice: number;
  turnCount: number;
  status: SparringStatus;
  coachSummary: string;
  transcript: SparringMessage[];
  createdAtMs: number;
  updatedAtMs: number;
}

export type UserRolePreference = 'buyer' | 'seller' | 'both';

export type InspectionCategoryKey =
  | 'kamera'
  | 'hp'
  | 'laptop'
  | 'elektronik_rumah'
  | 'konsol_game'
  | 'kendaraan'
  | 'sepeda'
  | 'furnitur'
  | 'bahan_pangan'
  | 'umum';

export interface InspectionChecklistItem {
  id: string;
  label: string;
  source: 'template' | 'ai_specific';
  sellerClaimNotice: string | null;
}

export interface ListingComparisonRequest {
  lang?: Language;
  currency?: CurrencyCode;
  primaryListing: {
    itemName: string;
    category: string;
    askingPrice: number;
    fairMin: number;
    fairMedian: number;
    fairMax: number;
    verdictCode?: VerdictCode;
    verdictLabel?: string;
    deviationPct?: number | null;
    hasVerifiedPrices?: boolean;
    declaredCondition: string;
    city: string;
    channelLabelText: string;
    sellerReason: string;
  };
  competitors: string[];
}

export interface ListingComparisonRankItem {
  label: string;
  title: string;
  reason: string;
}

export interface ListingComparisonRow {
  label: string;
  title: string;
  priceText: string;
  conditionText: string;
  completenessText: string;
  locationText: string;
  sellerTrustText: string;
}

export interface ListingComparisonResponse {
  needsMoreData: boolean;
  missingDataPrompt: string | null;
  bestChoiceLabel: string;
  bestChoiceSummary: string;
  rankings: ListingComparisonRankItem[];
  tableRows: ListingComparisonRow[];
  missingInfoNotes: string[];
}
