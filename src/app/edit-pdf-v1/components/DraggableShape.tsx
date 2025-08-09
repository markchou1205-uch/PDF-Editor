
"use client";

import * as React from "react";
import type { Shape } from "../types";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

// Helper function to smooth the freehand path
function getSmoothedPath(points: {x: number, y: number}[]): string {
  if (points.length < 2) return "";

  let pathData = `M ${points[0].x} ${points[0].y}`;
  // Using quadratic bezier for smoothing. Can be replaced with other methods.
  for (let i = 1; i < points.length - 1; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const cp1x = (p0.x + p1.x) / 2;
    const cp1y = (p0.y + p1.y) / 2;
    const cp2x = (p1.x + p2.x) / 2;
    const cp2y = (p1.y + p2.y) / 2;
    pathData += ` Q ${p1.x}, ${p1.y}, ${cp2x}, ${cp2y}`;
  }
  if (points.length > 1) {
    pathData += ` L ${points[points.length-1].x} ${points[points.length-1].y}`;
  }
  return pathData;
}


function getShapePath(shape: Shape): string {
    const { type, width, height, points } = shape;
    if (type !== 'line' && type !== 'arrow' && type !== 'freehand' && (!width || !height)) return "";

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
        case 'freehand': {
            if (points.length < 2) return "";
            const relativePoints = points.map(p => ({ x: p.x - shape.x, y: p.y - shape.y }));
            return getSmoothedPath(relativePoints);
        }
        default:
            return "";
    }
}

interface DraggableShapeProps {
    shape: Shape;
    scale: number;
    onUpdate: (id: string, newProps: Partial<Shape>) => void;
    onSelect: () => void;
    onDelete: (id: string) => void;
    isActive: boolean;
  }

export function DraggableShape({
  shape,
  scale,
  onUpdate,
  onSelect,
  onDelete,
  isActive,
}: DraggableShapeProps) {
  const { id, x, y, width, height, stroke, fill, strokeWidth, type } = shape;
  const [isDragging, setIsDragging] = React.useState(false);
  const [isResizing, setIsResizing] = React.useState<string | null>(null);
  const initialDragStateRef = React.useRef<{ startX: number; startY: number; initialShape: Shape, resizeHandle: string | null } | null>(null);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    onSelect();
    e.preventDefault();
    e.stopPropagation();

    const target = e.target as HTMLElement;
    const currentResizingHandle = target.dataset.resize;
    
    initialDragStateRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        initialShape: shape,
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

      const { initialShape, startX, startY, resizeHandle } = initialDragStateRef.current;
      const dx = (e.clientX - startX) / scale;
      const dy = (e.clientY - startY) / scale;

      if (isDragging) {
        let updateProps: Partial<Shape> = { 
            x: initialShape.x + dx, 
            y: initialShape.y + dy 
        };
        if(type === 'line' || type === 'arrow' || type === 'freehand'){
            updateProps.points = initialShape.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
        }
        onUpdate(id, updateProps);

      } else if (isResizing) {
        
        if (type === 'line' || type === 'arrow') {
            const { points: initialPoints } = initialShape;
            const newPoints = JSON.parse(JSON.stringify(initialPoints)); // Deep copy
            if (isResizing === "tl") {
                newPoints[0] = { x: initialPoints[0].x + dx, y: initialPoints[0].y + dy };
            } else if (isResizing === "br") {
                newPoints[1] = { x: initialPoints[1].x + dx, y: initialPoints[1].y + dy };
            }
            const finalX = Math.min(newPoints[0].x, newPoints[1].x);
            const finalY = Math.min(newPoints[0].y, newPoints[1].y);
            const finalWidth = Math.abs(newPoints[0].x - newPoints[1].x);
            const finalHeight = Math.abs(newPoints[0].y - newPoints[1].y);
            onUpdate(id, { points: newPoints, x: finalX, y: finalY, width: finalWidth, height: finalHeight });
            return;
        }

        const { x: initialX, y: initialY, width: initialWidth, height: initialHeight } = initialShape;
        let newX = initialX, newY = initialY, newWidth = initialWidth, newHeight = initialHeight;
        
        if(resizeHandle){
            if (resizeHandle.includes("r")) newWidth = initialWidth + dx;
            if (resizeHandle.includes("l")) { newWidth = initialWidth - dx; newX = initialX + dx; }
            if (resizeHandle.includes("b")) newHeight = initialHeight + dy;
            if (resizeHandle.includes("t")) { newHeight = initialHeight - dy; newY = initialY + dy; }
        }
        
        onUpdate(id, { width: newWidth, height: newHeight, x: newX, y: newY });
      }
    },
    [isDragging, isResizing, scale, id, onUpdate, type]
  );

  const handleMouseUp = React.useCallback((e: MouseEvent) => {
    if(isResizing && initialDragStateRef.current) {
        const { initialShape, startX, startY } = initialDragStateRef.current;
        const dx = (e.clientX - startX) / scale;
        const dy = (e.clientY - startY) / scale;
        let finalProps: Partial<Shape> = {};
        
        if (type !== 'line' && type !== 'arrow') {
            let { x: newX, y: newY, width: newWidth, height: newHeight } = shape;
            if (newWidth < 0) {
                newX = newX + newWidth;
                newWidth = Math.abs(newWidth);
            }
            if (newHeight < 0) {
                newY = newY + newHeight;
                newHeight = Math.abs(newHeight);
            }
            finalProps = { x: newX, y: newY, width: newWidth, height: newHeight };
        }
        onUpdate(id, finalProps);
    }
    
    setIsDragging(false);
    setIsResizing(null);
    initialDragStateRef.current = null;
  }, [isResizing, scale, onUpdate, id, shape, type]);

  React.useEffect(() => {
    if (isDragging || isResizing) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);

  const path = getShapePath(shape);

  const resizeHandles = (type === 'line' || type === 'arrow') 
    ? [
        { position: 'top-left', cursor: 'nwse-resize', 'data-resize': 'tl' },
        { position: 'bottom-right', cursor: 'nwse-resize', 'data-resize': 'br' },
      ]
    : type === 'freehand' ? [] : [
        { position: 'top-left', cursor: 'nwse-resize', 'data-resize': 'tl' },
        { position: 'top-right', cursor: 'nesw-resize', 'data-resize': 'tr' },
        { position: 'bottom-left', cursor: 'nesw-resize', 'data-resize': 'bl' },
        { position: 'bottom-right', cursor: 'nwse-resize', 'data-resize': 'br' },
      ];

  const scaledWidth = width * scale;
  const scaledHeight = height * scale;

  return (
    <div
      data-draggable-shape="true"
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
      className={cn(isActive && "border-2 border-blue-500 border-dashed", "transition-transform", type === 'freehand' && 'border-none')}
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
          strokeLinecap={type === 'freehand' ? 'round' : 'butt'}
          strokeLinejoin={type === 'freehand' ? 'round' : 'miter'}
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
