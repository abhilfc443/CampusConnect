import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CalendarDays, MessageSquare, Send, Sparkles } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';
import { apiRequest } from '@/lib/api';
import { formatDateTime } from '@/lib/utils';

interface Citation {
  sourceType: string;
  id: string;
  title: string;
  excerpt: string;
}

interface AiMsg {
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  mode?: string;
  createdAt?: string;
}

const SUGGESTED_PROMPTS = [
  'What is the minimum attendance requirement?',
  'How do complaint SLA priorities and escalation work?',
  'What upcoming workshops or hackathons are approved?',
  'What are the hostel quiet hours and Wi-Fi support rules?',
];

export const AiAssistantPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<AiMsg[]>([]);
  const [input, setInput] = useState('');

  const { data: statusData } = useQuery({
    queryKey: ['ai-status'],
    queryFn: async () => (await apiRequest<{ geminiConfigured: boolean; model: string; mode: string }>('/ai/status')).data,
  });

  const { data: historyData } = useQuery({
    queryKey: ['ai-conversations'],
    queryFn: async () =>
      (await apiRequest<{ conversations: Array<{ id: string; title: string; messages: AiMsg[]; updatedAt: string }> }>('/ai/conversations')).data,
  });

  const { data: recsData } = useQuery({
    queryKey: ['ai-event-recs'],
    queryFn: async () =>
      (
        await apiRequest<{
          recommendations: Array<{ event: { id: string; title: string; startTime: string; location: string; category: string }; reason: string }>;
          interests: string[];
        }>('/ai/event-recommendations')
      ).data,
  });

  const chatMutation = useMutation({
    mutationFn: (prompt: string) =>
      apiRequest<{ conversationId: string; answer: string; citations: Citation[]; mode: string; messages: AiMsg[] }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: prompt, conversationId }),
      }),
    onSuccess: (res) => {
      setConversationId(res.data.conversationId);
      setMessages(res.data.messages);
      setInput('');
      queryClient.invalidateQueries({ queryKey: ['ai-conversations'] });
    },
  });

  const sendPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || chatMutation.isPending) return;
    setInput(trimmed);
    chatMutation.mutate(trimmed);
  };

  return (
    <div className="space-y-6">
      <div className="assistant-header flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <img src="/art/mocha-campus-ai.svg" alt="" width="360" height="180" />
        <div className="relative">
          <h1 className="page-heading flex items-center gap-2">
            <Sparkles className="h-5 w-5 shrink-0 mocha-hero-eyebrow" />CampusAI Assistant
          </h1>
          <p className="mt-1 text-xs mocha-hero-secondary">
            Access-controlled retrieval-augmented assistant grounded in official campus handbooks, notices, and events
          </p>
        </div>
        <Badge className="relative self-start sm:self-auto" variant={statusData?.geminiConfigured ? 'success' : 'neutral'}>
          {statusData?.geminiConfigured ? 'Gemini configured' : statusData ? 'Campus source excerpts' : 'Availability unknown'}
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Chat Interface */}
        <Card className="flex flex-col assistant-conversation min-h-[28rem] sm:h-[560px]">
          <div className="border-b px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-semibold">Ask CampusAI</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setConversationId(undefined);
                setMessages([]);
              }}
            >
              New Conversation
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-4">
                <div className="h-11 w-11 rounded-full bg-accent flex items-center justify-center text-primary">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold">How can CampusAI help today?</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Only documents, announcements, and events authorized for your role are retrieved.
                  </p>
                </div>
                <div role="group" aria-label="Suggested questions" className="grid gap-2 w-full">
                  {SUGGESTED_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => sendPrompt(p)}
                      className="rounded-lg border px-3 py-2 text-left text-xs hover:border-primary hover:bg-muted/40 transition-colors"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div key={idx} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                  <div
                    className={
                      m.role === 'user'
                        ? 'max-w-[80%] rounded-xl bg-primary text-primary-foreground px-4 py-2.5 text-xs'
                        : 'max-w-[90%] rounded-xl border bg-muted/40 px-4 py-3 text-xs space-y-2.5'
                    }
                  >
                    {m.role === 'assistant' && m.mode && <Badge variant={m.mode === 'gemini' ? 'success' : 'neutral'}>
                      {m.mode === 'gemini' ? 'Generated by Gemini' : 'Campus source excerpts'}
                    </Badge>}
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
                    {m.citations && m.citations.length > 0 && (
                      <div className="border-t pt-2 space-y-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Sources</p>
                        <div className="flex flex-wrap gap-1.5">
                          {m.citations.map((c, ci) => (
                            <Badge key={`${c.id}-${ci}`} variant="neutral" className="gap-1">
                              <BookOpen className="h-2.5 w-2.5" />
                              {c.title}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {chatMutation.isError && <p role="alert" className="text-sm text-destructive">Could not send the question. Your draft is still available.</p>}
            {chatMutation.isPending && <p role="status" className="text-xs text-muted-foreground">Retrieving authorized campus sources...</p>}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="border-t p-3 flex gap-2"
          >
            <Input
              aria-label="Question for CampusAI" placeholder="Ask about attendance policy, grievance SLA, upcoming events..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={!input.trim() || chatMutation.isPending} className="gap-1.5">
              <Send className="h-3.5 w-3.5" />Ask
            </Button>
          </form>
        </Card>

        {/* Sidebar: Event Recommendations & History */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" />Recommended Events</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {(recsData?.recommendations ?? []).map((r) => (
                <div key={r.event.id} className="rounded-lg border p-3 text-xs">
                  <p className="font-semibold">{r.event.title}</p>
                  <p className="text-[11px] text-primary mt-0.5">{r.reason}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{formatDateTime(r.event.startTime)}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquare className="h-4 w-4 text-primary" />Recent AI Sessions</CardTitle></CardHeader>
            <CardContent className="space-y-1.5">
              {(historyData?.conversations ?? []).slice(0, 5).map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => {
                    setConversationId(conv.id);
                    setMessages(conv.messages || []);
                  }}
                  className="w-full text-left rounded-lg px-2.5 py-2 text-xs hover:bg-muted truncate"
                >
                  {conv.title}
                </button>
              ))}
              {(historyData?.conversations ?? []).length === 0 && (
                <p className="text-xs text-muted-foreground">No saved conversations yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
