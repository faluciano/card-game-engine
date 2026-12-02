import { describe, it, expect } from "vitest";
import { describeJoinUrl } from "./join-url";

// ─── describeJoinUrl ───────────────────────────────────────────────

describe("describeJoinUrl", () => {
  it("is starting while the server has no URL yet", () => {
    expect(describeJoinUrl(null)).toEqual({ kind: "starting" });
  });

  it("shows a typeable address without the scheme, keeping the path", () => {
    expect(describeJoinUrl("http://192.168.1.40:8080/index.html")).toEqual({
      kind: "ready",
      url: "http://192.168.1.40:8080/index.html",
      label: "192.168.1.40:8080/index.html",
    });
  });

  it("warns instead of offering a localhost address no phone can reach", () => {
    for (const url of ["http://localhost:8080/index.html", "http://127.0.0.1:8080/index.html"]) {
      expect(describeJoinUrl(url).kind).toBe("no_network");
    }
  });

  it("passes an unparseable URL through rather than hiding it", () => {
    expect(describeJoinUrl("not a url")).toEqual({
      kind: "ready",
      url: "not a url",
      label: "not a url",
    });
  });
});
