export interface LabelBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  priority: number;
}

export function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function pickVisibleLabels(boxes: LabelBox[]): Set<string> {
  const chosen: LabelBox[] = [];
  const visible = new Set<string>();
  const ordered = [...boxes].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  for (const box of ordered) {
    if (chosen.some((other) => boxesOverlap(box, other))) continue;
    chosen.push(box);
    visible.add(box.id);
  }
  return visible;
}
