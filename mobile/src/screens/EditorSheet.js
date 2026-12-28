import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { TYPES, ALARMS, MAX_ALARMS, alarmsOf, toggleAlarm, defaultAlarms, MSHORT, WDS, key, fromKey, addDays, wdIdx, toMin, fmtMin, uid, niceDate, validateEvent, isCancelled, hpStatusLabel, REPEATS, isRepeating, isAllDay, timeLabel, repeatLabel, editSeries, cutSeries, duplicate, conflicts, linkOf } from '../core';
import { fonts, tint, useTheme } from '../theme';
import { useStore } from '../store';
import { Button, Chip, Field, Icon, IconBtn, Sheet, T, Toggle, inputStyle, tap, thud, useToast } from '../ui';

function PickerField({ mode, value, onChange, disabled, label }) {
  const t = useTheme();
  const asDate = mode === 'date' ? fromKey(value) : (() => { const d = new Date(); d.setHours(Math.floor(toMin(value) / 60), toMin(value) % 60, 0, 0); return d; })();
  const fmt = mode === 'date' ? (() => { const d = fromKey(value); return `${WDS[wdIdx(d)]} ${d.getDate()} ${MSHORT[d.getMonth()]}`; })() : value;
  const apply = (d) => onChange(mode === 'date' ? key(d) : fmtMin(d.getHours() * 60 + d.getMinutes()));
  if (Platform.OS === 'ios') {
    return <DateTimePicker value={asDate} mode={mode} display="compact" locale="fr-FR" disabled={disabled} onChange={(_, d) => d && apply(d)} />;
  }
  return (
    <Pressable
      disabled={disabled}
      accessibilityLabel={label}
      onPress={() => { tap(); DateTimePickerAndroid.open({ value: asDate, mode, is24Hour: true, onChange: (e, d) => { if (e.type === 'set' && d) apply(d); } }); }}
      style={[inputStyle(t), { justifyContent: 'center', opacity: disabled ? 0.55 : 1 }]}
    >
      <T size={15}>{fmt}</T>
    </Pressable>
  );
}

/** Création et modification d'un événement. `target` : { ev, occDate } ou { pre: {date,s,e} }. */
export default function EditorSheet({ target, onClose }) {
  const t = useTheme();
  const { sync, prefs, setPref, events } = useStore();
  const toast = useToast();
  const [ev, setEv] = useState(null);
  const [alarmTouched, setAlarmTouched] = useState(false);
  const [err, setErr] = useState('');
  // Série : 'edit' ou 'delete' tant qu'on demande quelles séances sont concernées.
  const [ask, setAsk] = useState(null);

  useEffect(() => {
    if (!target) return;
    setErr(''); setAsk(null);
    if (target.ev) {
      // Pour une série, on part de la séance touchée et non de la toute première.
      setEv({ ...target.ev, alarms: alarmsOf(target.ev), allDay: isAllDay(target.ev), date: isRepeating(target.ev) && target.occDate ? target.occDate : target.ev.date });
      setAlarmTouched(true); return;
    }
    const type = prefs.lastType || 'cours';
    const p = target.pre;
    setEv({ id: uid(), title: '', type, date: p.date, start: fmtMin(p.s), end: fmtMin(Math.min(p.e, 1439)), location: '', notes: '', alarms: defaultAlarms(type), repeat: 'none', until: '', skip: [], done: false, allDay: false, endDate: '', isNew: true });
    setAlarmTouched(false);
  }, [target]);

  if (!target || !ev) return null;
  const hp = ev.source === 'hp';
  const point = ev.type === 'rendu';
  const set = (patch) => setEv((e) => ({ ...e, ...patch }));
  const setType = (type) => set({ type, ...(alarmTouched ? {} : { alarms: defaultAlarms(type) }), ...(type === 'rendu' ? {} : toMin(ev.end) <= toMin(ev.start) ? { end: fmtMin(Math.min(toMin(ev.start) + 60, 1439)) } : {}) });

  const allDay = !point && ev.allDay, repeating = isRepeating(ev);
  const clash = hp ? [] : conflicts(events, { ...ev, allDay });
  const link = linkOf(ev);

  const save = (scope) => {
    const out = {
      ...ev, title: ev.title.trim(), end: point ? ev.start : ev.end, until: repeating ? ev.until : '',
      ...(hp ? {} : { allDay, endDate: allDay && !repeating && ev.endDate > ev.date ? ev.endDate : '' }),
      ...(allDay && !(target.ev && isAllDay(target.ev)) ? { start: '08:00', end: '18:00' } : {}),
    };
    const e = validateEvent(out);
    if (e) { setErr(e); thud(); return; }
    const isNew = out.isNew; delete out.isNew;
    const base = isNew ? null : sync.get(out.id);
    if (base && isRepeating(base) && target.occDate) {
      if (!scope) { setAsk('edit'); return; }
      const list = editSeries(base, out, target.occDate, scope), before = [{ ...base }];
      sync.saveMany(list); thud(); onClose();
      toast('Modifications enregistrées', { label: 'Annuler', fn: () => sync.revert(list, before) });
      return;
    }
    setPref('lastType', out.type);
    sync.save(out); thud(); onClose();
    toast(isNew ? `« ${out.title} » ajouté ${niceDate(out.date)}` : 'Modifications enregistrées');
  };
  const remove = (scope) => {
    const prev = sync.get(ev.id); onClose(); if (!prev) return;
    const cut = target.occDate ? cutSeries(prev, target.occDate, scope) : null;
    if (cut) {
      const before = { ...prev };
      sync.save(cut);
      toast(scope === 'one' ? `Séance du ${niceDate(target.occDate)} supprimée` : `Séances supprimées à partir du ${niceDate(target.occDate)}`, { label: 'Annuler', fn: () => sync.save(before) });
      return;
    }
    sync.remove(ev.id);
    toast(`« ${prev.title} » ${hp ? 'masqué' : 'supprimé'}`, { label: 'Annuler', fn: () => (prev.demo ? sync.seedDemo([prev]) : sync.save(prev)) });
  };

  const copy = () => { tap(); setEv({ ...duplicate(ev), isNew: true }); setAsk(null); setErr(''); toast('Copie prête : ajuste-la puis enregistre.'); };

  // Une seule question à la fois : elle remplace le formulaire au lieu de s'afficher sous le pli.
  if (ask) return (
    <Sheet visible onClose={() => setAsk(null)} title={ask === 'delete' ? 'Supprimer quoi ?' : 'Modifier quoi ?'}>
      <View style={{ gap: 10, paddingBottom: 8 }}>
        {[['one', 'Cette séance seulement'], ['next', 'Celle-ci et les suivantes'], ['all', 'Toute la série']].map(([k, l]) => (
          <Button key={k} kind="ghost" title={l} onPress={() => (ask === 'delete' ? remove(k) : save(k))} />
        ))}
        <Button kind="ghost" title="Retour" onPress={() => setAsk(null)} style={{ borderWidth: 0 }} />
      </View>
    </Sheet>
  );

  return (
    <Sheet visible onClose={onClose} title={ev.isNew ? 'Nouvel événement' : hp ? 'Cours Hyperplanning' : 'Modifier'}>
      <TextInput
        value={ev.title} onChangeText={(v) => set({ title: v })} editable={!hp} autoFocus={!!ev.isNew}
        placeholder="Intitulé du cours ou du rendu" placeholderTextColor={t.muted} maxLength={120}
        style={{ fontFamily: fonts.bodySemi, fontSize: 24, letterSpacing: -0.5, color: t.ink, borderBottomWidth: 1, borderColor: t.line, paddingVertical: 8, opacity: hp ? 0.65 : 1 }}
      />
      {hp && (
        <View style={{ marginTop: 14, padding: 12, borderRadius: 7, backgroundColor: tint(t.cat.cours, 0.1, t.surface), gap: 4 }}>
          <T weight="bodySemi" size={13} color={isCancelled(ev) ? t.danger : undefined}>{isCancelled(ev) ? `${hpStatusLabel(ev)} sur Hyperplanning` : "Cours importé d'Hyperplanning"}</T>
          <T muted size={12.5}>L'intitulé, l'horaire et la salle suivent ton emploi du temps officiel. Tu peux régler l'alarme et ajouter des notes.</T>
          {ev.hpInfo ? <T muted size={12.5} style={{ marginTop: 4 }}>{ev.hpInfo}</T> : null}
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 16, alignItems: 'center' }} pointerEvents={hp ? 'none' : 'auto'}>
        {Object.entries(TYPES).map(([k, ty]) => <Chip key={k} label={ty.label} color={t.cat[k]} selected={ev.type === k} onPress={() => setType(k)} />)}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Field label={allDay ? 'Premier jour' : 'Date'} style={{ flex: 1.3 }}><PickerField mode="date" value={ev.date} onChange={(v) => set({ date: v })} disabled={hp} label="Date" /></Field>
        {allDay && !repeating && <Field label="Dernier jour" style={{ flex: 1.3 }}><PickerField mode="date" value={ev.endDate > ev.date ? ev.endDate : ev.date} onChange={(v) => set({ endDate: v })} disabled={hp} label="Dernier jour" /></Field>}
        {!allDay && <Field label={point ? 'Heure limite' : 'Début'} style={{ flex: 1 }}><PickerField mode="time" value={ev.start} onChange={(v) => set({ start: v, ...(point ? { end: v } : {}) })} disabled={hp} label="Heure de début" /></Field>}
        {!point && !allDay && <Field label="Fin" style={{ flex: 1 }}><PickerField mode="time" value={ev.end} onChange={(v) => set({ end: v })} disabled={hp} label="Heure de fin" /></Field>}
      </View>

      {!point && !hp && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -4, marginBottom: 14 }}>
          <T size={14.5} style={{ flex: 1 }}>Journée entière</T>
          <Toggle value={!!ev.allDay} onValueChange={(v) => set({ allDay: v })} label="Journée entière" />
        </View>
      )}
      {clash.length ? <T size={13} color={t.warn} style={{ marginTop: -4, marginBottom: 14 }}>En même temps que {clash.slice(0, 2).map((o) => `« ${o.ev.title} » (${timeLabel(o)})`).join(' et ')}.</T> : null}

      <Field label="Salle ou lieu">
        <TextInput value={ev.location} onChangeText={(v) => set({ location: v })} editable={!hp} placeholder="Salle 112, Amphi A, Discord…" placeholderTextColor={t.muted} maxLength={80} style={[inputStyle(t), hp && { opacity: 0.6 }]} />
      </Field>

      <Field label="Alarmes, plusieurs possibles">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {ALARMS.map(([v, l]) => {
            const on = v == null ? ev.alarms.length === 0 : ev.alarms.includes(v);
            return (
              <Chip key={String(v)} label={on && v != null ? `✓ ${l}` : l} selected={on} onPress={() => {
                setAlarmTouched(true);
                if (v == null) { set({ alarms: [] }); return; }
                const next = toggleAlarm(ev.alarms, v);
                if (next.length === ev.alarms.length && !next.includes(v)) toast(`${MAX_ALARMS} alarmes maximum par événement.`);
                set({ alarms: next });
              }} />
            );
          })}
        </View>
      </Field>

      {!hp && (
        <Field label="Répétition">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(REPEATS).map(([k, l]) => <Chip key={k} label={l} selected={ev.repeat === k} onPress={() => set({ repeat: k })} />)}
          </View>
          {repeating ? <T muted size={12.5}>{repeatLabel(ev)}.</T> : null}
        </Field>
      )}
      {!hp && repeating && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <T size={14.5} style={{ flex: 1 }}>Date de fin</T>
          {ev.until ? <View style={{ width: 150 }}><PickerField mode="date" value={ev.until} onChange={(v) => set({ until: v })} label="Fin de la répétition" /></View> : null}
          <Toggle value={!!ev.until} onValueChange={(v) => set({ until: v ? key(addDays(fromKey(ev.date), 70)) : '' })} label="Date de fin" />
        </View>
      )}
      {point && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 8 }}>
          <Icon name="check-circle" size={17} color={t.muted} />
          <T size={14.5} style={{ flex: 1 }}>Rendu terminé</T>
          <Toggle value={!!ev.done} onValueChange={(v) => set({ done: v })} label="Rendu terminé" />
        </View>
      )}

      <Field label="Notes" style={{ marginTop: 8 }}>
        <TextInput value={ev.notes} onChangeText={(v) => set({ notes: v })} multiline placeholder="Consignes, lien Moodle, groupe…" placeholderTextColor={t.muted} maxLength={1000} style={[inputStyle(t), { height: 90, paddingTop: 12, textAlignVertical: 'top' }]} />
      </Field>

      {link ? <Button kind="ghost" icon={link.meeting ? 'video' : 'external-link'} title={`${link.meeting ? 'Rejoindre' : 'Ouvrir'} ${link.host}`} onPress={() => Linking.openURL(link.url).catch(() => toast("Aucune appli ne peut ouvrir ce lien."))} style={{ marginBottom: 14 }} /> : null}

      {err ? <T color={t.danger} size={13.5} style={{ marginBottom: 10 }}>{err}</T> : null}


      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        {!ev.isNew && <Button kind="danger" icon="trash-2" title={hp ? 'Masquer' : 'Supprimer'} onPress={() => (isRepeating(sync.get(ev.id)) && target.occDate ? setAsk('delete') : remove('all'))} />}
        {!ev.isNew && <IconBtn name="copy" label="Dupliquer" onPress={copy} size={46} />}
        <View style={{ flex: 1 }} />
        <Button title="Enregistrer" onPress={() => save()} style={{ paddingHorizontal: 24 }} />
      </View>
    </Sheet>
  );
}
