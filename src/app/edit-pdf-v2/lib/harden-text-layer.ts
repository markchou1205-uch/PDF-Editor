
export function hardenTextLayer(textLayerEl: HTMLElement) {
  textLayerEl.classList.add("textLayer");
  const nodes = textLayerEl.querySelectorAll<HTMLElement>("span,div");
  nodes.forEach((n) => {
    n.style.setProperty("position", "absolute", "important");
    n.style.setProperty("white-space", "pre", "important");
    n.style.setProperty("transform-origin", "0 0", "important");
    
    const cs = getComputedStyle(n);
    if (cs.transform && cs.transform !== 'none') {
      n.style.setProperty('transform', cs.transform, 'important');
    }
    const left = n.style.left || cs.left;
    const top  = n.style.top  || cs.top;
    if (left) n.style.setProperty('left', left, 'important');
    if (top)  n.style.setProperty('top',  top,  'important');
  });
}
