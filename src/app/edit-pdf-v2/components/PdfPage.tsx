
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy } from "pdfjs-dist";
import type { PageInfo } from "../types";
import { Loader2 } from "lucide-react";
import { useInView } from "react-intersection-observer";

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  onVisible: () => void;
}

export function PdfPage({ pdfDoc, pageInfo, onVisible }: PdfPageProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  const renderTaskRef = React.useRef<RenderTask | null>(null);
  const pageRef = React.useRef<PDFPageProxy | null>(null);
  const { ref: inViewRef, inView } = useInView({
    threshold: 0.1,
    triggerOnce: false,
  });
  
  const [hasBeenRendered, setHasBeenRendered] = React.useState(false);

  React.useEffect(() => {
    if (inView) {
      onVisible();
    }
  }, [inView, onVisible]);

  React.useEffect(() => {
    if (!inView || hasBeenRendered) return;

    let isCancelled = false;

    const renderPage = async () => {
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
        const scale = 2;
        
        const viewport = page.getViewport({ scale: scale * dpr, rotation: 0 }); // Always render unrotated
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        canvas.style.height = `${viewport.height / dpr}px`;
        canvas.style.width = `${viewport.width / dpr}px`;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };
        
        renderTaskRef.current = page.render(renderContext);

        await renderTaskRef.current.promise;
        if (!isCancelled) {
          setIsRendering(false);
          setHasBeenRendered(true);
        }
      } catch (error: any) {
        if (error?.name !== 'RenderingCancelledException') {
            console.error(`Failed to render page ${pageInfo.pageNumber}`, error);
        }
        if (!isCancelled) {
            setIsRendering(false);
        }
      } finally {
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
      }
      if (pageRef.current) {
        pageRef.current.cleanup();
      }
      renderTaskRef.current = null;
      pageRef.current = null;
    };
  }, [inView, hasBeenRendered, pdfDoc, pageInfo.pageNumber]);

  React.useEffect(() => {
    setHasBeenRendered(false);
  }, [pageInfo.rotation]);


  const isRotated = pageInfo.rotation % 180 !== 0;
  
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const displayWidth = pageInfo.width / dpr;
  const displayHeight = pageInfo.height / dpr;
  const finalWidth = isRotated ? displayHeight : displayWidth;
  const finalHeight = isRotated ? displayWidth : displayHeight;

  return (
    <div ref={inViewRef} className="relative flex items-start justify-center" id={`page-${pageInfo.pageNumber}`}>
      <div 
        className="relative bg-white shadow-lg transition-transform duration-300 ease-in-out"
        style={{
          width: finalWidth,
          height: finalHeight,
        }}
      >
        <div className="absolute inset-0" style={{
            transform: `rotate(${pageInfo.rotation}deg)`,
            transformOrigin: 'center center',
            width: displayWidth,
            height: displayHeight,
            top: (finalHeight - displayHeight) / 2,
            left: (finalWidth - displayWidth) / 2
        }}>
            <canvas ref={canvasRef} className="rounded-sm absolute top-0 left-0" />
        </div>
        {(isRendering || !hasBeenRendered) && (
            <div 
                className="absolute inset-0 bg-white/50 flex items-center justify-center"
                style={{
                  width: '100%',
                  height: '100%',
                 }}
            >
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
        )}
      </div>
    </div>
  );
}
