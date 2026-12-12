// ─── Bridge Layer ──────────────────────────────────────────────────
// Host-client bridge types and reducer — shared between host and client.

export type {
  HostScreen,
  HostGameState,
  HostAction,
  CatalogGame,
  InstalledGame,
} from "./host-state";
export type {
  HostClientView,
  ClientScreen,
  RulesetSummary,
} from "./client-view";
export { createHostClientView, EMPTY_CLIENT_VIEW } from "./client-view";
export {
  authorizeHostAction,
  isHostActionRejection,
  CLIENT_ACTION_KINDS,
  type HostActionAuthorization,
  type HostActionRejection,
} from "./host-action-guard";
export {
  createHostInitialState,
  deriveStatus,
  hostReducerImpl,
  hostReducer,
} from "./host-reducer";
export {
  canJoinHost,
  createHostRuntimeConfig,
  JOIN_REJECTED_IN_PROGRESS,
  type HostJoinDecision,
  type HostJoinInfo,
  type HostRuntimeConfig,
} from "./host-runtime-config";
export { getStartEligibility, type StartEligibility } from "./start-eligibility";
