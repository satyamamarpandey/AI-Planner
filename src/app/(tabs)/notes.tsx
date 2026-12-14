import { useMemo, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { MicButton } from '../../components/tasks';
import { Btn, Empty, Field, Glass, Icon, IconBtn, Row, Screen, Sheet, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { askCoach, hasAI, PROMPTS } from '../../lib/assistant';
import type { Note } from '../../lib/types';
import { useData } from '../../store/data';
import { toast } from '../../store/ui';
import { useTheme } from '../../theme';

export default function Notes() {
  const t = useT();
  const c = useTheme();
  const { width } = useWindowDimensions();
  const notes = useData((s) => s.data!.notes);
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return notes
      .filter((n) => !s || n.title.toLowerCase().includes(s) || n.body.toLowerCase().includes(s) || n.tags.some((g) => g.includes(s)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, q]);
  const cols = width >= 900 ? 3 : width >= 600 ? 2 : 1;

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="h1">{t('notes')}</Txt>
        <Btn small title={t('newNote')} icon="add" onPress={() => setEditing('new')} />
      </Row>
      <Field value={q} onChangeText={setQ} placeholder={t('search')} right={<Icon name="search" size={16} color={c.sub} />} />
      {list.length === 0 ? <Empty emoji="📝" text={t('noNotes')} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {list.map((n) => (
          <View key={n.id} style={{ width: cols === 1 ? '100%' : cols === 2 ? '48.5%' : '32%' }}>
            <Glass onPress={() => setEditing(n.id)} style={{ gap: 6, minHeight: 110 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt v="h3" numberOfLines={1} style={{ flex: 1 }}>
                  {n.title || n.body.split('\n')[0] || '…'}
                </Txt>
                {n.pinned ? <Text>📌</Text> : null}
              </Row>
              <Txt v="sub" numberOfLines={4}>
                {n.body}
              </Txt>
              <Txt v="caption">{new Date(n.updatedAt).toLocaleDateString(t.language.intl, { day: 'numeric', month: 'short' })}</Txt>
            </Glass>
          </View>
        ))}
      </View>
      {editing ? <NoteEditor id={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} /> : null}
    </Screen>
  );
}

function NoteEditor({ id, onClose }: { id?: string; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const existing = useData((s) => (id ? s.data!.notes.find((n) => n.id === id) : undefined));
  const upsert = useData((s) => s.upsertNote);
  const del = useData((s) => s.deleteNote);
  const [n, setN] = useState<Partial<Note>>(existing ?? { title: '', body: '', pinned: false, tags: [] });
  const [ai, setAi] = useState<string | null>(null);
  const [busy, setBusy] = useState<'sum' | 'tasks' | null>(null);

  const save = () => {
    if ((n.title ?? '').trim() || (n.body ?? '').trim()) {
      const tags = Array.from(new Set(((n.body ?? '') + ' ' + (n.title ?? '')).match(/#[\p{L}\p{N}_-]+/gu) ?? [])).map((x) => x.slice(1).toLowerCase());
      upsert({ ...n, id: existing?.id, tags });
    }
    onClose();
  };

  const run = async (kind: 'sum' | 'tasks') => {
    if (!(await hasAI())) return toast(t('aiNotSet'));
    setBusy(kind);
    try {
      const prompt = kind === 'sum' ? PROMPTS.summarize(n.title ?? '', n.body ?? '') : PROMPTS.noteToTasks(n.title ?? '', n.body ?? '');
      const r = await askCoach('planner', [{ role: 'user', text: prompt }]);
      if (kind === 'sum') setAi(r.reply);
      else toast(r.applied.length ? r.applied.join('\n') : r.reply);
    } catch (e: any) {
      toast(e?.message ?? t('error'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      visible
      onClose={save}
      title={existing ? t('edit') : t('newNote')}
      right={
        <Row gap={8} style={{ marginRight: 8 }}>
          <IconBtn name={n.pinned ? 'pin' : 'pin-outline'} size={16} active={n.pinned} onPress={() => setN({ ...n, pinned: !n.pinned })} label={n.pinned ? t('unpin') : t('pin')} />
          {existing ? <IconBtn name="trash-outline" size={16} color={c.danger} onPress={() => { del(existing.id); onClose(); }} label={t('delete')} /> : null}
        </Row>
      }>
      <Field value={n.title} onChangeText={(v) => setN({ ...n, title: v })} placeholder={t('title')} style={{ fontSize: 18, fontWeight: '700' }} />
      <Field value={n.body} onChangeText={(v) => setN({ ...n, body: v })} placeholder={t('notePlaceholder')} multiline style={{ minHeight: 220, textAlignVertical: 'top' }} autoFocus={!existing} />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <MicButton onText={(s) => setN((x) => ({ ...x, body: x.body ? `${x.body} ${s}` : s }))} />
        <Btn small kind="soft" title={t('summarize')} icon="sparkles-outline" loading={busy === 'sum'} onPress={() => run('sum')} />
        <Btn small kind="soft" title={t('toTasks')} icon="checkbox-outline" loading={busy === 'tasks'} onPress={() => run('tasks')} />
      </Row>
      {ai ? (
        <Glass strong style={{ gap: 8 }}>
          <Txt v="label">✨ {t('aiSummary')}</Txt>
          <Txt>{ai}</Txt>
          <Pressable onPress={() => { setN((x) => ({ ...x, body: `${x.body}\n\n— ✨ —\n${ai}` })); setAi(null); }}>
            <Txt color={c.accent}>+ {t('add')}</Txt>
          </Pressable>
        </Glass>
      ) : null}
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}
