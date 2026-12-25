import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Hash, MessageSquarePlus, Paperclip, Send, Users } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input, Label, LoadError, Select } from '@/components/ui/primitives';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { apiDownload, apiRequest } from '@/lib/api';
import { cn, formatRelativeTime } from '@/lib/utils';

interface ConversationItem {
  id: string;
  type: 'DIRECT' | 'DEPARTMENT' | 'COURSE' | 'GROUP';
  name: string;
  unreadCount: number;
  members: Array<{ id: string; fullName: string; role: string; isOnline: boolean }>;
  lastMessage?: { content: string; createdAt: string; sender: { fullName: string } } | null;
}

interface ChatMessage {
  id: string;
  conversationId: string;
  content: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  createdAt: string;
  sender: { id: string; fullName: string; role: string };
}

export const MessagesPage: React.FC = () => {
  const { user, socket, onlineUserIds } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [newConvOpen, setNewConvOpen] = useState(false);
  const [convType, setConvType] = useState<'DIRECT' | 'GROUP'>('DIRECT');
  const [groupName, setGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: convData, isPending: conversationsPending, isError: conversationsFailed, refetch: retryConversations } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => (await apiRequest<{ conversations: ConversationItem[] }>('/messaging/conversations')).data,
  });

  const { data: directoryData } = useQuery({
    queryKey: ['messaging-directory'],
    queryFn: async () =>
      (await apiRequest<{ users: Array<{ id: string; fullName: string; role: string; email: string; isOnline: boolean }> }>('/messaging/directory')).data,
    enabled: newConvOpen,
  });

  const conversations = convData?.conversations ?? [];
  const effectiveActiveId = activeId ?? conversations[0]?.id ?? null;

  const { data: msgData, isPending: messagesPending, isError: messagesFailed, refetch: retryMessages } = useQuery({
    queryKey: ['messages', effectiveActiveId],
    queryFn: async () => (await apiRequest<{ messages: ChatMessage[] }>(`/messaging/conversations/${effectiveActiveId}/messages`)).data,
    enabled: Boolean(effectiveActiveId),
  });

  // Socket.IO live listeners
  useEffect(() => {
    if (!socket) return;

    if (effectiveActiveId) {
      socket.emit('conversation:join', effectiveActiveId);
    }

    const onNewMessage = (msg: ChatMessage) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (msg.conversationId === effectiveActiveId) {
        queryClient.setQueryData<{ messages: ChatMessage[] }>(['messages', effectiveActiveId], (old) => {
          const existing = old?.messages ?? [];
          if (existing.some((m) => m.id === msg.id)) return old;
          return { messages: [...existing, msg] };
        });
      }
    };

    const onTyping = (payload: { conversationId: string; userId: string; fullName: string; isTyping: boolean }) => {
      if (payload.conversationId === effectiveActiveId && payload.userId !== user?.id) {
        setTypingUser(payload.isTyping ? payload.fullName : null);
      }
    };

    const onConvUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    };

    socket.on('message:new', onNewMessage);
    socket.on('typing:update', onTyping);
    socket.on('conversation:updated', onConvUpdated);
    socket.on('conversation:created', onConvUpdated);

    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('typing:update', onTyping);
      socket.off('conversation:updated', onConvUpdated);
      socket.off('conversation:created', onConvUpdated);
    };
  }, [socket, effectiveActiveId, user?.id, queryClient]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgData?.messages?.length]);

  const sendMutation = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('content', draft);
      if (attachment) fd.append('attachment', attachment);
      return apiRequest<{ message: ChatMessage }>(`/messaging/conversations/${effectiveActiveId}/messages`, {
        method: 'POST',
        body: fd,
      });
    },
    onSuccess: (res) => {
      setDraft('');
      setAttachment(null);
      if (socket && effectiveActiveId) socket.emit('typing:stop', effectiveActiveId);
      queryClient.setQueryData<{ messages: ChatMessage[] }>(['messages', effectiveActiveId], (old) => {
        const existing = old?.messages ?? [];
        if (existing.some((m) => m.id === res.data.message.id)) return old;
        return { messages: [...existing, res.data.message] };
      });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (e: Error) => toast({ title: 'Message failed', description: e.message, variant: 'error' }),
  });

  const createConvMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ conversation: { id: string } }>('/messaging/conversations', {
        method: 'POST',
        body: JSON.stringify({
          type: convType,
          name: convType === 'GROUP' ? groupName : undefined,
          memberIds: selectedMembers,
        }),
      }),
    onSuccess: (res) => {
      setNewConvOpen(false);
      setSelectedMembers([]);
      setGroupName('');
      setActiveId(res.data.conversation.id);
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: (e: Error) => toast({ title: 'Could not start conversation', description: e.message, variant: 'error' }),
  });

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!socket || !effectiveActiveId) return;
    socket.emit('typing:start', effectiveActiveId);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', effectiveActiveId);
    }, 1500);
  };

  const activeConv = conversations.find((c) => c.id === effectiveActiveId);
  const messages = msgData?.messages ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-heading">Real-Time Collaboration</h1>
          <p className="text-xs text-muted-foreground mt-1">Department forums, course channels, and authorized direct messaging</p>
        </div>
        <Button size="sm" onClick={() => setNewConvOpen(true)} className="gap-1.5">
          <MessageSquarePlus className="h-3.5 w-3.5" />New Chat
        </Button>
      </div>

      <Card className="chat-workspace grid grid-rows-[auto_minmax(24rem,1fr)] overflow-hidden md:h-[calc(100vh-220px)] md:min-h-[480px] md:grid-cols-[minmax(13rem,16rem)_minmax(0,1fr)] md:grid-rows-1">
        {/* Conversation List */}
        <div className="flex max-h-48 min-w-0 flex-col overflow-y-auto border-b bg-muted/20 md:max-h-none md:border-b-0 md:border-r">
          <div className="p-3 border-b text-xs font-semibold text-muted-foreground">Channels & Direct Messages</div>
          <div className="divide-y">
            {conversationsPending && <p role="status" className="p-3 text-xs text-muted-foreground">Loading channels…</p>}
            {conversationsFailed && <LoadError title="Could not load channels." retry={retryConversations} />}
            {conversations.map((conv) => {
              const otherOnline =
                conv.type === 'DIRECT' &&
                conv.members.some((m) => m.id !== user?.id && onlineUserIds.includes(m.id));
              return (
                <button
                  key={conv.id}
                  type="button"
                  aria-pressed={conv.id === effectiveActiveId}
                  onClick={() => { setActiveId(conv.id); setTypingUser(null); }}
                  className={cn(
                    'w-full text-left px-3.5 py-3 hover:bg-muted/60 transition-colors',
                    conv.id === effectiveActiveId && 'workspace-nav-active'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold truncate">
                      {conv.type === 'DIRECT' ? (
                        <span aria-label={otherOnline ? "Online" : "Offline"} role="img" className={`size-2 shrink-0 rounded-full ${otherOnline ? 'bg-emerald-500' : 'bg-input'}`} />
                      ) : conv.type === 'GROUP' ? (
                        <Users className="h-3.5 w-3.5 text-primary shrink-0" />
                      ) : (
                        <Hash className="h-3.5 w-3.5 text-primary shrink-0" />
                      )}
                      <span className="truncate">{conv.name}</span>
                    </span>
                    {conv.unreadCount > 0 && <Badge variant="default">{conv.unreadCount}</Badge>}
                  </div>
                  {conv.lastMessage && (
                    <p className="text-[11px] text-muted-foreground truncate mt-1">
                      {conv.lastMessage.sender.fullName}: {conv.lastMessage.content}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Message Pane */}
        <div className="flex min-h-0 min-w-0 flex-col">
          {!activeConv ? (
            <div className="m-auto p-6">
              <EmptyState icon={<Users className="h-5 w-5" />} title="Select a conversation" description="Choose a channel or start a direct message." />
            </div>
          ) : (
            <>
              <div className="border-b px-4 py-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">{activeConv.name}</h2>
                  <p className="text-[11px] text-muted-foreground">
                    {activeConv.type} · {activeConv.members.length} participants
                  </p>
                </div>
                <Badge variant="neutral">Live Socket.IO</Badge>
              </div>
              {messagesPending && <p className="p-3 text-xs text-muted-foreground" role="status">Loading messages…</p>}
              {messagesFailed && <LoadError title="Could not load messages." retry={retryMessages} />}

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => {
                  const isMine = m.sender.id === user?.id;
                  return (
                    <div key={m.id} className={cn('flex flex-col max-w-[78%]', isMine ? 'ml-auto items-end' : 'items-start')}>
                      <span className="text-[10px] text-muted-foreground mb-1">
                        {m.sender.fullName} · {formatRelativeTime(m.createdAt)}
                      </span>
                      <div
                        className={cn(
                          'rounded-xl px-3.5 py-2 text-xs leading-relaxed',
                          isMine ? 'bg-primary text-primary-foreground' : 'border bg-muted/50 text-foreground'
                        )}
                      >
                        <p className="whitespace-pre-wrap break-words">{m.content}</p>
                        {m.attachmentUrl && (
                          <button
                            type="button"
                            onClick={() => apiDownload(m.attachmentUrl!.replace('/api/v1', ''), m.attachmentName || 'attachment')}
                            className="mt-2 inline-flex items-center gap-1 underline text-[11px]"
                          >
                            <Download className="h-3 w-3" />{m.attachmentName || 'Download attachment'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {typingUser && <p className="text-[11px] italic text-muted-foreground">{typingUser} is typing...</p>}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.trim() && !attachment) return;
                  sendMutation.mutate();
                }}
                className="chat-composer"
              >
                <label className="cursor-pointer rounded-lg border p-2 hover:bg-muted focus-within:ring-2 focus-within:ring-ring" title="Attach file">
                  <Paperclip className="h-4 w-4 text-muted-foreground" />
                  <input type="file" aria-label="Attach file" className="sr-only" onChange={(e) => setAttachment(e.target.files?.[0] || null)} />
                </label>
                <Input
                  aria-label="Message"
                  placeholder={attachment ? `Attached: ${attachment.name} — add message...` : 'Write a message...'}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                />
                <Button type="submit" size="sm" disabled={sendMutation.isPending} className="gap-1.5">
                  <Send className="h-3.5 w-3.5" />Send
                </Button>
              </form>
            </>
          )}
        </div>
      </Card>

      {/* New Chat Modal */}
      <Modal open={newConvOpen} onOpenChange={setNewConvOpen} title="Start Conversation">
        <div className="space-y-3">
          <div>
            <Label htmlFor="messagespage-conversation-type-1">Conversation Type</Label>
            <Select id="messagespage-conversation-type-1" value={convType} onChange={(e) => { setConvType(e.target.value as 'DIRECT' | 'GROUP'); setSelectedMembers([]); }}>
              <option value="DIRECT">Direct Message</option>
              <option value="GROUP">Group Discussion</option>
            </Select>
          </div>
          {convType === 'GROUP' && (
            <div><Label htmlFor="messagespage-group-name-1">Group Name</Label><Input id="messagespage-group-name-1" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Distributed Systems Study Group" /></div>
          )}
          <div>
            <Label>Select Participants</Label>
            <div className="max-h-52 overflow-y-auto border rounded-lg divide-y">
              {(directoryData?.users ?? []).map((u) => {
                const checked = selectedMembers.includes(u.id);
                return (
                  <label key={u.id} className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-muted/50">
                    <span>
                      <strong>{u.fullName}</strong> <span className="text-muted-foreground">({u.role})</span>
                    </span>
                    <input
                      type={convType === 'DIRECT' ? 'radio' : 'checkbox'}
                      name="memberPick"
                      checked={checked}
                      onChange={() => {
                        if (convType === 'DIRECT') {
                          setSelectedMembers([u.id]);
                        } else {
                          setSelectedMembers((prev) => (checked ? prev.filter((id) => id !== u.id) : [...prev, u.id]));
                        }
                      }}
                    />
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNewConvOpen(false)}>Cancel</Button>
            <Button onClick={() => createConvMutation.mutate()} disabled={selectedMembers.length === 0 || createConvMutation.isPending}>
              Start Chat
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
