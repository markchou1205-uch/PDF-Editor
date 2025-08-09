
"use client";

import * as React from "react";
import type { ImageObject } from "../types";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import Image from "next/image";

interface DraggableImageProps {
    image: ImageObject;
    scale: number;
    onUpdate: (id: string, newProps: Partial<ImageObject>) => void;
    onSelect: () => void;
    onDelete: (id: string) => void;
    isActive: boolean;
  }

export function DraggableImage({
  image,
  scale,
  onUpdate,
  onSelect,
  onDelete,
  isActive,
}: DraggableImageProps) {
  const { id, x, y, width, height, src } = image;
  const [isDragging, setIsDragging] = React.useState(false);
  const [isResizing, setIsResizing] = React.useState<string | null>(null);
  const initialDragStateRef = React.useRef<{ startX: number; startY: number; initialImage: ImageObject, resizeHandle: string | null } | null>(null);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    onSelect();
    e.preventDefault();
    e.stopPropagation();

    const target = e.target as HTMLElement;
    const currentResizingHandle = target.dataset.resize;
    
    initialDragStateRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        initialImage: image,
        resizeHandle: currentResizingHandle || null
    };

    if (currentResizingHandle) {
      setIsResizing(currentResizingHandle);
    } else {
       setIsDragging(true);
    }
  };
  
  const handleDeleteClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      onDelete(id);
  }

  const handleMouseMove = React.useCallback(
    (e: MouseEvent) => {
      if (!initialDragStateRef.current) return;
      
      e.preventDefault();
      e.stopPropagation();

      const { initialImage, startX, startY } = initialDragStateRef.current;
      const dx = (e.clientX - startX) / scale;
      const dy = (e.clientY - startY) / scale;

      if (isDragging) {
        onUpdate(id, { 
            x: initialImage.x + dx, 
            y: initialImage.y + dy 
        });

      } else if (isResizing) {
        
        const { x: initialX, y: initialY, width: initialWidth, height: initialHeight } = initialImage;
        let newX = initialX, newY = initialY, newWidth = initialWidth, newHeight = initialHeight;

        if (isResizing.includes("r")) newWidth = initialWidth + dx;
        if (isResizing.includes("l")) { newWidth = initialWidth - dx; newX = initialX + dx; }
        if (isResizing.includes("b")) newHeight = initialHeight + dy;
        if (isResizing.includes("t")) { newHeight = initialHeight - dy; newY = initialY + dy; }
        
        onUpdate(id, { width: newWidth, height: newHeight, x: newX, y: newY });
      }
    },
    [isDragging, isResizing, scale, id, onUpdate]
  );

  const handleMouseUp = React.useCallback((e: MouseEvent) => {
    if(isResizing && initialDragStateRef.current) {
        let { x: newX, y: newY, width: newWidth, height: newHeight } = image;
        if (newWidth < 0) {
            newX = newX + newWidth;
            newWidth = Math.abs(newWidth);
        }
        if (newHeight < 0) {
            newY = newY + newHeight;
            newHeight = Math.abs(newHeight);
        }
        onUpdate(id, { x: newX, y: newY, width: newWidth, height: newHeight });
    }
    
    setIsDragging(false);
    setIsResizing(null);
    initialDragStateRef.current = null;
  }, [isResizing, onUpdate, id, image]);

  React.useEffect(() => {
    if (isDragging || isResizing) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp, { once: true });
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);

  const resizeHandles = [
        { position: 'top-left', cursor: 'nwse-resize', 'data-resize': 'tl' },
        { position: 'top-right', cursor: 'nesw-resize', 'data-resize': 'tr' },
        { position: 'bottom-left', cursor: 'nesw-resize', 'data-resize': 'bl' },
        { position: 'bottom-right', cursor: 'nwse-resize', 'data-resize': 'br' },
    ];

  const scaledWidth = width * scale;
  const scaledHeight = height * scale;

  return (
    <div
      data-draggable-image="true"
      style={{
        position: "absolute",
        left: `${x * scale}px`,
        top: `${y * scale}px`,
        width: `${scaledWidth}px`,
        height: `${scaledHeight}px`,
        transformOrigin: "top left",
        cursor: isDragging ? 'grabbing' : (isActive ? 'grab' : 'default'),
        pointerEvents: 'auto',
      }}
      className={cn(isActive && "border-2 border-blue-500 border-dashed", "transition-transform")}
      onMouseDown={handleMouseDown}
    >
      <Image
        src={src}
        alt="User uploaded content"
        width={width}
        height={height}
        className="w-full h-full pointer-events-none"
      />
      {isActive && (
          <>
            {resizeHandles.map(handle => (
                <div 
                    key={handle.position}
                    data-resize={handle['data-resize']}
                    className="absolute bg-white border border-blue-500 w-2.5 h-2.5 -m-1.5 z-10"
                    style={{
                        cursor: handle.cursor,
                        top: handle.position.includes('top') ? '0' : '100%',
                        left: handle.position.includes('left') ? '0' : '100%',
                        pointerEvents: 'auto',
                    }}
                />
            ))}
            <button
                onClick={handleDeleteClick}
                className="absolute top-0 right-0 -m-1.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center border border-white z-10"
                style={{cursor: 'pointer', pointerEvents: 'auto'}}
            >
                <X className="w-3 h-3"/>
            </button>
          </>
      )}
    </div>
  );
}
