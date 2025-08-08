"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy } from "pdfjs-dist";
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
  const renderTaskRef = React.useRef<RenderTask | null>(null);
  const pageRef = React.useRef<PDFPageProxy | null>(null);

  React.useEffect(() => {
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
        
        const viewport = page.getViewport({ scale: scale * dpr, rotation: 0 });
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        canvas.style.height = `${viewport.height / dpr}px`;
        canvas.style.width = `${viewport.width / dpr}px`;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };
        
        const renderTask = page.render(renderContext);
        renderTaskRef.current = renderTask;

        await renderTask.promise;

        if (!isCancelled) {
          setIsRendering(false);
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
        renderTaskRef.current = null;
      }
      if (pageRef.current) {
        pageRef.current.cleanup();
        pageRef.current = null;
      }
    };
  }, [pdfDoc, pageInfo.pageNumber]);

  const isRotated = pageInfo.rotation % 180 !== 0;
  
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
