import { describe, expect, it } from "bun:test";
import { httpsOrigins } from "../src/platform/browser";

describe("httpsOrigins", () => {
  it("keeps only https hosts, with duplicates and paths removed", () => {
    expect(
      httpsOrigins([
        "https://images.example.com/a.png",
        "https://images.example.com/b.png",
        "http://insecure.example.com/c.png",
        "file:///tmp/d.png",
        "not a url",
        "https://cdn.example.com:8443/e.png",
      ]),
    ).toEqual(["https://images.example.com/*", "https://cdn.example.com:8443/*"]);
  });

  it("requests nothing for an empty list", () => {
    expect(httpsOrigins([])).toEqual([]);
  });
});
