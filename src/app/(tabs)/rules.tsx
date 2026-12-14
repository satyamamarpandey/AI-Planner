import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { PageHeader } from '../../components/PageHeader';
import { Check } from '../../components/tasks';
import { Btn, Chip, Empty, Field, Glass, IconBtn, Row, Screen, SectionHeader, Sheet, Txt } from '../../components/ui';
import { useT } from '../../i18n';
import { todayKey } from '../../lib/date';
import { RULE_IDEAS, ruleStreak } from '../../lib/life';
import { addRule, deleteRule, toggleRuleKept, updateRule } from '../../lib/lifeOps';
import { haptic } from '../../lib/tasks';
import type { Rule } from '../../lib/types';
import { EMPTY_LIST, useData } from '../../store/data';
import { radius, useTheme } from '../../theme';

const EMOJIS = ['✦', '📵', '💸', '🥗', '💧', '🚶', '🧠', '🛏️', '⏱️', '🙅', '📚', '🧘'];

export default function Rules() {
  const t = useT();
  const c = useTheme();
  const rules = useData((s) => s.data!.rules);
  const log = useData((s) => s.data!.rulesLog);
  const kept = (log[todayKey()] ?? EMPTY_LIST) as readonly string[];
  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState('✦');
  const [edit, setEdit] = useState<Rule | null>(null);
  const have = new Set(rules.map((r) => r.text.toLowerCase()));
  const ideas = RULE_IDEAS.filter(([, x]) => !have.has(x.toLowerCase()));
  const n = rules.filter((r) => kept.includes(r.id)).length;

  const add = () => {
    if (!text.trim()) return;
    addRule(text.trim(), emoji);
    haptic();
    setText('');
  };

  return (
    <Screen>
      <PageHeader title={t('rules')} sub={t('rulesSub')} />

      <Glass style={{ gap: 10 }}>
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          {EMOJIS.map((e) => (
            <Pressable
              key={e}
              onPress={() => setEmoji(e)}
              style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: e === emoji ? c.activeBg : c.card, borderWidth: 1, borderColor: c.border }}
            >
              <Text style={{ fontSize: 16, color: e === emoji ? c.onActive : c.text }}>{e}</Text>
            </Pressable>
          ))}
        </Row>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.inputBg, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, paddingLeft: 16, paddingRight: 6, paddingVertical: 5 }}>
          <Text style={{ fontSize: 16 }}>{emoji}</Text>
          <TextInput value={text} onChangeText={setText} placeholder={t('newRule')} placeholderTextColor={c.faint} style={{ flex: 1, minWidth: 0, color: c.text, fontSize: 15, minHeight: 40 }} onSubmitEditing={add} />
          <IconBtn name="arrow-up" size={18} active onPress={add} label={t('add')} />
        </View>
      </Glass>

      {rules.length === 0 ? (
        <Empty emoji="📜" text={t('noRules')} />
      ) : (
        <Glass style={{ gap: 2 }}>
          <SectionHeader title={t('keptCount', { a: n, b: rules.length })} />
          {rules.map((r) => {
            const ok = kept.includes(r.id);
            const streak = ruleStreak(log, r.id);
            return (
              <Pressable key={r.id} onPress={() => setEdit(r)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                <Check
                  done={ok}
                  onPress={() => {
                    haptic();
                    toggleRuleKept(r.id);
                  }}
                />
                <Text style={{ fontSize: 18 }}>{r.emoji}</Text>
                <Text style={{ flex: 1, color: c.text, fontSize: 15, fontWeight: '600' }}>{r.text}</Text>
                {streak > 0 ? <Txt v="caption">🔥 {streak}</Txt> : null}
              </Pressable>
            );
          })}
        </Glass>
      )}

      {ideas.length ? (
        <Glass style={{ gap: 8 }}>
          <SectionHeader title={t('ideas')} icon="💡" />
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {ideas.map(([e, x]) => (
              <Chip key={x} small icon={e} label={x} onPress={() => addRule(x, e)} />
            ))}
          </Row>
        </Glass>
      ) : null}

      {edit ? <RuleSheet r={edit} onClose={() => setEdit(null)} /> : null}
    </Screen>
  );
}

function RuleSheet({ r, onClose }: { r: Rule; onClose: () => void }) {
  const t = useT();
  const c = useTheme();
  const [text, setText] = useState(r.text);
  const [emoji, setEmoji] = useState(r.emoji);
  const save = () => {
    if (text.trim()) updateRule(r.id, { text: text.trim(), emoji });
    onClose();
  };
  return (
    <Sheet
      visible
      onClose={onClose}
      title={t('edit')}
      right={
        <IconBtn
          name="trash-outline"
          size={16}
          color={c.danger}
          style={{ marginRight: 8 }}
          label={t('delete')}
          onPress={() => {
            deleteRule(r.id);
            onClose();
          }}
        />
      }
    >
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        {EMOJIS.map((e) => (
          <Chip key={e} small label={e} active={e === emoji} onPress={() => setEmoji(e)} />
        ))}
      </Row>
      <Field label={t('ruleText')} value={text} onChangeText={setText} multiline />
      <Btn title={t('save')} icon="checkmark" onPress={save} />
    </Sheet>
  );
}
