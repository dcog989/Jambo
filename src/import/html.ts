import type { BookmarkNode } from "./bookmarks";

const TOKEN = /(?:<dt>\s*)?<h3\b([^>]*)>([\s\S]*?)<\/h3>|(?:<dt>\s*)?<a\b([^>]*)>([\s\S]*?)<\/a>|<dl\b[^>]*>|<\/dl>/gi;
const HREF = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const TITLE = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i;
const ENTITY = /&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi;
const NAMED_ENTITIES: Record<string, string> = { amp: "&", apos: "'", gt: ">", lt: "<", quot: '"' };
const ROOT_FOLDER = "Bookmarks";
const MAX_CODE_POINT = 0x10ffff;

/**
 * Reads the Netscape bookmark file exported by Firefox, Chrome and most bookmark managers.
 * The HTML is a tag stream rather than a tree the platform can parse without a document.
 */
export function parseBookmarkHtml(html: string): BookmarkNode[] {
  const root: BookmarkNode[] = [];
  const stack: BookmarkNode[][] = [root];
  const rootTitle = decodeEntities(TITLE.exec(html)?.[1] ?? "").trim() || ROOT_FOLDER;
  let pendingFolder: BookmarkNode | undefined;
  let count = 0;

  for (const match of html.matchAll(TOKEN)) {
    const token = match[0];
    const [, , folderTitle, linkAttrs, linkTitle] = match;
    const parent = stack[stack.length - 1] ?? root;

    if (/^<\/dl/i.test(token)) {
      if (stack.length > 1) stack.pop();
      pendingFolder = undefined;
      continue;
    }

    if (/^<dl/i.test(token)) {
      stack.push(pendingFolder?.children ?? parent);
      pendingFolder = undefined;
      continue;
    }

    if (folderTitle !== undefined) {
      const folder: BookmarkNode = { id: `html-${++count}`, title: decodeEntities(folderTitle).trim(), children: [] };
      parent.push(folder);
      pendingFolder = folder;
      continue;
    }

    const href = linkAttrs ? HREF.exec(linkAttrs) : null;
    const url = decodeEntities(href?.[1] ?? href?.[2] ?? href?.[3] ?? "").trim();
    if (url) parent.push({ id: `html-${++count}`, title: decodeEntities(linkTitle ?? "").trim(), url });
    pendingFolder = undefined;
  }

  return groupLooseLinks(root, rootTitle);
}

/** A file can hold links outside any folder; the picker imports folders, so give them one. */
function groupLooseLinks(nodes: BookmarkNode[], title: string): BookmarkNode[] {
  const links = nodes.filter((node) => typeof node.url === "string");
  if (links.length === 0) return nodes;

  const folder: BookmarkNode = { id: "html-loose", title, children: links };
  const grouped: BookmarkNode[] = [];
  let placed = false;
  for (const node of nodes) {
    if (typeof node.url !== "string") grouped.push(node);
    else if (!placed) {
      grouped.push(folder);
      placed = true;
    }
  }
  return grouped;
}

function decodeEntities(text: string): string {
  return text.replace(ENTITY, (entity, name: string) => {
    if (name[0] !== "#") return NAMED_ENTITIES[name.toLowerCase()] ?? entity;

    const hex = name[1]?.toLowerCase() === "x";
    const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
    return Number.isInteger(code) && code >= 0 && code <= MAX_CODE_POINT ? String.fromCodePoint(code) : entity;
  });
}
