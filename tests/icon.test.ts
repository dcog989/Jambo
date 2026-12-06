import { describe, expect, it } from "bun:test";
import {
  duckDuckGoIconUrl,
  googleIconUrl,
  isGitHubHost,
  isGoogleHost,
  linkIcon,
  siteIconUrl,
  siteIconUrls,
} from "../src/model/icon";

describe("linkIcon", () => {
  it("uses the title initial and the bare host for a site", () => {
    const icon = linkIcon("Example", "https://www.example.com/docs");
    expect(icon.label).toBe("E");
    expect(icon.host).toBe("example.com");
  });

  it("badges local files with their extension", () => {
    const icon = linkIcon("Report", "file:///home/user/report.pdf");
    expect(icon.label).toBe("PDF");
    expect(icon.host).toBeUndefined();
  });

  it("falls back to a question mark and no host for an unreadable address", () => {
    const icon = linkIcon("", "not a url");
    expect(icon.label).toBe("?");
    expect(icon.host).toBeUndefined();
  });

  it("derives a stable colour from the seed", () => {
    expect(linkIcon("Example", "https://example.com").colour).toBe(
      linkIcon("Example", "https://example.com/other").colour,
    );
  });
});

describe("icon services", () => {
  it("recognises Google hosts", () => {
    expect(isGoogleHost("drive.google.com")).toBe(true);
    expect(isGoogleHost("google.com")).toBe(true);
    expect(isGoogleHost("notgoogle.com")).toBe(false);
  });

  it("asks Google for Google product icons", () => {
    const url = new URL(googleIconUrl("drive.google.com", "https://drive.google.com/drive/my-drive"));
    expect(url.origin + url.pathname).toBe("https://www.google.com/s2/favicons");
    expect(url.searchParams.get("domain_url")).toBe("https://drive.google.com");
  });

  it("keeps the editor section so Docs, Sheets and Slides get distinct icons", () => {
    const url = new URL(googleIconUrl("docs.google.com", "https://docs.google.com/spreadsheets/d/abc/edit"));
    expect(url.searchParams.get("domain_url")).toBe("https://docs.google.com/spreadsheets/");
  });

  it("uses DuckDuckGo first for other sites", () => {
    expect(duckDuckGoIconUrl("example.com")).toBe("https://icons.duckduckgo.com/ip3/example.com.ico");
  });

  it("gives GitHub its own white mark instead of the near-black one", () => {
    expect(isGitHubHost("github.com")).toBe(true);
    expect(isGitHubHost("gist.github.com")).toBe(true);
    expect(isGitHubHost("notgithub.com")).toBe(false);
    expect(siteIconUrl("github.com")).toBe("https://github.githubassets.com/favicons/favicon-dark.svg");
    expect(siteIconUrl("example.com")).toBe("https://example.com/favicon.ico");
  });

  it("looks beside the page before the host root", () => {
    expect(siteIconUrls("dcog989.github.io", "https://dcog989.github.io/Coloropoly/")).toEqual([
      "https://dcog989.github.io/Coloropoly/favicon.svg",
      "https://dcog989.github.io/Coloropoly/favicon.ico",
      "https://dcog989.github.io/favicon.ico",
    ]);
    // A path without a trailing slash is a document, so its icon sits at the root.
    expect(siteIconUrls("example.com", "https://example.com/docs")).toEqual(["https://example.com/favicon.ico"]);
    expect(siteIconUrls("github.com", "https://github.com/user/repo")).toEqual([
      "https://github.githubassets.com/favicons/favicon-dark.svg",
    ]);
  });
});
