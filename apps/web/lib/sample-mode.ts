export function sampleHref(href: string, sample: boolean) {
  const [path = href, hash] = href.split("#");
  const supported = path === "/workspace" || path.startsWith("/workspace/") ||
    path.startsWith("/control/") || path === "/datasets";
  if (!sample || !supported || path === "/workspace/integrations") return href;
  return `${path}${path.includes("?") ? "&" : "?"}mode=sample${hash ? `#${hash}` : ""}`;
}
