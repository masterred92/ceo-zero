export function isEditableTarget(tagName: string | null | undefined, contentEditable = false): boolean {
  if (contentEditable) return true;
  return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
}
