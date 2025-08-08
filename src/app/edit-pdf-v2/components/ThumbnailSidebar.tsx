
"use client";

import * as React from "react";
import type { PageInfo } from "../types";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useInView } from "react-intersection-observer";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { createThumbnail } from "../lib/pdf-loader";
import { Skeleton } from "@/components/ui/skeleton";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Copy, RotateCw, Trash2, Plus, ArrowLeft, X, Cloud } from "lucide-react";

interface ThumbnailSidebarProps {
  pdfDoc: PDFDocumentProxy | null;
  pageInfos: PageInfo[];
  activePageIndex: number;
  onThumbnailClick: (index: number) => void;
  onPageInfoChange: (index: number, pageInfo: PageInfo) => void;
  onRotatePage: (index: number) => void;
  isPdfLoaded: boolean;
}

function Thumbnail({
  pdfDoc,
  pageInfo,
  isActive,
  onClick,
  onPageInfoChange,
  onRotate,
  pageIndex,
}: {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  isActive: boolean;
  onClick: () => void;
  onPageInfoChange: (index: number, pageInfo: PageInfo) => void;
  onRotate: () => void;
  pageIndex: number;
}) {
  const { ref, inView } = useInView({
    triggerOnce: true,
    rootMargin: "200px 0px", // Load thumbnails 200px before they enter the viewport
  });

  const [hasThumbnailBeenGenerated, setHasThumbnailBeenGenerated] = React.useState(!!pageInfo.thumbnailDataUrl);
  const rotation = pageInfo.rotation;

  React.useEffect(() => {
    let isCancelled = false;
    if (inView && !hasThumbnailBeenGenerated) {
      const generateThumbnail = async () => {
        try {
          const page = await pdfDoc.getPage(pageInfo.pageNumber);
          const thumbnailDataUrl = await createThumbnail(page, 0); // Always generate thumbnail without rotation
          page.cleanup();
          if (!isCancelled) {
            onPageInfoChange(pageIndex, { ...pageInfo, thumbnailDataUrl });
            setHasThumbnailBeenGenerated(true);
          }
        } catch (error) {
          console.error("Failed to generate thumbnail", error);
        }
      };
      generateThumbnail();
    }
    return () => {
      isCancelled = true;
    };
  }, [inView, hasThumbnailBeenGenerated, pageInfo, pdfDoc, pageIndex, onPageInfoChange]);
  
  React.useEffect(() => {
      setHasThumbnailBeenGenerated(false);
  }, [rotation]);


  const isRotated = pageInfo.rotation % 180 !== 0;

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const originalWidth = pageInfo.width / (2 * dpr);
  const originalHeight = pageInfo.height / (2 * dpr);

  const aspectRatio = originalWidth / originalHeight;
  const thumbContainerWidth = 120; // Max width for a thumbnail

  let thumbWidth, thumbHeight;

  if (aspectRatio >= 1) { // Landscape or square
    thumbWidth = thumbContainerWidth;
    thumbHeight = thumbWidth / aspectRatio;
  } else { // Portrait
    thumbHeight = thumbContainerWidth;
    thumbWidth = thumbHeight * aspectRatio;
  }
  
  const containerWidth = isRotated ? thumbHeight : thumbWidth;
  const containerHeight = isRotated ? thumbWidth : thumbHeight;

  return (
    <div
      ref={ref}
      className={cn(
        "flex flex-col items-center gap-2 py-2 w-full",
      )}
    >
        <div 
          className="relative group flex justify-center items-center"
          style={{ 
            width: thumbContainerWidth,
            height: `${thumbContainerWidth / Math.min(1, aspectRatio)}px`
          }}
        >
            <button 
                onClick={onClick} 
                className={cn("w-full bg-white rounded-md border-2 shadow-sm overflow-hidden flex items-center justify-center transition-all duration-300",
                    isActive ? "border-blue-600" : "border-transparent"
                )}
                style={{
                    width: containerWidth,
                    height: containerHeight,
                }}
             >
                <div 
                    className="relative"
                    style={{
                        width: thumbWidth,
                        height: thumbHeight,
                        transform: `rotate(${rotation}deg)`,
                        transformOrigin: 'center center',
                    }}
                >
                    {pageInfo.thumbnailDataUrl ? (
                    <Image
                        src={pageInfo.thumbnailDataUrl}
                        alt={`Thumbnail of page ${pageInfo.pageNumber}`}
                        fill
                        objectFit="contain"
                    />
                    ) : (
                    <Skeleton className="w-full h-full" />
                    )}
                </div>
            </button>
            <div className="absolute bottom-2 right-2 hidden group-hover:flex gap-1">
                <Button variant="outline" size="icon" className="h-7 w-7 bg-white/80 backdrop-blur-sm hover:bg-white" onClick={onRotate}><RotateCw className="h-4 w-4" /></Button>
                <Button variant="outline" size="icon" className="h-7 w-7 bg-white/80 backdrop-blur-sm hover:bg-white"><Trash2 className="h-4 w-4" /></Button>
            </div>
             <div className="absolute bottom-2 left-2 hidden group-hover:flex">
                <Button variant="outline" size="icon" className="h-7 w-7 bg-white/80 backdrop-blur-sm hover:bg-white"><Copy className="h-4 w-4" /></Button>
            </div>
      </div>
      <span className="text-sm font-medium text-slate-700">{pageInfo.pageNumber}</span>
    </div>
  );
}

export function ThumbnailSidebar({
  pdfDoc,
  pageInfos,
  activePageIndex,
  onThumbnailClick,
  onPageInfoChange,
  onRotatePage,
  isPdfLoaded
}: ThumbnailSidebarProps) {
  const activeThumbnailRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (activeThumbnailRef.current) {
        activeThumbnailRef.current.scrollIntoView({
            block: "nearest",
            behavior: "smooth",
        });
    }
  }, [activePageIndex]);

  return (
    <aside className="hidden md:flex flex-col w-[180px] bg-slate-100 border-r border-slate-200">
        <div className="p-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
                 <Button variant="ghost" size="icon" className="h-8 w-8">
                    <ArrowLeft className="h-5 w-5" />
                 </Button>
                 <h2 className="text-lg font-semibold text-slate-800">註解</h2>
            </div>
            {isPdfLoaded && (
                <div className="mt-3 text-sm text-slate-600 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 truncate">
                        <span className="truncate">230730-北派河洛紫微斗数...</span>
                        <Button variant="ghost" size="icon" className="h-6 w-6"><X className="h-4 w-4" /></Button>
                    </div>
                    <div className="flex items-center gap-1 text-blue-600">
                        <Cloud className="h-4 w-4" />
                        <span>儲存至...</span>
                    </div>
                </div>
            )}
        </div>
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-2 flex flex-col items-center">
            {isPdfLoaded && pdfDoc && pageInfos.map((page, index) => (
                <div key={`${page.pageNumber}-${page.rotation}`} ref={index === activePageIndex ? activeThumbnailRef : null}>
                <Thumbnail
                    pdfDoc={pdfDoc}
                    pageInfo={page}
                    pageIndex={index}
                    isActive={index === activePageIndex}
                    onClick={() => onThumbnailClick(index)}
                    onPageInfoChange={onPageInfoChange}
                    onRotate={() => onRotatePage(index)}
                />
                </div>
            ))}
             {isPdfLoaded && (
                <button className="w-32 h-10 flex items-center justify-center rounded-full bg-blue-100 text-blue-700 hover:bg-blue-200 transition-colors">
                    <Plus className="h-5 w-5" />
                </button>
             )}
        </div>
      </ScrollArea>
    </aside>
  );
}
