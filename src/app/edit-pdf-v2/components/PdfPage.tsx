
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy } from "pdfjs-dist";
import type { PageInfo } from "../types";
import { Loader2 } from "lucide-react";
import { useInView } from "react-intersection-observer";

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  scale: number;
  onVisible: () => void;
}

export function PdfPage({ pdfDoc, pageInfo, scale, onVisible }: PdfPageProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  const renderTaskRef = React.useRef<RenderTask | null>(null);
  const pageRef = React.useRef<PDFPageProxy | null>(null);
  const { ref: inViewRef, inView } = useInView({
    threshold: 0.1,
  });
  
  const [hasBeenRendered, setHasBeenRendered] = React.useState(false);

  React.useEffect(() => {
    if (inView) {
      onVisible();
    }
  }, [inView, onVisible]);

  // This effect will re-trigger rendering if the page becomes visible and hasn't been rendered yet,
  // or if the rotation changes, requiring a re-render.
  React.useEffect(() => {
    // Don't render if the canvas isn't in view or if it's already rendered and rotation hasn't changed.
    if (!inView || hasBeenRendered) return;

    let isCancelled = false;

    const renderPage = async () => {
      // Ensure we have a canvas to render to.
      if (!canvasRef.current) return;
      
      setIsRendering(true);

      try {
        const page = await pdfDoc.getPage(pageInfo.pageNumber);
        pageRef.current = page;
        
        if (isCancelled) {
          page.cleanup();
          return;
        }
        
        const canvas = canvasRef.current;
        if (!canvas) {
            page.cleanup();
            return;
        }

        const ctx = canvas.getContext("2d");
        if (!ctx) {
            page.cleanup();
            return;
        }

        const dpr = window.devicePixelRatio || 1;
        const renderScale = 2; // Render at a higher resolution for clarity.
        
        // We always get the viewport at 0 rotation and apply rotation with CSS.
        const viewport = page.getViewport({ scale: renderScale * dpr, rotation: 0 }); 
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        canvas.style.height = `${viewport.height / dpr}px`;
        canvas.style.width = `${viewport.width / dpr}px`;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };
        
        // Cancel any previous render task.
        if (renderTaskRef.current) {
            await renderTaskRef.current.cancel();
        }
        renderTaskRef.current = page.render(renderContext);

        await renderTaskRef.current.promise;
        if (!isCancelled) {
          setIsRendering(false);
          setHasBeenRendered(true); // Mark as rendered
        }
      } catch (error: any) {
        if (error?.name !== 'RenderingCancelledException') {
            console.error(`Failed to render page ${pageInfo.pageNumber}`, error);
        }
        if (!isCancelled) {
            setIsRendering(false);
        }
      } finally {
        // Ensure cleanup happens.
        renderTaskRef.current = null;
        if (pageRef.current) {
          pageRef.current.cleanup();
          pageRef.current = null;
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
      if (pageRef.current) {
        pageRef.current.cleanup();
        pageRef.current = null;
      }
    };
  }, [inView, hasBeenRendered, pdfDoc, pageInfo.pageNumber]);

  // When rotation changes, we need to allow re-rendering
  React.useEffect(() => {
    setHasBeenRendered(false);
  }, [pageInfo.rotation]);

  const isRotated = pageInfo.rotation % 180 !== 0;
  
  // Use a fallback for DPR on the server.
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const displayWidth = pageInfo.width / dpr;
  const displayHeight = pageInfo.height / dpr;

  // Swap width and height for the container if the page is rotated 90 or 270 degrees.
  const finalWidth = isRotated ? displayHeight : displayWidth;
  const finalHeight = isRotated ? displayWidth : displayHeight;

  return (
    <div ref={inViewRef} className="relative flex items-start justify-center" id={`page-${pageInfo.pageNumber}`}>
      <div 
        className="relative bg-white shadow-lg transition-transform duration-300 ease-in-out"
        style={{
          width: finalWidth,
          height: finalHeight,
          transform: `rotate(${pageInfo.rotation}deg) scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        {/* This inner div is a correction container to re-center the canvas after rotation */}
        <div className="absolute" style={{
            width: displayWidth,
            height: displayHeight,
            top: (finalHeight - displayHeight) / 2,
            left: (finalWidth - displayWidth) / 2
        }}>
            <canvas ref={canvasRef} className="rounded-sm absolute top-0 left-0" />
        </div>
        {(isRendering || !hasBeenRendered) && (
            <div className="absolute inset-0 bg-white/50 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
        )}
      </div>
    </div>
  );
}
