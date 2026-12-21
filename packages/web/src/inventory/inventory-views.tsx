import type { InventoryPrimitive } from "@maestro/core";
import { MessageSquare, Puzzle } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "../ui/icon";
import type { NoticeContent } from "../ui/notice";

// The Inventory views. Each names one primitive type of the Inventory. A view
// holds no screen, so the sidebar, routes and landings read this list without
// importing a screen.

export interface InventoryView {
  /** The primitive type the view shows. */
  type: InventoryPrimitive["type"];
  /** The path segment after `/inventory/`. */
  segment: string;
  /** The view's name, as its screen and sidebar entry show it. */
  name: string;
  icon: ReactNode;
}

// Keyed by the wire type, so a new type fails to compile until it has a view.
// In sidebar order.
const VIEW_OF: {
  [T in InventoryPrimitive["type"]]: InventoryView & { type: T };
} = {
  skill: {
    type: "skill",
    segment: "skills",
    name: "Skills",
    icon: <Icon of={Puzzle} />,
  },
  prompt: {
    type: "prompt",
    segment: "prompts",
    name: "Prompts",
    icon: <Icon of={MessageSquare} />,
  },
};

export const INVENTORY_VIEWS: readonly InventoryView[] = Object.values(VIEW_OF);

/** Where a bare `/inventory`, an unknown segment or a new connection lands. */
export const FIRST_INVENTORY_VIEW: InventoryView = VIEW_OF.skill;

export const inventoryIconFor = (type: InventoryPrimitive["type"]): ReactNode =>
  VIEW_OF[type].icon;

/** The route of the view that shows a primitive type. */
export const inventoryPathFor = (type: InventoryPrimitive["type"]): string =>
  `/inventory/${VIEW_OF[type].segment}`;

/** The route the connect gate and the fallback open. */
export const FIRST_INVENTORY_PATH = inventoryPathFor(FIRST_INVENTORY_VIEW.type);

/** What a screen of the Inventory is handed on arrival from the Connect gate. */
export type InventoryArrival = {
  /** The copy of the Harness categories that Continue ran, refused; null for none. */
  categoriesNotCopied: NoticeContent | null;
};

/**
 * The arrival state, read once; anything else reads as no arrival. The cast
 * holds because only the Connect gate sets this key, typed as InventoryArrival.
 */
export const inventoryArrival = (state: unknown): NoticeContent | null =>
  typeof state === "object" && state !== null && "categoriesNotCopied" in state
    ? ((state as InventoryArrival).categoriesNotCopied ?? null)
    : null;
