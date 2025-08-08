
"use client";

import * as React from "react";
import type { TextBox } from "../types";
import { cn } from "@/lib/utils";

interface DraggableTextBoxProps {
  textBox: TextBox;
  scale: number;
  onUpdate: (id: string, newProps: Partial<TextBox>) => void;
  onSelect: () => void;
  isActive: boolean;
}

export function DraggableTextBox({
  textBox,
  scale,
  onUpdate,
  onSelect,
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
    // Only start dragging or resizing if the event target is the container itself or a resize handle.
    // This prevents dragging when clicking inside the contentEditable area.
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
      e.stopPropagation(); // Prevent the drag handler on the parent from firing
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
  
  const applyStyleToSelection = (command: string, value: any = null) => {
      document.execCommand(command, false, value);
      editorRef.current?.focus();
  }

  const resizeHandles = [
    { position: "top-left", cursor: "nwse-resize", 'data-resize': "tl" },
    { position: "top-center", cursor: "ns-resize", 'data-resize': "t" },
    { position: "top-right", cursor: "nesw-resize", 'data-resize': "tr" },
    { position: "middle-left", cursor: "ew-resize", 'data-resize': "l" },
    { position: "middle-right", cursor: "ew-resize", 'data-resize': "r" },
    { position: "bottom-left", cursor: "nesw-resize", 'data-resize': "bl" },
    { position: "bottom-center", cursor: "ns-resize", 'data-resize': "b" },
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
      {isActive && resizeHandles.map(handle => (
        <div 
            key={handle.position}
            data-resize={handle['data-resize']}
            className="absolute bg-white border border-blue-500 w-2.5 h-2.5 -m-1.5"
            style={{
                cursor: handle.cursor,
                top: handle.position.includes('top') ? '0' : handle.position.includes('bottom') ? '100%' : '50%',
                left: handle.position.includes('left') ? '0' : handle.position.includes('right') ? '100%' : '50%',
                transform: `translate(${handle.position.includes('center') || handle.position.includes('middle') ? '-50%' : '0'}, ${handle.position.includes('center') || handle.position.includes('middle') ? '-50%' : '0'})`
            }}
        />
      ))}
    </div>
  );
}
