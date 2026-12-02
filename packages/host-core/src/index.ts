// ─── @card-engine/host-core ────────────────────────────────────────
// Framework-light host logic shared by the Android TV host and the browser
// display: catalog fetching, ruleset import, install/uninstall hooks,
// the game orchestrator, built-in rulesets, and theme tokens.
// Persistence is injected through the RulesetStore interface.

export {
  RulesetStoreCorruptError,
  RulesetStoreQuotaError,
  generateRulesetId,
  isQuotaExceededError,
  type RulesetStore,
  type StoredRuleset,
} from "./ruleset-store";
export {
  BUILT_IN_RULESETS,
  BUILT_IN_SLUGS,
  BUILT_IN_INSTALLED,
} from "./built-in-rulesets";
export { formatZodIssues } from "./format-zod-issues";
export { importFromUrl, type UrlImportResult } from "./url-importer";
export {
  useCatalog,
  parseCatalogEnvelope,
  CATALOG_BASE_URL,
  type CatalogState,
  type UseCatalogResult,
} from "./use-catalog";
export { useGameOrchestrator } from "./use-game-orchestrator";
export { resolveTableBack, type TableBackOutcome, type TableBackState } from "./hardware-back";
export {
  useInstalledSlugs,
  useRulesetInstaller,
  useRulesetUninstaller,
  mergeSlugs,
  describeError,
  type InstalledSlug,
  type RulesetHookStatus,
} from "./ruleset-hooks";
export { useRulesetSync, type RulesetSyncStatus } from "./use-ruleset-sync";
export { pickSyncError, SYNC_ERROR_NOTICE_MS, useSyncErrorNotice } from "./use-sync-error-notice";
export {
  useRulesetStore,
  type ImportResult,
  type UseRulesetStoreResult,
} from "./use-ruleset-store";
export { colors, type Colors } from "./theme";
export { resolveTableTheme, type TableTheme } from "./table-theme";
export {
  computeBlackjackTotal,
  courtEmblem,
  getGameHudBadges,
  groupCardsIntoBooks,
  isBlackjackTable,
  isCourtRank,
  type BlackjackHandSummary,
  type GameHudInput,
  type HudBadge,
  type HudBadgeTone,
  type RankBook,
} from "./tabletop-hud";
export {
  diffCardTransitions,
  snapshotCardLocations,
  type CardTransition,
  type CardTransitionKind,
  type ZoneCardSnapshot,
} from "./card-transitions";
export {
  extractArenaClash,
  filterSeatZones,
  seatSpotlightTarget,
  type ArenaClashCard,
  type SpotlightPoint,
  type TableArenaClash,
} from "./table-arena";
export { describeJoinUrl, type JoinUrlView } from "./join-url";
export { describeJoinedPlayers } from "./joined-players";
export { describeRoomClosure, type RoomClosureFacts } from "./room-closure";
export {
  DEAL_DURATION_MS,
  DEAL_MARK_CLEAR_MS,
  DEAL_SLIDE_OFFSET,
  DEAL_STAGGER_MS,
  FLIP_DURATION_MS,
  MAX_VISIBLE_CARDS,
  STACK_COLLAPSE_THRESHOLD,
  SUIT_SYMBOLS,
  cardInkColor,
  formatPhaseName,
  formatStatusKind,
  formatSuitName,
  formatZoneName,
  getActiveSuitModel,
  getCappedCardList,
  getNpcScores,
  getPlayerResultRows,
  getPlayerZoneGroups,
  getResultsOverlayModel,
  getScoreRows,
  getSharedZones,
  getStatusBarModel,
  getZoneDisplayMode,
  isPlayerZone,
  isPublicOnTable,
  isRedSuit,
  nextNewCardStartIndex,
  resolveScoreLabel,
  resolveTableColor,
  resolveWinnerName,
  getTableZone,
  suitSymbol,
  type ActiveSuitModel,
  type CappedCard,
  type CappedCardList,
  type NpcScoreRow,
  type PlayerResultRow,
  type PlayerZoneGroup,
  type ResultsOverlayModel,
  type ScoreRow,
  type StatusBarModel,
  type ZoneDisplayMode,
  type ZoneEntry,
  MIN_FAN_STEP,
  TABLE_CARD_GAP,
  TABLE_CARD_WIDTH,
  fanStep,
  fitScale,
  playerGridColumns,
} from "./game-table-model";
export {
  useFlipOnReveal,
  useGameTableModel,
  useZoneModel,
  type GameTableModel,
  type PlayerSectionModel,
  type ZoneModel,
  type ZoneViewModel,
} from "./use-game-table-model";
export {
  IMPORT_AUTO_CLOSE_DELAY_MS,
  IMPORT_FOCUS_DELAY_MS,
  IMPORT_URL_PLACEHOLDER,
  importResultToState,
  nextAvailableSlug,
  resolveImportSlug,
  useImportModalModel,
  type ImportModalInput,
  type ImportModalModel,
  type ImportModalState,
} from "./use-import-modal-model";
export {
  PICKER_TABS,
  buildRulesetItems,
  fetchCatalogRuleset,
  findInstalledVersion,
  formatInstallError,
  formatPlayerRange,
  getStoreActions,
  type PickerTab,
  type RulesetItem,
  type StoreAction,
  type StoreCardInput,
} from "./ruleset-picker-model";
export {
  useRulesetPickerModel,
  useStoreViewModel,
  type RulesetPickerModel,
  type StoreGameModel,
  type StoreViewModel,
} from "./use-ruleset-picker-model";
export {
  countConnected,
  formatPlayerCount,
  playerInitial,
  toPlayerList,
  useLobbyModel,
  type LobbyModel,
  type LobbyPlayer,
} from "./use-lobby-model";
