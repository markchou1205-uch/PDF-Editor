
"use client";

import * as React from "react";
import type { PDFPageProxy } from "pdfjs-dist";
import * as pdfjs from "pdfjs-dist/build/pdf";

if (typeof window !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
}

export function usePdfPageTextLayer(page: PDFPageProxy | undefined, scale: number) {
    const [textLayer, setTextLayer] = React.useState<HTMLDivElement | null>(null);

    React.useEffect(() => {
        if (!page) {
            setTextLayer(null);
            return;
        }

        const viewport = page.getViewport({ scale });

        let isCancelled = false;

        const renderTextLayer = async () => {
            try {
                const textContent = await page.getTextContent();
                if (isCancelled) return;

                const textLayerDiv = document.createElement("div");
                textLayerDiv.className = "textLayer";
                
                const textLayerRenderTask = pdfjs.renderTextLayer({
                    textContentSource: textContent,
                    container: textLayerDiv,
                    viewport: viewport,
                    textDivs: [],
                });
                
                await textLayerRenderTask.promise;

                if (!isCancelled) {
                    setTextLayer(textLayerDiv);
                }

            } catch (error) {
                console.error("Failed to render text layer", error);
                if(!isCancelled) setTextLayer(null);
            }
        };

        renderTextLayer();

        return () => {
            isCancelled = true;
        };

    }, [page, scale]);

    return textLayer;
}
