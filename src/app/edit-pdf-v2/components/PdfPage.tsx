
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
  const { ref: inViewRef, inView } = useInView({
    threshold: 0.1,
  });
  
  const [hasBeenRendered, setHasBeenRendered] = React.useState(false);

  React.useEffect(() => {
    if (inView) {
      onVisible();
    }
  }, [inView, onVisible]);

  React.useEffect(() => {
    let isCancelled = false;
    if (!inView || hasBeenRendered) return;

    const renderPage = async () => {
      setIsRendering(true);
      let pageProxy: PDFPageProxy | null = null;
      try {
        pageProxy = await pdfDoc.getPage(pageInfo.pageNumber);
        if (isCancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        
        // Use a fixed high-res scale for rendering the canvas bitmap
        const renderScale = 2 * (window.devicePixelRatio || 1);
        const viewport = pageProxy.getViewport({ scale: renderScale, rotation: 0 }); 
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };
        
        if (renderTaskRef.current) {
            await renderTaskRef.current.cancel();
        }
        
        const renderTask = pageProxy.render(renderContext);
        renderTaskRef.current = renderTask;

        await renderTask.promise;

        if (!isCancelled) {
          setIsRendering(false);
          setHasBeenRendered(true);
        }
      } catch (error: any) {
        if (error.name !== 'RenderingCancelledException') {
            console.error(`Failed to render page ${pageInfo.pageNumber}`, error);
        }
        if (!isCancelled) {
            setIsRendering(false);
        }
      } finally {
          if (pageProxy) {
              pageProxy.cleanup();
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
  }, [inView, hasBeenRendered, pdfDoc, pageInfo.pageNumber]);

  React.useEffect(() => {
    setHasBeenRendered(false);
  }, [pageInfo.rotation, scale]);

  const isRotated = pageInfo.rotation % 180 !== 0;
  
  // Base dimensions are from a high-res viewport, scale them down for CSS pixels
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const displayWidth = pageInfo.width / (2 * dpr);
  const displayHeight = pageInfo.height / (2 * dpr);

  const containerWidth = isRotated ? displayHeight : displayWidth;
  const containerHeight = isRotated ? displayWidth : displayHeight;

  return (
    <div 
      ref={inViewRef}
      id={`page-${pageInfo.pageNumber}`}
      className="relative bg-white shadow-lg"
      style={{
        width: `${containerWidth * scale}px`,
        height: `${containerHeight * scale}px`,
      }}
    >
      <div
        className="absolute top-0 left-0"
        style={{
          width: `${containerWidth}px`,
          height: `${containerHeight}px`,
          transform: `scale(${scale}) rotate(${pageInfo.rotation}deg)`,
          transformOrigin: 'center center',
          top: (containerHeight * scale - containerHeight) / 2,
          left: (containerWidth * scale - containerWidth) / 2,
        }}
      >
        <div style={{
           width: `${containerWidth}px`,
           height: `${containerHeight}px`,
           position: 'relative',
        }}>
            <div style={{
                width: displayWidth,
                height: displayHeight,
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: `translate(-50%, -50%)`
            }}>
                 <canvas ref={canvasRef} className="rounded-sm" style={{ width: '100%', height: '100%' }} />
            </div>
        </div>
      </div>
      {(isRendering || !hasBeenRendered) && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
      )}
    </div>
  );
}
