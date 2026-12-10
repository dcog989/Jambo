import { describe, expect, it } from "bun:test";
import {
  duckDuckGoIconUrl,
  googleIconUrl,
  isGitHubHost,
  isGoogleHost,
  linkIcon,
  possibleIconUrls,
  siteIconUrls,
} from "../src/model/icon";
import { isSvg, isSvgMarkup, scaleToLimit } from "../src/model/iconImage";

describe("linkIcon", () => {
  it("badges a site with its host label and keeps the bare host", () => {
    const icon = linkIcon("Example", "https://www.example.com/docs");
    expect(icon.label).toBe("EX");
    expect(icon.host).toBe("example.com");
  });

  it("keeps similar host names apart, first label only", () => {
    expect(linkIcon("Gmail", "https://mail.google.com/mail/u/0").label).toBe("MA");
    expect(linkIcon("Google", "https://www.google.com").label).toBe("GO");
    expect(linkIcon("YouTube", "https://www.youtube.com").label).toBe("YO");
    expect(linkIcon("Repository", "https://github.com/user/repo").label).toBe("GI");
  });

  it("badges a Google editor with its section", () => {
    expect(linkIcon("Report", "https://docs.google.com/document/d/abc/edit").label).toBe("DOC");
    expect(linkIcon("Budget", "https://docs.google.com/spreadsheets/d/abc/edit").label).toBe("SPR");
  });

  it("falls back to the title initial when the address has no word", () => {
    expect(linkIcon("Router", "http://192.168.0.1").label).toBe("R");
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

  it("lists every icon URL in fetch order for the page and cache pruning", () => {
    const urls = possibleIconUrls("https://example.com");
    expect(urls[0]).toBe("https://icons.duckduckgo.com/ip3/example.com.ico");
    expect(urls[1]).toBe(googleIconUrl("example.com", "https://example.com"));
    expect(urls.slice(2)).toEqual(siteIconUrls("example.com", "https://example.com"));

    const google = possibleIconUrls("https://docs.google.com/document/d/abc/edit");
    expect(google[0]).toBe(googleIconUrl("docs.google.com", "https://docs.google.com/document/d/abc/edit"));
    expect(google[1]).toBe(duckDuckGoIconUrl("docs.google.com"));

    expect(possibleIconUrls("https://github.com/user/repo")).toEqual([
      "https://github.githubassets.com/favicons/favicon-dark.svg",
    ]);
    expect(possibleIconUrls("file:///home/user/notes.md")).toEqual([]);
  });

  it("gives GitHub its own white mark instead of the near-black one", () => {
    expect(isGitHubHost("github.com")).toBe(true);
    expect(isGitHubHost("gist.github.com")).toBe(true);
    expect(isGitHubHost("notgithub.com")).toBe(false);
    expect(siteIconUrls("github.com", "https://github.com/user/repo")).toEqual([
      "https://github.githubassets.com/favicons/favicon-dark.svg",
    ]);
  });

  it("looks beside the page before the host root", () => {
    expect(siteIconUrls("dcog989.github.io", "https://dcog989.github.io/Coloropoly/")).toEqual([
      "https://dcog989.github.io/Coloropoly/favicon.svg",
      "https://dcog989.github.io/Coloropoly/favicon.ico",
      "https://dcog989.github.io/favicon.svg",
      "https://dcog989.github.io/favicon.ico",
    ]);
    // A path without a trailing slash is a document, so its icon sits at the root.
    expect(siteIconUrls("example.com", "https://example.com/docs")).toEqual([
      "https://example.com/favicon.svg",
      "https://example.com/favicon.ico",
    ]);
  });

  it("keeps the link origin for local and plain-HTTP sites", () => {
    expect(siteIconUrls("localhost", "http://localhost:3000/app/")).toEqual([
      "http://localhost:3000/app/favicon.svg",
      "http://localhost:3000/app/favicon.ico",
      "http://localhost:3000/favicon.svg",
      "http://localhost:3000/favicon.ico",
    ]);
  });
});

describe("iconImage", () => {
  it("fits a raster into the pixel limit and keeps small images", () => {
    expect(scaleToLimit(4000, 1000, 100)).toEqual({ width: 100, height: 25 });
    expect(scaleToLimit(16, 16, 100)).toEqual({ width: 16, height: 16 });
    expect(scaleToLimit(100, 100, 100)).toEqual({ width: 100, height: 100 });
  });

  it("accepts a run of comments and rejects one without an <svg> without backtracking", () => {
    expect(isSvgMarkup("<!-- a --><!-- b -->\n<svg/>")).toBe(true);
    expect(isSvgMarkup(`${"<!--x-->".repeat(50)}<div>`)).toBe(false);
  }, 200);

  it("detects SVG from the type or the start of the document", async () => {
    expect(await isSvg(new Blob(["<svg/>"]))).toBe(true);
    expect(await isSvg(new Blob(['<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg">']))).toBe(true);
    expect(await isSvg(new Blob(["<svg>"]))).toBe(true);
    expect(await isSvg(new Blob(["<!-- an icon -->\n<svg>"]))).toBe(true);
    expect(await isSvg(new Blob(["not an icon"]))).toBe(false);
    expect(await isSvg(new Blob(["<html><svg></svg></html>"]))).toBe(false);
    expect(await isSvg(new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" }))).toBe(false);
  });
});
