
"use client";

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Bold, Italic, Underline, Strikethrough, Highlighter, Palette } from 'lucide-react';
import type { TextBox, TextStyle } from '../types';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';

interface FloatingToolbarProps {
  textBox: TextBox | null;
  onStyleChange: (newStyles: Partial<TextStyle>) => void;
  editorRef: React.RefObject<HTMLDivElement>;
}

const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72];
const FONT_FAMILIES = ['Arial', 'Verdana', 'Times New Roman', 'Courier New', 'Georgia', 'Comic Sans MS'];
const COLORS = ['#000000', '#EF4444', '#F97316', '#EAB308', '#22C55E', '#3B82F6', '#8B5CF6', '#FFFFFF'];
const HIGHLIGHT_COLOR = 'rgba(255, 255, 0, 0.4)';


export function FloatingToolbar({ textBox, onStyleChange, editorRef }: FloatingToolbarProps) {
  if (!textBox) return null;

  const styles = textBox.styles;

  const applyStyle = (command: string, value?: string) => {
    if (editorRef.current) {
        editorRef.current.focus();

        const selection = window.getSelection();
        if(!selection || selection.rangeCount === 0 || selection.isCollapsed) {
            // No text selected, so select all text in the editor
            const range = document.createRange();
            range.selectNodeContents(editorRef.current);
            selection?.removeAllRanges();
            selection?.addRange(range);
        }

        document.execCommand(command, false, value);
        
        // De-select text after applying style to prevent unwanted re-application
        if(selection) {
            selection.removeAllRanges();
        }
        
        // Manually trigger a content update
        const event = new Event('input', { bubbles: true, cancelable: true });
        editorRef.current.dispatchEvent(event);
    }
  };

  const isStyleActive = (command: string) => {
      if (typeof document !== 'undefined') {
        return document.queryCommandState(command);
      }
      return false;
  }
  
  const handleHighlight = () => {
    const selection = window.getSelection();
    if (!selection || !editorRef.current) return;

    editorRef.current.focus();

    if (selection.rangeCount === 0 || selection.isCollapsed) {
        // No text selected, highlight all
        const range = document.createRange();
        range.selectNodeContents(editorRef.current);
        selection.removeAllRanges();
        selection.addRange(range);
    }
    
    const range = selection.getRangeAt(0);
    const parent = range.commonAncestorContainer.parentElement;

    if (parent && parent.nodeName === 'SPAN' && parent.style.backgroundColor) {
        // Un-highlight: Unwrap the span
        applyStyle('backColor', 'transparent');
    } else {
        // Highlight: apply style
        applyStyle('backColor', HIGHLIGHT_COLOR);
    }
  }


  return (
    <div data-floating-toolbar="true" className="absolute top-20 left-1/2 -translate-x-1/2 z-50">
      <div className="flex items-center justify-center gap-1 rounded-md bg-white text-slate-700 p-1 shadow-lg border">
        <Select
          defaultValue={styles.fontFamily}
          onValueChange={(value) => applyStyle('fontName', value)}
        >
          <SelectTrigger className="w-32 h-8 text-xs border-none focus:ring-0">
            <SelectValue placeholder="Font" />
          </SelectTrigger>
          <SelectContent>
            {FONT_FAMILIES.map(font => <SelectItem key={font} value={font} className="text-xs">{font}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select
          defaultValue={String(styles.fontSize)}
          onValueChange={(value) => applyStyle('fontSize', String(value))}
        >
          <SelectTrigger className="w-16 h-8 text-xs border-none focus:ring-0">
            <SelectValue placeholder="Size" />
          </SelectTrigger>
          <SelectContent>
            {FONT_SIZES.map(size => <SelectItem key={size} value={String(size)} className="text-xs">{size}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="w-px h-5 bg-slate-200 mx-1"></div>

        <ColorPicker value={styles.color} onChange={(color) => applyStyle('foreColor', color)}>
            <Button variant="ghost" size="icon" className="h-8 w-8">
                <Palette className="h-4 w-4" style={{color: styles.color}}/>
            </Button>
        </ColorPicker>

        <Button variant="ghost" size="icon" className={cn("h-8 w-8", isStyleActive('bold') && "bg-blue-100")} onClick={() => applyStyle('bold')}>
          <Bold className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className={cn("h-8 w-8", isStyleActive('italic') && "bg-blue-100")} onClick={() => applyStyle('italic')}>
          <Italic className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className={cn("h-8 w-8", isStyleActive('underline') && "bg-blue-100")} onClick={() => applyStyle('underline')}>
          <Underline className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className={cn("h-8 w-8", isStyleActive('strikethrough') && "bg-blue-100")} onClick={() => applyStyle('strikethrough')}>
          <Strikethrough className="h-4 w-4" />
        </Button>
        
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleHighlight}>
            <Highlighter className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function ColorPicker({ children, value, onChange, colors = COLORS }: {children: React.ReactNode, value: string, onChange: (color: string) => void, colors?: string[]}) {
    const [customColor, setCustomColor] = React.useState(value);

    React.useEffect(() => {
        setCustomColor(value);
    }, [value]);

    return (
        <Popover>
            <PopoverTrigger asChild>
                {children}
            </PopoverTrigger>
            <PopoverContent className="w-auto p-2">
                <div className="grid grid-cols-4 gap-1">
                    {colors.map(color => (
                        <button
                            key={color}
                            className={cn("w-6 h-6 rounded-sm border", value === color && "ring-2 ring-blue-500 ring-offset-2")}
                            style={{backgroundColor: color}}
                            onClick={() => onChange(color)}
                        />
                    ))}
                </div>
                <div className="flex items-center gap-2 mt-2">
                    <div className="w-6 h-6 rounded-sm border" style={{backgroundColor: customColor}} />
                    <Input value={customColor} onChange={(e) => setCustomColor(e.target.value)} className="h-8 text-xs" />
                    <Button size="sm" className="h-8" onClick={() => onChange(customColor)}>Set</Button>
                </div>
            </PopoverContent>
        </Popover>
    )
}
