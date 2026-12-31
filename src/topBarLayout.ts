// Steam's main window and Decky's execution context can have different DOM
// constructors. Do not use the local realm's instanceof HTMLElement here.
export const isHTMLElement = (node: Element): node is HTMLElement =>
  node.namespaceURI === "http://www.w3.org/1999/xhtml";

export type TopBarSlot = {
  row: HTMLElement;
  search: HTMLElement | null;
  before: Element | null;
};

const visible = (element: HTMLElement): boolean => {
  const rect = element.getBoundingClientRect();
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  return rect.width > 0 && rect.height > 0 &&
    style?.display !== "none" && style?.visibility !== "hidden";
};

const isTopBarRow = (element: HTMLElement): boolean => {
  const rect = element.getBoundingClientRect();
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  return visible(element) && rect.top >= -8 && rect.top < 80 &&
    rect.height >= 24 && rect.height <= 80 && rect.width >= 120 &&
    (style?.display === "flex" || style?.display === "inline-flex") &&
    style.flexDirection === "row";
};

const nativeControls = (row: HTMLElement, root: HTMLElement): HTMLElement[] =>
  Array.from(row.children).filter((node): node is HTMLElement =>
    isHTMLElement(node) && node !== root && visible(node) &&
    (node.matches("button,a,[role='button'],[role='link']") ||
      Boolean(node.querySelector("button,a,[role='button'],[role='link']")))
  );

// Join the same flex row as Steam's status controls, immediately after its
// flexible search/title area. Never insert into a search SVG/button or float
// over the page when Steam temporarily removes the header.
export const findTopBarSlot = (
  doc: Document,
  root: HTMLElement,
  searchSelector: string | null
): TopBarSlot | null => {
  const searches = Array.from(doc.querySelectorAll(
    [searchSelector, ".FlexGrowUniversalSearch input"].filter(Boolean).join(",")
  ));
  for (const search of searches) {
    let branch = search;
    for (let depth = 0; branch.parentElement && depth < 4; depth += 1) {
      const row = branch.parentElement;
      if (isTopBarRow(row) && nativeControls(row, root).length >= 2) {
        let before = branch.nextElementSibling;
        if (before === root) {
          before = root.nextElementSibling;
        }
        return { row, search: branch as HTMLElement, before };
      }
      branch = row;
    }
  }

  // Compatibility with compact headers that have a search icon, not an input.
  // Only accept a real horizontal row of native controls.
  const candidates = new Set<HTMLElement>();
  for (const control of Array.from(doc.querySelectorAll(
    "button,[role='button'],[role='link']"
  ))) {
    if (root.contains(control)) {
      continue;
    }
    const row = control.parentElement;
    if (row && isTopBarRow(row)) {
      candidates.add(row);
    }
  }
  for (const row of candidates) {
    const controls = nativeControls(row, root);
    if (controls.length >= 3 && controls.some(control => control.querySelector("svg"))) {
      return { row, search: null, before: controls[0] };
    }
  }
  return null;
};

const pixels = (value: string | undefined): number => Number.parseFloat(value || "") || 0;

export const availableFriendsWidth = (
  slot: TopBarSlot,
  root: HTMLElement
): number => {
  const view = slot.row.ownerDocument.defaultView;
  const rowStyle = view?.getComputedStyle(slot.row);
  const width = slot.row.clientWidth -
    pixels(rowStyle?.paddingLeft) - pixels(rowStyle?.paddingRight);
  let occupied = 0;
  let siblings = 0;
  for (const child of Array.from(slot.row.children)) {
    if (!isHTMLElement(child) || child === root || !visible(child)) {
      continue;
    }
    const style = view?.getComputedStyle(child);
    siblings += 1;
    if (child === slot.search) {
      // Leave the search/title area usable, including its own internal padding.
      const padding = style?.boxSizing === "border-box" ? 0 :
        pixels(style?.paddingLeft) + pixels(style?.paddingRight);
      occupied += Math.max(160, pixels(style?.minWidth) + padding);
    } else {
      occupied += child.getBoundingClientRect().width;
    }
    occupied += pixels(style?.marginLeft) + pixels(style?.marginRight);
  }
  // The root has 8px of spacing on each side, in addition to the native row gap.
  return Math.max(0, width - occupied - 16 - siblings * pixels(rowStyle?.columnGap));
};

export const visibleFriendLimit = (
  total: number,
  available: number,
  iconSize: number,
  overflowSize: number,
  maximum: number
): number => {
  for (let count = Math.min(total, maximum); count > 0; count -= 1) {
    const width = count * iconSize + (count - 1) * 6 +
      (total > count ? 6 + overflowSize : 0);
    if (width <= available) {
      return count;
    }
  }
  return 0;
};
