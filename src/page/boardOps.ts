import { t } from "../i18n";
import type { Board, Category, SortMode } from "../model/types";
import { parseLink } from "../model/validate";

export function addCategory(board: Board, name: string): Board {
  const category: Category = {
    id: crypto.randomUUID(),
    name: name.trim() || t("untitled"),
    span: 1,
    sort: "manual",
    links: [],
  };
  return { categories: [...board.categories, category] };
}

export function renameCategory(board: Board, id: string, name: string): Board {
  const value = name.trim();
  if (!value) return board;
  return {
    categories: board.categories.map((category) => (category.id === id ? { ...category, name: value } : category)),
  };
}

export function setCategorySort(board: Board, id: string, sort: SortMode): Board {
  return { categories: board.categories.map((category) => (category.id === id ? { ...category, sort } : category)) };
}

export function setCategorySpan(board: Board, id: string, span: number): Board {
  const value = Math.min(6, Math.max(1, Math.trunc(span)));
  return {
    categories: board.categories.map((category) => (category.id === id ? { ...category, span: value } : category)),
  };
}

export function removeCategory(board: Board, id: string): Board {
  return { categories: board.categories.filter((category) => category.id !== id) };
}

export function moveCategory(board: Board, id: string, toIndex: number): Board {
  const from = board.categories.findIndex((category) => category.id === id);
  if (from === -1) return board;

  const categories = [...board.categories];
  const [category] = categories.splice(from, 1);
  if (!category) return board;
  categories.splice(Math.max(0, Math.min(categories.length, toIndex)), 0, category);
  return { categories };
}

/** Move a category before or after another, correcting for the card removed first. */
export function moveCategoryTo(board: Board, id: string, targetId: string, after: boolean): Board {
  const from = board.categories.findIndex((category) => category.id === id);
  const target = board.categories.findIndex((category) => category.id === targetId);
  if (from === -1 || target === -1) return board;

  const index = after ? target + 1 : target;
  return moveCategory(board, id, from < index ? index - 1 : index);
}

export function addLink(board: Board, categoryId: string, title: string, href: string): Board {
  const link = parseLink({ title, href });
  return {
    categories: board.categories.map((category) =>
      category.id === categoryId ? { ...category, links: [...category.links, link] } : category,
    ),
  };
}

export function updateLink(board: Board, categoryId: string, linkId: string, title: string, href: string): Board {
  return {
    categories: board.categories.map((category) => {
      if (category.id !== categoryId) return category;
      return {
        ...category,
        // The existing fields, including any custom icon, survive a title or address edit.
        links: category.links.map((existing) =>
          existing.id === linkId ? parseLink({ ...existing, title, href }) : existing,
        ),
      };
    }),
  };
}

/** Sets or clears a link's pasted SVG icon. */
export function setLinkIcon(board: Board, categoryId: string, linkId: string, icon: string | undefined): Board {
  return {
    categories: board.categories.map((category) => {
      if (category.id !== categoryId) return category;
      return {
        ...category,
        links: category.links.map((existing) => (existing.id === linkId ? parseLink({ ...existing, icon }) : existing)),
      };
    }),
  };
}

export function removeLink(board: Board, categoryId: string, linkId: string): Board {
  return {
    categories: board.categories.map((category) =>
      category.id === categoryId
        ? { ...category, links: category.links.filter((link) => link.id !== linkId) }
        : category,
    ),
  };
}

export function moveLink(board: Board, linkId: string, toCategoryId: string, toIndex: number): Board {
  let sourceCategoryId: string | undefined;
  let sourceIndex = -1;

  for (const category of board.categories) {
    const index = category.links.findIndex((link) => link.id === linkId);
    if (index !== -1) {
      sourceCategoryId = category.id;
      sourceIndex = index;
      break;
    }
  }
  if (!sourceCategoryId) return board;

  const link = board.categories.find((category) => category.id === sourceCategoryId)?.links[sourceIndex];
  if (!link) return board;

  const targetIndex = sourceCategoryId === toCategoryId && sourceIndex < toIndex ? toIndex - 1 : toIndex;

  return {
    categories: board.categories.map((category) => {
      if (category.id !== sourceCategoryId && category.id !== toCategoryId) return category;

      const links =
        category.id === sourceCategoryId ? category.links.filter((item) => item.id !== linkId) : [...category.links];

      if (category.id === toCategoryId) {
        links.splice(Math.max(0, Math.min(links.length, targetIndex)), 0, link);
      }
      return { ...category, links };
    }),
  };
}
