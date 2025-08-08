"use client";

import * as React from "react";
import { type PDFDocumentProxy } from "pdfjs-dist";
import type { PageInfo } from "../types";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";

interface PdfViewerProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
}

export function PdfViewer({ pdfDoc, pageInfo }: PdfViewerProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);

  React.useEffect(() => {
    let isCancelled = false;

    const renderPage = async () => {
      if (!canvasRef.current) return;
      setIsRendering(true);

      try {
        const page = await pdfDoc.getPage(pageInfo.pageNumber);
        
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // Use device pixel ratio for crystal-clear rendering
        const dpr = window.devicePixelRatio || 1;
        const scale = 2; // Render at a higher scale for better quality
        const viewport = page.getViewport({ scale: scale * dpr, rotation: pageInfo.rotation });
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        // Scale down the canvas via CSS for correct display size
        canvas.style.height = `${viewport.height / dpr}px`;
        canvas.style.width = `${viewport.width / dpr}px`;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };

        await page.render(renderContext).promise;

        if (!isCancelled) {
          setIsRendering(false);
        }
      } catch (error) {
        console.error(`Failed to render page ${pageInfo.pageNumber}`, error);
        if (!isCancelled) {
          setIsRendering(false);
        }
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
    };
  }, [pdfDoc, pageInfo]);

  return (
    <div className="relative flex items-start justify-center">
      <Card className="p-2 shadow-lg max-w-full overflow-auto">
        <div className="relative">
          <canvas ref={canvasRef} className="rounded-sm" />
          {isRendering && (
            <div className="absolute inset-0 bg-white/50 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
