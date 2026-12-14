import { describe, expect, it } from "bun:test";
import {
  DAILY_REFRESH_MS,
  nextDailyDelay,
  parseBing,
  parseEarth,
  parseEpic,
  parseHubble,
  parseNoirlab,
  parseWebb,
  parseWikimedia,
} from "../src/bg/daily";

describe("parseBing", () => {
  it("builds the fixed rendition from the returned base", () => {
    const data = { images: [{ urlbase: "/th?id=OHR.Foo", url: "/th?id=OHR.Foo_1080x1920.jpg" }] };
    expect(parseBing(data)).toBe("https://www.bing.com/th?id=OHR.Foo_1920x1080.jpg");
  });

  it("falls back to the supplied URL and rejects an insecure one", () => {
    expect(parseBing({ images: [{ url: "/th?id=OHR.Foo_1920x1080.jpg" }] })).toBe(
      "https://www.bing.com/th?id=OHR.Foo_1920x1080.jpg",
    );
    expect(() => parseBing({ images: [{ url: "javascript:alert(1)" }] })).toThrow();
  });
});

describe("nextDailyDelay", () => {
  it("waits a full interval when nothing has been fetched", () => {
    expect(nextDailyDelay(1_000, undefined)).toBe(DAILY_REFRESH_MS);
  });

  it("counts from the last fetch, and reports a stale cache as due now", () => {
    expect(nextDailyDelay(DAILY_REFRESH_MS - 60_000, 0)).toBe(60_000);
    expect(nextDailyDelay(DAILY_REFRESH_MS, 0)).toBe(0);
    expect(nextDailyDelay(DAILY_REFRESH_MS * 2, 0)).toBe(0);
  });
});

describe("parseWebb", () => {
  it("reads the ESA/Webb feed and credits it", () => {
    const feed = `<rss><channel><item><link>https://esawebb.org/images/potm2611a/</link>
      <enclosure url="https://cdn.esawebb.org/archives/images/screen/potm2611a.jpg" type="image/jpeg" />
      </item></channel></rss>`;

    expect(parseWebb(feed)).toEqual({
      url: "https://cdn.esawebb.org/archives/images/screen/potm2611a.jpg",
      credit: { text: "ESA/Webb · CC BY 4.0", href: "https://esawebb.org/images/potm2611a/" },
    });
  });
});

describe("parseNoirlab", () => {
  it("reads the enclosure and credits it without the plain-http page link", () => {
    const feed = `<rss><channel><item><link>http://noirlab.edu/public/images/iotw2648a/</link>
      <enclosure length="300218" type="image/jpeg" url="https://storage.noirlab.edu/media/archives/images/screen/iotw2648a.jpg" />
      </item></channel></rss>`;

    expect(parseNoirlab(feed)).toEqual({
      url: "https://storage.noirlab.edu/media/archives/images/screen/iotw2648a.jpg",
      credit: { text: "NOIRLab · CC BY 4.0" },
    });
  });
});

describe("parseWikimedia", () => {
  it("keeps the full picture and its attribution", () => {
    const data = {
      image: {
        image: { source: "https://upload.wikimedia.org/a.jpg" },
        file_page: "https://commons.wikimedia.org/wiki/File:A.jpg",
        artist: { text: "Someone" },
        license: { type: "CC BY-SA 4.0" },
      },
    };

    expect(parseWikimedia(data)).toEqual({
      url: "https://upload.wikimedia.org/a.jpg",
      credit: { text: "Someone · CC BY-SA 4.0", href: "https://commons.wikimedia.org/wiki/File:A.jpg" },
    });
  });

  it("falls back to the thumbnail when the original is too large to decode", () => {
    const data = {
      image: {
        image: { source: "https://upload.wikimedia.org/huge.jpg", width: 30000, height: 5000 },
        thumbnail: { source: "https://upload.wikimedia.org/thumb.jpg", width: 1280, height: 213 },
      },
    };

    expect(parseWikimedia(data).url).toBe("https://upload.wikimedia.org/thumb.jpg");
  });

  it("keeps an original that fits the screen", () => {
    const data = {
      image: {
        image: { source: "https://upload.wikimedia.org/a.jpg", width: 4000, height: 2000 },
        thumbnail: { source: "https://upload.wikimedia.org/thumb.jpg" },
      },
    };

    expect(parseWikimedia(data).url).toBe("https://upload.wikimedia.org/a.jpg");
  });
});

describe("parseEarth", () => {
  it("reads the first picture from the newest item", () => {
    const feed = `<rss><channel><item><title>Fires</title><content:encoded><![CDATA[
      <p><img src="https://assets.science.nasa.gov/iotd/x.jpg?w=768&amp;h=1400" /></p>]]></content:encoded></item>
      <item><img src="https://assets.science.nasa.gov/older.jpg" /></item></channel></rss>`;

    expect(parseEarth(feed)).toBe("https://assets.science.nasa.gov/iotd/x.jpg?w=768&h=1400");
  });

  it("skips an item without an image", () => {
    const feed = `<rss><channel><item><title>Interactive</title></item>
      <item><img src="https://assets.science.nasa.gov/a.jpg" /></item></channel></rss>`;

    expect(parseEarth(feed)).toBe("https://assets.science.nasa.gov/a.jpg");
  });
});

describe("parseEpic", () => {
  it("builds the archive path from the latest frame", () => {
    const data = [{ date: "2026-12-07 00:50:27", image: "epic_1b_20261207005516" }];

    expect(parseEpic(data)).toBe(
      "https://epic.gsfc.nasa.gov/archive/natural/2026/12/07/png/epic_1b_20261207005516.png",
    );
  });
});

describe("parseHubble", () => {
  it("keeps the enclosure and links its credit to the image page", () => {
    const feed = `<rss><channel><item><link>https://esahubble.org/images/potm2611a/</link>
      <enclosure url="https://cdn.esahubble.org/archives/images/screen/potm2611a.jpg" type="image/jpeg" />
      </item></channel></rss>`;

    expect(parseHubble(feed)).toEqual({
      url: "https://cdn.esahubble.org/archives/images/screen/potm2611a.jpg",
      credit: { text: "ESA/Hubble · CC BY 4.0", href: "https://esahubble.org/images/potm2611a/" },
    });
  });
});
