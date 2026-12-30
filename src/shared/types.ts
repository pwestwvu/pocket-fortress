import type {
  AutoPauseHookId,
  BiomeIdValue,
  BodyZoneId,
  BreakdownState,
  ContainerKindValue,
  CrimeKind,
  CropId,
  FactionIdValue,
  ItemKindValue,
  ItemQualityValue,
  LaborIdValue,
  MandateKind,
  MaterialIdValue,
  MerchantMood,
  MetalTierPreference,
  OfficeId,
  PersonalityTraitId,
  PetitionKind,
  RelationshipKind,
  RoomGradeName,
  SeasonName,
  SentenceKind,
  SkillIdValue,
  SquadSchedule,
  StockpileCategoryValue,
  StrangeMoodKind,
  Temperament,
  UniformPresetId,
  VisitorRole,
  WorkshopKind,
  WoundKind,
  ZoneKind,
} from './constants';

export type { MaterialIdValue, PersonalityTraitId };

export type MaterialCategory =
  | 'air'
  | 'soil'
  | 'water'
  | 'sedimentary'
  | 'extrusive'
  | 'metamorphic'
  | 'intrusive'
  | 'fuel'
  | 'ore'
  | 'gem'
  | 'tree'
  | 'shrub'
  | 'fungus'
  | 'constructed'
  | 'special';

export interface CavernAnchor {
  x: number;
  y: number;
  z: number;
  layer: 1 | 2;
}

export interface MaterialProperty {
  id: MaterialIdValue;
  name: string;
  category: MaterialCategory;
  density: number;
  valueMk: number;
  weaponMult: number;
  armorMult: number;
  woodYield: number;
  colorHex: number;
  isFlux?: boolean;
}

export type ToolMode =
  | 'look'
  | 'dig'
  | 'build'
  | 'zone'
  | 'stockpile'
  | 'orders'
  | 'military';

export type SimSpeed = 0 | 1 | 2 | 4;

export type DesignationPriority = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type LaborLock = 'auto' | 'on' | 'off';

export type LaborPresetId =
  | 'miner'
  | 'farmer'
  | 'builder'
  | 'crafter'
  | 'soldier_off'
  | 'all_auto';

export interface TileRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ItemSummary {
  id: number;
  kind: ItemKindValue;
  category: StockpileCategoryValue;
  label: string;
  stackCount: number;
  quality: ItemQualityValue;
  forbidden: boolean;
  containerKind?: ContainerKindValue;
}

export interface StockpileZoneSummary {
  id: number;
  name: string;
  rect: TileRect;
  z: number;
  categoriesMask: number;
  minQuality: ItemQualityValue;
  maxCasks: number;
  maxCrates: number;
  allowAnywhere: boolean;
  giveWorkshopIds: number[];
  takeFromIds: number[];
  tileCount: number;
  usedTiles: number;
  itemCount: number;
}

export interface SettlerLaborState {
  unitId: number;
  name: string;
  role: string;
  equippedTool?: 'pick' | 'broadaxe' | 'crossbow' | null;
  locks: Record<LaborIdValue, LaborLock>;
  effective: Record<LaborIdValue, boolean>;
  skills: Partial<Record<SkillIdValue, number>>;
}

export interface JobSummary {
  id: number;
  type: string;
  label: string;
  stage:
    | 'queued'
    | 'prefilter'
    | 'reserved'
    | 'fetching'
    | 'working'
    | 'completed'
    | 'aborted';
  priority: DesignationPriority;
  x: number;
  y: number;
  z: number;
  assignedUnitId?: number;
}

export interface WorkshopOrderSummary {
  id: number;
  recipeId: string;
  label: string;
  repeat: boolean;
  suspend: boolean;
  remainingCount: number;
  progressPct: number;
  missingMaterial?: string;
}

export interface WorkshopSummary {
  id: number;
  kind: WorkshopKind;
  label: string;
  x: number;
  y: number;
  z: number;
  clutterCount: number;
  clutterPenalty: number;
  orders: WorkshopOrderSummary[];
  claimedByUnitId?: number;
}

export interface StandingOrderRule {
  id: string;
  label: string;
  recipeId: string;
  workshopKind: WorkshopKind;
  targetStock: number;
  threshold: number;
  enabled: boolean;
}

export interface RoomZoneSummary {
  id: number;
  kind: ZoneKind;
  label: string;
  rect: TileRect;
  z: number;
  tileCount: number;
  enclosed: boolean;
  overlapped: boolean;
  score: number;
  grade: RoomGradeName;
  ownerUnitId?: number;
  ownerName?: string;
  openToVisitors?: boolean;
  missingFurniture?: string[];
}

export interface FarmPlotSummary {
  id: number;
  rect: TileRect;
  z: number;
  seasonCrop: Record<SeasonName, CropId | 'fallow'>;
  mixedLightWarning: boolean;
  plantedTiles: number;
  matureTiles: number;
}

export interface RelicSummary {
  id: number;
  name: string;
  creatorName: string;
  itemKind: string;
  valueMk: number;
  createdTick: number;
}

export interface KitchenPermission {
  cropId: CropId;
  brewEnabled: boolean;
  cookEnabled: boolean;
}

export interface AutoPauseModalInfo {
  hook: AutoPauseHookId;
  title: string;
  detail: string;
  x?: number;
  y?: number;
  z?: number;
}

export interface InspectedTileInfo {
  kind: 'tile';
  x: number;
  y: number;
  z: number;
  shapeName: string;
  materialName: string;
  flagsLabel: string;
  designationLabel: string;
  overlayLabel: string;
  items?: ItemSummary[];
  stockpileId?: number | null;
  miasmaLevel?: number;
  regionId?: number;
  workshopId?: number | null;
  roomZoneId?: number | null;
  farmPlotId?: number | null;
}

export interface WoundSummary {
  id: number;
  zone: BodyZoneId;
  kind: WoundKind;
  severity: number;
  treated: boolean;
  sutured: boolean;
  splinted: boolean;
  bandaged: boolean;
}

export interface SquadSummary {
  id: number;
  name: string;
  memberIds: number[];
  uniform: UniformPresetId;
  metalPref: MetalTierPreference;
  schedule: SquadSchedule;
  orderTarget?: { x: number; y: number; z: number };
}

export interface CombatLogEntry {
  id: number;
  tick: number;
  attacker: string;
  defender: string;
  weapon: string;
  hitZone: string;
  defenseResult: 'hit' | 'dodged' | 'blocked' | 'parried';
  woundApplied?: string;
  summary: string;
}

export interface TradeOfferItem {
  id: number;
  label: string;
  kind: ItemKindValue;
  valueMk: number;
  stackCount: number;
  tabooForBoughkin: boolean;
}

export interface TradeStateSummary {
  hasTradePost: boolean;
  wagonPathClear: boolean;
  activeCaravan: {
    factionId: FactionIdValue;
    factionName: string;
    isPackBeast: boolean;
    mood: MerchantMood;
    patiencePct: number;
    minProfitRatio: number;
    arrivalTick: number;
    departureTick: number;
    goods: TradeOfferItem[];
    stagedOfferIds: number[];
    requestedIds: number[];
    offeredMk: number;
    requestedMk: number;
    profitRatio: number;
    appraisesExact: boolean;
  } | null;
}

export interface RelationshipSummary {
  targetUnitId: number;
  targetName: string;
  kind: RelationshipKind;
  affinity: number;
}

export interface VisitorSummary {
  unitId: number;
  name: string;
  factionId: FactionIdValue;
  factionName: string;
  role: VisitorRole;
  status: 'visiting' | 'resident';
  targetZoneId?: number;
  arrivalTick: number;
  petitionPending?: boolean;
}

export interface OfficeHolder {
  officeId: OfficeId;
  label: string;
  unitId: number | null;
  unitName: string | null;
  appointedTick: number;
  elected: boolean;
  demandsMet: boolean;
  unmetDemands: string[];
}

export interface MandateSummary {
  id: number;
  kind: MandateKind;
  issuerOffice: OfficeId;
  issuerName: string;
  label: string;
  targetKind: string;
  requiredCount: number;
  progressCount: number;
  deadlineTick: number;
  status: 'active' | 'fulfilled' | 'broken';
}

export interface PetitionSummary {
  id: number;
  kind: PetitionKind;
  proposerName: string;
  proposerUnitId?: number;
  factionId?: FactionIdValue;
  title: string;
  detail: string;
  arrivalTick: number;
  status: 'pending' | 'approved' | 'deferred' | 'rejected';
}

export interface CrimeCaseSummary {
  id: number;
  kind: CrimeKind;
  label: string;
  accusedUnitId: number;
  accusedName: string;
  victimName?: string;
  reportedTick: number;
  status: 'pending_sentence' | 'enforcing' | 'resolved' | 'cancelled';
  sentence?: SentenceKind;
  enforcerUnitId?: number;
}

export interface ShadeSummary {
  unitId: number;
  name: string;
  diedTick: number;
  haunting: boolean;
  memorialized: boolean;
  buried: boolean;
}

export interface SocietySnapshot {
  offices: OfficeHolder[];
  mandates: MandateSummary[];
  petitions: PetitionSummary[];
  crimes: CrimeCaseSummary[];
  visitors: VisitorSummary[];
  shades: ShadeSummary[];
  notableBonds: Array<{
    unitAId: number;
    unitAName: string;
    unitBId: number;
    unitBName: string;
    kind: RelationshipKind;
    affinity: number;
  }>;
  chronicle: string[];
  unrest: number;
  diplomacyModifier: number;
  mayorElectionEligible: boolean;
  hasGuardroomCell: boolean;
  availableMemorialSlabs?: number;
}

export interface InspectedEntityInfo {
  kind: 'entity';
  id: number;
  name: string;
  role: string;
  task: string;
  x: number;
  y: number;
  z: number;
  hpPct: number;
  thirstPct: number;
  hungerPct: number;
  restPct: number;
  moodLabel: string;
  entityKind?: 'settler' | 'wildlife' | 'raider' | 'trader';
  bloodPct?: number;
  wounds?: WoundSummary[];
  squadName?: string;
  equippedTool?: string | null;
  carriedItem?: string | null;
  assignedLabors?: string[];
  stress?: number;
  temperament?: Temperament;
  breakdown?: BreakdownState;
  strangeMood?: {
    kind: StrangeMoodKind;
    demands: string[];
    deadlineTick: number;
  } | null;
  recentThoughts?: Array<{ label: string; delta: number }>;
  topSkills?: Array<{ name: string; rank: number; xp: number }>;
  traits?: PersonalityTraitId[];
  relationships?: RelationshipSummary[];
  officeLabel?: string | null;
  residencyStatus?: 'settler' | 'visiting' | 'resident' | 'shade';
}

export type InspectedTarget = InspectedTileInfo | InspectedEntityInfo;

export interface UiAlert {
  id: string;
  tick: number;
  severity: 'info' | 'warn' | 'critical';
  text: string;
  x?: number;
  y?: number;
  z?: number;
}

export interface UiPerf {
  lastTickMs: number;
  avgTickMs: number;
}

export interface UiSnapshot {
  tick: number;
  calendarLabel: string;
  speed: SimSpeed;
  paused: boolean;
  speedSeq?: number;
  pauseReason: string | null;
  activeZ: number;
  surfaceZ: number;
  minZ: number;
  maxZ: number;
  population: number;
  idleCount: number;
  foodCount: number;
  drinkCount: number;
  designatedDigCount: number;
  alerts: UiAlert[];
  inspected: InspectedTarget | null;
  perf: UiPerf;
  autoLaborEnabled?: boolean;
  settlers?: SettlerLaborState[];
  stockpiles?: StockpileZoneSummary[];
  activeJobsCount?: number;
  miasmaTileCount?: number;
  selectedStockpile?: StockpileZoneSummary | null;
  workshops?: WorkshopSummary[];
  standingOrders?: StandingOrderRule[];
  zones?: RoomZoneSummary[];
  farmPlots?: FarmPlotSummary[];
  relics?: RelicSummary[];
  kitchenPermissions?: KitchenPermission[];
  createdWealthMk?: number;
  currentSeason?: SeasonName;
  autoPauseModal?: AutoPauseModalInfo | null;
  squads?: SquadSummary[];
  safeZoneAlert?: boolean;
  combatLog?: CombatLogEntry[];
  trade?: TradeStateSummary;
  wildlifeCount?: number;
  raiderCount?: number;
  society?: SocietySnapshot;
}

export interface WorldCell {
  wx: number;
  wy: number;
  elevation: number;
  temperature: number;
  rainfall: number;
  drainage: number;
  savagery: number;
  biomeId: BiomeIdValue;
  riverFlow: 0 | 1 | 2;
  riverOutDir: number;
  strataProfileId: number;
  ownerFactionId: number;
  flags: number;
  siteId: number;
}

export interface WorldCiv {
  id: FactionIdValue;
  name: string;
  kind: 'cragkin' | 'boughkin' | 'sunreach' | 'ashfang';
  population: number;
  siteCount: number;
  relation: 'allied' | 'trade' | 'neutral' | 'hostile';
}

export interface WorldSite {
  id: number;
  name: string;
  factionId: FactionIdValue;
  kind: 'capital' | 'outpost' | 'grove' | 'town' | 'stronghold';
  wx: number;
  wy: number;
  population: number;
  foundedYear: number;
}

export interface HistoricalFigure {
  id: number;
  name: string;
  factionId: FactionIdValue;
  role: string;
  birthYear: number;
  deed: string;
}

export interface WorldChronicle {
  seed: number;
  worldName: string;
  historyYears: 50 | 100;
  factions: WorldCiv[];
  sites: WorldSite[];
  figures: HistoricalFigure[];
  events: string[];
}

export interface EmbarkFilter {
  river?: boolean;
  trees?: 'any' | 'sparse' | 'dense';
  soil?: 'any' | 'shallow' | 'deep';
  shallowMetals?: boolean;
  deepMetals?: boolean;
  fluxStone?: boolean;
  savagery?: 'any' | 'calm' | 'moderate' | 'savage';
}

export interface EmbarkSitePreview {
  wx: number;
  wy: number;
  cursorSize: 2 | 3;
  valid: boolean;
  rejectReason?: 'NO_VALID_LAND';
  rejectMessage?: string;
  biomes: string[];
  relief: 'Flat' | 'Rolling' | 'Steep' | 'Impassable';
  hasRiver: boolean;
  treeCover: 'None' | 'Sparse' | 'Dense';
  soilDepth: 'None' | 'Shallow' | 'Deep';
  shallowMetals: boolean;
  deepMetals: boolean;
  fluxStone: boolean;
  savageryLabel: 'Calm' | 'Moderate' | 'Savage';
  avgElevation: number;
  avgTemperature: number;
  avgRainfall: number;
  reachableFactions: FactionIdValue[];
}

export interface SettlerDraft {
  name: string;
  skills: Partial<Record<SkillIdValue, number>>;
}

export interface SupplyItem {
  id: string;
  label: string;
  category: 'tool' | 'drink' | 'food' | 'seed' | 'textile' | 'ammo' | 'medical';
  quantity: number;
  unitCost: number;
}

export interface EmbarkCrewPayload {
  clanName: string;
  settlers: SettlerDraft[];
  supplies: SupplyItem[];
}

export interface EntityMetaEntry {
  id: number;
  name: string;
  role: string;
  kind: number;
}

export interface SaveSlotMeta {
  id: string;
  label: string;
  savedAt: number;
  tick: number;
  calendarLabel: string;
  population: number;
  byteLength: number;
}
