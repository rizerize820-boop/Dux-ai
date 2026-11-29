import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, Modal, Platform, RefreshControl, ScrollView,
  Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const T = {
  kk: {
    title: 'Админ панель', tabStats: 'Статистика', tabUsers: 'Қолданушылар', tabInbox: 'Хаттар', tabSend: 'Жіберу',
    users: 'Барлық қолданушы', newToday: 'Бүгін тіркелді', newWeek: '7 күнде тіркелді', activeToday: 'Бүгін кірді',
    openReports: 'Жауапсыз хат', banned: 'Бұғатталған', search: 'Email немесе атпен іздеу', find: 'Іздеу',
    noUsers: 'Қолданушы табылмады', joined: 'Тіркелген', lastSeen: 'Соңғы кіру', never: 'ешқашан',
    unconfirmed: 'Email расталмаған', bannedTag: 'БАН', ban: 'Бұғаттау', unban: 'Бұғаттан шығару',
    banQ: 'Бұғаттау керек пе?', unbanQ: 'Бұғаттан шығару керек пе?', banMsg: 'Бұл қолданушы сұрақ қоя алмайды',
    days: 'Күн (0 = алып тастау)', grant: 'Premium', write: 'Хабарлама', letters: 'Хаттары',
    all: 'Барлығы', open: 'Жаңа', answered: 'Жауап берілді', closed: 'Жабық', emailFilter: 'Email бойынша сүзу',
    noReports: 'Хат жоқ', reply: 'Жауап беру', replyPh: 'Жауабыңызды жазыңыз (қолданбаға хабарлама болып барады)',
    sendReply: 'Жіберу', closeIt: 'Жабу', reopen: 'Қайта ашу', del: 'Өшіру', delQ: 'Хатты өшіру?',
    mailApp: 'Поштамен жазу', copyEmail: 'Email көшіру', copied: 'Көшірілді', yourReply: 'Сіздің жауабыңыз',
    replyTitle: 'Хатыңызға жауап', msgTitle: 'Хабарлама тақырыбы', msgBody: 'Хабарлама мәтіні', toEmail: 'Email (бір адамға жіберу үшін)',
    sendAll: 'Барлығына жіберу', sendOne: 'Осы email-ге жіберу', sendAllQ: 'Барлық қолданушыға жіберу?',
    premTitle: 'Premium беру', sentOk: 'Жіберілді', done: 'Дайын', error: 'Қате', cancel: 'Бас тарту', anon: 'Белгісіз',
  },
  ru: {
    title: 'Админ-панель', tabStats: 'Статистика', tabUsers: 'Пользователи', tabInbox: 'Письма', tabSend: 'Рассылка',
    users: 'Всего пользователей', newToday: 'Новых сегодня', newWeek: 'Новых за 7 дней', activeToday: 'Заходили сегодня',
    openReports: 'Без ответа', banned: 'Заблокировано', search: 'Поиск по email или имени', find: 'Найти',
    noUsers: 'Пользователи не найдены', joined: 'Регистрация', lastSeen: 'Последний вход', never: 'никогда',
    unconfirmed: 'Email не подтверждён', bannedTag: 'БАН', ban: 'Заблокировать', unban: 'Разблокировать',
    banQ: 'Заблокировать?', unbanQ: 'Разблокировать?', banMsg: 'Пользователь не сможет задавать вопросы',
    days: 'Дней (0 = забрать)', grant: 'Premium', write: 'Написать', letters: 'Письма',
    all: 'Все', open: 'Новые', answered: 'Отвечены', closed: 'Закрыты', emailFilter: 'Фильтр по email',
    noReports: 'Писем нет', reply: 'Ответить', replyPh: 'Ваш ответ (придёт уведомлением в приложении)',
    sendReply: 'Отправить', closeIt: 'Закрыть', reopen: 'Открыть', del: 'Удалить', delQ: 'Удалить письмо?',
    mailApp: 'Написать на почту', copyEmail: 'Копировать email', copied: 'Скопировано', yourReply: 'Ваш ответ',
    replyTitle: 'Ответ на ваше сообщение', msgTitle: 'Заголовок', msgBody: 'Текст сообщения', toEmail: 'Email (для отправки одному)',
    sendAll: 'Отправить всем', sendOne: 'Отправить на этот email', sendAllQ: 'Отправить всем пользователям?',
    premTitle: 'Выдать Premium', sentOk: 'Отправлено', done: 'Готово', error: 'Ошибка', cancel: 'Отмена', anon: 'Неизвестный',
  },
  en: {
    title: 'Admin panel', tabStats: 'Stats', tabUsers: 'Users', tabInbox: 'Inbox', tabSend: 'Send',
    users: 'Total users', newToday: 'New today', newWeek: 'New in 7 days', activeToday: 'Active today',
    openReports: 'Unanswered', banned: 'Banned', search: 'Search by email or name', find: 'Find',
    noUsers: 'No users found', joined: 'Joined', lastSeen: 'Last sign-in', never: 'never',
    unconfirmed: 'Email not confirmed', bannedTag: 'BAN', ban: 'Ban', unban: 'Unban',
    banQ: 'Ban this user?', unbanQ: 'Unban this user?', banMsg: 'The user will not be able to ask questions',
    days: 'Days (0 = remove)', grant: 'Premium', write: 'Message', letters: 'Letters',
    all: 'All', open: 'New', answered: 'Answered', closed: 'Closed', emailFilter: 'Filter by email',
    noReports: 'No letters', reply: 'Reply', replyPh: 'Your reply (arrives as an in-app notification)',
    sendReply: 'Send', closeIt: 'Close', reopen: 'Reopen', del: 'Delete', delQ: 'Delete this letter?',
    mailApp: 'Reply by email', copyEmail: 'Copy email', copied: 'Copied', yourReply: 'Your reply',
    replyTitle: 'Reply to your message', msgTitle: 'Message title', msgBody: 'Message text', toEmail: 'Email (to send to one user)',
    sendAll: 'Send to everyone', sendOne: 'Send to this email', sendAllQ: 'Send to all users?',
    premTitle: 'Grant Premium', sentOk: 'Sent', done: 'Done', error: 'Error', cancel: 'Cancel', anon: 'Unknown',
  },
};

const call = async (fn, args) => {
  const { data, error } = await supabase.rpc(fn, args || {});
  if (error) throw error;
  return data;
};

export default function AdminPanel({ visible, onClose, C, s, lang }) {
  const t = T[lang] || T.kk;
  const [tab, setTab] = useState('stats');
  const [busy, setBusy] = useState(false);
  const [loadingList, setLoadingList] = useState(false);

  const [stats, setStats] = useState(null);

  const [users, setUsers] = useState([]);
  const [uQuery, setUQuery] = useState('');
  const [openUser, setOpenUser] = useState(null);
  const [premDays, setPremDays] = useState('30');

  const [reports, setReports] = useState([]);
  const [rStatus, setRStatus] = useState('open');
  const [rEmail, setREmail] = useState('');
  const [replyId, setReplyId] = useState(null);
  const [replyText, setReplyText] = useState('');

  const [msgEmail, setMsgEmail] = useState('');
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgDays, setMsgDays] = useState('30');

  const fail = (e) => Alert.alert(t.error, (e && e.message) || String(e));
  const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : t.never);

  const loadStats = async () => {
    setLoadingList(true);
    try { setStats(await call('admin_stats')); } catch (e) { fail(e); } finally { setLoadingList(false); }
  };
  const loadUsers = async () => {
    setLoadingList(true);
    try { setUsers((await call('admin_list_users', { p_query: uQuery.trim() || null, p_limit: 100 })) || []); }
    catch (e) { fail(e); } finally { setLoadingList(false); }
  };
  const loadReports = async () => {
    setLoadingList(true);
    try {
      setReports((await call('admin_list_reports', {
        p_status: rStatus === 'all' ? null : rStatus,
        p_email: rEmail.trim() || null,
      })) || []);
    } catch (e) { fail(e); } finally { setLoadingList(false); }
  };

  const reload = () => {
    if (tab === 'stats') loadStats();
    if (tab === 'users') loadUsers();
    if (tab === 'inbox') loadReports();
  };

  useEffect(() => {
    if (visible) reload();
  }, [visible, tab, rStatus]);

  const copy = async (text) => {
    try { await Clipboard.setStringAsync(text); Alert.alert(t.copied); } catch (e) {}
  };

  const grant = async (email, days) => {
    if (!email) return;
    setBusy(true);
    try {
      await call('admin_grant_premium', { p_email: email.trim(), p_days: parseInt(days, 10) || 0 });
      Alert.alert(t.done);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const toggleBan = (u) =>
    Alert.alert(u.banned ? t.unbanQ : t.banQ, u.banned ? u.email : u.email + '\n' + t.banMsg, [
      { text: t.cancel, style: 'cancel' },
      {
        text: u.banned ? t.unban : t.ban,
        style: u.banned ? 'default' : 'destructive',
        onPress: async () => {
          setBusy(true);
          try { await call('admin_set_ban', { p_user: u.id, p_ban: !u.banned }); await loadUsers(); }
          catch (e) { fail(e); } finally { setBusy(false); }
        },
      },
    ]);

  const writeTo = (email) => { setMsgEmail(email || ''); setTab('send'); };
  const showLetters = (email) => { setREmail(email || ''); setRStatus('all'); setTab('inbox'); };

  const sendReply = async (r) => {
    const text = replyText.trim();
    if (!text) return;
    setBusy(true);
    try {
      await call('admin_reply_report', { p_id: r.id, p_reply: text });
      if (r.email) await call('admin_send', { p_title: t.replyTitle, p_body: text, p_email: r.email });
      setReplyId(null);
      setReplyText('');
      Alert.alert(t.sentOk);
      loadReports();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const setReportStatus = async (r, st) => {
    setBusy(true);
    try { await call('admin_set_report_status', { p_id: r.id, p_status: st }); loadReports(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  };

  const deleteReport = (r) =>
    Alert.alert(t.delQ, '', [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.del, style: 'destructive',
        onPress: async () => {
          try { await call('admin_delete_report', { p_id: r.id }); loadReports(); } catch (e) { fail(e); }
        },
      },
    ]);

  const mailTo = (r) => {
    const body = (lang === 'ru' ? 'Ваше сообщение' : lang === 'en' ? 'Your message' : 'Сіздің хатыңыз') + ':\n> ' + r.body.split('\n').join('\n> ') + '\n\n';
    Linking.openURL('mailto:' + r.email + '?subject=' + encodeURIComponent('Dux AI') + '&body=' + encodeURIComponent(body)).catch(fail);
  };

  const sendMsg = (toAll) => {
    if (!msgTitle.trim() || !msgBody.trim() || (!toAll && !msgEmail.trim())) return;
    const go = async () => {
      setBusy(true);
      try {
        await call('admin_send', { p_title: msgTitle.trim(), p_body: msgBody.trim(), p_email: toAll ? null : msgEmail.trim() });
        setMsgTitle('');
        setMsgBody('');
        Alert.alert(t.sentOk);
      } catch (e) { fail(e); } finally { setBusy(false); }
    };
    if (!toAll) return go();
    Alert.alert(t.sendAllQ, msgTitle.trim(), [
      { text: t.cancel, style: 'cancel' },
      { text: t.sendAll, onPress: go },
    ]);
  };

  // Кішкентай әрекет батырмасы
  const small = (key, icon, label, onPress, color) => (
    <TouchableOpacity
      key={key}
      onPress={onPress}
      disabled={busy}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: C.surface2 }}
    >
      <Ionicons name={icon} size={16} color={color || C.accent} />
      <Text style={{ color: color || C.text, fontSize: 14, fontWeight: '600' }}>{label}</Text>
    </TouchableOpacity>
  );

  const chip = (id, label, current, set) => (
    <TouchableOpacity key={id} style={[s.tlChip, current === id && s.langBtnOn]} onPress={() => set(id)}>
      <Text style={[s.langText, current === id && s.langTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  const statusLabel = (st) => (st === 'open' ? t.open : st === 'answered' ? t.answered : t.closed);
  const openCount = stats ? stats.reports_open : 0;

  const TABS = [
    { id: 'stats', label: t.tabStats },
    { id: 'users', label: t.tabUsers },
    { id: 'inbox', label: t.tabInbox + (openCount ? ' (' + openCount + ')' : '') },
    { id: 'send', label: t.tabSend },
  ];

  const tile = (icon, label, value, color) => (
    <View key={label} style={[s.card, { flexBasis: '47%', flexGrow: 1 }]}>
      <Ionicons name={icon} size={22} color={color || C.accent} />
      <Text style={{ color: C.text, fontSize: 28, fontWeight: '700' }}>{value == null ? '—' : value}</Text>
      <Text style={s.cardHint}>{label}</Text>
    </View>
  );

  let content;
  if (tab === 'stats') {
    content = (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {tile('people-outline', t.users, stats && stats.users)}
        {tile('person-add-outline', t.newToday, stats && stats.new_today)}
        {tile('trending-up-outline', t.newWeek, stats && stats.new_week)}
        {tile('pulse-outline', t.activeToday, stats && stats.active_today)}
        {tile('mail-unread-outline', t.openReports, stats && stats.reports_open, C.gold)}
        {tile('ban-outline', t.banned, stats && stats.banned, C.danger)}
      </View>
    );
  } else if (tab === 'users') {
    content = (
      <>
        <View style={s.codeRow}>
          <TextInput
            style={s.codeInput}
            value={uQuery}
            onChangeText={setUQuery}
            placeholder={t.search}
            placeholderTextColor={C.muted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={loadUsers}
          />
          <TouchableOpacity style={s.codeBtn} onPress={loadUsers}>
            <Ionicons name="search" size={20} color={C.accentInk} />
          </TouchableOpacity>
        </View>
        {!loadingList && !users.length && <Text style={[s.cardHint, { textAlign: 'center', marginTop: 20 }]}>{t.noUsers}</Text>}
        {users.map((u) => {
          const opened = openUser === u.id;
          return (
            <View key={u.id} style={[s.card, u.banned && { borderColor: C.danger }]}>
              <TouchableOpacity
                onPress={() => setOpenUser(opened ? null : u.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <View style={s.avatar}>
                  <Text style={s.avatarText}>{(u.name || u.email || '?').charAt(0).toUpperCase()}</Text>
                </View>
                <View style={s.flex}>
                  <Text style={s.cardTitle} numberOfLines={1}>{u.name || '—'}</Text>
                  <Text style={s.cardHint} numberOfLines={1}>{u.email}</Text>
                </View>
                {u.plan === 'developer' && <Text style={[s.badge, { color: '#fff', backgroundColor: '#8b5cf6' }]}>DEVELOPER</Text>}
                {u.plan === 'premium' && <Text style={[s.badge, { color: '#000', backgroundColor: C.gold }]}>PREMIUM</Text>}
                {u.banned && <Text style={[s.badge, { color: '#fff', backgroundColor: C.danger }]}>{t.bannedTag}</Text>}
                <Ionicons name={opened ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
              </TouchableOpacity>
              {opened && (
                <View style={{ gap: 8, marginTop: 6 }}>
                  <Text style={s.cardHint}>{t.joined}: {fmt(u.created_at)}</Text>
                  <Text style={s.cardHint}>{t.lastSeen}: {fmt(u.last_sign_in_at)}</Text>
                  {!u.confirmed && <Text style={[s.cardHint, { color: C.danger }]}>{t.unconfirmed}</Text>}
                  <Text style={s.cardHint}>{t.letters}: {u.reports || 0}</Text>
                  {u.plan === 'premium' && !!u.premium_until && <Text style={s.cardHint}>Premium: {fmt(u.premium_until)}</Text>}
                  <View style={s.codeRow}>
                    <TextInput
                      style={s.codeInput}
                      value={premDays}
                      onChangeText={setPremDays}
                      keyboardType="number-pad"
                      placeholder={t.days}
                      placeholderTextColor={C.muted}
                    />
                    <TouchableOpacity style={[s.codeBtn, { width: 110 }, busy && s.sendOff]} onPress={() => grant(u.email, premDays)} disabled={busy}>
                      <Text style={s.newBtnText}>{t.grant}</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {small('w', 'chatbubble-ellipses-outline', t.write, () => writeTo(u.email))}
                    {small('l', 'mail-outline', t.letters, () => showLetters(u.email))}
                    {small('c', 'copy-outline', t.copyEmail, () => copy(u.email))}
                    {small('b', u.banned ? 'lock-open-outline' : 'ban-outline', u.banned ? t.unban : t.ban, () => toggleBan(u), u.banned ? null : C.danger)}
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </>
    );
  } else if (tab === 'inbox') {
    content = (
      <>
        <View style={s.tlRow}>
          {chip('open', t.open, rStatus, setRStatus)}
          {chip('answered', t.answered, rStatus, setRStatus)}
          {chip('closed', t.closed, rStatus, setRStatus)}
          {chip('all', t.all, rStatus, setRStatus)}
        </View>
        <View style={s.codeRow}>
          <TextInput
            style={s.codeInput}
            value={rEmail}
            onChangeText={setREmail}
            placeholder={t.emailFilter}
            placeholderTextColor={C.muted}
            autoCapitalize="none"
            keyboardType="email-address"
            returnKeyType="search"
            onSubmitEditing={loadReports}
          />
          {!!rEmail && (
            <TouchableOpacity style={[s.codeBtn, { backgroundColor: C.surface2 }]} onPress={() => { setREmail(''); setTimeout(loadReports, 0); }}>
              <Ionicons name="close" size={20} color={C.text} />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={s.codeBtn} onPress={loadReports}>
            <Ionicons name="search" size={20} color={C.accentInk} />
          </TouchableOpacity>
        </View>
        {!loadingList && !reports.length && <Text style={[s.cardHint, { textAlign: 'center', marginTop: 20 }]}>{t.noReports}</Text>}
        {reports.map((r) => (
          <View key={r.id} style={[s.card, r.status === 'open' && { borderColor: C.accent }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={s.flex}>
                <Text style={s.cardTitle} numberOfLines={1}>{r.name || r.email || t.anon}</Text>
                {!!r.email && <Text style={s.cardHint} numberOfLines={1} selectable>{r.email}</Text>}
              </View>
              <Text style={[s.badge, r.status === 'open' && { color: C.accentInk, backgroundColor: C.accent }]}>{statusLabel(r.status)}</Text>
            </View>
            <Text style={s.cardHint}>{fmt(r.created_at)}</Text>
            <Text style={s.botText} selectable>{r.body}</Text>
            {!!r.meta && <Text selectable style={{ color: C.muted, fontSize: 12, fontFamily: MONO }}>{r.meta}</Text>}
            {!!r.admin_reply && (
              <View style={{ backgroundColor: C.surface2, borderRadius: 12, padding: 10, gap: 4 }}>
                <Text style={s.cardHint}>{t.yourReply} · {fmt(r.replied_at)}</Text>
                <Text style={{ color: C.text, fontSize: 15 }} selectable>{r.admin_reply}</Text>
              </View>
            )}
            {replyId === r.id ? (
              <View style={{ gap: 8 }}>
                <TextInput
                  style={[s.codePrompt, { minHeight: 90 }]}
                  value={replyText}
                  onChangeText={setReplyText}
                  multiline
                  autoFocus
                  placeholder={t.replyPh}
                  placeholderTextColor={C.muted}
                  maxLength={400}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity style={[s.ghostBtn, s.flex]} onPress={() => { setReplyId(null); setReplyText(''); }}>
                    <Text style={s.ghostText}>{t.cancel}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.newBtn, s.flex, (busy || !replyText.trim()) && s.sendOff]}
                    onPress={() => sendReply(r)}
                    disabled={busy || !replyText.trim()}
                  >
                    {busy ? <ActivityIndicator color={C.accentInk} /> : <Text style={s.newBtnText}>{t.sendReply}</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {!!r.email && small('r', 'arrow-undo-outline', t.reply, () => { setReplyId(r.id); setReplyText(''); })}
                {!!r.email && small('m', 'mail-outline', t.mailApp, () => mailTo(r))}
                {r.status === 'closed'
                  ? small('o', 'refresh-outline', t.reopen, () => setReportStatus(r, 'open'))
                  : small('x', 'checkmark-done-outline', t.closeIt, () => setReportStatus(r, 'closed'))}
                {small('d', 'trash-outline', t.del, () => deleteReport(r), C.danger)}
              </View>
            )}
          </View>
        ))}
      </>
    );
  } else {
    content = (
      <>
        <View style={s.card}>
          <Text style={s.cardTitle}>{t.tabSend}</Text>
          <TextInput style={s.codeInput} value={msgTitle} onChangeText={setMsgTitle} placeholder={t.msgTitle} placeholderTextColor={C.muted} maxLength={60} />
          <TextInput
            style={[s.codeInput, { minHeight: 90, textAlignVertical: 'top', paddingTop: 12 }]}
            value={msgBody}
            onChangeText={setMsgBody}
            placeholder={t.msgBody}
            placeholderTextColor={C.muted}
            multiline
            maxLength={400}
          />
          <TextInput
            style={s.codeInput}
            value={msgEmail}
            onChangeText={setMsgEmail}
            placeholder={t.toEmail}
            placeholderTextColor={C.muted}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TouchableOpacity
            style={[s.newBtn, (busy || !msgEmail.trim() || !msgTitle.trim() || !msgBody.trim()) && s.sendOff]}
            onPress={() => sendMsg(false)}
            disabled={busy || !msgEmail.trim()}
          >
            <Text style={s.newBtnText}>{t.sendOne}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.ghostBtn} onPress={() => sendMsg(true)} disabled={busy}>
            <Text style={s.ghostText}>{t.sendAll}</Text>
          </TouchableOpacity>
        </View>

        <View style={[s.card, s.cardPro]}>
          <Text style={s.cardTitle}>{t.premTitle}</Text>
          <TextInput
            style={s.codeInput}
            value={msgEmail}
            onChangeText={setMsgEmail}
            placeholder="Email"
            placeholderTextColor={C.muted}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput
            style={s.codeInput}
            value={msgDays}
            onChangeText={setMsgDays}
            placeholder={t.days}
            placeholderTextColor={C.muted}
            keyboardType="number-pad"
          />
          <TouchableOpacity
            style={[s.newBtn, (busy || !msgEmail.trim()) && s.sendOff]}
            onPress={() => grant(msgEmail, msgDays)}
            disabled={busy || !msgEmail.trim()}
          >
            <Text style={s.newBtnText}>{t.premTitle}</Text>
          </TouchableOpacity>
        </View>
      </>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={s.screen}>
          <View style={s.header}>
            <TouchableOpacity style={s.iconBtn} onPress={reload}>
              <Ionicons name="refresh" size={22} color={C.text} />
            </TouchableOpacity>
            <Text style={s.headerTitle}>{t.title}</Text>
            <TouchableOpacity style={s.iconBtn} onPress={onClose}>
              <Ionicons name="close" size={26} color={C.text} />
            </TouchableOpacity>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.tabs}>
            {TABS.map((x) => (
              <TouchableOpacity key={x.id} onPress={() => setTab(x.id)} style={[s.tab, tab === x.id && s.tabOn]}>
                <Text style={[s.tabText, tab === x.id && { color: C.text, fontWeight: '700' }]}>{x.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <ScrollView
            contentContainerStyle={s.setList}
            keyboardShouldPersistTaps="handled"
            refreshControl={tab !== 'send' ? <RefreshControl refreshing={loadingList} onRefresh={reload} tintColor={C.accent} /> : undefined}
          >
            {content}
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
