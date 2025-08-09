
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy, type TextContent as PdfjsTextContent, type PageViewport } from "pdfjs-dist";
import type { PageInfo, TextContent } from "../types";
import { Loader2 } from "lucide-react";
import * as pdfjs from "pdfjs-dist";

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
    const textLayerRef = React.useRef<HTMLDivElement>(null);
    const renderTaskRef = React.useRef<RenderTask | null>(null);
    const textRenderTaskRef = React.useRef<any | null>(null);
    const [viewport, setViewport] = React.useState<PageViewport | null>(null);

    const { pageNumber, rotation } = pageInfo;

    React.useEffect(() => {
        let isCancelled = false;
        let pageProxy: PDFPageProxy | null = null;
        
        const renderPage = async () => {
            if (!pdfDoc) return;
            
            try {
                pageProxy = await pdfDoc.getPage(pageNumber);
                if (isCancelled) return;

                const newViewport = pageProxy.getViewport({ scale, rotation });
                setViewport(newViewport);

                // Paint Canvas
                const canvas = canvasRef.current;
                if (!canvas) return;

                if (renderTaskRef.current) {
                    renderTaskRef.current.cancel();
                }
                
                const dpr = window.devicePixelRatio || 1;
                const ctx = canvas.getContext("2d");
                if (!ctx) return;

                canvas.width = Math.floor(newViewport.width * dpr);
                canvas.height = Math.floor(newViewport.height * dpr);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

                requestAnimationFrame(() => {
                    if (isCancelled) return;
                    renderTaskRef.current = pageProxy!.render({ canvasContext: ctx, viewport: newViewport });
                    renderTaskRef.current.promise.finally(() => {
                        renderTaskRef.current = null;
                    });
                });
                
                // Render Text Layer
                const textLayerDiv = textLayerRef.current;
                if (!textLayerDiv) return;

                if (!textContent) {
                    const newTextContent = await pageProxy.getTextContent();
                     if (isCancelled) return;
                    onTextContentLoad(newTextContent as TextContent);
                } else {
                     if (textRenderTaskRef.current) {
                        textRenderTaskRef.current.cancel();
                    }
                    textLayerDiv.innerHTML = '';
                    textLayerDiv.style.setProperty('--scale-factor', String(scale));
                    
                    textRenderTaskRef.current = pdfjs.renderTextLayer({
                        textContentSource: textContent.textContent,
                        container: textLayerDiv,
                        viewport: newViewport,
                        textDivs: [],
                    });

                    textRenderTaskRef.current.promise.catch((error: any) => {
                         if (error.name !== 'RenderingCancelledException') {
                            console.error('TextLayer render error:', error);
                        }
                    }).finally(() => {
                        textRenderTaskRef.current = null;
                    });
                }
                
            } catch (error: any) {
                if (error.name !== 'RenderingCancelledException') {
                    console.error(`Failed to render page ${pageNumber}`, error);
                }
            }
        };
        
        renderPage();

        return () => {
            isCancelled = true;
            if (renderTaskRef.current) {
                renderTaskRef.current.cancel();
            }
            if (textRenderTaskRef.current) {
                textRenderTaskRef.current.cancel();
            }
        };
    }, [pdfDoc, pageNumber, scale, rotation, textContent, onTextContentLoad]);

    if (!viewport) {
         return (
            <div className="absolute inset-0 bg-white/50 flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
        );
    }
    
    return (
        <div 
            className="page"
            style={{
                width: viewport.width,
                height: viewport.height,
                ['--vw' as any]: `${viewport.width}px`,
                ['--vh' as any]: `${viewport.height}px`,
            }}
        >
            <canvas ref={canvasRef} className="canvasLayer" />
            <div 
                ref={textLayerRef}
                className="textLayer"
                style={{pointerEvents: isTextSelectable ? 'auto' : 'none'}}
            />
            <div
                className="absolute top-0 left-0 w-full h-full pointer-events-none z-30"
                style={{ pointerEvents: isTextSelectable ? 'none' : 'auto' }}
            >
                {children}
            </div>
        </div>
    );
}
