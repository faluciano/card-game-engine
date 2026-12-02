import { describe, it, expect } from "vitest";
import { createHostRuntimeConfig } from "./host-runtime-config";
import { createHostClientView } from "./client-view";
import { authorizeHostAction } from "./host-action-guard";
import { createHostInitialState, hostReducer } from "./host-reducer";

// ─── createHostRuntimeConfig ───────────────────────────────────────

describe("createHostRuntimeConfig", () => {
  it("projects state per player, so no host broadcasts every hand", () => {
    expect(createHostRuntimeConfig().project).toBe(createHostClientView);
  });

  it("guards phone actions with the host action guard", () => {
    expect(createHostRuntimeConfig().authorizeAction).toBe(authorizeHostAction);
  });

  it("runs the bridge reducer from a fresh initial state", () => {
    const config = createHostRuntimeConfig();
    expect(config.reducer).toBe(hostReducer);
    expect(config.initialState).toEqual(createHostInitialState());
  });
});
