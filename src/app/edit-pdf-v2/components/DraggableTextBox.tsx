
"use client";

import * as React from "react";
import type { TextBox } from "../types";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

interface DraggableTextBoxProps {
  textBox: TextBox;
  scale: number;
  onUpdate: (id: string, newProps: Partial<TextBox>) => void;
  onSelect: () => void;
  onDelete: (id: string) => void;
  isActive: boolean;
}

export function DraggableTextBox({
  textBox,
  scale,
  onUpdate,
  onSelect,
  onDelete,
  isActive,
}: DraggableTextBoxProps) {
  const { id, x, y, width, height, content, styles } = textBox;
  const [isDragging, setIsDragging] = React.useState(false);
  const [isResizing, setIsResizing] = React.useState<string | null>(null);
  const [localContent, setLocalContent] = React.useState(content);
  const ref = React.useRef<HTMLDivElement>(null);
  const editorRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (isActive && editorRef.current) {
      editorRef.current.focus();
    } else if (!isActive && editorRef.current) {
      editorRef.current.blur();
    }
  }, [isActive]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    onSelect();
    const target = e.target as HTMLElement;
    if (target.dataset.resize) {
      setIsResizing(target.dataset.resize);
    } else if (target === ref.current) {
       setIsDragging(true);
    }
  };
  
  const handleEditorMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
      onSelect();
      e.stopPropagation(); 
  }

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

        if (isResizing.includes("r")) {
          newWidth += e.movementX / scale;
        }
        if (isResizing.includes("l")) {
          newWidth -= e.movementX / scale;
          newX += e.movementX / scale;
        }
        if (isResizing.includes("b")) {
          newHeight += e.movementY / scale;
        }
        if (isResizing.includes("t")) {
          newHeight -= e.movementY / scale;
          newY += e.movementY / scale;
        }

        onUpdate(id, { width: newWidth, height: newHeight, x: newX, y: newY });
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

  const handleContentChange = (e: React.FormEvent<HTMLDivElement>) => {
    setLocalContent(e.currentTarget.innerHTML);
  };
  
  const handleBlur = () => {
    onUpdate(id, { content: localContent });
  };
  
  const resizeHandles = [
    { position: "top-left", cursor: "nwse-resize", 'data-resize': "tl" },
    { position: "bottom-left", cursor: "nesw-resize", 'data-resize': "bl" },
    { position: "bottom-right", cursor: "nwse-resize", 'data-resize': "br" },
  ]

  return (
    <div
      ref={ref}
      style={{
        position: "absolute",
        left: `${x * scale}px`,
        top: `${y * scale}px`,
        width: `${width * scale}px`,
        height: `${height * scale}px`,
        transformOrigin: "top left",
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
      className={cn("z-20 p-1", isActive && "border-2 border-blue-500 border-dashed")}
      onMouseDown={handleMouseDown}
    >
      <div
        ref={editorRef}
        contentEditable={isActive}
        suppressContentEditableWarning
        onInput={handleContentChange}
        onBlur={handleBlur}
        onMouseDown={handleEditorMouseDown}
        style={{
          width: "100%",
          height: "100%",
          outline: "none",
          overflow: "hidden",
          cursor: 'text',
          fontSize: styles.fontSize * scale,
          fontFamily: styles.fontFamily,
          color: styles.color,
          fontWeight: styles.bold ? 'bold' : 'normal',
          fontStyle: styles.italic ? 'italic' : 'normal',
          textDecoration: `${styles.underline ? 'underline' : ''} ${styles.strikethrough ? 'line-through' : ''}`.trim(),
          backgroundColor: styles.highlight,
        }}
        dangerouslySetInnerHTML={{ __html: content }}
      />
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
