'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  MessageSquare,
  Paperclip,
  Pin,
  Plus,
  Receipt,
  Reply,
  Send,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Users,
  X,
  Download,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { formatDateID, formatRupiah, formatTimeShort } from '@/lib/format';
import { hasPermission } from '@/lib/rbac';
import {
  ChatMessage,
  DocumentCategory,
  Expense,
  ExpenseCategory,
  ExpenseRequest,
  Invoice,
  ProjectDocument,
  SafeUser,
  TaskItem,
  TaskUpdate,
} from '@/lib/types';

type TabKey = 'chat' | 'tagihan' | 'belanja' | 'progress' | 'dokumen';

const DOC_CATEGORIES: DocumentCategory[] = [
  'Kontrak',
  'RAB',
  'Invoice',
  'Nota',
  'Desain',
  'Berita Acara',
  'Laporan',
  'Lainnya',
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Material',
  'Peralatan',
  'Transportasi',
  'Konsumsi',
  'Upah Tenaga Kerja',
  'Operasional',
  'Sewa',
  'Biaya Tambahan',
  'Lainnya',
];

export default function MobileProjectRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = params.id;
  const { user, lastEvent } = useAuth();

  const initialTab = (searchParams.get('tab') as TabKey) || 'chat';
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [previewFile, setPreviewFile] = useState<{
    url: string;
    name: string;
    isImage: boolean;
  } | null>(null);

  const [project, setProject] = useState<{
    id: string;
    code: string;
    name: string;
    clientName: string;
    location: string;
    progress: number;
    status: string;
  } | null>(null);
  const [budgetInfo, setBudgetInfo] = useState<{
    totalAmount: number;
    totalSpent: number;
    remainingBudget: number;
    pendingRequestsTotal: number;
  } | null>(null);
  const [members, setMembers] = useState<Array<{ userId: string; projectRole: string; user: SafeUser | null }>>([]);
  const [allUsers, setAllUsers] = useState<SafeUser[]>([]);

  // Tab states
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [requests, setRequests] = useState<ExpenseRequest[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [taskUpdates, setTaskUpdates] = useState<TaskUpdate[]>([]);
  const [documents, setDocuments] = useState<ProjectDocument[]>([]);

  // UI controls
  const [chatText, setChatText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [sendingChat, setSendingChat] = useState(false);
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showDocModal, setShowDocModal] = useState(false);
  const [docFilter, setDocFilter] = useState<string>('Semua');

  // Expense request form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Material');
  const [expSupplier, setExpSupplier] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expNotes, setExpNotes] = useState('');
  const [submittingExp, setSubmittingExp] = useState(false);

  // Progress update form
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [progressNotes, setProgressNotes] = useState('');
  const [submittingProg, setSubmittingProg] = useState(false);

  // Document upload form
  const [docTitle, setDocTitle] = useState('');
  const [docCaption, setDocCaption] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('Laporan');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docError, setDocError] = useState('');

  // Invite member form
  const [inviteUserId, setInviteUserId] = useState('');
  const [inviteRole, setInviteRole] = useState('staff');
  const [memberMode, setMemberMode] = useState<'existing' | 'new'>('existing');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('projekroom123');
  const [newUserRole, setNewUserRole] = useState('staff');
  const [userFormError, setUserFormError] = useState('');

  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [swipeMsgId, setSwipeMsgId] = useState<string | null>(null);
  const [swipeX, setSwipeX] = useState(0);
  const touchStartRef = useRef<{ id: string; x: number; y: number } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);

  function handleBubbleTouchStart(id: string, e: React.TouchEvent) {
    const t = e.touches[0];
    touchStartRef.current = { id, x: t.clientX, y: t.clientY };
    setSwipeMsgId(id);
    setSwipeX(0);
  }

  function handleBubbleTouchMove(id: string, e: React.TouchEvent) {
    if (!touchStartRef.current || touchStartRef.current.id !== id) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = Math.abs(t.clientY - touchStartRef.current.y);
    if (dx > 6 && dx > dy) {
      setSwipeX(Math.min(56, dx));
    }
  }

  function handleBubbleTouchEnd(msg: ChatMessage) {
    if (swipeMsgId === msg.id && swipeX >= 42) {
      setReplyTo(msg);
      setTimeout(() => chatInputRef.current?.focus(), 50);
    }
    touchStartRef.current = null;
    setSwipeMsgId(null);
    setSwipeX(0);
  }

  function jumpToMessage(msgId: string) {
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(msgId);
      setTimeout(() => setHighlightedMsgId(null), 1600);
    }
  }

  const loadAll = useCallback(async () => {
    if (!projectId) return;
    const [projRes, chatRes, tasksRes, docsRes, reqRes] = await Promise.all([
      fetch(`/api/projects/${projectId}`, { cache: 'no-store' }),
      fetch(`/api/projects/${projectId}/chat`, { cache: 'no-store' }),
      fetch(`/api/projects/${projectId}/tasks`, { cache: 'no-store' }),
      fetch(`/api/projects/${projectId}/documents`, { cache: 'no-store' }),
      fetch(`/api/finance/requests?projectId=${projectId}`, { cache: 'no-store' }),
    ]);

    if (projRes.ok) {
      const pd = await projRes.json();
      setProject(pd.project);
      setBudgetInfo(pd.budget);
      setMembers(pd.members || []);
    }
    if (chatRes.ok) {
      const cd = await chatRes.json();
      setMessages(cd.messages || []);
    }
    if (tasksRes.ok) {
      const td = await tasksRes.json();
      setTasks(td.tasks || []);
      setTaskUpdates(td.updates || []);
      if (td.tasks?.length && !selectedTaskId) {
        setSelectedTaskId(td.tasks[0].id);
        setProgressPct(td.tasks[0].progressPercent);
      }
    }
    if (docsRes.ok) {
      const dd = await docsRes.json();
      setDocuments(dd.documents || []);
    }
    if (reqRes.ok) {
      const rd = await reqRes.json();
      setRequests(rd.requests || []);
    }

    // Invoices & Expenses (permission-gated on server)
    if (user && ['owner', 'finance', 'pm'].includes(user.role)) {
      const invRes = await fetch(`/api/finance/invoices?projectId=${projectId}`, { cache: 'no-store' });
      if (invRes.ok) {
        const idata = await invRes.json();
        setInvoices(idata.invoices || []);
      }
    }
    if (user && user.role !== 'staff') {
      const expRes = await fetch(`/api/finance/expenses?projectId=${projectId}`, { cache: 'no-store' });
      if (expRes.ok) {
        const edata = await expRes.json();
        setExpenses(edata.expenses || []);
      }
    }
  }, [projectId, user, selectedTaskId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (lastEvent) {
      loadAll();
    }
  }, [lastEvent, loadAll]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeTab]);

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    setSendingChat(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: chatText,
          replyToId: replyTo?.id,
        }),
      });
      if (res.ok) {
        setChatText('');
        setReplyTo(null);
        await loadAll();
      }
    } finally {
      setSendingChat(false);
    }
  }

  async function togglePin(msg: ChatMessage) {
    await fetch(`/api/projects/${projectId}/chat`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: msg.id, isPinned: !msg.isPinned }),
    });
    await loadAll();
  }

  async function handleSubmitExpense(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingExp(true);
    try {
      const res = await fetch('/api/finance/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          title: expTitle,
          category: expCategory,
          supplierName: expSupplier,
          estimatedAmount: Number(expAmount) || 0,
          notes: expNotes,
          idempotencyKey: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        }),
      });
      if (res.ok) {
        setExpTitle('');
        setExpSupplier('');
        setExpAmount('');
        setExpNotes('');
        setShowExpenseModal(false);
        setActiveTab('belanja');
        await loadAll();
      }
    } finally {
      setSubmittingExp(false);
    }
  }

  async function handleSubmitProgress(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingProg(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/tasks`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId: selectedTaskId,
          progressPercent: progressPct,
          notes: progressNotes,
        }),
      });
      if (res.ok) {
        setProgressNotes('');
        setShowProgressModal(false);
        setActiveTab('progress');
        await loadAll();
      }
    } finally {
      setSubmittingProg(false);
    }
  }

  async function handleUploadDoc(e: React.FormEvent) {
    e.preventDefault();
    setDocError('');
    if (!docFile) {
      setDocError('Silakan pilih file terlebih dahulu.');
      return;
    }
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('file', docFile);
      fd.append('title', docTitle || docFile.name);
      fd.append('category', docCategory);
      const res = await fetch(`/api/projects/${projectId}/documents`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setDocError(data.error || 'Gagal mengunggah dokumen.');
        return;
      }

      const uploaded = data.document;
      const isImage =
        uploaded.mimeType?.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif)$/i.test(uploaded.fileName || '');

      const captionToSend = docCaption.trim() || chatText.trim();

      // Also send to project chat so uploaded image/document appears in chat
      await fetch(`/api/projects/${projectId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: isImage
            ? captionToSend
            : captionToSend || `${uploaded.title} (${uploaded.category})`,
          messageType: isImage ? 'image' : 'document',
          attachmentUrl: uploaded.fileUrl,
          attachmentName: uploaded.fileName,
          replyToId: replyTo?.id,
          linkedEntityType: 'document',
          linkedEntityId: uploaded.id,
        }),
      });

      setChatText('');
      setReplyTo(null);
      setDocCaption('');
      setDocTitle('');
      setDocFile(null);
      setShowDocModal(false);
      await loadAll();
    } catch {
      setDocError('Terjadi kesalahan saat mengunggah file.');
    } finally {
      setUploadingDoc(false);
    }
  }

  async function openMembersModal() {
    setShowMemberModal(true);
    const res = await fetch('/api/users', { cache: 'no-store' });
    if (res.ok) {
      const d = await res.json();
      setAllUsers(d.users || []);
    }
  }

  async function handleInviteMember(e: React.FormEvent) {
    e.preventDefault();
    setUserFormError('');
    if (!inviteUserId) return;
    const res = await fetch(`/api/projects/${projectId}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: inviteUserId, projectRole: inviteRole }),
    });
    if (res.ok) {
      setInviteUserId('');
      await loadAll();
    } else {
      const d = await res.json();
      setUserFormError(d.error || 'Gagal menambahkan anggota.');
    }
  }

  async function handleCreateNewUserAndAdd(e: React.FormEvent) {
    e.preventDefault();
    setUserFormError('');
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: newUserName,
        email: newUserEmail,
        password: newUserPassword,
        role: newUserRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setUserFormError(data.error || 'Gagal membuat akun baru.');
      return;
    }

    // Automatically assign new user to current project
    await fetch(`/api/projects/${projectId}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: data.user.id, projectRole: newUserRole }),
    });

    const usersRes = await fetch('/api/users', { cache: 'no-store' });
    if (usersRes.ok) {
      const ud = await usersRes.json();
      setAllUsers(ud.users || []);
    }

    setNewUserName('');
    setNewUserEmail('');
    setNewUserPassword('projekroom123');
    setMemberMode('existing');
    await loadAll();
  }

  async function handleRemoveMember(targetUserId: string, fullName: string) {
    if (!window.confirm(`Hapus ${fullName} dari project ini?`)) return;
    const res = await fetch(`/api/projects/${projectId}/members?userId=${targetUserId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await loadAll();
    }
  }

  async function handleDeleteProject() {
    if (!project) return;
    if (!window.confirm(`Yakin ingin menghapus project "${project.name}"? Tindakan ini tidak dapat dibatalkan.`)) {
      return;
    }
    const res = await fetch(`/api/projects/${projectId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      router.replace('/mobile');
    }
  }

  const pinnedMessages = messages.filter((m) => m.isPinned);
  const canUpdateProgress = user ? hasPermission(user.role, 'progress:update') : false;
  const canRequestExpense = user ? hasPermission(user.role, 'finance:expense_request') : false;
  const canManageMembers = user ? hasPermission(user.role, 'member:manage') : false;
  const canDeleteProject = user ? hasPermission(user.role, 'project:delete') : false;

  if (!project) {
    return (
      <div className="p-6 text-center text-sm text-[#64748B]">Memuat ruang project...</div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F8F9FA]">
      {/* Clean White Header with Orange Accent matching ConstructHub UI */}
      <header className="bg-white border-b border-[#ECEEF2] text-[#111827] px-4 md:px-6 pt-4 pb-3 sticky top-0 z-30">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/mobile"
              className="p-2 rounded-full bg-[#F8F9FA] hover:bg-[#ECEEF2] transition-colors shrink-0"
              aria-label="Kembali"
            >
              <ArrowLeft className="w-4 h-4 text-[#111827]" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-base font-bold leading-tight truncate text-[#111827]">{project.name}</h1>
              <p className="text-[11px] text-[#6B7280] truncate">
                {project.clientName} · Progress <span className="text-[#F26B27] font-semibold">{project.progress}%</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={openMembersModal}
              className="p-2 rounded-full bg-[#F8F9FA] border border-[#ECEEF2] hover:bg-[#ECEEF2] transition-colors"
              title="Anggota Project"
            >
              <Users className="w-4 h-4 text-[#111827]" />
            </button>
            <button
              onClick={() => setShowQuickMenu(!showQuickMenu)}
              className="p-2 rounded-full bg-[#F26B27] text-white hover:bg-[#D95B1C] transition-colors font-bold shadow-sm"
              title="Aksi Cepat"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Action Dropdown */}
        {showQuickMenu && (
          <div className="mt-2.5 bg-[#F8F9FA] text-[#111827] rounded-2xl p-2 border border-[#ECEEF2] grid grid-cols-3 gap-1.5 text-xs">
            {canRequestExpense && (
              <button
                onClick={() => {
                  setShowQuickMenu(false);
                  setShowExpenseModal(true);
                }}
                className="p-2.5 rounded-xl bg-white hover:bg-[#FFF3EC] flex flex-col items-center gap-1 font-medium border border-[#ECEEF2]"
              >
                <ShoppingBag className="w-4 h-4 text-[#F26B27]" />
                <span>Ajukan Belanja</span>
              </button>
            )}
            {canUpdateProgress && (
              <button
                onClick={() => {
                  setShowQuickMenu(false);
                  setShowProgressModal(true);
                }}
                className="p-2.5 rounded-xl bg-white hover:bg-[#FFF3EC] flex flex-col items-center gap-1 font-medium border border-[#ECEEF2]"
              >
                <TrendingUp className="w-4 h-4 text-[#F26B27]" />
                <span>Lapor Progress</span>
              </button>
            )}
            <button
              onClick={() => {
                setShowQuickMenu(false);
                setShowDocModal(true);
              }}
              className="p-2.5 rounded-xl bg-white hover:bg-[#FFF3EC] flex flex-col items-center gap-1 font-medium border border-[#ECEEF2]"
            >
              <FolderOpen className="w-4 h-4 text-[#F26B27]" />
              <span>Upload Dokumen</span>
            </button>
          </div>
        )}

        {/* 5 Tabs Navigation */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { key: 'chat', label: 'Chat', icon: MessageSquare },
            { key: 'tagihan', label: 'Tagihan', icon: Receipt },
            { key: 'belanja', label: 'Belanja', icon: ShoppingBag },
            { key: 'progress', label: 'Progress', icon: TrendingUp },
            { key: 'dokumen', label: 'Dokumen', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as TabKey)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#F26B27] text-white shadow-sm'
                    : 'bg-[#F8F9FA] text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* TAB 1: CHAT */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col">
          {pinnedMessages.length > 0 && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-2 text-xs text-amber-900">
              <Pin className="w-3.5 h-3.5 shrink-0 text-amber-600" />
              <span className="truncate font-medium">
                Disematkan: {pinnedMessages[pinnedMessages.length - 1].content}
              </span>
            </div>
          )}

          <div className="flex-1 p-4 space-y-3 overflow-y-auto pb-28">
            {messages.map((m) => {
              const isMe = m.senderId === user?.id;
              const repliedMsg = m.replyToId
                ? messages.find((x) => x.id === m.replyToId)
                : null;
              const isHighlighted = highlightedMsgId === m.id;
              const offset = swipeMsgId === m.id ? swipeX : 0;
              return (
                <div
                  key={m.id}
                  id={`msg-${m.id}`}
                  onTouchStart={(e) => handleBubbleTouchStart(m.id, e)}
                  onTouchMove={(e) => handleBubbleTouchMove(m.id, e)}
                  onTouchEnd={() => handleBubbleTouchEnd(m)}
                  className={`relative flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                >
                  {offset > 8 && (
                    <div
                      className="absolute left-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#FFF3EC] text-[#F26B27] flex items-center justify-center shadow-sm"
                      style={{ opacity: Math.min(1, offset / 42) }}
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div
                    style={{
                      transform: offset > 0 ? `translateX(${offset}px)` : undefined,
                    }}
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 border transition-transform ${
                      isMe
                        ? 'bg-[#F26B27] text-white border-[#F26B27]'
                        : 'bg-white text-[#111827] border-[#ECEEF2]'
                    } ${isHighlighted ? 'ring-2 ring-[#111827]/40 scale-[1.01]' : ''}`}
                  >
                    {!isMe && (
                      <div className="text-[11px] font-semibold text-[#F26B27] mb-0.5">
                        {m.senderName}
                      </div>
                    )}
                    {m.replyToId && (() => {
                      const isRepliedImage = Boolean(
                        repliedMsg?.attachmentUrl &&
                          (/\.(png|jpe?g|webp|gif)$/i.test(
                            repliedMsg.attachmentName || repliedMsg.attachmentUrl
                          ) ||
                            repliedMsg.messageType === 'image')
                      );
                      return (
                        <button
                          type="button"
                          onClick={() => jumpToMessage(m.replyToId!)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-xl mb-1.5 border-l-[3px] flex items-center justify-between gap-2.5 transition-colors ${
                            isMe
                              ? 'bg-black/15 border-white/90 text-white hover:bg-black/20'
                              : 'bg-[#F8F9FA] border-[#F26B27] text-[#111827] hover:bg-[#ECEEF2]/70'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-[11px] font-bold truncate ${
                                isMe ? 'text-white' : 'text-[#F26B27]'
                              }`}
                            >
                              {repliedMsg ? repliedMsg.senderName : 'Pesan'}
                            </div>
                            {!isRepliedImage && (
                              <div
                                className={`text-[11px] truncate max-w-[220px] ${
                                  isMe ? 'text-white/85' : 'text-[#6B7280]'
                                }`}
                              >
                                {repliedMsg
                                  ? repliedMsg.content || repliedMsg.attachmentName || 'Lampiran'
                                  : 'Pesan sebelumnya'}
                              </div>
                            )}
                          </div>
                          {isRepliedImage && repliedMsg?.attachmentUrl && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={repliedMsg.attachmentUrl}
                              alt={repliedMsg.attachmentName || 'Gambar'}
                              className="w-10 h-10 rounded-lg object-cover shrink-0 border border-black/10"
                            />
                          )}
                        </button>
                      );
                    })()}
                    {m.attachmentUrl && (
                      /\.(png|jpe?g|webp|gif)$/i.test(m.attachmentName || m.attachmentUrl) ||
                      m.messageType === 'image' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFile({
                              url: m.attachmentUrl!,
                              name: m.attachmentName || 'Gambar',
                              isImage: true,
                            })
                          }
                          className="block mb-1.5 text-left"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={m.attachmentUrl}
                            alt=""
                            className="rounded-xl max-h-64 w-auto object-cover border border-black/10"
                          />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFile({
                              url: m.attachmentUrl!,
                              name: m.attachmentName || 'Dokumen',
                              isImage: false,
                            })
                          }
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl mb-1.5 text-xs font-medium ${
                            isMe
                              ? 'bg-white/15 text-white hover:bg-white/25'
                              : 'bg-[#F8F9FA] text-[#111827] border border-[#ECEEF2] hover:bg-slate-100'
                          }`}
                        >
                          <FileText className="w-4 h-4 shrink-0" />
                          <span className="truncate max-w-[200px]">{m.attachmentName || 'Dokumen'}</span>
                          <Download className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      )
                    )}
                    {m.content && m.content.trim().length > 0 && (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{m.content}</p>
                    )}
                    <div
                      className={`mt-1 flex items-center justify-end gap-2 text-[10px] ${
                        isMe ? 'text-white/75' : 'text-[#64748B]'
                      }`}
                    >
                      <span>{formatTimeShort(m.createdAt)}</span>
                      {m.isPinned && <Pin className="w-3 h-3" />}
                    </div>
                  </div>
                  {/* Quick convert actions */}
                  <div className="flex items-center gap-2 mt-1 px-1 text-[11px] text-[#6B7280]">
                    <button
                      onClick={() => {
                        setReplyTo(m);
                        setTimeout(() => chatInputRef.current?.focus(), 50);
                      }}
                      className="hover:text-[#F26B27]"
                    >
                      Balas
                    </button>
                    <button onClick={() => togglePin(m)} className="hover:text-[#F26B27]">
                      {m.isPinned ? 'Lepas Pin' : 'Sematkan'}
                    </button>
                    {canRequestExpense && (
                      <button
                        onClick={() => {
                          setExpTitle(m.content.slice(0, 80));
                          setShowExpenseModal(true);
                        }}
                        className="hover:text-[#F26B27]"
                      >
                        + Transaksi
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="fixed bottom-0 left-0 right-0 lg:left-64 bg-white border-t border-[#ECEEF2] p-3 z-20"
          >
            {replyTo && (() => {
              const isReplyToImage = Boolean(
                replyTo.attachmentUrl &&
                  (/\.(png|jpe?g|webp|gif)$/i.test(
                    replyTo.attachmentName || replyTo.attachmentUrl
                  ) ||
                    replyTo.messageType === 'image')
              );
              return (
                <div className="flex items-center justify-between gap-2.5 bg-[#F8F9FA] border-l-4 border-[#F26B27] px-3 py-2 rounded-xl mb-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#F26B27] truncate">{replyTo.senderName}</div>
                    {!isReplyToImage && (
                      <div className="text-[#6B7280] truncate">
                        {replyTo.content || replyTo.attachmentName || 'Lampiran'}
                      </div>
                    )}
                  </div>
                  {isReplyToImage && replyTo.attachmentUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={replyTo.attachmentUrl}
                      alt={replyTo.attachmentName || 'Gambar'}
                      className="w-10 h-10 rounded-lg object-cover shrink-0 border border-[#ECEEF2]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setReplyTo(null)}
                    className="p-1 rounded-lg hover:bg-[#ECEEF2] text-[#6B7280] shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })()}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDocModal(true)}
                className="p-2.5 rounded-xl border border-[#ECEEF2] text-[#6B7280] hover:text-[#F26B27]"
                title="Kirim Dokumen / Gambar"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <input
                ref={chatInputRef}
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Tulis pesan di ruang project..."
                className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2] focus:outline-none focus:border-[#F26B27]"
              />
              <button
                type="submit"
                disabled={sendingChat}
                className="p-2.5 rounded-xl bg-[#F26B27] text-white hover:bg-[#D95B1C] disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: TAGIHAN */}
      {activeTab === 'tagihan' && (
        <div className="p-4 space-y-3">
          {!['owner', 'finance', 'pm'].includes(user?.role || '') ? (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 text-center">
              <p className="text-sm font-semibold text-[#0F172A]">Akses Terbatas</p>
              <p className="text-xs text-[#64748B] mt-1">
                Informasi tagihan klien hanya dapat diakses oleh Owner, Finance, dan Project Manager.
              </p>
            </div>
          ) : invoices.length === 0 ? (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 text-center text-xs text-[#64748B]">
              Belum ada tagihan untuk project ini.
            </div>
          ) : (
            invoices.map((inv) => (
              <div
                key={inv.id}
                className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium text-[#64748B]">
                      {inv.invoiceNumber}
                    </div>
                    <h3 className="text-sm font-bold text-[#0F172A]">{inv.title}</h3>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                      inv.status === 'lunas'
                        ? 'bg-emerald-100 text-emerald-700'
                        : inv.status === 'terlambat'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {inv.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E5E7EB]">
                  <span className="text-[#64748B]">Jatuh tempo: {formatDateID(inv.dueDate)}</span>
                  <span className="font-bold text-[#0F172A]">{formatRupiah(inv.totalAmount)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: BELANJA */}
      {activeTab === 'belanja' && (
        <div className="p-4 space-y-4">
          {budgetInfo && (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4">
              <div className="text-xs text-[#64748B] font-medium mb-2">Ringkasan Anggaran Project</div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-[#64748B]">Anggaran Aktif</div>
                  <div className="text-sm font-bold text-[#0F172A]">
                    {formatRupiah(budgetInfo.totalAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Sisa Anggaran</div>
                  <div
                    className={`text-sm font-bold ${
                      budgetInfo.remainingBudget < 0 ? 'text-red-600' : 'text-[#0F766E]'
                    }`}
                  >
                    {formatRupiah(budgetInfo.remainingBudget)}
                  </div>
                </div>
              </div>
              {budgetInfo.pendingRequestsTotal > 0 && (
                <div className="mt-2.5 pt-2 border-t border-[#E5E7EB] text-[11px] text-amber-700">
                  Pengajuan belum direalisasikan: {formatRupiah(budgetInfo.pendingRequestsTotal)}
                </div>
              )}
            </div>
          )}

          {canRequestExpense && (
            <button
              onClick={() => setShowExpenseModal(true)}
              className="w-full py-2.5 rounded-2xl bg-[#F26B27] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#D95B1C]"
            >
              <Plus className="w-4 h-4" />
              <span>Ajukan Pembelian / Pengeluaran</span>
            </button>
          )}

          <div>
            <h3 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider mb-2">
              Pengajuan Pengeluaran ({requests.length})
            </h3>
            <div className="space-y-2.5">
              {requests.length === 0 ? (
                <div className="bg-white border border-[#E5E7EB] rounded-2xl p-4 text-center text-xs text-[#64748B]">
                  Belum ada pengajuan pengeluaran.
                </div>
              ) : (
                requests.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-[#64748B]">
                          {r.requestNumber} · {r.requesterName}
                        </div>
                        <div className="text-sm font-bold text-[#0F172A]">{r.title}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          r.approvalStatus === 'disetujui'
                            ? 'bg-emerald-100 text-emerald-700'
                            : r.approvalStatus === 'ditolak'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.approvalStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                    {r.rejectionReason && (
                      <div className="text-[11px] text-red-600 bg-red-50 p-2 rounded-xl">
                        Alasan ditolak: {r.rejectionReason}
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#E5E7EB]">
                      <span className="text-[#64748B]">
                        Status bayar: {r.paymentStatus === 'sudah_dibayar' ? 'Sudah dibayar' : 'Belum dibayar'}
                      </span>
                      <span className="font-bold text-[#0F172A]">
                        {formatRupiah(r.estimatedAmount)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {user?.role !== 'staff' && (
            <div>
              <h3 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider mb-2">
                Realisasi Belanja ({expenses.length})
              </h3>
              <div className="space-y-2.5">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#64748B]">
                        {exp.transactionNumber} · {exp.category}
                      </div>
                      <div className="text-sm font-semibold text-[#0F172A] truncate">
                        {exp.title}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {exp.supplierName || '-'} · {formatDateID(exp.expenseDate)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-[#0F172A]">
                        {formatRupiah(exp.amount)}
                      </div>
                      <span className="text-[10px] text-emerald-700 font-medium">
                        Terverifikasi
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PROGRESS */}
      {activeTab === 'progress' && (
        <div className="p-4 space-y-4">
          <div className="bg-white border border-[#ECEEF2] rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#6B7280]">Progress Keseluruhan (Berbobot)</span>
              <span className="text-lg font-bold text-[#F26B27]">{project.progress}%</span>
            </div>
            <div className="w-full h-3 bg-striped-orange rounded-full overflow-hidden">
              <div
                className="h-full bg-[#F26B27] rounded-full transition-all"
                style={{ width: `${project.progress}%` }}
              />
            </div>
          </div>

          {canUpdateProgress && (
            <button
              onClick={() => setShowProgressModal(true)}
              className="w-full py-2.5 rounded-2xl bg-[#F26B27] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#D95B1C]"
            >
              <Plus className="w-4 h-4" />
              <span>Kirim Laporan Progress Harian</span>
            </button>
          )}

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">
              Tahapan Pekerjaan
            </h3>
            {tasks.map((t) => (
              <div
                key={t.id}
                className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-[#0F766E] font-medium">
                      {t.stageName} · Bobot {t.weightPercent}%
                    </div>
                    <div className="text-sm font-bold text-[#0F172A]">{t.title}</div>
                  </div>
                  <span className="text-sm font-bold text-[#0F172A]">{t.progressPercent}%</span>
                </div>
                <div className="w-full h-2 bg-striped-orange rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#F26B27] rounded-full"
                    style={{ width: `${t.progressPercent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[#64748B] uppercase tracking-wider">
              Timeline Laporan Harian ({taskUpdates.length})
            </h3>
            {taskUpdates.map((u) => (
              <div
                key={u.id}
                className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F172A]">{u.reporterName}</span>
                  <span className="text-[#64748B]">{formatDateID(u.reportDate)}</span>
                </div>
                <p className="text-xs text-[#0F172A]">{u.notes}</p>
                <div className="text-[11px] text-[#0F766E] font-medium">
                  Capaian tahap: {u.progressPercent}%
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: DOKUMEN */}
      {activeTab === 'dokumen' && (
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {['Semua', ...DOC_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setDocFilter(cat)}
                  className={`shrink-0 px-3 py-1 rounded-full text-xs font-medium ${
                    docFilter === cat
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#0F172A]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => setShowDocModal(true)}
            className="w-full py-2.5 rounded-2xl bg-[#F26B27] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#D95B1C]"
          >
            <Plus className="w-4 h-4" />
            <span>Upload Dokumen</span>
          </button>

          <div className="space-y-2.5">
            {documents
              .filter((d) => docFilter === 'Semua' || d.category === docFilter)
              .map((doc) => (
                <div
                  key={doc.id}
                  className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#F4F6F8] text-[10px] font-semibold text-[#0F766E]">
                        {doc.category}
                      </span>
                      <span className="text-[10px] text-[#64748B]">v{doc.version}</span>
                    </div>
                    <div className="text-sm font-bold text-[#0F172A] truncate mt-1">
                      {doc.title}
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      {doc.uploaderName} · {formatDateID(doc.createdAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewFile({
                        url: doc.fileUrl,
                        name: doc.fileName || doc.title,
                        isImage: /\.(png|jpe?g|webp|gif)$/i.test(doc.fileName || doc.fileUrl),
                      })
                    }
                    className="p-2 rounded-xl border border-[#E5E7EB] text-[#0F766E] hover:bg-[#F4F6F8] shrink-0"
                    title="Lihat di Aplikasi"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* MODAL: Ajukan Pengeluaran */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[460px] bg-white rounded-t-2xl sm:rounded-2xl p-5 border border-[#E5E7EB]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#0F172A]">Ajukan Pembelian / Pengeluaran</h3>
              <button onClick={() => setShowExpenseModal(false)}>
                <X className="w-5 h-5 text-[#64748B]" />
              </button>
            </div>
            <form onSubmit={handleSubmitExpense} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nama Kebutuhan / Barang</label>
                <input
                  type="text"
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="Contoh: Pembelian Semen 30 Sak"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E5E7EB]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Kategori</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#E5E7EB] bg-white"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Estimasi Nominal (Rp)</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="1500000"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#E5E7EB]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Supplier (Opsional)</label>
                <input
                  type="text"
                  value={expSupplier}
                  onChange={(e) => setExpSupplier(e.target.value)}
                  placeholder="TB Sinar Jaya"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E5E7EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Catatan</label>
                <textarea
                  rows={2}
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E5E7EB]"
                />
              </div>
              <button
                type="submit"
                disabled={submittingExp}
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm"
              >
                {submittingExp ? 'Mengirim...' : 'Kirim Pengajuan ke Finance'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Update Progress */}
      {showProgressModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[460px] bg-white rounded-t-2xl sm:rounded-2xl p-5 border border-[#E5E7EB]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#0F172A]">Laporan Progress Harian</h3>
              <button onClick={() => setShowProgressModal(false)}>
                <X className="w-5 h-5 text-[#64748B]" />
              </button>
            </div>
            <form onSubmit={handleSubmitProgress} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Tahap Pekerjaan</label>
                <select
                  value={selectedTaskId}
                  onChange={(e) => {
                    setSelectedTaskId(e.target.value);
                    const found = tasks.find((t) => t.id === e.target.value);
                    if (found) setProgressPct(found.progressPercent);
                  }}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#E5E7EB] bg-white"
                >
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.stageName} — {t.title} ({t.weightPercent}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  Capaian Tahap Ini: {progressPct}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={progressPct}
                  onChange={(e) => setProgressPct(Number(e.target.value))}
                  className="w-full accent-[#0F766E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Catatan Pekerjaan</label>
                <textarea
                  required
                  rows={3}
                  value={progressNotes}
                  onChange={(e) => setProgressNotes(e.target.value)}
                  placeholder="Jelaskan pekerjaan yang diselesaikan hari ini..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#E5E7EB]"
                />
              </div>
              <button
                type="submit"
                disabled={submittingProg}
                className="w-full py-2.5 rounded-xl bg-[#F26B27] text-white font-semibold text-sm"
              >
                {submittingProg ? 'Menyimpan...' : 'Simpan Laporan Progress'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Upload Document / Kirim Gambar */}
      {showDocModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl p-5 border border-[#ECEEF2]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#111827]">Kirim Gambar / Dokumen</h3>
              <button onClick={() => setShowDocModal(false)}>
                <X className="w-5 h-5 text-[#6B7280]" />
              </button>
            </div>
            <form onSubmit={handleUploadDoc} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Pilih File (Gambar / PDF, maks 10MB)</label>
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                  required
                  onChange={(e) => {
                    setDocFile(e.target.files?.[0] || null);
                    setDocError('');
                  }}
                  className="w-full text-xs text-[#6B7280]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Pesan / Caption Chat (Opsional)</label>
                <input
                  type="text"
                  value={docCaption}
                  onChange={(e) => setDocCaption(e.target.value)}
                  placeholder="Tulis pesan untuk gambar ini (kosongkan jika gambar saja)..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#ECEEF2] focus:outline-none focus:border-[#F26B27]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium mb-1">Judul Dokumen (Opsional)</label>
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Otomatis dari file"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kategori</label>
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#ECEEF2] bg-white"
                  >
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              {docError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {docError}
                </div>
              )}
              <button
                type="submit"
                disabled={uploadingDoc}
                className="w-full py-2.5 rounded-xl bg-[#F26B27] hover:bg-[#D95B1C] text-white font-semibold text-sm disabled:opacity-60"
              >
                {uploadingDoc ? 'Mengunggah...' : 'Upload Dokumen'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Project Members */}
      {showMemberModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[460px] bg-white rounded-t-2xl sm:rounded-2xl p-5 border border-[#E5E7EB] max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#0F172A]">Anggota Project ({members.length})</h3>
              <button onClick={() => setShowMemberModal(false)}>
                <X className="w-5 h-5 text-[#64748B]" />
              </button>
            </div>
            <div className="space-y-2 mb-4">
              {members.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F8F9FA] border border-[#ECEEF2] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#111827] truncate">{m.user?.fullName || m.userId}</div>
                    <div className="text-[#6B7280] truncate">{m.user?.email}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#ECEEF2] font-medium uppercase text-[10px]">
                      {m.projectRole}
                    </span>
                    {canManageMembers && m.userId !== user?.id && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m.userId, m.user?.fullName || m.userId)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                        title="Hapus Anggota"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {canManageMembers && (
              <div className="pt-3 border-t border-[#ECEEF2] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#111827]">Tambah Anggota</div>
                  {user?.role === 'owner' && (
                    <div className="flex items-center gap-1 bg-[#F8F9FA] p-0.5 rounded-full border border-[#ECEEF2] text-[10px]">
                      <button
                        type="button"
                        onClick={() => {
                          setMemberMode('existing');
                          setUserFormError('');
                        }}
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          memberMode === 'existing' ? 'bg-[#111827] text-white' : 'text-[#6B7280]'
                        }`}
                      >
                        Daftar Akun
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMemberMode('new');
                          setUserFormError('');
                        }}
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          memberMode === 'new' ? 'bg-[#F26B27] text-white' : 'text-[#6B7280]'
                        }`}
                      >
                        + Akun Baru
                      </button>
                    </div>
                  )}
                </div>

                {userFormError && (
                  <div className="p-2 rounded-xl bg-red-50 text-[11px] text-red-700">
                    {userFormError}
                  </div>
                )}

                {memberMode === 'existing' ? (
                  <form onSubmit={handleInviteMember} className="space-y-2.5">
                    <select
                      value={inviteUserId}
                      onChange={(e) => setInviteUserId(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#ECEEF2] bg-white"
                    >
                      <option value="">-- Pilih Pengguna --</option>
                      {allUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.roleLabel})
                        </option>
                      ))}
                    </select>
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#ECEEF2] bg-white"
                    >
                      <option value="pm">Project Manager</option>
                      <option value="supervisor">Supervisor / Mandor</option>
                      <option value="procurement">Procurement / Logistik</option>
                      <option value="staff">Staff / Worker</option>
                    </select>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-xl bg-[#F26B27] hover:bg-[#D95B1C] text-white text-xs font-semibold transition-colors"
                    >
                      Tambahkan ke Project
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleCreateNewUserAndAdd} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      placeholder="Nama Lengkap (misal: Joko Susilo)"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#ECEEF2] bg-white"
                    />
                    <input
                      type="email"
                      required
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="Email (misal: joko@projekroom.id)"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-[#ECEEF2] bg-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        placeholder="Kata Sandi"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-[#ECEEF2] bg-white"
                      />
                      <select
                        value={newUserRole}
                        onChange={(e) => setNewUserRole(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-[#ECEEF2] bg-white"
                      >
                        <option value="pm">Project Manager</option>
                        <option value="supervisor">Supervisor / Mandor</option>
                        <option value="procurement">Procurement / Logistik</option>
                        <option value="staff">Staff / Worker</option>
                        <option value="finance">Finance</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-xl bg-[#F26B27] hover:bg-[#D95B1C] text-white text-xs font-semibold transition-colors"
                    >
                      Buat Akun & Masukkan ke Project
                    </button>
                  </form>
                )}
              </div>
            )}
            {canDeleteProject && (
              <div className="mt-4 pt-3 border-t border-[#ECEEF2]">
                <button
                  type="button"
                  onClick={handleDeleteProject}
                  className="w-full py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Project Ini</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {/* IN-APP MEDIA / DOCUMENT VIEWER (WA-style, stays inside app) */}
      {previewFile && (
        <div className="fixed inset-0 bg-black/90 z-[80] flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 bg-black/60 text-white border-b border-white/10">
            <div className="text-sm font-semibold truncate pr-3">{previewFile.name}</div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={previewFile.url}
                download={previewFile.name}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                title="Unduh"
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                title="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 flex items-center justify-center p-3 overflow-auto">
            {previewFile.isImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewFile.url}
                alt=""
                className="max-h-full max-w-full object-contain rounded-xl"
              />
            ) : (
              <div className="w-full h-full max-w-3xl bg-white rounded-2xl overflow-hidden flex flex-col">
                <iframe
                  src={previewFile.url}
                  title={previewFile.name}
                  className="w-full flex-1 border-0"
                />
                <div className="p-3 bg-[#F8F9FA] border-t border-[#ECEEF2] flex items-center justify-between">
                  <span className="text-xs text-[#64748B] truncate pr-2">{previewFile.name}</span>
                  <a
                    href={previewFile.url}
                    download={previewFile.name}
                    className="px-3 py-1.5 rounded-xl bg-[#F26B27] text-white text-xs font-semibold shrink-0"
                  >
                    Unduh File
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
