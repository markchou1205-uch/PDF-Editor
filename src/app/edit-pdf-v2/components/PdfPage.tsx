
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy, type TextContent } from "pdfjs-dist";
import * as pdfjs from "pdfjs-dist";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PageInfo } from "../types";


interface TextLayerProps {
    textContent: TextContent;
    scale: number;
    isTextSelectable: boolean;
}

function TextLayer({ textContent, scale, isTextSelectable }: TextLayerProps) {
    const textLayerRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const textLayerDiv = textLayerRef.current;
        const viewport = textContent.viewport;
        if (!textLayerDiv || !textContent) return;

        textLayerDiv.innerHTML = '';
        textLayerDiv.style.setProperty('--scale-factor', String(scale));

        pdfjs.renderTextLayer({
            textContentSource: textContent,
            container: textLayerDiv,
            viewport: viewport,
        });
    }, [textContent, scale]);

    return (
        <div
            ref={textLayerRef}
            className={cn("textLayer absolute top-0 left-0 w-full h-full z-20", isTextSelectable ? 'pointer-events-auto' : 'pointer-events-none')}
        />
    );
}

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  scale: number;
  isTextSelectable: boolean;
  textContent: TextContent | undefined;
  onTextContentLoad: (content: TextContent) => void;
  children: React.ReactNode;
}

export function PdfPage({
    pdfDoc,
    pageInfo,
    scale,
    isTextSelectable,
    textContent,
    onTextContentLoad,
    children
}: PdfPageProps) {
    const canvasRef = React.useRef<HTMLCanvasElement>(null);
    const [isCanvasRendered, setIsCanvasRendered] = React.useState(false);
   
    const { pageNumber, rotation } = pageInfo;

    React.useEffect(() => {
        let isCancelled = false;
        let pageProxy: PDFPageProxy | null = null;
        let renderTask: RenderTask | null = null;

        const renderPage = async () => {
            if (!pdfDoc) return;
            
            try {
                pageProxy = await pdfDoc.getPage(pageNumber);
                if (isCancelled) return;
                
                const dpr = window.devicePixelRatio || 1;
                const viewport = pageProxy.getViewport({ scale, rotation });

                // Canvas Rendering
                const canvas = canvasRef.current;
                if (canvas) {
                    const ctx = canvas.getContext("2d");
                    if (ctx) {
                        canvas.width = viewport.width * dpr;
                        canvas.height = viewport.height * dpr;
                        canvas.style.width = `100%`;
                        canvas.style.height = `100%`;
                        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

                        renderTask = pageProxy.render({ canvasContext: ctx, viewport });
                        await renderTask.promise;
                    }
                }
                if (isCancelled) return;
                setIsCanvasRendered(true);

                // Text Layer Rendering (if not cached)
                if(!textContent) {
                    const newTextContent = await pageProxy.getTextContent();
                    if (isCancelled) return;
                    // @ts-ignore
                    newTextContent.viewport = viewport; // Attach viewport for TextLayer
                    onTextContentLoad(newTextContent as TextContent);
                }

            } catch (error: any) {
                if (error.name !== 'RenderingCancelledException') {
                    console.error(`Failed to render page ${pageNumber}`, error);
                }
            } finally {
                pageProxy?.cleanup();
            }
        };
        
        renderPage();

        return () => {
            isCancelled = true;
            renderTask?.cancel();
        };
    }, [pdfDoc, pageNumber, scale, rotation, textContent, onTextContentLoad]);

    return (
        <>
            <canvas ref={canvasRef} className="absolute top-0 left-0 w-full h-full z-10" />
            {textContent && <TextLayer textContent={textContent} scale={scale} isTextSelectable={isTextSelectable} />}
            <div
                className="absolute top-0 left-0 w-full h-full"
                style={{ pointerEvents: isTextSelectable ? 'none' : 'auto' }}
            >
                {children}
            </div>
            {!isCanvasRendered && (
                <div className="absolute inset-0 bg-white/50 flex items-center justify-center z-50">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
            )}
        </>
    );
}
