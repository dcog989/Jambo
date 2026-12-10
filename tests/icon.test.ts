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
import {
  imageHeaderPixels,
  isSvg,
  isSvgMarkup,
  MAX_ICON_BYTES,
  readIcon,
  resolveIcons,
  scaleToLimit,
} from "../src/model/iconImage";

describe("linkIcon", () => {
  it("badges a site with its host label", () => {
    const icon = linkIcon("Example", "https://www.example.com/docs");
    expect(icon.label).toBe("EX");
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

  it("badges a host that starts with a digit", () => {
    expect(linkIcon("Image board", "https://4chan.org").label).toBe("4C");
    expect(linkIcon("News", "https://9to5google.com").label).toBe("9T");
  });

  it("badges local files with their extension", () => {
    const icon = linkIcon("Report", "file:///home/user/report.pdf");
    expect(icon.label).toBe("PDF");
  });

  it("falls back to a question mark for an unreadable address", () => {
    expect(linkIcon("", "not a url").label).toBe("?");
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

  it("keeps local and private hosts off the icon services", () => {
    expect(possibleIconUrls("http://192.168.1.1")).toEqual([
      "http://192.168.1.1/favicon.svg",
      "http://192.168.1.1/favicon.ico",
    ]);
    expect(possibleIconUrls("http://nas.home.lan")).toEqual([
      "http://nas.home.lan/favicon.svg",
      "http://nas.home.lan/favicon.ico",
    ]);
    expect(possibleIconUrls("http://localhost:3000")).toEqual([
      "http://localhost:3000/favicon.svg",
      "http://localhost:3000/favicon.ico",
    ]);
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

  it("gives a Google product its own mark when the icon service only knows the G", () => {
    const urls = possibleIconUrls("https://contacts.google.com/u/0/");
    expect(urls[0]).toBe("https://www.gstatic.com/images/branding/product/2x/contacts_2022_48dp.png");
    expect(urls[1]).toBe(googleIconUrl("contacts.google.com", "https://contacts.google.com/u/0/"));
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

describe("readIcon", () => {
  it("reads the body and rejects anything past the size cap", async () => {
    const small = new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
    const blob = await readIcon(small);
    expect(blob?.size).toBe(3);
    expect(blob?.type).toBe("image/png");

    expect(await readIcon(new Response(null))).toBeUndefined();
    expect(await readIcon(new Response(new Uint8Array(MAX_ICON_BYTES + 1)))).toBeUndefined();

    const declared = new Response(new Uint8Array([1]), {
      headers: { "content-length": String(MAX_ICON_BYTES + 1) },
    });
    expect(await readIcon(declared)).toBeUndefined();
  });
});

describe("imageHeaderPixels", () => {
  const ascii = (text: string) => new TextEncoder().encode(text);

  it("reads PNG dimensions from the header", () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(png.buffer);
    view.setUint32(16, 20000);
    view.setUint32(20, 300);
    expect(imageHeaderPixels(png)).toBe(20000);
  });

  it("reads GIF dimensions", () => {
    const gif = new Uint8Array(10);
    gif.set(ascii("GIF89a"));
    gif.set([0x40, 0x01, 0xf4, 0x00], 6);
    expect(imageHeaderPixels(gif)).toBe(320);
  });

  it("reads JPEG dimensions after the leading segments", () => {
    const jpeg = new Uint8Array(27);
    jpeg.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00], 0);
    jpeg.set([0xff, 0xc2, 0x00, 0x11, 0x08, 0x05, 0x00, 0x04, 0x00], 8);
    expect(imageHeaderPixels(jpeg)).toBe(1280);
  });

  it("reads WebP dimensions from the extended header", () => {
    const webp = new Uint8Array(30);
    webp.set(ascii("RIFF"), 0);
    webp.set(ascii("WEBP"), 8);
    webp.set(ascii("VP8X"), 12);
    webp.set([0xff, 0xff, 0xff, 0x0f, 0x00, 0x00], 24);
    expect(imageHeaderPixels(webp)).toBe(16777216);
  });

  it("returns nothing for a header it cannot read", () => {
    expect(imageHeaderPixels(ascii("not an image"))).toBeUndefined();
    expect(imageHeaderPixels(new Uint8Array())).toBeUndefined();
  });
});

describe("resolveIcons", () => {
  const image = (pixels: number) => ({ blob: new Blob(["icon"]), pixels });

  it("reports each sharper icon and stops once it is sharp enough", async () => {
    const results = {
      a: { image: image(16), cached: true },
      b: { image: image(64) },
      c: { image: image(32) },
    };
    const picked: string[] = [];
    const fallback = await resolveIcons(
      ["a", "b", "c"],
      64,
      async (url) => results[url as keyof typeof results] ?? {},
      (url) => picked.push(url),
      () => false,
    );
    expect(picked).toEqual(["a", "b"]);
    expect(fallback).toBeUndefined();
  });

  it("keeps the first icon when no later one is sharper", async () => {
    const picked: string[] = [];
    await resolveIcons(
      ["a", "b"],
      100,
      async (url) => ({ image: image(url === "a" ? 64 : 32) }),
      (url) => picked.push(url),
      () => false,
    );
    expect(picked).toEqual(["a"]);
  });

  it("returns the first unreachable URL when no icon loads", async () => {
    const fallback = await resolveIcons(
      ["a", "b"],
      100,
      async () => ({ unreachable: true }),
      () => {},
      () => false,
    );
    expect(fallback).toBe("a");
  });

  it("ignores the fallback once an icon has loaded", async () => {
    const fallback = await resolveIcons(
      ["a", "b"],
      100,
      async (url) => (url === "a" ? { image: image(16) } : { unreachable: true }),
      () => {},
      () => false,
    );
    expect(fallback).toBeUndefined();
  });

  it("stops once cancelled and reports nothing", async () => {
    const picked: string[] = [];
    let cancelled = false;
    const fallback = await resolveIcons(
      ["a", "b"],
      100,
      async (url) => {
        if (url === "b") cancelled = true;
        return { image: image(16) };
      },
      (url) => picked.push(url),
      () => cancelled,
    );
    expect(picked).toEqual(["a"]);
    expect(fallback).toBeUndefined();
  });

  it("picks nothing when every candidate is capped out", async () => {
    const picked: string[] = [];
    const fallback = await resolveIcons(
      ["a"],
      100,
      async () => ({}),
      (url) => picked.push(url),
      () => false,
    );
    expect(picked).toEqual([]);
    expect(fallback).toBeUndefined();
  });
});
