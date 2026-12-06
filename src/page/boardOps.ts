import { t } from "../i18n";
import type { Board, Group, SortMode } from "../model/types";
import { parseLink } from "../model/validate";

export function addGroup(board: Board, name: string): Board {
  const group: Group = {
    id: crypto.randomUUID(),
    name: name.trim() || t("untitled"),
    span: 1,
    sort: "manual",
    links: [],
  };
  return { groups: [...board.groups, group] };
}

export function renameGroup(board: Board, id: string, name: string): Board {
  const value = name.trim();
  if (!value) return board;
  return {
    groups: board.groups.map((group) => (group.id === id ? { ...group, name: value } : group)),
  };
}

export function setGroupSort(board: Board, id: string, sort: SortMode): Board {
  return { groups: board.groups.map((group) => (group.id === id ? { ...group, sort } : group)) };
}

export function setGroupSpan(board: Board, id: string, span: number): Board {
  const value = Math.min(6, Math.max(1, Math.trunc(span)));
  return {
    groups: board.groups.map((group) => (group.id === id ? { ...group, span: value } : group)),
  };
}

export function removeGroup(board: Board, id: string): Board {
  return { groups: board.groups.filter((group) => group.id !== id) };
}

export function moveGroup(board: Board, id: string, toIndex: number): Board {
  const from = board.groups.findIndex((group) => group.id === id);
  if (from === -1) return board;

  const groups = [...board.groups];
  const [group] = groups.splice(from, 1);
  if (!group) return board;
  groups.splice(Math.max(0, Math.min(groups.length, toIndex)), 0, group);
  return { groups };
}

/** Move a group before or after another, correcting for the card removed first. */
export function moveGroupTo(board: Board, id: string, targetId: string, after: boolean): Board {
  const from = board.groups.findIndex((group) => group.id === id);
  const target = board.groups.findIndex((group) => group.id === targetId);
  if (from === -1 || target === -1) return board;

  const index = after ? target + 1 : target;
  return moveGroup(board, id, from < index ? index - 1 : index);
}

export function addLink(board: Board, groupId: string, title: string, href: string): Board {
  const link = parseLink({ title, href });
  return {
    groups: board.groups.map((group) => (group.id === groupId ? { ...group, links: [...group.links, link] } : group)),
  };
}

export function updateLink(board: Board, groupId: string, linkId: string, title: string, href: string): Board {
  return {
    groups: board.groups.map((group) => {
      if (group.id !== groupId) return group;
      return {
        ...group,
        // The existing fields, including any custom icon, survive a title or address edit.
        links: group.links.map((existing) =>
          existing.id === linkId ? parseLink({ ...existing, title, href }) : existing,
        ),
      };
    }),
  };
}

/** Sets or clears a link's pasted SVG icon. */
export function setLinkIcon(board: Board, groupId: string, linkId: string, icon: string | undefined): Board {
  return {
    groups: board.groups.map((group) => {
      if (group.id !== groupId) return group;
      return {
        ...group,
        links: group.links.map((existing) => (existing.id === linkId ? parseLink({ ...existing, icon }) : existing)),
      };
    }),
  };
}

export function removeLink(board: Board, groupId: string, linkId: string): Board {
  return {
    groups: board.groups.map((group) =>
      group.id === groupId ? { ...group, links: group.links.filter((link) => link.id !== linkId) } : group,
    ),
  };
}

export function moveLink(board: Board, linkId: string, toGroupId: string, toIndex: number): Board {
  let sourceGroupId: string | undefined;
  let sourceIndex = -1;

  for (const group of board.groups) {
    const index = group.links.findIndex((link) => link.id === linkId);
    if (index !== -1) {
      sourceGroupId = group.id;
      sourceIndex = index;
      break;
    }
  }
  if (!sourceGroupId) return board;

  const link = board.groups.find((group) => group.id === sourceGroupId)?.links[sourceIndex];
  if (!link) return board;

  const targetIndex = sourceGroupId === toGroupId && sourceIndex < toIndex ? toIndex - 1 : toIndex;

  return {
    groups: board.groups.map((group) => {
      if (group.id !== sourceGroupId && group.id !== toGroupId) return group;

      const links = group.id === sourceGroupId ? group.links.filter((item) => item.id !== linkId) : [...group.links];

      if (group.id === toGroupId) {
        links.splice(Math.max(0, Math.min(links.length, targetIndex)), 0, link);
      }
      return { ...group, links };
    }),
  };
}
