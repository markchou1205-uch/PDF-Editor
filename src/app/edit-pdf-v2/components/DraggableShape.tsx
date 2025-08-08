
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
    const { type, width, height, points } = shape;
    if (type !== 'line' && type !== 'arrow' && (!width || !height)) return "";

    switch (type) {
        case 'rectangle':
            return `M 0 0 H ${width} V ${height} H 0 Z`;
        case 'circle':
            return `M ${width / 2} 0 A ${width / 2} ${height / 2} 0 1 0 ${width / 2} ${height} A ${width / 2} ${height / 2} 0 1 0 ${width / 2} 0 Z`;
        case 'triangle':
            return `M ${width / 2} 0 L ${width} ${height} L 0 ${height} Z`;
        case 'line': {
            if (points.length < 2) return "";
            const start = points[0];
            const end = points[1];
             // The path is drawn relative to the shape's top-left corner (x,y)
            return `M ${start.x - shape.x} ${start.y - shape.y} L ${end.x - shape.x} ${end.y - shape.y}`;
        }
         case 'arrow': {
            if (points.length < 2) return "";
            const arrowStart = points[0];
            const arrowEnd = points[1];
            
            const relativeStartX = arrowStart.x - shape.x;
            const relativeStartY = arrowStart.y - shape.y;
            const relativeEndX = arrowEnd.x - shape.x;
            const relativeEndY = arrowEnd.y - shape.y;

            const dx = relativeEndX - relativeStartX;
            const dy = relativeEndY - relativeStartY;
            const angle = Math.atan2(dy, dx);
            const headlen = 10;

            const p1x = relativeEndX - headlen * Math.cos(angle - Math.PI / 6);
            const p1y = relativeEndY - headlen * Math.sin(angle - Math.PI / 6);
            const p2x = relativeEndX - headlen * Math.cos(angle + Math.PI / 6);
            const p2y = relativeEndY - headlen * Math.sin(angle + Math.PI / 6);
            
            return `M ${relativeStartX} ${relativeStartY} L ${relativeEndX} ${relativeEndY} M ${relativeEndX} ${relativeEndY} L ${p1x} ${p1y} M ${relativeEndX} ${relativeEndY} L ${p2x} ${p2y}`;
        }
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
  const { id, x, y, width, height, stroke, fill, strokeWidth, points, type } = shape;
  const [isDragging, setIsDragging] = React.useState(false);
  const [isResizing, setIsResizing] = React.useState<string | null>(null);
  const ref = React.useRef<HTMLDivElement>(null);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    onSelect();
    const target = e.target as HTMLElement;
    // Check for resize handle, otherwise it's a drag operation
    if (target.dataset.resize) {
      setIsResizing(target.dataset.resize);
    } else {
       setIsDragging(true);
    }
     e.stopPropagation(); // Prevent container click from deselecting
  };
  
  const handleDeleteClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      onDelete(id);
  }

  const handleMouseMove = React.useCallback(
    (e: MouseEvent) => {
      if (isDragging) {
        const newX = x + e.movementX / scale;
        const newY = y + e.movementY / scale;
        
        let updateProps: Partial<Shape> = { x: newX, y: newY };

        if(type === 'line' || type === 'arrow'){
            const dx = e.movementX / scale;
            const dy = e.movementY / scale;
            updateProps.points = points.map(p => ({ x: p.x + dx, y: p.y + dy }));
        }
        onUpdate(id, updateProps);

      } else if (isResizing) {
        let newWidth = width;
        let newHeight = height;
        let newX = x;
        let newY = y;
        let newPoints = [...points];

        const dx = e.movementX / scale;
        const dy = e.movementY / scale;
        
        const startPoint = { ...points[0] };
        const endPoint = points.length > 1 ? { ...points[1] } : startPoint;
        
        // Handle resizing based on the handle being dragged
        if (isResizing.includes("r")) {
          newWidth += dx;
          if (type === 'line' || type === 'arrow') {
            endPoint.x += dx;
          }
        }
        if (isResizing.includes("l")) {
          newWidth -= dx;
          newX += dx;
           if (type === 'line' || type === 'arrow') {
            startPoint.x += dx;
          }
        }
        if (isResizing.includes("b")) {
          newHeight += dy;
           if (type === 'line' || type === 'arrow') {
            endPoint.y += dy;
          }
        }
        if (isResizing.includes("t")) {
          newHeight -= dy;
          newY += dy;
          if (type === 'line' || type === 'arrow') {
            startPoint.y += dy;
          }
        }
        
        // Ensure dimensions are positive
        if(newWidth < 0) {
            newWidth = Math.abs(newWidth);
            newX -= newWidth;
        }
         if(newHeight < 0) {
            newHeight = Math.abs(newHeight);
            newY -= newHeight;
        }

        let updatePayload: Partial<Shape> = {
            width: Math.max(newWidth, 1),
            height: Math.max(newHeight, 1),
            x: newX,
            y: newY,
        };

        if(type === 'line' || type === 'arrow') {
            const finalPoints = [
              { x: Math.min(startPoint.x, endPoint.x), y: Math.min(startPoint.y, endPoint.y) },
              { x: Math.max(startPoint.x, endPoint.x), y: Math.max(startPoint.y, endPoint.y) }
            ];

            updatePayload.points = [startPoint, endPoint];
            updatePayload.x = Math.min(startPoint.x, endPoint.x);
            updatePayload.y = Math.min(startPoint.y, endPoint.y);
            updatePayload.width = Math.abs(endPoint.x - startPoint.x);
            updatePayload.height = Math.abs(endPoint.y - startPoint.y);
        }

        onUpdate(id, updatePayload);
      }
    },
    [isDragging, isResizing, x, y, width, height, scale, id, onUpdate, points, type]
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
      className={cn(isActive && "border-2 border-blue-500 border-dashed", "transition-transform")}
      onMouseDown={handleMouseDown}
    >
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ overflow: 'visible', pointerEvents: 'none' }}
      >
        <path
          d={path}
          stroke={stroke}
          fill={fill}
          strokeWidth={strokeWidth}
          style={{pointerEvents: 'auto'}}
        />
      </svg>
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
                    }}
                />
            ))}
            <button
                onClick={handleDeleteClick}
                className="absolute top-0 right-0 -m-1.5 w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center border border-white z-10"
                style={{cursor: 'pointer'}}
            >
                <X className="w-3 h-3"/>
            </button>
          </>
      )}
    </div>
  );
}
