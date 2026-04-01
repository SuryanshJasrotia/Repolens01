"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BookMarked, Loader2, Sparkles, AlertCircle } from "lucide-react";
import { toast } from "sonner";

interface RepoProps {
  githubId: number;
  name: string;
  fullName: string;
  owner?: string;
  url: string;
  private: boolean;
  installationId: number;
  isAiEnabled: boolean;
  dbId: string | null;
}

export function RepoCard({ repo, onToggle }: { repo: RepoProps; onToggle: (isEnabled: boolean) => Promise<void> }) {
  const [loading, setLoading] = useState(false);
  const [enabled, setEnabled] = useState(repo.isAiEnabled);

  const handleToggle = async () => {
    setLoading(true);
    try {
      await onToggle(!enabled);
      setEnabled(!enabled);
      toast.success(`AI Reviews ${!enabled ? "Enabled" : "Disabled"} for ${repo.name}`);
    } catch (error) {
      toast.error("Failed to update repository settings");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className={`border-zinc-800 bg-zinc-900/50 backdrop-blur transition-all duration-300 hover:border-zinc-700 ${enabled ? 'shadow-[0_0_15px_rgba(37,99,235,0.1)] border-blue-900/50' : ''}`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <div className="flex items-center space-x-2">
          <BookMarked className="h-5 w-5 text-zinc-400" />
          <CardTitle className="text-xl font-semibold text-white truncate max-w-[200px] sm:max-w-[300px]">
            {repo.name}
          </CardTitle>
          {repo.private && <Badge variant="outline" className="border-zinc-700 text-zinc-400 text-xs">Private</Badge>}
        </div>
        <div className="flex items-center space-x-2 relative cursor-pointer group">
          {loading ? (
             <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
          ) : (
            <Switch
              checked={enabled}
              onCheckedChange={handleToggle}
              className={`data-[state=checked]:bg-blue-600 ${enabled ? 'shadow-[0_0_10px_rgba(37,99,235,0.5)]' : 'bg-zinc-800'}`}
            />
          )}
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        <CardDescription className="text-zinc-400 text-sm">
          {repo.fullName}
        </CardDescription>
        <div className="mt-4 flex items-center justify-between">
            <span className={`text-sm font-medium flex items-center gap-1.5 ${enabled ? 'text-blue-400' : 'text-zinc-500'}`}>
              <Sparkles className={`h-4 w-4 ${enabled ? 'animate-pulse text-blue-400' : 'text-zinc-600'}`} />
              {enabled ? "AI Review Active" : "AI Review Disabled"}
            </span>
            <Button variant="link" size="sm" className="h-auto p-0 text-zinc-500 hover:text-white" onClick={() => window.open(repo.url, '_blank')}>
                View on GitHub
            </Button>
        </div>
      </CardContent>
    </Card>
  );
}
