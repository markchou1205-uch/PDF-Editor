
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
  const initialShapeRef = React.useRef<Shape | null>(null);


  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    onSelect();
    initialShapeRef.current = shape;

    const target = e.target as HTMLElement;
    if (target.dataset.resize) {
      setIsResizing(target.dataset.resize);
    } else {
       setIsDragging(true);
    }
     e.preventDefault();
     e.stopPropagation(); 
  };
  
  const handleDeleteClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      onDelete(id);
  }

  const handleMouseMove = React.useCallback(
    (e: MouseEvent) => {
      if (!isDragging && !isResizing) return;
      e.preventDefault();
      e.stopPropagation();

      if (isDragging && initialShapeRef.current) {
        const dx = e.movementX / scale;
        const dy = e.movementY / scale;
        const newX = initialShapeRef.current.x + dx;
        const newY = initialShapeRef.current.y + dy;
        
        let updateProps: Partial<Shape> = { x: newX, y: newY };

        if(type === 'line' || type === 'arrow'){
            updateProps.points = initialShapeRef.current.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
        }
        onUpdate(id, updateProps);

      } else if (isResizing && initialShapeRef.current) {
        const { x: initialX, y: initialY, width: initialWidth, height: initialHeight, points: initialPoints } = initialShapeRef.current;
        const dx = e.movementX / scale;
        const dy = e.movementY / scale;
        
        if (type === 'line' || type === 'arrow') {
            const newPoints = [...initialPoints];
            const startPoint = newPoints[0];
            const endPoint = newPoints[1];

            if (isResizing === "tl") {
                startPoint.x += dx;
                startPoint.y += dy;
            } else if (isResizing === "br") {
                endPoint.x += dx;
                endPoint.y += dy;
            }
            
            const finalX = Math.min(startPoint.x, endPoint.x);
            const finalY = Math.min(startPoint.y, endPoint.y);
            const finalWidth = Math.abs(startPoint.x - endPoint.x);
            const finalHeight = Math.abs(startPoint.y - endPoint.y);

            onUpdate(id, {
                points: newPoints,
                x: finalX,
                y: finalY,
                width: finalWidth,
                height: finalHeight
            });
            return;
        }

        let newX = initialX;
        let newY = initialY;
        let newWidth = initialWidth;
        let newHeight = initialHeight;

        if (isResizing.includes("r")) newWidth += dx;
        if (isResizing.includes("l")) {
          newWidth -= dx;
          newX += dx;
        }
        if (isResizing.includes("b")) newHeight += dy;
        if (isResizing.includes("t")) {
          newHeight -= dy;
          newY += dy;
        }

        if (newWidth < 0) {
            newX = newX + newWidth;
            newWidth = Math.abs(newWidth);
            // Flip resize handle
            const newResize = isResizing.replace('l', 'r-temp').replace('r', 'l').replace('r-temp', 'r');
            if(newResize !== isResizing) setIsResizing(newResize);
        }
        if (newHeight < 0) {
            newY = newY + newHeight;
            newHeight = Math.abs(newHeight);
            // Flip resize handle
            const newResize = isResizing.replace('t', 'b-temp').replace('b', 't').replace('b-temp', 'b');
            if(newResize !== isResizing) setIsResizing(newResize);
        }


        onUpdate(id, {
          width: newWidth,
          height: newHeight,
          x: newX,
          y: newY,
        });
      }
    },
    [isDragging, isResizing, scale, id, onUpdate, type]
  );

  const handleMouseUp = React.useCallback((e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    setIsResizing(null);
    initialShapeRef.current = null;
  }, []);

  React.useEffect(() => {
    // Correctly bind and unbind to the window for dragging/resizing
    const moveHandler = (e: MouseEvent) => handleMouseMove(e);
    const upHandler = (e: MouseEvent) => handleMouseUp(e);

    if (isDragging || isResizing) {
      window.addEventListener("mousemove", moveHandler);
      window.addEventListener("mouseup", upHandler);
    }

    return () => {
      window.removeEventListener("mousemove", moveHandler);
      window.removeEventListener("mouseup", upHandler);
    };
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);


  const path = getShapePath(shape);

  const resizeHandles = (type === 'line' || type === 'arrow') 
    ? [
        { position: 'top-left', cursor: 'nwse-resize', 'data-resize': 'tl' },
        { position: 'bottom-right', cursor: 'nwse-resize', 'data-resize': 'br' },
      ]
    : [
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
                    onMouseDown={(e) => {
                         onSelect();
                         initialShapeRef.current = shape;
                         setIsResizing(handle['data-resize']);
                         e.preventDefault();
                         e.stopPropagation();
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
