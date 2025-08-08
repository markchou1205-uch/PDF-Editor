"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";
import type { PageInfo } from "../types";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface PdfViewerProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
}

export function PdfViewer({ pdfDoc, pageInfo }: PdfViewerProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  const renderTaskRef = React.useRef<RenderTask | null>(null);

  // This effect handles the page rendering logic (only when page number changes)
  React.useEffect(() => {
    let isCancelled = false;

    const renderPage = async () => {
      if (!canvasRef.current) return;
      
      // If there's an ongoing render, cancel it.
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }

      setIsRendering(true);

      try {
        const page = await pdfDoc.getPage(pageInfo.pageNumber);
        
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // Use device pixel ratio for crystal-clear rendering
        const dpr = window.devicePixelRatio || 1;
        const scale = 2; // Render at a higher scale for better quality
        
        // We render the page in its original, non-rotated orientation.
        // The rotation will be handled by CSS transform.
        const viewport = page.getViewport({ scale: scale * dpr, rotation: 0 });
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        // The canvas is rendered at high-res; CSS will scale it down.
        canvas.style.height = `${viewport.height / dpr}px`;
        canvas.style.width = `${viewport.width / dpr}px`;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };
        
        const task = page.render(renderContext);
        renderTaskRef.current = task;

        await task.promise;

        if (!isCancelled) {
          setIsRendering(false);
          renderTaskRef.current = null;
        }
      } catch (error: any) {
        // We can ignore the "cancelled" error
        if (error?.name !== 'RenderingCancelledException') {
            console.error(`Failed to render page ${pageInfo.pageNumber}`, error);
            if (!isCancelled) {
              setIsRendering(false);
            }
        }
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
    // Depend only on pageNumber. Rotation is handled by CSS.
  }, [pdfDoc, pageInfo.pageNumber]);

  const isRotated = pageInfo.rotation % 180 !== 0;
  
  // Use device pixel ratio to calculate display dimensions
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const displayWidth = pageInfo.width / dpr;
  const displayHeight = pageInfo.height / dpr;

  return (
    <div className="relative flex items-start justify-center">
      <Card className="p-2 shadow-lg max-w-full overflow-auto">
        <div 
          className="relative transition-transform duration-300 ease-in-out"
          style={{
            width: isRotated ? displayHeight : displayWidth,
            height: isRotated ? displayWidth : displayHeight,
            transform: `rotate(${pageInfo.rotation}deg)`,
            transformOrigin: 'center center',
          }}
        >
          <canvas ref={canvasRef} className="rounded-sm absolute top-0 left-0" />
          {isRendering && (
            <div 
                className="absolute inset-0 bg-white/50 flex items-center justify-center"
                style={{ transform: `rotate(${-pageInfo.rotation}deg)`}}
            >
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
