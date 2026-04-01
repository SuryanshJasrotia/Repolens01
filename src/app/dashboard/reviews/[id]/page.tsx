import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import ReactMarkdown from "react-markdown";
import { ChevronLeft, GitPullRequest, SearchCheck, CheckCircle2, AlertTriangle, Lightbulb } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function ReviewPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const review = await prisma.review.findUnique({
    where: { id: params.id },
    include: {
      pullRequest: {
        include: {
          repository: true,
        }
      }
    }
  });

  if (!review) notFound();

  const issues: any[] = (review.issues as any[]) || [];
  const suggestions: any[] = (review.suggestions as any[]) || [];

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 max-w-5xl">
      <div className="mb-6">
        <Link href="/dashboard">
          <Button variant="ghost" className="text-zinc-400 hover:text-white pl-0 mb-4">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
        </Link>
        <div className="flex items-start justify-between">
            <div>
                <h1 className="text-3xl font-bold text-white flex items-center gap-3">
                    <GitPullRequest className="text-blue-500 h-8 w-8" />
                    PR #{review.pullRequest.githubPrNumber} Details
                </h1>
                <p className="text-zinc-400 mt-2">
                    Repository: <span className="text-zinc-300 font-medium">{review.pullRequest.repository.fullName}</span>
                </p>
            </div>
            <Badge className="bg-blue-600 hover:bg-blue-700">AI Reviewed</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 mt-8">
        
        {/* Summary */}
        <Card className="border-zinc-800 bg-zinc-900/50">
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-white">
                    <SearchCheck className="h-5 w-5 text-zinc-400" />
                    Review Summary
                </CardTitle>
            </CardHeader>
            <CardContent className="prose prose-invert max-w-none text-zinc-300">
                <ReactMarkdown>{review.summary || "No summary provided."}</ReactMarkdown>
            </CardContent>
        </Card>

        {/* Architecture */}
        {review.architecturalImpact && (
            <Card className="border-zinc-800 bg-zinc-900/50">
                <CardHeader>
                    <CardTitle className="text-white">Architectural Impact</CardTitle>
                </CardHeader>
                <CardContent className="prose prose-invert max-w-none text-zinc-300">
                    <ReactMarkdown>{review.architecturalImpact}</ReactMarkdown>
                </CardContent>
            </Card>
        )}

        {/* Issues */}
        <div className="space-y-4 mt-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-500" />
                Detected Issues ({issues.length})
            </h2>
            {issues.length === 0 ? (
                <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/20 text-green-400 flex items-center gap-3">
                    <CheckCircle2 className="h-5 w-5" />
                    No major issues detected. Great job!
                </div>
            ) : (
                <div className="grid gap-4">
                    {issues.map((issue, idx) => (
                        <div key={idx} className="p-4 rounded-lg bg-zinc-900 border border-zinc-800">
                            <div className="flex justify-between items-start mb-2">
                                <code className="text-xs bg-zinc-950 px-2 py-1 rounded text-zinc-300">
                                    {issue.file}:{issue.line}
                                </code>
                                <Badge variant={issue.severity === 'HIGH' ? 'destructive' : 'default'} className={issue.severity === 'LOW' ? 'bg-zinc-700' : issue.severity === 'MEDIUM' ? 'bg-amber-600' : ''}>
                                    {issue.severity || 'INFO'}
                                </Badge>
                            </div>
                            <p className="text-zinc-300 text-sm mt-2">{issue.description}</p>
                        </div>
                    ))}
                </div>
            )}
        </div>

        {/* Suggestions */}
        {suggestions.length > 0 && (
             <div className="space-y-4 mt-4">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <Lightbulb className="h-5 w-5 text-blue-400" />
                    Suggestions for Improvement
                </h2>
                <div className="grid gap-4">
                    {suggestions.map((sug, idx) => (
                        <div key={idx} className="p-4 rounded-lg bg-zinc-900 border border-zinc-800 border-l-2 border-l-blue-500">
                           {sug.file && (
                               <div className="mb-2">
                                <code className="text-xs text-blue-400">{sug.file}</code>
                               </div>
                           )}
                           <div className="prose prose-sm prose-invert text-zinc-300">
                               <ReactMarkdown>
                                   {sug.description}
                               </ReactMarkdown>
                           </div>
                        </div>
                    ))}
                </div>
             </div>
        )}
      </div>
    </div>
  );
}
