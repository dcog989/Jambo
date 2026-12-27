import { t } from "../i18n";
import { type Board, type Group, isSyncedGroup, type Link } from "../model/types";
import { parseLink } from "../model/validate";

export function addGroup(board: Board, name: string): Board {
  const group: Group = {
    id: crypto.randomUUID(),
    name: name.trim(),
    links: [],
  };
  return { groups: [...board.groups, group] };
}

export function renameGroup(board: Board, id: string, name: string): Board {
  const value = name.trim();
  if (!value) return board;
  const target = board.groups.find((group) => group.id === id);
  if (!target || isSyncedGroup(target)) return board;
  return {
    groups: board.groups.map((group) => (group.id === id ? { ...group, name: value } : group)),
  };
}

export function removeGroup(board: Board, id: string): Board {
  const target = board.groups.find((group) => group.id === id);
  if (!target || isSyncedGroup(target)) return board;
  return { groups: board.groups.filter((group) => group.id !== id) };
}

export function moveGroup(board: Board, id: string, toIndex: number): Board {
  const from = board.groups.findIndex((group) => group.id === id);
  const source = board.groups[from];
  if (!source || isSyncedGroup(source)) return board;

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
  const target = board.groups.find((group) => group.id === groupId);
  if (target && isSyncedGroup(target)) throw new Error(t("bookmarkSyncLocked"));
  const link = parseLink({ title, href });
  return {
    groups: board.groups.map((group) => (group.id === groupId ? { ...group, links: [...group.links, link] } : group)),
  };
}

/** Applies a patch to one link; the fields that are not patched, including any custom icon, survive. */
function patchLink(board: Board, groupId: string, linkId: string, patch: Partial<Link>): Board {
  return {
    groups: board.groups.map((group) => {
      if (group.id !== groupId || isSyncedGroup(group)) return group;
      return {
        ...group,
        links: group.links.map((existing) =>
          existing.id === linkId ? parseLink({ ...existing, ...patch }) : existing,
        ),
      };
    }),
  };
}

export function updateLink(board: Board, groupId: string, linkId: string, title: string, href: string): Board {
  return patchLink(board, groupId, linkId, { title, href });
}

/** Sets or clears a link's pasted SVG icon. */
export function setLinkIcon(board: Board, groupId: string, linkId: string, icon: string | undefined): Board {
  return patchLink(board, groupId, linkId, { icon });
}

export function removeLink(board: Board, groupId: string, linkId: string): Board {
  const target = board.groups.find((group) => group.id === groupId);
  if (!target || isSyncedGroup(target)) return board;
  return {
    groups: board.groups.map((group) =>
      group.id === groupId ? { ...group, links: group.links.filter((link) => link.id !== linkId) } : group,
    ),
  };
}

/** Move a link; as in moveGroup, toIndex is measured after the link leaves its old place. */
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
  const sourceGroup = board.groups.find((group) => group.id === sourceGroupId);
  const targetGroup = board.groups.find((group) => group.id === toGroupId);
  if (!sourceGroup || !targetGroup || isSyncedGroup(sourceGroup) || isSyncedGroup(targetGroup)) return board;

  const link = sourceGroup.links[sourceIndex];
  if (!link) return board;

  return {
    groups: board.groups.map((group) => {
      if (group.id !== sourceGroupId && group.id !== toGroupId) return group;

      const links = group.id === sourceGroupId ? group.links.filter((item) => item.id !== linkId) : [...group.links];

      if (group.id === toGroupId) {
        links.splice(Math.max(0, Math.min(links.length, toIndex)), 0, link);
      }
      return { ...group, links };
    }),
  };
}

/**
 * Where a dropped link lands, before or after the link it was released on,
 * measured after it leaves its group.
 */
export function linkDropIndex(
  board: Board,
  draggedId: string,
  targetGroupId: string,
  targetLinkId: string,
  after = false,
): number | null {
  const target = board.groups.find((group) => group.id === targetGroupId);
  const index = target?.links.findIndex((link) => link.id === targetLinkId) ?? -1;
  if (!target || index === -1) return null;

  const position = after ? index + 1 : index;
  const source = target.links.findIndex((link) => link.id === draggedId);
  return source !== -1 && source < position ? position - 1 : position;
}
