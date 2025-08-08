
"use client";
import { 
    AppWindow, 
    FileCog, 
    Folder, 
    MessageSquare, 
    PenTool, 
    Pencil, 
    Replace, 
    Sparkles, 
    User,
    ChevronsRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const mainNav = [
    { name: "註解", icon: MessageSquare },
    { name: "轉換", icon: Replace },
    { name: "整理", icon: FileCog },
    { name: "編輯", icon: Pencil, active: true },
    { name: "簽名", icon: PenTool },
    { name: "AI PDF", icon: Sparkles },
    { name: "更多", icon: AppWindow },
];

const secondaryNav = [
    { name: "文件", icon: Folder },
    { name: "帳戶", icon: User },
];

function NavItem({ item, active }: { item: { name: string, icon: React.ElementType, active?: boolean }, active?: boolean }) {
    const Icon = item.icon;
    return (
      <button className={cn("flex flex-col items-center justify-center gap-1.5 w-full aspect-square rounded-lg transition-colors",
        item.active ? "bg-blue-600/20 text-blue-500" : "text-slate-300 hover:bg-white/10"
      )}>
        <Icon className="w-6 h-6" />
        <span className="text-xs font-medium">{item.name}</span>
      </button>
    );
}

export function MainSidebar() {
  return (
    <aside className="flex flex-col w-24 bg-[#111E3A] text-white p-2 justify-between">
      <div>
        <div className="p-3 flex items-center justify-center">
            {/* Placeholder for Logo */}
            <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 rounded-lg" />
        </div>
        <nav className="flex flex-col gap-1">
          {secondaryNav.map((item) => <NavItem key={item.name} item={item} />)}
          <div className="my-2 h-px w-full bg-slate-600/50" />
          {mainNav.map((item) => <NavItem key={item.name} item={item} />)}
        </nav>
      </div>
      <nav className="flex flex-col gap-1">
         <button className="flex flex-col items-center justify-center gap-1.5 w-full aspect-square rounded-lg text-slate-300 hover:bg-white/10">
            <ChevronsRight className="w-6 h-6" />
        </button>
      </nav>
    </aside>
  );
}
