import { useMemo, useState } from 'react';
import { Pressable, SectionList, TextInput, View } from 'react-native';
import { TYPES, WDS, MSHORT, key, fromKey, addDays, today0, wdIdx, fmtMin, at, rel, isPoint, occurrences, alarmsOf, alarmsLabel, isCancelled, hpStatusLabel, searchEvents, holidayOf, dayDiff } from '../core';
import { catInk, liveBg, tint, useTheme } from '../theme';
import { useStore } from '../store';
import { Icon, IconBtn, T, inputStyle } from '../ui';
import { QuickAdd, useNow } from './TodayScreen';

export default function AgendaScreen({ onOpen }) {
  const t = useTheme();
  const { events, hidden } = useStore();
  const now = useNow(30000);
  const tk = key(today0());
  // null : liste normale ; texte : recherche en cours.
  const [q, setQ] = useState(null);
  const searching = !!q?.trim();
  const sections = useMemo(() => {
    const d = today0();
    const list = searching ? searchEvents(events, q) : occurrences(events, d, addDays(d, 35), hidden);
    const m = new Map();
    list.forEach((o) => { if (!m.has(o.date)) m.set(o.date, []); m.get(o.date).push(o); });
    return [...m.entries()].map(([k, data]) => ({ key: k, data }));
  }, [events, hidden, q, searching]);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(o) => o.oid}
      stickySectionHeadersEnabled
      contentContainerStyle={{ paddingBottom: 140 }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T weight="display" size={20} style={{ flex: 1, textTransform: 'uppercase', letterSpacing: -0.4 }}>{q == null ? <>Agenda <T weight="display" size={20} muted>5 semaines</T></> : 'Rechercher'}</T>
            <IconBtn name={q == null ? 'search' : 'x'} label={q == null ? 'Rechercher' : 'Fermer la recherche'} size={38} onPress={() => setQ(q == null ? '' : null)} />
          </View>
          {q == null ? <QuickAdd onCreated={(ev) => onOpen(ev, ev.date)} /> : (
            <TextInput autoFocus value={q} onChangeText={setQ} returnKeyType="search" autoCorrect={false} placeholder="Cours, salle, enseignant, note" placeholderTextColor={t.muted} accessibilityLabel="Rechercher" style={inputStyle(t)} />
          )}
        </View>
      }
      ListEmptyComponent={
        <View style={{ padding: 40, alignItems: 'center', gap: 6 }}>
          <T weight="display" size={18} style={{ textTransform: 'uppercase' }}>{searching ? 'Aucun résultat' : 'Rien de prévu'}</T>
          <T muted style={{ textAlign: 'center' }}>{searching ? 'Essaie un autre mot : intitulé, salle, enseignant ou note.' : "Ajoute un cours, une SAÉ ou un rendu avec le bouton + ou l'ajout rapide."}</T>
        </View>
      }
      renderSectionHeader={({ section }) => {
        const d = fromKey(section.key), today = section.key === tk;
        return (
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 16, paddingVertical: 8, backgroundColor: t.bg }}>
            <T weight="display" size={28} color={today ? t.accentText : t.ink} style={{ letterSpacing: -1 }}>{d.getDate()}</T>
            <T size={13} color={today ? t.accentText : t.muted}>{today ? "aujourd'hui" : `${WDS[wdIdx(d)]} ${MSHORT[d.getMonth()]}${d.getFullYear() !== today0().getFullYear() ? ` ${d.getFullYear()}` : ''}`}</T>
            {holidayOf(section.key) ? <T size={12.5} color={t.accentText}>{holidayOf(section.key)}</T> : null}
          </View>
        );
      }}
      renderItem={({ item: o }) => {
        const ev = o.ev, st = at(o.date, o.s).getTime(), en = at(o.date, o.e).getTime();
        const off = isCancelled(ev);
        let cd = '';
        if (off) cd = hpStatusLabel(ev).toLowerCase();
        else if (ev.done) cd = 'terminé';
        else if (o.allDay) cd = ev.endDate > ev.date ? `jour ${o.day + 1} sur ${dayDiff(ev.date, ev.endDate) + 1}` : '';
        else if (now < st && st - now < 7 * 864e5) cd = `dans ${rel(st - now)}`;
        else if (now >= st && now < en) cd = 'en cours';
        const c = t.cat[ev.type];
        return (
          <Pressable onPress={() => onOpen(ev, o.date)} style={({ pressed }) => ({ marginHorizontal: 10, marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 7, backgroundColor: isPoint(o) ? t.surface : tint(c, ev.done || off ? t.mixPast : t.mix, t.surface), borderWidth: isPoint(o) ? 1 : 0, borderColor: t.line, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ width: 50 }}>
              <T weight="mono" size={13} color={catInk(t, c)}>{o.allDay ? 'Jour' : fmtMin(o.s)}</T>
              <T weight="mono" muted size={11}>{o.allDay ? 'entier' : isPoint(o) ? 'limite' : fmtMin(o.e)}</T>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <T weight="bodySemi" size={14.5} numberOfLines={1} style={ev.done || off ? { textDecorationLine: 'line-through', color: t.muted } : null}>{ev.title}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <T muted size={12}>{TYPES[ev.type].label}{ev.source === 'hp' ? ', Hyperplanning' : ''}</T>
                {ev.location ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon name="map-pin" size={11} color={t.muted} /><T muted size={12}>{ev.location}</T></View> : null}
                {!off && alarmsOf(ev).length ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon name="bell" size={11} color={t.muted} /><T muted size={12}>{alarmsLabel(ev)}</T></View> : null}
              </View>
            </View>
            {cd ? (
              <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 5, backgroundColor: cd === 'en cours' ? liveBg(t, c) : t.surface }}>
                <T weight="mono" size={11} color={cd === 'en cours' ? t.onLive : off ? t.danger : catInk(t, c)}>{cd}</T>
              </View>
            ) : null}
          </Pressable>
        );
      }}
    />
  );
}
