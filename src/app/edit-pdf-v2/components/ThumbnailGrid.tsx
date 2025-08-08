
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
import { Copy, RotateCw, Trash2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

interface ThumbnailProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  onClick: () => void;
  onPageInfoChange: (index: number, pageInfo: PageInfo) => void;
  onRotate: () => void;
  pageIndex: number;
  isSelected: boolean;
  onToggleSelection: () => void;
}

function Thumbnail({
  pdfDoc,
  pageInfo,
  onClick,
  onPageInfoChange,
  onRotate,
  pageIndex,
  isSelected,
  onToggleSelection,
}: ThumbnailProps) {
  const { ref, inView } = useInView({
    triggerOnce: true,
    rootMargin: "200px 0px",
  });

  const [hasThumbnailBeenGenerated, setHasThumbnailBeenGenerated] = React.useState(!!pageInfo.thumbnailDataUrl);
  
  const rotation = pageInfo.rotation;
  
  React.useEffect(() => {
    let isCancelled = false;
    if (inView && !hasThumbnailBeenGenerated) {
      const generateThumbnail = async () => {
        try {
          const page = await pdfDoc.getPage(pageInfo.pageNumber);
          const thumbnailDataUrl = await createThumbnail(page, 0);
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
  
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const originalWidth = pageInfo.width / (2 * dpr);
  const originalHeight = pageInfo.height / (2 * dpr);
  const aspectRatio = originalWidth / originalHeight;

  const thumbContainerWidth = 160; 
  
  let thumbWidth, thumbHeight;

  if (aspectRatio > 1) { // Landscape
    thumbWidth = thumbContainerWidth;
    thumbHeight = thumbContainerWidth / aspectRatio;
  } else { // Portrait or square
    thumbHeight = thumbContainerWidth;
    thumbWidth = thumbContainerWidth * aspectRatio;
  }

  const isRotated = pageInfo.rotation % 180 !== 0;
  const containerWidth = isRotated ? thumbHeight : thumbWidth;
  const containerHeight = isRotated ? thumbWidth : thumbHeight;

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 p-1"
      )}
    >
        <div 
          className="relative group flex justify-center items-center"
           style={{
            width: thumbContainerWidth,
            height: thumbContainerWidth,
          }}
        >
            <button 
                onClick={onClick} 
                className={cn("bg-white rounded-md border-2 shadow-sm overflow-hidden flex items-center justify-center transition-all duration-300 hover:border-blue-600",
                    isSelected ? "border-blue-600" : "border-transparent"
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
                        style={{objectFit: "contain"}}
                    />
                    ) : (
                    <Skeleton className="w-full h-full" />
                    )}
                </div>
            </button>
             <div className="absolute top-2 left-2 z-10" onClick={(e) => { e.stopPropagation(); onToggleSelection(); }}>
                <Checkbox checked={isSelected} className="h-5 w-5 bg-white" />
            </div>
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 hidden group-hover:flex gap-1">
                <Button variant="outline" size="icon" className="h-7 w-7 bg-white/80 backdrop-blur-sm hover:bg-white"><Copy className="h-4 w-4" /></Button>
                <Button variant="outline" size="icon" className="h-7 w-7 bg-white/80 backdrop-blur-sm hover:bg-white" onClick={onRotate}><RotateCw className="h-4 w-4" /></Button>
                <Button variant="outline" size="icon" className="h-7 w-7 bg-white/80 backdrop-blur-sm hover:bg-white"><Trash2 className="h-4 w-4" /></Button>
            </div>
      </div>
      <span className="text-sm font-medium text-slate-700">{pageInfo.pageNumber}</span>
    </div>
  );
}

interface ThumbnailGridProps {
  pdfDoc: PDFDocumentProxy | null;
  pageInfos: PageInfo[];
  onThumbnailClick: (index: number) => void;
  onPageInfoChange: (index: number, pageInfo: PageInfo) => void;
  onRotatePage: (index: number) => void;
  selectedPages: Set<number>;
  onTogglePageSelection: (index: number) => void;
}

export function ThumbnailGrid({
  pdfDoc,
  pageInfos,
  onThumbnailClick,
  onPageInfoChange,
  onRotatePage,
  selectedPages,
  onTogglePageSelection,
}: ThumbnailGridProps) {

  return (
    <ScrollArea className="flex-1 bg-secondary">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 p-4 md:p-8">
            {pdfDoc && pageInfos.map((page, index) => (
                <div key={`${page.pageNumber}-${page.rotation}`}>
                <Thumbnail
                    pdfDoc={pdfDoc}
                    pageInfo={page}
                    pageIndex={index}
                    onClick={() => onThumbnailClick(index)}
                    onPageInfoChange={onPageInfoChange}
                    onRotate={() => onRotatePage(index)}
                    isSelected={selectedPages.has(index)}
                    onToggleSelection={() => onTogglePageSelection(index)}
                />
                </div>
            ))}
        </div>
    </ScrollArea>
  );
}
