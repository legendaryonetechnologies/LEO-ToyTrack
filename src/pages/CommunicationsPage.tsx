import React, { useState } from 'react';
import { MessageSquareText, Copy, CheckCircle2, ShieldAlert, Send } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatDateTime } from '../lib/utils';
import { PageHeader, StatusBadge } from '../components/shared/SharedWidgets';
import { Badge, Button, Card, Field, Input, Select, Textarea } from '../components/ui/primitives';

export function CommunicationsPage() {
  const { data, activeBranchId, logSimulatedMessage, markMessageSimulatedSent, pushToast } = useAppStore();

  const [memberId, setMemberId] = useState(data.members[0]?.id ?? '');
  const [templateId, setTemplateId] = useState(data.templates[0]?.id ?? '');
  const [reference, setReference] = useState('RNT-1001');
  const [channel, setChannel] = useState<'whatsapp_demo' | 'local_reminder'>('whatsapp_demo');
  const [customBody, setCustomBody] = useState('');

  const selectedMember = data.members.find((m) => m.id === memberId);
  const selectedTemplate = data.templates.find((t) => t.id === templateId);

  const renderedBody =
    customBody ||
    (selectedTemplate?.body ?? '')
      .replace('{{memberAlias}}', selectedMember?.alias ?? 'Member')
      .replace('{{reference}}', reference)
      .replace('{{item}}', 'Toy Asset')
      .replace('{{date}}', selectedMember?.renewalDate ?? 'upcoming date')
      .replace('{{status}}', 'Updated');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = logSimulatedMessage({
      branchId: selectedMember?.branchId ?? (activeBranchId === 'all' ? data.branches[0].id : activeBranchId),
      recipientAlias: selectedMember?.alias ?? 'Member',
      memberId: selectedMember?.id,
      templateTitle: selectedTemplate?.title ?? 'Custom Demo Note',
      messageBody: renderedBody,
      channel,
      status: 'draft',
      linkedRef: reference,
    });
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Consent check blocked', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Simulated draft saved locally', message: 'No external message was sent.' });
    setCustomBody('');
  };

  const copyPreview = async () => {
    try {
      await navigator.clipboard.writeText(renderedBody);
      pushToast({ type: 'success', title: 'Copied preview text to clipboard' });
    } catch {
      pushToast({ type: 'info', title: 'Select text to copy manually' });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Communications Demo Workspace"
        subtitle="WhatsApp notification demo draft preview — completely local, zero external delivery, respects member consent & opt-out."
      />

      <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/25 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-950 dark:text-amber-200">
        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
        <span>
          <strong>Simulated local reminders only:</strong> No WhatsApp API, SMS gateway, or external communication service is connected.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 p-5">
          <h2 className="text-sm font-bold mb-3 flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-sky-600" /> Draft Preview Composer
          </h2>
          <form onSubmit={handleSave} className="space-y-3">
            <Field label="Recipient (Adult Member Alias)">
              <Select value={memberId} onChange={(e) => { setMemberId(e.target.value); setCustomBody(''); }}>
                {data.members.filter((m) => m.status !== 'archived').map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.alias} {m.optedOut ? '(OPTED OUT)' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            {selectedMember?.optedOut && (
              <p className="text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-900/20 rounded-lg px-3 py-2">
                This member has opted out of reminder notifications. Saving will be blocked by consent policy.
              </p>
            )}
            <Field label="Template">
              <Select value={templateId} onChange={(e) => { setTemplateId(e.target.value); setCustomBody(''); }}>
                {data.templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Linked Ref"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
              <Field label="Simulated Channel">
                <Select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)}>
                  <option value="whatsapp_demo">WhatsApp Demo</option>
                  <option value="local_reminder">Local Reminder</option>
                </Select>
              </Field>
            </div>
            <Field label="Editable Message Preview">
              <Textarea rows={4} value={renderedBody} onChange={(e) => setCustomBody(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={copyPreview}><Copy className="w-3.5 h-3.5" /> Copy Text</Button>
              <Button type="submit" variant="primary" size="sm"><Send className="w-3.5 h-3.5" /> Save Local Draft</Button>
            </div>
          </form>
        </Card>

        <Card className="lg:col-span-7 p-5 space-y-3">
          <h2 className="text-sm font-bold">Simulated Message Log ({data.messageLogs.length})</h2>
          <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
            {data.messageLogs.map((msg) => (
              <div key={msg.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {msg.recipientAlias} <span className="font-normal text-slate-400">• {msg.templateTitle}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="sky">{msg.channel === 'whatsapp_demo' ? 'WhatsApp Demo' : 'Local'}</Badge>
                    <StatusBadge status={msg.status} />
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-sky-50/60 dark:bg-slate-800/60 rounded-lg p-2.5">
                  {msg.messageBody}
                </p>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{formatDateTime(msg.createdAt)} • Ref: {msg.linkedRef || '—'}</span>
                  {msg.status === 'draft' && (
                    <Button
                      size="sm"
                      variant="butter"
                      onClick={() => {
                        markMessageSimulatedSent(msg.id);
                        pushToast({ type: 'info', title: 'Marked as simulated_sent locally' });
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Mark Simulated Sent
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
