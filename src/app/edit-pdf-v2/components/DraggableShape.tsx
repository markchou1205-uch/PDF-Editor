
"use client";

import * as React from "react";
import type { Shape } from "../types";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

interface DraggableShapeProps {
  shape: Shape;
  scale: number;
  onUpdate: (id: string, newProps: Partial<Shape>) => void;
  onSelect: () => void;
  onDelete: (id: string) => void;
  isActive: boolean;
}

function getShapePath(shape: Shape): string {
    const { type, width, height } = shape;
    if (!width || !height) return "";

    switch (type) {
        case 'rectangle':
            return `M 0 0 H ${width} V ${height} H 0 Z`;
        case 'circle':
            return `M ${width / 2} 0 A ${width / 2} ${height / 2} 0 1 0 ${width / 2} ${height} A ${width / 2} ${height / 2} 0 1 0 ${width / 2} 0 Z`;
        case 'triangle':
            return `M ${width / 2} 0 L ${width} ${height} L 0 ${height} Z`;
        case 'line':
            if (shape.points.length < 2) return "";
            const start = shape.points[0];
            const end = shape.points[1];
            return `M ${start.x - shape.x} ${start.y - shape.y} L ${end.x - shape.x} ${end.y - shape.y}`;
         case 'arrow':
            if (shape.points.length < 2) return "";
            const arrowStart = shape.points[0];
            const arrowEnd = shape.points[1];
            const dx = arrowEnd.x - arrowStart.x;
            const dy = arrowEnd.y - arrowStart.y;
            const angle = Math.atan2(dy, dx);
            const headlen = 10;
            const p1x = arrowEnd.x - headlen * Math.cos(angle - Math.PI / 6);
            const p1y = arrowEnd.y - headlen * Math.sin(angle - Math.PI / 6);
            const p2x = arrowEnd.x - headlen * Math.cos(angle + Math.PI / 6);
            const p2y = arrowEnd.y - headlen * Math.sin(angle + Math.PI / 6);
            return `M ${arrowStart.x - shape.x} ${arrowStart.y - shape.y} L ${arrowEnd.x - shape.x} ${arrowEnd.y - shape.y} M ${arrowEnd.x - shape.x} ${arrowEnd.y - shape.y} L ${p1x - shape.x} ${p1y - shape.y} M ${arrowEnd.x - shape.x} ${arrowEnd.y - shape.y} L ${p2x - shape.x} ${p2y - shape.y}`;
        default:
            return "";
    }
}


export function DraggableShape({
  shape,
  scale,
  onUpdate,
  onSelect,
  onDelete,
  isActive,
}: DraggableShapeProps) {
  const { id, x, y, width, height, stroke, fill, strokeWidth } = shape;
  const [isDragging, setIsDragging] = React.useState(false);
  const [isResizing, setIsResizing] = React.useState<string | null>(null);
  const ref = React.useRef<HTMLDivElement>(null);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    onSelect();
    const target = e.target as HTMLElement;
    if (target.dataset.resize) {
      setIsResizing(target.dataset.resize);
    } else {
       setIsDragging(true);
    }
     e.stopPropagation();
  };
  
  const handleDeleteClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      onDelete(id);
  }

  const handleMouseMove = React.useCallback(
    (e: MouseEvent) => {
      if (isDragging) {
        onUpdate(id, {
          x: x + e.movementX / scale,
          y: y + e.movementY / scale,
        });
      }
      if (isResizing) {
        let newWidth = width;
        let newHeight = height;
        let newX = x;
        let newY = y;

        if (isResizing.includes("r")) newWidth += e.movementX / scale;
        if (isResizing.includes("l")) {
          newWidth -= e.movementX / scale;
          newX += e.movementX / scale;
        }
        if (isResizing.includes("b")) newHeight += e.movementY / scale;
        if (isResizing.includes("t")) {
          newHeight -= e.movementY / scale;
          newY += e.movementY / scale;
        }

        onUpdate(id, { width: Math.max(newWidth, 1), height: Math.max(newHeight, 1), x: newX, y: newY });
      }
    },
    [isDragging, isResizing, x, y, width, height, scale, id, onUpdate]
  );

  const handleMouseUp = React.useCallback(() => {
    setIsDragging(false);
    setIsResizing(null);
  }, []);

  React.useEffect(() => {
    if (isDragging || isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    } else {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    }
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);

  const path = getShapePath(shape);
  const resizeHandles = [
    { position: 'top-left', cursor: 'nwse-resize', 'data-resize': 'tl' },
    { position: 'top-right', cursor: 'nesw-resize', 'data-resize': 'tr' },
    { position: 'bottom-left', cursor: 'nesw-resize', 'data-resize': 'bl' },
    { position: 'bottom-right', cursor: 'nwse-resize', 'data-resize': 'br' },
  ];

  return (
    <div
      ref={ref}
      data-draggable-shape="true"
      style={{
        position: "absolute",
        left: `${x * scale}px`,
        top: `${y * scale}px`,
        width: `${width * scale}px`,
        height: `${height * scale}px`,
        transformOrigin: "top left",
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
      className={cn(isActive && "border-2 border-blue-500 border-dashed")}
      onMouseDown={handleMouseDown}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ overflow: 'visible' }}
      >
        <path
          d={path}
          stroke={stroke}
          fill={fill}
          strokeWidth={strokeWidth}
        />
      </svg>
      {isActive && (
          <>
            {resizeHandles.map(handle => (
                <div 
                    key={handle.position}
                    data-resize={handle['data-resize']}
                    className="absolute bg-white border border-blue-500 w-2.5 h-2.5 -m-1.5"
                    style={{
                        cursor: handle.cursor,
                        top: handle.position.includes('top') ? '0' : '100%',
                        left: handle.position.includes('left') ? '0' : '100%',
                    }}
                />
            ))}
            <button
                onClick={handleDeleteClick}
                className="absolute top-0 right-0 -m-1.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center border border-white"
                style={{cursor: 'pointer'}}
            >
                <X className="w-3 h-3"/>
            </button>
          </>
      )}
    </div>
  );
}

    