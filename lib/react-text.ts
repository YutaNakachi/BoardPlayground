import { isValidElement, type ReactNode } from "react";

/** ReactNode からプレーンテキストを取り出す（JSON-LD 用。リンクなどの要素は中身の文字だけ残す） */
export function reactNodeToText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(reactNodeToText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return reactNodeToText(node.props.children);
  }
  return "";
}
