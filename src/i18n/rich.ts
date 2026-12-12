import { createElement, Fragment, type ReactNode } from "react";

/**
 * Fills `{name}` placeholders with React nodes, for sentences with markup inside
 * ("Signing in as <strong>{user}</strong>"): keep the whole sentence in one key and pass the
 * marked-up part as an argument. Unknown placeholders stay as written.
 */
export function fillNodes(text: string, args: Record<string, ReactNode>): ReactNode {
  const parts = text.split(/(\{\w+\})/);
  return parts.map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    const value = name !== undefined && name in args ? args[name] : part;
    return createElement(Fragment, { key: i }, value);
  });
}
