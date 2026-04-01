"use client";

import { useEffect, useState } from "react";
import { RepoCard } from "@/components/RepoCard";
import { Loader2, Plus, Info } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardPage() {
  const [repositories, setRepositories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchRepositories();
  }, []);

  const fetchRepositories = async () => {
    try {
      const res = await fetch("/api/repositories");
      const data = await res.json();
      if (data.repositories) {
        setRepositories(data.repositories);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (repo: any, isEnabled: boolean) => {
    const res = await fetch("/api/repositories/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo, isEnabled }),
    });

    if (!res.ok) {
      throw new Error("Failed to toggle AI Review");
    }
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Repositories</h1>
          <p className="text-zinc-400 mt-1">Manage AI code review settings for your GitHub App installations.</p>
        </div>
        
        {/* If using GitHub App, adding repos is done via GitHub's installation page */}
        <Button 
            className="bg-blue-600 text-white hover:bg-blue-700 w-full sm:w-auto"
            onClick={() => window.open("https://github.com/settings/installations", "_blank")}
        >
          <Plus className="h-4 w-4 mr-2" />
          Install More Repos
        </Button>
      </div>

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-zinc-400" />
        </div>
      ) : repositories.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {repositories.map((repo) => (
            <RepoCard
              key={repo.githubId}
              repo={repo}
              onToggle={async (enabled) => await handleToggle(repo, enabled)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center text-center p-12 border border-dashed border-zinc-800 rounded-xl bg-zinc-900/50">
          <Info className="h-10 w-10 text-zinc-500 mb-4" />
          <h3 className="text-xl font-semibold text-white mb-2">No Repositories Found</h3>
          <p className="text-zinc-400 max-w-md mb-6">
            We couldn't find any repositories connected to your account. Have you installed our GitHub App on your organizations or personal account?
          </p>
          <Button 
            variant="outline" 
            className="border-zinc-700 text-zinc-300 hover:text-white"
            onClick={() => window.open("https://github.com/settings/installations", "_blank")}
          >
            Configure Installations
          </Button>
        </div>
      )}
    </div>
  );
}
