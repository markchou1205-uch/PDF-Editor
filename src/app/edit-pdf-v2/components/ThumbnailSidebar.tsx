"use client";

import * as React from "react";
import type { PageInfo } from "../types";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import Image from "next/image";

interface ThumbnailSidebarProps {
  pageInfos: PageInfo[];
  activePageIndex: number;
  onThumbnailClick: (index: number) => void;
}

export function ThumbnailSidebar({
  pageInfos,
  activePageIndex,
  onThumbnailClick,
}: ThumbnailSidebarProps) {
  const activeThumbnailRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    activeThumbnailRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [activePageIndex]);

  return (
    <aside className="hidden md:flex flex-col w-48 bg-background border-r">
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-2">
          {pageInfos.map((page, index) => (
            <button
              key={page.pageNumber}
              ref={index === activePageIndex ? activeThumbnailRef : null}
              onClick={() => onThumbnailClick(index)}
              className={cn(
                "flex flex-col items-center gap-2 p-2 rounded-lg border-2 w-full transition-colors",
                index === activePageIndex
                  ? "border-primary bg-primary/10"
                  : "border-transparent hover:border-primary/50 hover:bg-primary/5"
              )}
            >
              <div className="w-full aspect-[7/10] bg-white rounded-md shadow-md overflow-hidden">
                <Image
                  src={page.thumbnailDataUrl}
                  alt={`Thumbnail of page ${page.pageNumber}`}
                  width={150}
                  height={212}
                  className="object-contain w-full h-full"
                />
              </div>
              <span className="text-sm font-medium">{page.pageNumber}</span>
            </button>
          ))}
        </div>
      </ScrollArea>
    </aside>
  );
}
