import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { AudioLines, BookOpenText, CalendarClock, LogOut, Menu, MessageSquareText, MoreHorizontal, Plus, ShieldCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { BrandLockup } from "@/components/mq/brand";
import { ThemeToggle } from "@/components/mq/theme-toggle";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { approvalsQuery, conversationsQuery } from "@/lib/mq/queries";

const NAV = [
  { to: "/app", icon: MessageSquareText, label: "Agent chat" },
  { to: "/voice", icon: AudioLines, label: "Voice mode" },
  { to: "/approvals", icon: ShieldCheck, label: "Approvals" },
  { to: "/automations", icon: CalendarClock, label: "Automations" },
  { to: "/commands", icon: BookOpenText, label: "Command library" },
] as const;

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

function SidebarBody({ activeConversation, onNavigate }: { activeConversation: string | undefined; onNavigate: () => void }) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const conversations = useQuery(conversationsQuery);
  const approvals = useQuery(approvalsQuery);
  const waiting = approvals.data?.filter((a) => a.status === "pending").length ?? 0;
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);

  const list = conversations.data ?? [];
  const groups = [
    { group: "Today", items: list.filter((c) => isToday(c.updated_at)) },
    { group: "Earlier", items: list.filter((c) => !isToday(c.updated_at)) },
  ].filter((g) => g.items.length);

  const remove = async (id: string) => {
    const { error } = await supabase.from("conversations").delete().eq("id", id);
    if (error) return void toast.error("That conversation couldn't be deleted.");
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    if (id === activeConversation) void navigate({ to: "/app", search: {} });
  };
  const rename = async () => {
    if (!renaming) return;
    const title = renaming.title.trim();
    if (!title) return;
    const { error } = await supabase.from("conversations").update({ title }).eq("id", renaming.id);
    if (error) return void toast.error("The name couldn't be saved.");
    setRenaming(null);
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
  };
  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/", replace: true });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5 pb-4">
        <BrandLockup />
      </div>
      <div className="px-3">
        <Button asChild variant="outline" className="w-full justify-start bg-card">
          <Link to="/app" search={{}} onClick={onNavigate}>
            <Plus /> New conversation
          </Link>
        </Button>
      </div>
      <nav className="mt-4 space-y-0.5 px-3 text-sm" aria-label="Main">
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 hover:bg-sidebar-accent"
            activeProps={{ className: "bg-sidebar-accent font-medium" }}
          >
            <item.icon className="size-4" /> {item.label}
            {item.to === "/approvals" && waiting > 0 && (
              <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground" aria-label={`${waiting} waiting`}>
                {waiting}
              </span>
            )}
          </Link>
        ))}
      </nav>
      <div className="mt-5 min-h-0 flex-1 overflow-y-auto px-3">
        {conversations.isSuccess && list.length === 0 && (
          <p className="px-2.5 text-sm text-muted-foreground">Your conversations will be kept here.</p>
        )}
        {groups.map((g) => (
          <div key={g.group} className="mb-4">
            <p className="label-mono px-2.5 pb-1.5 text-muted-foreground">{g.group}</p>
            {g.items.map((c) => (
              <div key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center rounded-lg hover:bg-sidebar-accent">
                <Link
                  to="/app"
                  search={{ c: c.id }}
                  onClick={onNavigate}
                  className={`truncate px-2.5 py-1.5 text-sm ${c.id === activeConversation ? "font-medium text-foreground" : "text-muted-foreground"}`}
                >
                  {c.title}
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="ghost" size="icon" className="size-7 text-muted-foreground" aria-label={`Options for ${c.title}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setRenaming({ id: c.id, title: c.title })}>Rename</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void remove(c.id)} className="text-destructive">
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2.5 border-t p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
          {user.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Sign out" onClick={() => void signOut()}>
          <LogOut />
        </Button>
      </div>

      <Dialog open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename conversation</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void rename();
            }}
          >
            <Input aria-label="Conversation name" value={renaming?.title ?? ""} maxLength={80} onChange={(e) => setRenaming((r) => (r ? { ...r, title: e.target.value } : r))} />
            <DialogFooter className="mt-4">
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type Props = { title: string; activeConversation?: string | undefined; actions?: ReactNode; children: ReactNode };

/** The signed-in frame: sidebar with saved conversations, a header, and the page. */
export function AppShell({ title, activeConversation, actions, children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="flex h-dvh overflow-hidden">
      <aside className="hidden w-72 shrink-0 border-r bg-sidebar lg:block">
        <SidebarBody activeConversation={activeConversation} onNavigate={() => undefined} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-5">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Open menu" className="lg:hidden">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar p-0">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SidebarBody activeConversation={activeConversation} onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>
          <h1 className="min-w-0 truncate text-sm font-medium">{title}</h1>
          <span className="label-mono ml-2 hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-muted-foreground sm:inline-flex">
            <span className="size-1.5 rounded-full bg-success" /> Sample factory data
          </span>
          <div className="ml-auto flex items-center gap-1">
            {actions}
            <ThemeToggle />
          </div>
        </header>
        <div className="flex min-h-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
