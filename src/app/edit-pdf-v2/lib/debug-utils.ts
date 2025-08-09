
export function hardenTextLayer(textLayerEl: HTMLElement) {
  textLayerEl.classList.add("textLayer");
  const nodes = textLayerEl.querySelectorAll<HTMLElement>("span,div");
  nodes.forEach((n) => {
    n.style.setProperty("position", "absolute", "important");
    n.style.setProperty("white-space", "pre", "important");
    n.style.setProperty("transform-origin", "0 0", "important");
    n.style.setProperty("font-family", "initial", "important");
    n.style.setProperty("font-size", "initial", "important");
    n.style.setProperty("line-height", "normal", "important");
    n.style.setProperty("letter-spacing", "normal", "important");
    n.style.setProperty("text-align", "initial", "important");
    n.style.setProperty("text-transform", "none", "important");
  });
}

export function debugTextLayer(textLayerEl: HTMLElement) {
  const first = textLayerEl.querySelector<HTMLElement>("span,div");
  if (!first) return console.warn("TextLayer empty.");

  const cs = getComputedStyle(first);
  console.group("[TextLayer DEBUG]");
  console.log("Sample text:", first.textContent?.slice(0, 50));
  console.table({
    font_family: cs.fontFamily,
    font_size: cs.fontSize,
    line_height: cs.lineHeight,
    letter_spacing: cs.letterSpacing,
    white_space: cs.whiteSpace,
    transform: cs.transform,
    position: cs.position,
  });

  // 找 @font-face / blob: 字型
  const hasFontFace = [...document.styleSheets].some(ss => {
    try {
      return [...(ss.cssRules ?? [])].some(r => {
        // @ts-ignore
        return r instanceof CSSFontFaceRule && r.cssText.includes("blob:");
      });
    } catch { return false; }
  });
  console.log("FontFace(blob:) injected:", hasFontFace);

  // Network API 抓不到過去請求，但可看看 document.fonts 是否 ready
  // @ts-ignore
  document.fonts?.ready?.then(() => console.log("document.fonts ready"));

  // 看父層是否施加 transform/zoom
  let p:any = textLayerEl;
  let pHasTransform = false;
  while (p && p !== document.body) {
    const t = getComputedStyle(p).transform;
    const z = (p as any).style?.zoom;
    if (t && t !== "none") pHasTransform = true;
    if (z) console.log("Found zoom on ancestor:", z);
    p = p.parentElement;
  }
  console.log("Ancestor transform present:", pHasTransform);
  console.groupEnd();
}
