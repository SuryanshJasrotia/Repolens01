"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Code2, Loader2 } from "lucide-react";

export default function Home() {
  const router = useRouter();
  const { data: session, isPending: loading } = authClient.useSession();

  useEffect(() => {
    if (session) {
      router.push("/dashboard");
    }
  }, [session, router]);

  const handleLogin = async () => {
    await authClient.signIn.social({
      provider: "github",
      callbackURL: "/dashboard",
    });
  };

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-zinc-950">
        <Loader2 className="h-8 w-8 animate-spin text-zinc-400" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-blue-500/10 blur-[120px] rounded-full pointer-events-none" />
      
      <Card className="w-full max-w-md border-zinc-800 bg-zinc-900/50 backdrop-blur-xl supports-[backdrop-filter]:bg-zinc-900/50 shadow-2xl relative z-10">
        <CardHeader className="space-y-3 text-center">
          <CardTitle className="text-3xl font-bold tracking-tight text-white">AI PR Reviewer</CardTitle>
          <CardDescription className="text-zinc-400 text-base">
            Context-aware automated code review platform using specialized RAG and Google Gemini.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center pt-4">
          <Button 
            className="w-full bg-white text-zinc-950 hover:bg-zinc-200 transition-all font-semibold" 
            size="lg"
            onClick={handleLogin}
          >
            <Code2 className="mr-2 h-5 w-5" />
            Continue with GitHub
          </Button>
          <p className="mt-6 text-sm text-zinc-500 text-center">
            By connecting GitHub, you grant us permission to analyze your selected repositories.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
