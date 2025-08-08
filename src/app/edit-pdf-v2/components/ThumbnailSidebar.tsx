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

interface ThumbnailSidebarProps {
  pdfDoc: PDFDocumentProxy;
  pageInfos: PageInfo[];
  activePageIndex: number;
  onThumbnailClick: (index: number) => void;
  onPageInfoChange: (index: number, pageInfo: PageInfo) => void;
}

function Thumbnail({
  pdfDoc,
  pageInfo,
  isActive,
  onClick,
  onPageInfoChange,
  pageIndex,
}: {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  isActive: boolean;
  onClick: () => void;
  onPageInfoChange: (index: number, pageInfo: PageInfo) => void;
  pageIndex: number;
}) {
  const { ref, inView } = useInView({
    triggerOnce: true,
    rootMargin: "200px 0px", // Load thumbnails 200px before they enter the viewport
  });

  React.useEffect(() => {
    let isCancelled = false;
    if (inView && !pageInfo.thumbnailDataUrl) {
      const generateThumbnail = async () => {
        try {
          const page = await pdfDoc.getPage(pageInfo.pageNumber);
          // Always generate thumbnail in default orientation
          const thumbnailDataUrl = await createThumbnail(page, 0); 
          page.cleanup();
          if (!isCancelled) {
            onPageInfoChange(pageIndex, { ...pageInfo, thumbnailDataUrl });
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
  }, [inView, pageInfo, pdfDoc, pageIndex, onPageInfoChange]);

  const isRotated = pageInfo.rotation % 180 !== 0;

  return (
    <button
      ref={ref}
      onClick={onClick}
      className={cn(
        "flex flex-col items-center gap-2 p-2 rounded-lg border-2 w-full transition-colors",
        isActive
          ? "border-primary bg-primary/10"
          : "border-transparent hover:border-primary/50 hover:bg-primary/5"
      )}
    >
      <div 
        className="w-full bg-white rounded-md shadow-md overflow-hidden flex items-center justify-center transition-all duration-300"
        style={{
            // The container swaps aspect ratio, but the image inside rotates
            aspectRatio: isRotated ? '10/7' : '7/10',
        }}
        >
        {pageInfo.thumbnailDataUrl ? (
          <Image
            src={pageInfo.thumbnailDataUrl}
            alt={`Thumbnail of page ${pageInfo.pageNumber}`}
            width={150}
            height={212}
            className="object-contain w-full h-full transition-transform duration-300 ease-in-out"
            style={{
                transform: `rotate(${pageInfo.rotation}deg)`
            }}
          />
        ) : (
          <Skeleton className="w-full h-full" />
        )}
      </div>
      <span className="text-sm font-medium">{pageInfo.pageNumber}</span>
    </button>
  );
}

export function ThumbnailSidebar({
  pdfDoc,
  pageInfos,
  activePageIndex,
  onThumbnailClick,
  onPageInfoChange,
}: ThumbnailSidebarProps) {
  const activeThumbnailRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    // This is a bit of a hack to get the button element from the div ref
    const buttonElement = activeThumbnailRef.current?.querySelector('button');
    if (buttonElement) {
        buttonElement.scrollIntoView({
            block: "nearest",
            behavior: "smooth",
        });
    }
  }, [activePageIndex]);

  return (
    <aside className="hidden md:flex flex-col w-48 bg-background border-r">
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-2">
          {pageInfos.map((page, index) => (
            <div key={page.pageNumber} ref={index === activePageIndex ? activeThumbnailRef : null}>
              <Thumbnail
                pdfDoc={pdfDoc}
                pageInfo={page}
                pageIndex={index}
                isActive={index === activePageIndex}
                onClick={() => onThumbnailClick(index)}
                onPageInfoChange={onPageInfoChange}
              />
            </div>
          ))}
        </div>
      </ScrollArea>
    </aside>
  );
}
