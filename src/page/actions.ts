import type { ImportFolder } from "../import/bookmarks";
import type { IconSource, SortMode } from "../model/types";
import type { DragItem } from "./drag";

/** The settings a group card and its link rows need to render. */
export interface LinkView {
  showIcons: boolean;
  showLinkCount: boolean;
  showIconPrefix: boolean;
  sort: SortMode;
  iconSource: IconSource;
  iconSize: number;
  maxIconColumns: number;
}

/** Board operations every card can call; the board owns the handlers and the drag state. */
export interface BoardActions {
  readonly dragging: DragItem | null;
  dragStart(item: DragItem): void;
  dragEnd(): void;
  dropGroup(clientX: number, clientY: number): void;
  dropOnLink(groupId: string, linkId: string, after: boolean): void;
  renameGroup(groupId: string, name: string): void;
  removeGroup(groupId: string): void;
  moveGroup(groupId: string, delta: number): void;
  moveLink(groupId: string, linkId: string, delta: number): void;
  addLink(groupId: string, title: string, href: string): string | null;
  updateLink(
    groupId: string,
    linkId: string,
    title: string,
    href: string,
    targetGroupId: string,
    icon: string | undefined,
  ): string | null;
  removeLink(groupId: string, linkId: string): void;
  importFolders(folders: ImportFolder[]): Promise<string>;
}
