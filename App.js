import UpdateGate from './UpdateGate';
import AdminPanel from './AdminPanel';
import ErrorDialog from './ErrorDialog';
import WinterOverlay from './WinterOverlay';
import SantaHat from './SantaHat';
import ConfirmModal from './ConfirmModal';
import { Component, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, AppState, Appearance, BackHandler, Dimensions, FlatList, Image,
  Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Share, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Clipboard from 'expo-clipboard';
import * as Notifications from 'expo-notifications';
import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { askGemini, setGeminiLang, transcribeAudio } from './gemini';
import { BUY_URL, GITHUB_CLIENT_ID } from './config';
import { ghStartLogin, ghPollToken, ghUser, ghAgent } from './github';
import { supabase, configured } from './supabase';

// Қолданба ашық кезде баннер көрсетілмейді (хабарлама тек фонда жіберіледі)
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    // Админнен келген хабарлама қолданба ашық болса да баннер болып шығады
    const admin = !!(n && n.request && n.request.content && n.request.content.data && n.request.content.data.admin);
    return { shouldShowBanner: admin, shouldShowList: admin, shouldPlaySound: admin, shouldSetBadge: false };
  },
});

const askNotifPerm = async () => {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Dux AI',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const cur = await Notifications.getPermissionsAsync();
    if (cur.granted) return true;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch (e) {
    return false;
  }
};

// Қолданба фонда болса ғана хабарлама жібереді
const notifyIfAway = (title, body) => {
  if (AppState.currentState === 'active') return;
  Notifications.scheduleNotificationAsync({
    content: { title, body: String(body || '').slice(0, 120) },
    trigger: null,
  }).catch(() => {});
};

// ҚАУІПСІЗДІК: кілтті кодқа жазбаңыз. Оны .env файлына қойыңыз:
// EXPO_PUBLIC_GEMINI_KEY=жаңа_кілт   (және .env файлын .gitignore-ға қосыңыз)
const API_KEY = (process.env.EXPO_PUBLIC_GEMINI_KEY || process.env.EXPO_PUBLIC_GEMINI_API_KEY || '').trim();
const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
const CHATS = 'chats_v2';
const LANG = 'lang_v1';
const THEME_KEY = 'theme_v1';
const MODEL_KEY = 'model_v1';
const WINTER_KEY = 'winter_v1';
const SNOW_KEY = 'snow_v1';
const ICON_KEY = 'icon_color_v1';
// '' = тақырыптың өз түсі
const ICON_COLORS = ['', '#F59E0B', '#EF4444', '#22C55E', '#A855F7', '#EC4899'];
const OLD_HISTORY = 'chat_history';
const FREE_DAILY = 999999;
const PREMIUM_DAILY = 999999;

const MAX_BASE64 = 17 * 1024 * 1024;
const MAX_FILE_BYTES = 12 * 1024 * 1024;
const DRAWER_W = Math.min(330, Dimensions.get('window').width * 0.84);

// Екі тақырып: қараңғы және ашық
const THEMES = {
  dark: {
    bg: '#070E1A',
    surface: '#0C1628',
    surface2: '#15243E',
    border: 'rgba(125, 211, 252, 0.17)',
    text: '#F0F6FF',
    muted: '#8EA2C2',
    accent: '#38BDF8',
    accentInk: '#041E30',
    gold: '#F2C14E',
    goldInk: '#2B2005',
    devBlue: '#2563EB',
    danger: '#FF6B6B',
    codeBg: '#050A14',
    codeInk: '#D3E7FF',
    inlineInk: '#7DD3FC',
  },
  light: {
    bg: '#F4F8FD',
    surface: '#FFFFFF',
    surface2: '#E6EEF8',
    border: '#C9DDF2',
    text: '#0C1628',
    muted: '#586A87',
    accent: '#0284C7',
    accentInk: '#FFFFFF',
    gold: '#D99B00',
    goldInk: '#FFFFFF',
    devBlue: '#2563EB',
    danger: '#E5484D',
    codeBg: '#ECF2F9',
    codeInk: '#1B3352',
    inlineInk: '#0369A1',
  },
};

// Ағымдағы тақырып: Main әр рендерде жаңартады (tr сияқты)
let C = THEMES.dark;

const LANGS = [
  { id: 'kk', label: 'Қазақша' },
  { id: 'ru', label: 'Русский' },
  { id: 'en', label: 'English' },
];

// Аудармашы тілдері (en = модельге жіберілетін атау)
const TL_LANGS = [
  { id: 'kk', label: 'Қазақша', en: 'Kazakh' },
  { id: 'ru', label: 'Русский', en: 'Russian' },
  { id: 'en', label: 'English', en: 'English' },
  { id: 'tr', label: 'Türkçe', en: 'Turkish' },
  { id: 'de', label: 'Deutsch', en: 'German' },
  { id: 'zh', label: '中文', en: 'Chinese' },
];

// Модельдер: gemini.js ішінде 'fast' және 'pro' кілттерін нақты модельге сәйкестендіріңіз
const MODEL_IDS = ['auto', 'fast', 'pro'];
const MODEL_ICON = { auto: 'sparkles-outline', fast: 'flash-outline', pro: 'rocket-outline' };

const STR = {
  kk: {
    suggestions: [
      { icon: 'earth-outline', t: 'Қазақстан туралы қызықты дерек айт' },
      { icon: 'document-text-outline', t: 'Мәтінді қысқаша түйіндеп бер' },
      { icon: 'bulb-outline', t: 'Бизнес-идея ұсын' },
      { icon: 'code-slash-outline', t: 'Python-да қарапайым бот жазып бер' },
    ],
    readFail: 'Файлды оқу мүмкін болмады', code: 'код', copied: 'Көшірілді', copy: 'Көшіру',
    user: 'Қолданушы', oldChat: 'Ескі чат', error: 'Қате', newChat: 'Жаңа чат',
    delChatQ: 'Чатты өшіру?', delChatMsg: 'Бұл чат жойылады', cancel: 'Бас тарту', delete: 'Өшіру',
    badCode: 'Код дұрыс емес', badCodeMsg: 'Код қате немесе бұрын қолданылған',
    premiumOn: 'Premium қосылды',
    premiumOnMsg: (n) => 'Рақмет! Енді күніне ' + n + ' сұрақ және ең күшті модель.',
    clearAllQ: 'Барлық чатты өшіру?', clearAllMsg: 'Бұл әрекетті қайтару мүмкін емес',
    authNeed: 'Email және кемінде 6 таңбалы құпиясөз енгізіңіз', needName: 'Атыңызды жазыңыз',
    confirmEmail: 'Email растаңыз', confirmEmailMsg: 'Поштаңызға хат жіберілді. Сілтемені басып, содан кейін кіріңіз.',
    logoutQ: 'Аккаунттан шығу?', logoutMsg: 'Чаттар құрылғыда қалады, қайта кіргенде көресіз', logout: 'Шығу',
    fileBig: 'Файл тым үлкен', fileBigMsg: 'Кішірек файл таңдаңыз (шамамен 12 МБ дейін)',
    fileBigMsg2: 'Кішірек файл немесе қысқа видео таңдаңыз (шамамен 12 МБ дейін)',
    camPerm: 'Камераға рұқсат керек', limitHit: 'Күндік лимит таусылды', limitTomorrow: 'Лимит ертең жаңарады',
    limitFree: (f, p) => 'Тегін тарифте күніне ' + f + ' сұрақ. Premium-ға ауысып, күніне ' + p + ' сұрақ қойыңыз.',
    banned: 'Аккаунтыңыз бұғатталған. Сұрақтарыңыз болса, «Қате туралы хабарлау» арқылы жазыңыз.',
    close: 'Жабу', offline: 'Интернет байланысы жоқ. Тексеріп, қайта көріңіз',
    signup: 'Жаңа аккаунт жасау', signin: 'Аккаунтқа кіру',
    notConfigured: 'Supabase бапталмаған: config.js ішіне SUPABASE_URL және SUPABASE_ANON_KEY қойыңыз',
    name: 'Атыңыз', password: 'Құпиясөз (кемінде 6 таңба)', signUpBtn: 'Тіркелу', signInBtn: 'Кіру',
    haveAcc: 'Аккаунт бар ма? Кіру', noAcc: 'Аккаунт жоқ па? Тіркелу',
    hello: 'Сәлем', helloHint: 'Жаңа жылыңмен! ❄️ Сұрақ қойыңыз немесе фото, видео, файл жіберіңіз',
    preparing: 'Файл дайындалуда...', msgPh: 'Хабарлама жазыңыз...',
    recent: 'Соңғы чаттар', noChats: 'Әзірше чат жоқ',
    camera: 'Фото түсіру', videoOpt: 'Видео жазу', gallery: 'Галерея (фото, видео)', fileOpt: 'Файл (PDF, TXT)', micPerm: 'Микрофонға рұқсат керек', micRec: 'Жазылуда… тоқтату үшін басыңыз', micWork: 'Дауыс мәтінге айналуда…', micFail: 'Дауысты тану мүмкін болмады',
    settings: 'Баптаулар', usageToday: 'Бүгінгі қолдану', resetNote: 'Лимит әр күні түнгі 00:00-де жаңарады',
    perk1: (p, f) => '• Күніне ' + p + ' сұрақ (тегін: ' + f + ')',
    perk2: '• Ең күшті модель: дәл жауап, күрделі код', perk3: '• Ұзын, толық жауаптар',
    perk4: '• Фото мен файлдарды терең талдау', buy: 'Premium сатып алу', codePh: 'Белсендіру коды',
    premiumActive: 'Premium белсенді',
    premiumActiveMsg: (p) => 'Күніне ' + p + ' сұрақ және ең күшті модель қосулы.',
    until: 'Мерзімі', clearAll: 'Барлық чатты өшіру', logoutBtn: 'Аккаунттан шығу', language: 'Тіл',
    chooseLang: 'Тілді таңдаңыз', codeTitle: 'Code', codeAsk: 'Қандай код керек?', codeRun: 'Код жазу', imgTitle: 'Сурет', imgAsk: 'Қандай сурет салу керек? (мысалы: күн батқан тау)', imgRun: 'Сурет жасау', imgFail: 'Сурет жүктелмеді. Қайталап көріңіз', ghTitle: 'GitHub', ghLogin: 'GitHub арқылы кіру', ghCodeHint: 'Бетті ашып, мына кодты енгізіңіз:', ghOpen: 'github.com/login/device ашу', ghWait: 'Растауды күтуде…', ghLogout: 'GitHub-тан шығу', ghAsk: 'Репозиторий туралы сұраңыз немесе кодты өзгертуді сұраңыз', ghNoId: 'config.js ішіне GITHUB_CLIENT_ID қосыңыз', ghAllow: 'Орындау', ghDeny: 'Бас тарту', connectors: 'Коннекторлар', connect: 'Қосу', disconnect: 'Ажырату', notConnected: 'Қосылмаған', connectedAs: 'Қосылған', openIt: 'Ашу',
    theme: 'Тақырып', dark: 'Қараңғы', light: 'Ашық', winterTitle: 'Қысқы атмосфера', winterOn: 'Қосулы', winterOff: 'Өшірулі', winterHint: 'Қар ұшқындары, көк-ақ шамдар және Аяз ата қалпағы',
    modelTitle: 'Модель', modelAuto: 'Авто', modelAutoD: 'Тарифке қарай таңдалады', modelFast: 'Жылдам', modelFastD: 'Тез жауап береді',
    modelPro: 'Күшті', modelProD: 'Күрделі тапсырмаларға (Premium)', proOnly: 'Күшті модель тек Premium-да қолжетімді',
    stop: 'Тоқтату', regen: 'Қайта жасау',
    search: 'Чаттардан іздеу', noMatch: 'Ештеңе табылмады', rename: 'Атын өзгерту', renameTitle: 'Чат атауы', save: 'Сақтау',
    report: 'Қате туралы хабарлау', reportAsk: 'Не болды? Қатені сипаттаңыз', reportSend: 'Жіберу', reportEmpty: 'Қатені сипаттаңыз',
    reportOk: 'Хатыңыз жіберілді. Жауап хабарламалар бөлімінде келеді.',
    notifTitle: 'Хабарламалар', nAll: 'Барлығы', nUnread: 'Оқылмаған', nMarkRead: 'Оқылды деп белгілеу', nNone: 'Хабарлама жоқ',
    tNow: 'қазір', tMin: 'мин бұрын', tHr: 'сағ бұрын', tDay: 'күн бұрын',
    genTitle: 'Жауап дайындалуда', genTime: 'Өткен уақыт',
    admTitle: 'Админ панель',
    notifDoneTitle: 'Жауап дайын',
    nyTitle: 'New Year 2027', tlTitle: 'Аудармашы', tlAsk: 'Аудару керек мәтінді жазыңыз', tlRun: 'Аудару', tlTo: 'Қай тілге', tlResult: 'Аударма',
  },
  ru: {
    suggestions: [
      { icon: 'earth-outline', t: 'Расскажи интересный факт о Казахстане' },
      { icon: 'document-text-outline', t: 'Кратко перескажи текст' },
      { icon: 'bulb-outline', t: 'Предложи бизнес-идею' },
      { icon: 'code-slash-outline', t: 'Напиши простого бота на Python' },
    ],
    readFail: 'Не удалось прочитать файл', code: 'код', copied: 'Скопировано', copy: 'Копировать',
    user: 'Пользователь', oldChat: 'Старый чат', error: 'Ошибка', newChat: 'Новый чат',
    delChatQ: 'Удалить чат?', delChatMsg: 'Этот чат будет удалён', cancel: 'Отмена', delete: 'Удалить',
    badCode: 'Неверный код', badCodeMsg: 'Код неверный или уже использован',
    premiumOn: 'Premium включён',
    premiumOnMsg: (n) => 'Спасибо! Теперь ' + n + ' вопросов в день и самая сильная модель.',
    clearAllQ: 'Удалить все чаты?', clearAllMsg: 'Это действие нельзя отменить',
    authNeed: 'Введите email и пароль не короче 6 символов', needName: 'Введите ваше имя',
    confirmEmail: 'Подтвердите email', confirmEmailMsg: 'Мы отправили вам письмо. Перейдите по ссылке, затем войдите.',
    logoutQ: 'Выйти из аккаунта?', logoutMsg: 'Чаты останутся на устройстве, вы увидите их при следующем входе', logout: 'Выйти',
    fileBig: 'Файл слишком большой', fileBigMsg: 'Выберите файл поменьше (до 12 МБ)',
    fileBigMsg2: 'Выберите файл поменьше или короткое видео (до 12 МБ)',
    camPerm: 'Нужен доступ к камере', limitHit: 'Дневной лимит исчерпан', limitTomorrow: 'Лимит обновится завтра',
    limitFree: (f, p) => 'На бесплатном тарифе ' + f + ' вопросов в день. Перейдите на Premium, чтобы задавать ' + p + '.',
    banned: 'Ваш аккаунт заблокирован. Если есть вопросы, напишите через «Сообщить об ошибке».',
    close: 'Закрыть', offline: 'Нет интернета. Проверьте соединение и повторите',
    signup: 'Создать аккаунт', signin: 'Вход в аккаунт',
    notConfigured: 'Supabase не настроен: укажите SUPABASE_URL и SUPABASE_ANON_KEY в config.js',
    name: 'Ваше имя', password: 'Пароль (не короче 6 символов)', signUpBtn: 'Зарегистрироваться', signInBtn: 'Войти',
    haveAcc: 'Уже есть аккаунт? Войти', noAcc: 'Нет аккаунта? Зарегистрироваться',
    hello: 'Привет', helloHint: 'Задайте вопрос или отправьте фото, видео, файл',
    preparing: 'Подготовка файла...', msgPh: 'Напишите сообщение...',
    recent: 'Недавние чаты', noChats: 'Пока нет чатов',
    camera: 'Сделать фото', videoOpt: 'Записать видео', gallery: 'Галерея (фото, видео)', fileOpt: 'Файл (PDF, TXT)', micPerm: 'Нужен доступ к микрофону', micRec: 'Идёт запись… нажмите, чтобы остановить', micWork: 'Распознаю голос…', micFail: 'Не удалось распознать голос',
    settings: 'Настройки', usageToday: 'Использовано сегодня', resetNote: 'Лимит обновляется каждый день в 00:00',
    perk1: (p, f) => '• ' + p + ' вопросов в день (бесплатно: ' + f + ')',
    perk2: '• Самая сильная модель: точные ответы, сложный код', perk3: '• Длинные, подробные ответы',
    perk4: '• Глубокий анализ фото и файлов', buy: 'Купить Premium', codePh: 'Код активации',
    premiumActive: 'Premium активен',
    premiumActiveMsg: (p) => p + ' вопросов в день и самая сильная модель включены.',
    until: 'Действует до', clearAll: 'Удалить все чаты', logoutBtn: 'Выйти из аккаунта', language: 'Язык',
    chooseLang: 'Выберите язык', codeTitle: 'Code', codeAsk: 'Какой код нужен?', codeRun: 'Написать код', imgTitle: 'Картинки', imgAsk: 'Что нарисовать? (например: горы на закате)', imgRun: 'Создать картинку', imgFail: 'Картинка не загрузилась. Попробуйте ещё раз', ghTitle: 'GitHub', ghLogin: 'Войти через GitHub', ghCodeHint: 'Откройте страницу и введите этот код:', ghOpen: 'Открыть github.com/login/device', ghWait: 'Ждём подтверждения…', ghLogout: 'Выйти из GitHub', ghAsk: 'Спросите про репозиторий или попросите изменить код', ghNoId: 'Добавьте GITHUB_CLIENT_ID в config.js', ghAllow: 'Выполнить', ghDeny: 'Отмена', connectors: 'Коннекторы', connect: 'Подключить', disconnect: 'Отключить', notConnected: 'Не подключено', connectedAs: 'Подключено', openIt: 'Открыть',
    theme: 'Тема', dark: 'Тёмная', light: 'Светлая', winterTitle: 'Зимняя атмосфера', winterOn: 'Включено', winterOff: 'Выключено', winterHint: 'Снежинки, бело-голубые огни и шапка Деда Мороза',
    modelTitle: 'Модель', modelAuto: 'Авто', modelAutoD: 'Выбирается по тарифу', modelFast: 'Быстрая', modelFastD: 'Отвечает быстро',
    modelPro: 'Мощная', modelProD: 'Для сложных задач (Premium)', proOnly: 'Мощная модель доступна только в Premium',
    stop: 'Остановить', regen: 'Повторить',
    search: 'Поиск по чатам', noMatch: 'Ничего не найдено', rename: 'Переименовать', renameTitle: 'Название чата', save: 'Сохранить',
    report: 'Сообщить об ошибке', reportAsk: 'Что случилось? Опишите ошибку', reportSend: 'Отправить', reportEmpty: 'Опишите ошибку',
    reportOk: 'Сообщение отправлено. Ответ придёт в разделе уведомлений.',
    notifTitle: 'Уведомления', nAll: 'Все', nUnread: 'Непрочитанные', nMarkRead: 'Отметить прочитанным', nNone: 'Уведомлений нет',
    tNow: 'сейчас', tMin: 'мин назад', tHr: 'ч назад', tDay: 'дн назад',
    genTitle: 'Генерирую ответ', genTime: 'Прошло',
    admTitle: 'Админ-панель',
    notifDoneTitle: 'Ответ готов',
    nyTitle: 'New Year 2027', tlTitle: 'Переводчик', tlAsk: 'Введите текст для перевода', tlRun: 'Перевести', tlTo: 'На какой язык', tlResult: 'Перевод',
  },
  en: {
    suggestions: [
      { icon: 'earth-outline', t: 'Tell me an interesting fact about Kazakhstan' },
      { icon: 'document-text-outline', t: 'Summarize a text for me' },
      { icon: 'bulb-outline', t: 'Suggest a business idea' },
      { icon: 'code-slash-outline', t: 'Write a simple bot in Python' },
    ],
    readFail: 'Could not read the file', code: 'code', copied: 'Copied', copy: 'Copy',
    user: 'User', oldChat: 'Old chat', error: 'Error', newChat: 'New chat',
    delChatQ: 'Delete chat?', delChatMsg: 'This chat will be deleted', cancel: 'Cancel', delete: 'Delete',
    badCode: 'Invalid code', badCodeMsg: 'The code is wrong or already used',
    premiumOn: 'Premium activated',
    premiumOnMsg: (n) => 'Thanks! You now get ' + n + ' questions a day and the strongest model.',
    clearAllQ: 'Delete all chats?', clearAllMsg: 'This cannot be undone',
    authNeed: 'Enter an email and a password of at least 6 characters', needName: 'Enter your name',
    confirmEmail: 'Confirm your email', confirmEmailMsg: 'We sent you an email. Open the link, then sign in.',
    logoutQ: 'Sign out?', logoutMsg: 'Chats stay on this device and will be here when you sign in again', logout: 'Sign out',
    fileBig: 'File is too large', fileBigMsg: 'Choose a smaller file (up to 12 MB)',
    fileBigMsg2: 'Choose a smaller file or a shorter video (up to 12 MB)',
    camPerm: 'Camera access is required', limitHit: 'Daily limit reached', limitTomorrow: 'The limit resets tomorrow',
    limitFree: (f, p) => 'The free plan allows ' + f + ' questions a day. Upgrade to Premium for ' + p + '.',
    banned: 'Your account is blocked. If you have questions, write to us via "Report a bug".',
    close: 'Close', offline: 'No internet connection. Check it and try again',
    signup: 'Create an account', signin: 'Sign in to your account',
    notConfigured: 'Supabase is not set up: add SUPABASE_URL and SUPABASE_ANON_KEY to config.js',
    name: 'Your name', password: 'Password (at least 6 characters)', signUpBtn: 'Sign up', signInBtn: 'Sign in',
    haveAcc: 'Have an account? Sign in', noAcc: 'No account? Sign up',
    hello: 'Hello', helloHint: 'Ask a question or send a photo, video or file',
    preparing: 'Preparing file...', msgPh: 'Type a message...',
    recent: 'Recent chats', noChats: 'No chats yet',
    camera: 'Take photo', videoOpt: 'Record video', micPerm: 'Microphone access is required', micRec: 'Recording… tap to stop', micWork: 'Transcribing voice…', micFail: 'Could not recognize the voice', gallery: 'Gallery (photo, video)', fileOpt: 'File (PDF, TXT)',
    settings: 'Settings', usageToday: 'Used today', resetNote: 'The limit resets every day at 00:00',
    perk1: (p, f) => '• ' + p + ' questions a day (free: ' + f + ')',
    perk2: '• Strongest model: accurate answers, complex code', perk3: '• Long, detailed answers',
    perk4: '• Deeper analysis of photos and files', buy: 'Buy Premium', codePh: 'Activation code',
    premiumActive: 'Premium is active',
    premiumActiveMsg: (p) => p + ' questions a day and the strongest model are on.',
    until: 'Valid until', clearAll: 'Delete all chats', logoutBtn: 'Sign out', language: 'Language',
    chooseLang: 'Choose your language', codeTitle: 'Code', codeAsk: 'What code do you need?', codeRun: 'Write code', imgTitle: 'Images', imgAsk: 'What should I draw? (e.g. mountains at sunset)', imgRun: 'Create image', imgFail: 'The image failed to load. Try again', ghTitle: 'GitHub', ghLogin: 'Sign in with GitHub', ghCodeHint: 'Open the page and enter this code:', ghOpen: 'Open github.com/login/device', ghWait: 'Waiting for confirmation…', ghLogout: 'Sign out of GitHub', ghAsk: 'Ask about a repository or request a code change', ghNoId: 'Add GITHUB_CLIENT_ID to config.js', ghAllow: 'Run', ghDeny: 'Cancel', connectors: 'Connectors', connect: 'Connect', disconnect: 'Disconnect', notConnected: 'Not connected', connectedAs: 'Connected', openIt: 'Open',
    theme: 'Theme', dark: 'Dark', light: 'Light', winterTitle: 'Winter atmosphere', winterOn: 'On', winterOff: 'Off', winterHint: 'Snowflakes, blue-white lights and a Santa hat',
    modelTitle: 'Model', modelAuto: 'Auto', modelAutoD: 'Chosen by your plan', modelFast: 'Fast', modelFastD: 'Replies quickly',
    modelPro: 'Pro', modelProD: 'For complex tasks (Premium)', proOnly: 'The Pro model is available on Premium only',
    stop: 'Stop', regen: 'Regenerate',
    search: 'Search chats', noMatch: 'Nothing found', rename: 'Rename', renameTitle: 'Chat name', save: 'Save',
    report: 'Report a bug', reportAsk: 'What happened? Describe the bug', reportSend: 'Send', reportEmpty: 'Describe the bug',
    reportOk: 'Your message was sent. The reply will arrive in Notifications.',
    notifTitle: 'Notifications', nAll: 'All', nUnread: 'Unread', nMarkRead: 'Mark as read', nNone: 'No notifications',
    tNow: 'now', tMin: 'min ago', tHr: 'h ago', tDay: 'd ago',
    genTitle: 'Generating response', genTime: 'Elapsed',
    admTitle: 'Admin panel',
    notifDoneTitle: 'AI response ready',
    nyTitle: 'New Year 2027', tlTitle: 'Translator', tlAsk: 'Enter the text to translate', tlRun: 'Translate', tlTo: 'Translate to', tlResult: 'Translation',
  },
};

const detectLang = () => {
  try {
    const l = (Intl.DateTimeFormat().resolvedOptions().locale || '').slice(0, 2);
    return l === 'ru' ? 'ru' : l === 'en' ? 'en' : 'kk';
  } catch (e) {
    return 'kk';
  }
};

// Ағымдағы тіл: Main әр рендерде жаңартады, төмендегі компоненттер осыны оқиды
let tr = STR.kk;

const modelName = (id) => (id === 'fast' ? tr.modelFast : id === 'pro' ? tr.modelPro : tr.modelAuto);
const modelDesc = (id) => (id === 'fast' ? tr.modelFastD : id === 'pro' ? tr.modelProD : tr.modelAutoD);

// Лимит таусылғанда немесе аккаунт бұғатталғанда хабар көрсетеді
const limitAlert = (q, onPremium) => {
  if (q.banned) {
    Alert.alert(tr.error, tr.banned);
    return;
  }
  Alert.alert(
    tr.limitHit,
    q.premium ? tr.limitTomorrow : tr.limitFree(FREE_DAILY, PREMIUM_DAILY),
    q.premium || !onPremium
      ? [{ text: 'OK' }]
      : [{ text: tr.close, style: 'cancel' }, { text: 'Premium', onPress: onPremium }]
  );
};

// Файл мазмұны (data) жадта ғана тұрады, тарихқа аты мен түрі сақталады
const strip = (m) =>
  m.file ? { ...m, file: { name: m.file.name, mimeType: m.file.mimeType, uri: m.file.uri } } : m;

const IMAGE_API = 'https://dux-ai.muhammedali8103.workers.dev';

const isImagePrompt = (text) => {
  const value = text.trim();
  if (/^(\/image\s+|нарисуй\b|сгенерируй\s+(картинку|изображение)|создай\s+(картинку|изображение)|draw\b|generate\s+(an?\s+)?image\b|create\s+(an?\s+)?image\b|make\s+(an?\s+)?picture\b)/i.test(value)) return true;

  // Also recognize pasted image prompts that contain an explicit generation
  // instruction, or begin directly with a photorealistic image description.
  const hasGenerationIntent = value.length > 80 &&
    /\b(?:generate|create|make|draw|render|produce)\b[\s\S]{0,120}\b(?:image|picture|photo|photograph|illustration)\b/i.test(value);
  const startsAsImageDescription =
    /^(?:a|an)\s+(?:(?:hyper[- ]?realistic|photorealistic|photo[- ]?realistic|cinematic|professional)\s+){0,3}(?:photo|photograph|image|picture|illustration)\b/i.test(value);

  return hasGenerationIntent || startsAsImageDescription;
};

async function generateImage(prompt, accessToken) {
  const response = await fetch(IMAGE_API + '/api/image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + accessToken,
    },
    body: JSON.stringify({ prompt: prompt.replace(/^\/image\s+/i, '').trim() }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Не удалось создать изображение');
  if (!data.image) throw new Error('Сервер вернул пустое изображение');
  return 'data:' + (data.mimeType || 'image/png') + ';base64,' + data.image;
}

const isGhIntent = (t) =>
  /github|гитхаб|гит\s?хаб|репозитор|\brepo\b|\brepos\b|коммит|commit|\bissues?\b|pull request|мой проект|мои проекты|my project|менің жоба|\b[\w.-]+\/[\w.-]+\b.*(файл|file|код|code)/i.test(t);

const isImage = (f) => !!f && !!f.mimeType && f.mimeType.indexOf('image/') === 0;
const isVideo = (f) => !!f && !!f.mimeType && f.mimeType.indexOf('video/') === 0;

const readBase64 = (uri) =>
  new Promise((resolve, reject) => {
    const fail = () => reject(new Error(tr.readFail));
    const xhr = new XMLHttpRequest();
    xhr.responseType = 'blob';
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = fail;
      reader.readAsDataURL(xhr.response);
    };
    xhr.onerror = fail;
    xhr.open('GET', uri);
    xhr.send();
  });

// Ескі хабарламалардағы файл мазмұны жадта жоқ болса, uri арқылы қайта оқимыз (соңғы 3 файл)
const withData = async (msgs) => {
  const out = msgs.slice();
  let n = 0;
  for (let i = out.length - 1; i >= 0 && n < 3; i--) {
    const f = out[i].file;
    if (!f) continue;
    n++;
    if (!f.data && f.uri) {
      try {
        out[i] = { ...out[i], file: { ...f, data: await readBase64(f.uri) } };
      } catch (e) {}
    }
  }
  return out;
};

// Модель LaTeX жазып жіберсе, оны қарапайым мәтінге айналдырады (код блоктарына тиіспейді)
const plainMath = (t) =>
  t
    .replace(/\\(?:left|right)\b/g, '')
    .replace(/\\\(|\\\)|\\\[|\\\]|\$\$/g, '')
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)')
    .replace(/\^\{([^{}]*)\}/g, '^($1)')
    .replace(/_\{([^{}]*)\}/g, '_($1)')
    .replace(/\\times\b/g, '×').replace(/\\cdot\b/g, '·').replace(/\\div\b/g, '÷')
    .replace(/\\pm\b/g, '±').replace(/\\leq?\b/g, '≤').replace(/\\geq?\b/g, '≥')
    .replace(/\\neq\b/g, '≠').replace(/\\approx\b/g, '≈').replace(/\\infty\b/g, '∞')
    .replace(/\\pi\b/g, 'π').replace(/\\alpha\b/g, 'α').replace(/\\beta\b/g, 'β')
    .replace(/\\theta\b/g, 'θ').replace(/\\Delta\b/g, 'Δ').replace(/\\(?:rightarrow|to)\b/g, '→');

// **қалың** және `код` белгілерін өңдейді
const inline = (str) =>
  str.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((p, i) => {
    if (p.length > 4 && p.indexOf('**') === 0) return <Text key={i} style={s.bold}>{p.slice(2, -2)}</Text>;
    if (p.length > 2 && p[0] === '`') return <Text key={i} style={s.inlineCode}>{p.slice(1, -1)}</Text>;
    return p;
  });

// Жауапты мәтін мен код блоктарына бөледі (``` ... ```)
function RichText({ text, onCopy, copied }) {
  const parts = String(text).split('```');
  return (
    <View style={s.rich}>
      {parts.map((part, i) => {
        if (i % 2 === 1) {
          const nl = part.indexOf('\n');
          const lang = nl > -1 ? part.slice(0, nl).trim() : '';
          const code = (nl > -1 ? part.slice(nl + 1) : part).replace(/\n$/, '');
          return (
            <View key={i} style={s.codeBox}>
              <View style={s.codeHead}>
                <Text style={s.codeLang}>{lang || tr.code}</Text>
                <TouchableOpacity onPress={() => onCopy(code)} hitSlop={10} style={s.codeCopy}>
                  <Ionicons name={copied === code ? 'checkmark' : 'copy-outline'} size={15} color={C.muted} />
                  <Text style={s.codeCopyText}>{copied === code ? tr.copied : tr.copy}</Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <Text style={s.codeText} selectable>{code}</Text>
              </ScrollView>
            </View>
          );
        }
        if (!part.trim()) return null;
        const lines = plainMath(part).trim().split('\n');
        return (
          <Text key={i} style={s.botText} selectable>
            {lines.map((ln, k) => {
              const h = ln.match(/^#{1,4}\s+(.*)$/);
              const b = ln.match(/^\s*[-*]\s+(.*)$/);
              const node = h ? (
                <Text style={s.heading}>{inline(h[1])}</Text>
              ) : b ? (
                <Text>{'•  '}{inline(b[1])}</Text>
              ) : (
                <Text>{inline(ln)}</Text>
              );
              return <Text key={k}>{k > 0 ? '\n' : ''}{node}</Text>;
            })}
          </Text>
        );
      })}
    </View>
  );
}

// Хабарлама шыққанда жұмсақ пайда болады
function Appear({ children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

// "Generating response" плашкасы
function GeneratingPill() {
  const pulse = useRef(new Animated.Value(0)).current;
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    const t = setInterval(() => setSec((n) => n + 1), 1000);
    return () => { loop.stop(); clearInterval(t); };
  }, []);
  return (
    <View style={s.genPill}>
      <Animated.View style={{
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.2] }) }],
        opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }),
      }}>
        <Ionicons name="sparkles" size={22} color={C.accent} />
      </Animated.View>
      <View>
        <Text style={s.genTitle}>{tr.genTitle}</Text>
        <Text style={s.genSub}>{tr.genTime}: {String(sec).padStart(2, '0')}s</Text>
      </View>
    </View>
  );
}

const ago = (iso) => {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return tr.tNow;
  if (m < 60) return m + ' ' + tr.tMin;
  const h = Math.floor(m / 60);
  if (h < 24) return h + ' ' + tr.tHr;
  return Math.floor(h / 24) + ' ' + tr.tDay;
};

function FileThumb({ file, size }) {
  if (isImage(file) && file.uri) {
    return <Image source={{ uri: file.uri }} style={{ width: size, height: size, borderRadius: 10 }} />;
  }
  const icon = isVideo(file) ? 'videocam' : 'document-text';
  return (
    <View style={[s.thumbIcon, { width: size, height: size }]}>
      <Ionicons name={icon} size={size * 0.5} color={C.muted} />
    </View>
  );
}

function Main() {
  const insets = useSafeAreaInsets();
  const [errInfo, setErrInfo] = useState(null);
  const actions = useRef({}); // «Қайталау» батырмасы әрқашан соңғы функцияны шақырады
  const [chats, setChats] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [picking, setPicking] = useState(false);
  const [ready, setReady] = useState(false);
  const [file, setFile] = useState(null);
  const [sheet, setSheet] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const recTimer = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState('in');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState({ premium: false, used: 0, limit: FREE_DAILY, until: null });
  const [settings, setSettings] = useState(false);
  const [copied, setCopied] = useState(null);
  const [lang, setLang] = useState(detectLang());
  const [theme, setTheme] = useState(Appearance.getColorScheme() === 'light' ? 'light' : 'dark');
  const [winter, setWinter] = useState(true);
  const [snow, setSnow] = useState(true);
  const [iconColor, setIconColor] = useState('');
  const [confirmDlg, setConfirmDlg] = useState(null);
  const [model, setModel] = useState('auto');
  const [modelSheet, setModelSheet] = useState(false);
  // Ағымдағы тақырып пен тілді глобалдарға жазамыз (төмендегі компоненттер осыны оқиды)
  C = iconColor ? { ...THEMES[theme], accent: iconColor, accentInk: '#0C1628' } : THEMES[theme];
  const styleKey = theme + iconColor;
  if (!STYLES[styleKey]) STYLES[styleKey] = makeStyles(C);
  s = STYLES[styleKey];
  useEffect(() => {
    AsyncStorage.multiGet([SNOW_KEY, ICON_KEY]).then(([[, sn], [, ic]]) => {
      if (sn === '0') setSnow(false);
      if (ICON_COLORS.includes(ic)) setIconColor(ic);
    }).catch(() => {});
  }, []);
  tr = STR[lang];
  setGeminiLang(lang);
  const [codeInput, setCodeInput] = useState('');
  // Іске қосу кезеңі: loading -> lang (тек бірінші рет) -> logo -> app
  const [stage, setStage] = useState('loading');
  // Code беті
  const [codeOpen, setCodeOpen] = useState(false);
  const [codePrompt, setCodePrompt] = useState('');
  const [codeAnswer, setCodeAnswer] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  // Сурет жасау беті
  const [imgOpen, setImgOpen] = useState(false);
  const [imgPrompt, setImgPrompt] = useState('');
  const [imgUrl, setImgUrl] = useState('');
  const [imgBusy, setImgBusy] = useState(false);
  // GitHub беті
  const GH_KEY = 'dux_gh_token';
  const [ghOpen, setGhOpen] = useState(false);
  const [ghToken, setGhToken] = useState('');
  const [ghLogin, setGhLogin] = useState(null);
  const [ghName, setGhName] = useState('');
  const [ghMsgs, setGhMsgs] = useState([]);
  const [ghInput, setGhInput] = useState('');
  const [ghBusy, setGhBusy] = useState(false);
  const [ghStatus, setGhStatus] = useState('');
  const ghHist = useRef([]);
  const ghCancel = useRef(false);
  // Чат іздеу, атын өзгерту, қате туралы хабарлау
  const [chatQuery, setChatQuery] = useState('');
  const [renameId, setRenameId] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  // Хабарламалар
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [notifTab, setNotifTab] = useState('all');
  // Админ панель (AdminPanel.js)
  const [adminOpen, setAdminOpen] = useState(false);
  // Аудармашы беті
  const [tlOpen, setTlOpen] = useState(false);
  // Жаңа жылдық оқиға (сыйлықтар мен 2027 санауыш)
  const [nyOpen, setNyOpen] = useState(false);
  const [nyClaimed, setNyClaimed] = useState({});
  useEffect(() => {
    AsyncStorage.getItem('ny_event_2027_v1').then((raw) => {
      if (raw) { try { setNyClaimed(JSON.parse(raw) || {}); } catch (e) {} }
    }).catch(() => {});
  }, []);
  const claimNyGift = (id, msg) => {
    const next = { ...nyClaimed, [id]: true };
    setNyClaimed(next);
    AsyncStorage.setItem('ny_event_2027_v1', JSON.stringify(next)).catch(() => {});
    Alert.alert(tr.nyTitle || 'Жаңа жылдық оқиға', msg);
  };
  const nyEndMs = new Date('2027-01-05T23:59:59+05:00').getTime();
  const nyActive = Date.now() <= nyEndMs;
  const nyDaysLeft = Math.max(0, Math.ceil((new Date('2027-01-05T23:59:59+05:00').getTime() - Date.now()) / 86400000));
  const nyToday = new Date().toISOString().slice(0, 10);
  const nySeedStr = String(uid || 'guest') + ':' + nyToday;
  let nyHash = 0;
  for (let i = 0; i < nySeedStr.length; i++) nyHash = ((nyHash << 5) - nyHash + nySeedStr.charCodeAt(i)) | 0;
  const nyCodeSuffix = Math.abs(nyHash).toString(36).toUpperCase().slice(0, 4).padStart(4, 'X');
  const nyDailyPromo = 'NY27-' + nyCodeSuffix;
  const nyDailyGifts = [
    { kk: 'Жеке промокод: ' + nyDailyPromo + ' · 2027 тілек жинағы', ru: 'Личный промокод: ' + nyDailyPromo + ' · Набор поздравлений', en: 'Personal code: ' + nyDailyPromo + ' · Greeting pack' },
    { kk: 'Жеке промокод: ' + nyDailyPromo + ' · Қысқы ашықхат идеясы', ru: 'Личный промокод: ' + nyDailyPromo + ' · Идея открытки', en: 'Personal code: ' + nyDailyPromo + ' · Postcard idea' },
    { kk: 'Жеке промокод: ' + nyDailyPromo + ' · 2027 мақсаттар жоспары', ru: 'Личный промокод: ' + nyDailyPromo + ' · План целей 2027', en: 'Personal code: ' + nyDailyPromo + ' · 2027 goals plan' },
    { kk: 'Жеке промокод: ' + nyDailyPromo + ' · VIP қысқы көңіл-күй 🎄', ru: 'Личный промокод: ' + nyDailyPromo + ' · VIP зимний бонус 🎄', en: 'Personal code: ' + nyDailyPromo + ' · VIP winter bonus 🎄' },
  ];
  const nyTodayGift = nyDailyGifts[Math.abs(nyHash) % nyDailyGifts.length];
  const [tlText, setTlText] = useState('');
  const [tlTarget, setTlTarget] = useState('en');
  const [tlResult, setTlResult] = useState('');
  const [tlBusy, setTlBusy] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const list = useRef(null);
  const chatsOwner = useRef(null);
  const runRef = useRef(0);

  const active = chats.find((c) => c.id === activeId);
  const messages = active ? active.messages : [];
  const premium = status.premium;
  const dev = !!status.dev;
  const used = status.used;
  const limit = status.limit;
  const left = Math.max(0, limit - used);
  const uid = session ? session.user.id : null;
  const profile = session
    ? { name: (session.user.user_metadata && session.user.user_metadata.name) || session.user.email || tr.user }
    : null;
  const topPad = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0);
  const shownChats = chatQuery.trim()
    ? chats.filter((c) => c.title.toLowerCase().indexOf(chatQuery.trim().toLowerCase()) > -1)
    : chats;
  const unread = notifs.filter((n) => !n.is_read).length;
  const shownNotifs = notifTab === 'unread' ? notifs.filter((n) => !n.is_read) : notifs;

  // Таңдалған тіл құрылғыда сақталады. Тіл сақталмаған болса (бірінші ашу), тіл таңдау экраны шығады
  useEffect(() => {
    AsyncStorage.getItem(LANG)
      .then((l) => {
        if (l && STR[l]) {
          setLang(l);
          setStage('logo');
        } else {
          setStage('lang');
        }
      })
      .catch(() => setStage('logo'));
  }, []);

  // Тақырып пен модель таңдауы сақталады
  useEffect(() => {
    AsyncStorage.multiGet([THEME_KEY, MODEL_KEY, WINTER_KEY])
      .then((r) => {
        const t = r[0][1];
        const m = r[1][1];
        if (t === 'light' || t === 'dark') setTheme(t);
        const w = pairs[2] && pairs[2][1];
        if (w === '0' || w === '1') setWinter(w === '1');
        if (m && MODEL_IDS.indexOf(m) > -1) setModel(m);
      })
      .catch(() => {});
  }, []);

  // Логотип экраны 1.5 секунд тұрады, содан кейін қолданба ашылады
  useEffect(() => {
    if (stage !== 'logo') return;
    const t = setTimeout(() => setStage('app'), 1500);
    return () => clearTimeout(t);
  }, [stage]);

  const chooseLang = (l) => {
    setLang(l);
    AsyncStorage.setItem(LANG, l).catch(() => {});
  };

  const chooseTheme = (t) => {
    setTheme(t);
    AsyncStorage.setItem(THEME_KEY, t).catch(() => {});
  };
  const toggleWinter = () => {
    const next = !winter;
    setWinter(next);
    AsyncStorage.setItem(WINTER_KEY, next ? '1' : '0').catch(() => {});
  };

  const chooseModel = (m) => {
    if (m === 'pro' && !premium && !dev) {
      setModelSheet(false);
      Alert.alert(tr.modelPro, tr.proOnly, [
        { text: tr.close, style: 'cancel' },
        { text: 'Premium', onPress: () => setTimeout(() => setSettings(true), 300) },
      ]);
      return;
    }
    setModel(m);
    setModelSheet(false);
    AsyncStorage.setItem(MODEL_KEY, m).catch(() => {});
  };

  // Ештеңе қатып қалмауы үшін: 5 сек кейін экранды мәжбүрлеп ашамыз
  useEffect(() => {
    const t = setTimeout(() => {
      setAuthReady(true);
      setReady(true);
    }, 5000);
    return () => clearTimeout(t);
  }, []);

  // Аккаунт сессиясы (Supabase)
  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => {})
      .finally(() => setAuthReady(true));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, sess) => setSession(sess));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Хабарлама рұқсатын сұраймыз (қолданба фонда болғанда жауап дайын болса хабарлама келеді)
  useEffect(() => {
    if (uid) askNotifPerm();
  }, [uid]);

  // Тариф және бүгінгі қолдану серверден
  useEffect(() => {
    if (!uid) {
      setStatus({ premium: false, used: 0, limit: FREE_DAILY, until: null });
      return;
    }
    supabase.rpc('get_status').then(({ data, error }) => {
      if (!error && data) setStatus(data);
    });
  }, [uid]);

  // Қолданба ішіндегі хабарламалар (әр 30 секунд сайын жаңарады)
  const loadNotifs = async () => {
    if (!uid) return;
    const { data, error } = await supabase.rpc('get_notifications');
    if (error || !data) return;
    setNotifs(data);
    // Жаңа хабарламалар — жүйелік хабарлама (push) ретінде көрсетіледі
    try {
      const key = 'seen_notifs_' + uid;
      const raw = await AsyncStorage.getItem(key);
      const seen = new Set(raw ? JSON.parse(raw) : []);
      const fresh = data.filter((n) => !n.is_read && !seen.has(n.id));
      if (raw && fresh.length) {
        await askNotifPerm();
        for (const n of fresh.slice(0, 3)) {
          await Notifications.scheduleNotificationAsync({
            content: { title: n.title, body: String(n.body || '').slice(0, 180), data: { admin: true } },
            trigger: null,
          }).catch(() => {});
        }
      }
      data.forEach((n) => seen.add(n.id));
      await AsyncStorage.setItem(key, JSON.stringify(Array.from(seen).slice(-200)));
    } catch (e) {}
  };

  useEffect(() => {
    if (!uid) {
      setNotifs([]);
      return;
    }
    loadNotifs();
    const t = setInterval(loadNotifs, 30000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') loadNotifs(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [uid]);

  const markRead = (id) => {
    setNotifs((p) => p.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    supabase.rpc('mark_notification_read', { p_id: id }).then(() => {});
  };

  // Чаттар әр аккаунт үшін құрылғыда бөлек сақталады
  useEffect(() => {
    if (!authReady) return;
    chatsOwner.current = null;
    setReady(false);
    setActiveId(null);
    if (!uid) {
      setChats([]);
      setReady(true);
      return;
    }
    (async () => {
      try {
        const key = CHATS + '_' + uid;
        let saved = JSON.parse((await AsyncStorage.getItem(key)) || 'null');
        if (!saved) {
          // Бұрынғы (аккаунтсыз) чаттарды бірінші кірген аккаунтқа көшіреміз
          saved = JSON.parse((await AsyncStorage.getItem(CHATS)) || 'null');
          if (!saved) {
            const old = JSON.parse((await AsyncStorage.getItem(OLD_HISTORY)) || '[]');
            const first = old.find((m) => m.role === 'user');
            saved = old.length
              ? [{ id: String(Date.now()), title: ((first && first.text) || tr.oldChat).slice(0, 40), messages: old, updatedAt: Date.now() }]
              : [];
          }
          AsyncStorage.removeItem(CHATS).catch(() => {});
          AsyncStorage.removeItem(OLD_HISTORY).catch(() => {});
        }
        chatsOwner.current = uid;
        setChats(saved);
      } catch (e) {
        Alert.alert(tr.error, e.message);
      } finally {
        setReady(true);
      }
    })();
  }, [uid, authReady]);

  useEffect(() => {
    if (!ready || !uid || chatsOwner.current !== uid) return;
    const clean = chats.map((c) => ({ ...c, messages: c.messages.map(strip) }));
    AsyncStorage.setItem(CHATS + '_' + uid, JSON.stringify(clean)).catch(() => {});
  }, [chats, ready, uid]);

  // Android "артқа" батырмасы ашық менюді жабады
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (drawerOpen) {
        closeDrawer();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [drawerOpen]);

  const upsert = (id, mutate) =>
    setChats((prev) => {
      const found = prev.find((c) => c.id === id);
      const current = found || { id: id, title: '', messages: [], updatedAt: 0 };
      const msgs = mutate(current.messages);
      if (!msgs.length) return prev.filter((c) => c.id !== id);
      const first = msgs.find((m) => m.role === 'user');
      const title = current.customTitle || (first && (first.text || (first.file && first.file.name))) || tr.newChat;
      const updated = { id: id, title: title.slice(0, 40), customTitle: current.customTitle, messages: msgs, updatedAt: Date.now() };
      return [updated].concat(prev.filter((c) => c.id !== id));
    });

  const openDrawer = () => {
    Keyboard.dismiss();
    progress.setValue(0);
    setDrawerOpen(true);
    Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  };

  const closeDrawer = () => {
    Animated.timing(progress, { toValue: 0, duration: 180, useNativeDriver: true }).start(() =>
      setDrawerOpen(false)
    );
  };

  const newChat = () => {
    if (loading) return;
    setActiveId(null);
    setFile(null);
    setInput('');
    if (drawerOpen) closeDrawer();
  };

  const openChat = (id) => {
    if (loading) return;
    setActiveId(id);
    setFile(null);
    closeDrawer();
  };

  const deleteChat = (id) => {
    if (loading) return;
    setConfirmDlg({
      title: tr.delChatQ,
      message: tr.delChatMsg,
      confirmText: tr.delete,
      cancelText: tr.cancel,
      danger: true,
      icon: 'trash-outline',
      onConfirm: () => {
        setChats((prev) => prev.filter((c) => c.id !== id));
        if (id === activeId) setActiveId(null);
      },
    });
  };

  const startRename = (c) => {
    setRenameId(c.id);
    setRenameText(c.title);
  };

  const saveRename = () => {
    const t = renameText.trim().slice(0, 40);
    if (t) {
      setChats((prev) => prev.map((c) => (c.id === renameId ? { ...c, title: t, customTitle: t } : c)));
    }
    setRenameId(null);
  };

  const activate = async () => {
    const code = codeInput.trim();
    if (!code) return;
    const { data, error } = await supabase.rpc('redeem_code', { p_code: code });
    if (error || !data) {
      Alert.alert(tr.badCode, tr.badCodeMsg);
      return;
    }
    setStatus(data);
    setCodeInput('');
    Alert.alert(tr.premiumOn, tr.premiumOnMsg(PREMIUM_DAILY));
  };

  const clearAll = () =>
    setConfirmDlg({
      title: tr.clearAllQ,
      message: tr.clearAllMsg,
      confirmText: tr.delete,
      cancelText: tr.cancel,
      danger: true,
      icon: 'trash-outline',
      onConfirm: () => {
        setChats([]);
        setActiveId(null);
      },
    });

  const submitAuth = async () => {
    const email = emailInput.trim();
    if (!email || passInput.length < 6) {
      Alert.alert(tr.error, tr.authNeed);
      return;
    }
    if (mode === 'up' && !nameInput.trim()) {
      Alert.alert(tr.error, tr.needName);
      return;
    }
    setBusy(true);
    try {
      if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({
          email: email,
          password: passInput,
          options: { data: { name: nameInput.trim() } },
        });
        if (error) throw error;
        if (!data.session) Alert.alert(tr.confirmEmail, tr.confirmEmailMsg);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email, password: passInput });
        if (error) throw error;
      }
      setPassInput('');
    } catch (e) {
      Alert.alert(tr.error, e.message);
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    setConfirmDlg({
      title: tr.logoutQ,
      message: tr.logoutMsg,
      confirmText: tr.logout,
      cancelText: tr.cancel,
      danger: true,
      icon: 'log-out-outline',
      onConfirm: () => {
        supabase.auth.signOut().catch(() => {});
        progress.setValue(0);
        setDrawerOpen(false);
        setActiveId(null);
        setFile(null);
        setInput('');
      },
    });
  };

  const attach = (picked) => {
    if (picked.data.length > MAX_BASE64) {
      Alert.alert(tr.fileBig, tr.fileBigMsg);
      return;
    }
    setFile(picked);
  };

  const pickMedia = async (camera, kind) => {
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return Alert.alert(tr.camPerm);
      }
      const open = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      const result = await open({
        mediaTypes: kind === 'video' ? ['videos'] : kind === 'photo' ? ['images'] : ['images', 'videos'],
        base64: true,
        quality: 0.6,
        videoMaxDuration: 60,
      });
      if (result.canceled) return;
      const a = result.assets[0];
      if (a.fileSize && a.fileSize > MAX_FILE_BYTES) {
        Alert.alert(tr.fileBig, tr.fileBigMsg2);
        return;
      }
      const video = a.type === 'video' || (a.mimeType || '').indexOf('video/') === 0;
      setPicking(true);
      const data = a.base64 || (await readBase64(a.uri));
      attach({
        name: a.fileName || (video ? 'video.mp4' : 'photo.jpg'),
        uri: a.uri,
        mimeType: a.mimeType || (video ? 'video/mp4' : 'image/jpeg'),
        data: data,
      });
    } catch (e) {
      Alert.alert(tr.error, e.message);
    } finally {
      setPicking(false);
    }
  };

  const toggleMic = async () => {
    if (transcribing || loading) return;
    try {
      if (!recording) {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) return Alert.alert(tr.micPerm);
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRecSec(0);
        setRecording(true);
        recTimer.current = setInterval(() => setRecSec((n) => n + 1), 1000);
        return;
      }
      clearInterval(recTimer.current);
      setRecording(false);
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      const uri = recorder.uri;
      if (!uri) return;
      setTranscribing(true);
      const data = await readBase64(uri);
      const text = await transcribeAudio(API_KEY, data, 'audio/mp4', uri);
      if (text) setInput((p) => (p ? p + ' ' : '') + text);
    } catch (err) {
      Alert.alert(tr.micFail, err && err.message ? err.message : '');
    } finally {
      setTranscribing(false);
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'text/plain'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const a = result.assets[0];
      if (a.size && a.size > MAX_FILE_BYTES) {
        Alert.alert(tr.fileBig, tr.fileBigMsg);
        return;
      }
      setPicking(true);
      const data = await readBase64(a.uri);
      attach({ name: a.name, uri: a.uri, mimeType: a.mimeType || 'application/pdf', data: data });
    } catch (e) {
      Alert.alert(tr.error, e.message);
    } finally {
      setPicking(false);
    }
  };

  const copyText = async (t) => {
    try {
      await Clipboard.setStringAsync(t);
      setCopied(t);
      setTimeout(() => setCopied(null), 1500);
    } catch (e) {}
  };

  const choose = (fn) => {
    setSheet(false);
    setTimeout(fn, Platform.OS === 'ios' ? 600 : 250);
  };

  // Бір сұрақты орындайды: лимит -> чатқа қосу -> жауап (немесе сурет)
  // onAccepted берілсе (жаңа хабарлама), қате болғанда мәтін мен файл қайтарылады
  const run = async (id, base, userMsg, onAccepted) => {
    setLoading(true);
    let q;
    try {
      const { data, error } = await supabase.rpc('consume_request');
      if (error) throw error;
      q = data;
    } catch (e) {
      setLoading(false);
      Alert.alert(tr.error, e.message);
      return;
    }
    setStatus((p) => ({ ...p, used: q.used, limit: q.limit, premium: q.premium, dev: !!q.dev }));
    if (!q.ok) {
      setLoading(false);
      limitAlert(q, () => setSettings(true));
      return;
    }
    const token = ++runRef.current;
    const next = base.concat([userMsg]);
    upsert(id, () => next);
    if (onAccepted) onAccepted();
    const text = userMsg.text || '';
    try {
      let reply;
      if (!userMsg.file && isImagePrompt(text)) {
        const { data: authData, error: authError } = await supabase.auth.getSession();
        if (authError || !authData.session || !authData.session.access_token) {
          throw new Error('Сессия истекла. Войдите в аккаунт заново.');
        }
        const imageData = await generateImage(text, authData.session.access_token);
        reply = { role: 'model', text: 'Готово. Вот изображение:', imageData };
      } else if (ghToken && !userMsg.file && isGhIntent(text)) {
        // Жай чатта GitHub туралы жазса — ИИ өзі репозиторийді оқиды/өзгертеді
        ghHist.current.push({ role: 'user', content: text });
        const answer = await ghAgent(ghHist.current, ghToken, ghConfirm, () => {}, ghName);
        reply = { role: 'model', text: answer };
      } else {
        const useModel = model === 'pro' && !q.premium && !q.dev ? 'auto' : model;
        const answer = await askGemini(API_KEY, await withData(next), profile ? profile.name : '', q.premium, useModel);
        reply = { role: 'model', text: answer };
      }
      if (token !== runRef.current) return;
      notifyIfAway(tr.notifDoneTitle, reply.text);
      upsert(id, (m) => m.concat([reply]));
    } catch (e) {
      if (token !== runRef.current) return;
      if (onAccepted) {
        upsert(id, () => base);
        setInput(userMsg.text || '');
        setFile(userMsg.file || null);
      }
      setErrInfo({ message: e.message, offline: /Network request failed/i.test(e.message) ? tr.offline : '', retry: onAccepted ? () => actions.current.send() : () => actions.current.run(id, base, userMsg) });
    } finally {
      if (token === runRef.current) setLoading(false);
    }
  };

  const send = () => {
    const text = input.trim();
    if ((!text && !file) || loading || picking) return;
    const base = messages;
    const userMsg = file ? { role: 'user', text: text, file: file } : { role: 'user', text: text };
    let id = activeId;
    if (!id) {
      id = String(Date.now());
      setActiveId(id);
    }
    run(id, base, userMsg, () => {
      setInput('');
      setFile(null);
    });
  };

  // Жауапты тоқтату: жауап келсе де чатқа қосылмайды
  const stop = () => {
    runRef.current++;
    setLoading(false);
  };

  // Соңғы жауапты қайта жасау
  const regen = () => {
    if (loading || !active) return;
    const m = active.messages;
    const last = m[m.length - 1];
    const u = m[m.length - 2];
    if (!last || last.role !== 'model' || !u || u.role !== 'user') return;
    run(active.id, m.slice(0, m.length - 2), u);
  };

  useEffect(() => {
    AsyncStorage.getItem(GH_KEY).then((t) => { if (t) setGhToken(t); }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!ghToken) { setGhName(''); return; }
    ghUser(ghToken).then((u) => setGhName(u.login)).catch((e) => {
      if (/401/.test(e.message)) { setGhToken(''); AsyncStorage.removeItem(GH_KEY).catch(() => {}); }
    });
  }, [ghToken]);

  const ghSignIn = async () => {
    try {
      if (!GITHUB_CLIENT_ID) return Alert.alert(tr.ghNoId);
      ghCancel.current = false;
      const login = await ghStartLogin();
      setGhLogin(login);
      Linking.openURL(login.verification_uri).catch(() => {});
      const token = await ghPollToken(login, () => ghCancel.current);
      if (token) {
        await AsyncStorage.setItem(GH_KEY, token);
        setGhToken(token);
      }
    } catch (e) {
      Alert.alert(tr.error, e.message);
    } finally {
      setGhLogin(null);
    }
  };
  const ghSignOut = () => {
    setGhToken(''); setGhMsgs([]); ghHist.current = [];
    AsyncStorage.removeItem(GH_KEY).catch(() => {});
  };
  const ghConfirm = (text) =>
    new Promise((resolve) =>
      Alert.alert('GitHub', text, [
        { text: tr.ghDeny, style: 'cancel', onPress: () => resolve(false) },
        { text: tr.ghAllow, onPress: () => resolve(true) },
      ], { cancelable: false })
    );
  const ghSend = async () => {
    const text = ghInput.trim();
    if (!text || ghBusy) return;
    setGhBusy(true);
    setGhInput('');
    setGhMsgs((m) => m.concat([{ role: 'user', text }]));
    try {
      const { data: q, error } = await supabase.rpc('consume_request');
      if (error) throw error;
      setStatus((p) => ({ ...p, used: q.used, limit: q.limit, premium: q.premium, dev: !!q.dev }));
      if (!q.ok) {
        limitAlert(q);
        return;
      }
      ghHist.current.push({ role: 'user', content: text });
      const answer = await ghAgent(ghHist.current, ghToken, ghConfirm, setGhStatus, ghName);
      notifyIfAway(tr.notifDoneTitle, answer);
      setGhMsgs((m) => m.concat([{ role: 'model', text: answer }]));
    } catch (e) {
      setErrInfo({ message: e.message, offline: /Network request failed/i.test(e.message) ? tr.offline : '', retry: null });
    } finally {
      setGhBusy(false);
      setGhStatus('');
    }
  };

  // Сурет жасау (Cloudflare Worker)
  const makeImage = async () => {
    const text = imgPrompt.trim();
    if (!text || imgBusy) return;
    setImgBusy(true);
    setImgUrl('');
    try {
      const { data: q, error } = await supabase.rpc('consume_request');
      if (error) throw error;
      setStatus((p) => ({ ...p, used: q.used, limit: q.limit, premium: q.premium, dev: !!q.dev }));
      if (!q.ok) {
        setImgBusy(false);
        limitAlert(q);
        return;
      }
      const { data: authData } = await supabase.auth.getSession();
      const token = authData && authData.session && authData.session.access_token;
      if (!token) throw new Error('Сессия истекла. Войдите в аккаунт заново.');
      const url = await generateImage(text, token);
      notifyIfAway(tr.notifDoneTitle, tr.imgTitle);
      setImgUrl(url);
      setImgBusy(false);
    } catch (e) {
      setImgBusy(false);
      setErrInfo({ message: e.message, offline: /Network request failed/i.test(e.message) ? tr.offline : '', retry: () => actions.current.makeImage() });
    }
  };

  // Code бетінде код жазу
  const runCode = async () => {
    const text = codePrompt.trim();
    if (!text || codeBusy) return;
    setCodeBusy(true);
    try {
      const { data: q, error } = await supabase.rpc('consume_request');
      if (error) throw error;
      setStatus((p) => ({ ...p, used: q.used, limit: q.limit, premium: q.premium, dev: !!q.dev }));
      if (!q.ok) {
        limitAlert(q);
        return;
      }
      const ask =
        'Write clean, working code for this task. Reply with the code in fenced code blocks and a very short explanation.\n\n' + text;
      const useModel = model === 'pro' && !q.premium && !q.dev ? 'auto' : model;
      const answer = await askGemini(API_KEY, [{ role: 'user', text: ask }], profile ? profile.name : '', q.premium, useModel);
      notifyIfAway(tr.notifDoneTitle, answer);
      setCodeAnswer(answer);
    } catch (e) {
      setErrInfo({ message: e.message, offline: /Network request failed/i.test(e.message) ? tr.offline : '', retry: () => actions.current.runCode() });
    } finally {
      setCodeBusy(false);
    }
  };

  // Аудармашы: мәтінді таңдалған тілге аударады
  const runTranslate = async () => {
    const text = tlText.trim();
    if (!text || tlBusy) return;
    setTlBusy(true);
    try {
      const { data: q, error } = await supabase.rpc('consume_request');
      if (error) throw error;
      setStatus((p) => ({ ...p, used: q.used, limit: q.limit, premium: q.premium, dev: !!q.dev }));
      if (!q.ok) {
        limitAlert(q);
        return;
      }
      const target = TL_LANGS.find((l) => l.id === tlTarget) || TL_LANGS[2];
      const ask =
        'Translate the following text into ' + target.en +
        '. Reply with ONLY the translation, no explanations and no quotes.\n\n' + text;
      const useModel = model === 'pro' && !q.premium && !q.dev ? 'auto' : model;
      const answer = await askGemini(API_KEY, [{ role: 'user', text: ask }], '', q.premium, useModel);
      notifyIfAway(tr.notifDoneTitle, answer);
      setTlResult(answer.trim());
    } catch (e) {
      setErrInfo({ message: e.message, offline: /Network request failed/i.test(e.message) ? tr.offline : '', retry: () => actions.current.runTranslate() });
    } finally {
      setTlBusy(false);
    }
  };

  Object.assign(actions.current, { send, run, makeImage, runCode, runTranslate });

  // Қате туралы хабарлау: хат серверге (админ панельдегі «Хаттар») түседі.
  // Сервер қолжетімсіз болса, жүйелік «бөлісу» терезесі ашылады
  const sendReport = async () => {
    const t = reportText.trim();
    if (!t) {
      Alert.alert(tr.reportEmpty);
      return;
    }
    const info = [
      'OS: ' + Platform.OS + ' ' + Platform.Version,
      'Lang: ' + lang + ', theme: ' + theme + ', model: ' + model,
      'Plan: ' + (dev ? 'dev' : premium ? 'premium' : 'free') + ', used: ' + used + '/' + limit,
    ].join('\n');
    setReportBusy(true);
    try {
      const { error } = await supabase.rpc('submit_report', { p_body: t, p_meta: info });
      if (error) throw error;
      setReportOpen(false);
      setReportText('');
      Alert.alert(tr.reportOk);
    } catch (e) {
      if (/Network request failed/i.test(e.message)) {
        Alert.alert(tr.error, tr.offline);
      } else {
        try {
          await Share.share({ message: 'Dux AI bug report\n\n' + t + '\n\n' + info + '\nUser: ' + (uid || '-') });
          setReportOpen(false);
          setReportText('');
        } catch (e2) {}
      }
    } finally {
      setReportBusy(false);
    }
  };

  const canSend = (input.trim().length > 0 || !!file) && !loading && !picking;

  const renderMessage = ({ item, index }) => {
    if (item.role === 'user') {
      return (
        <Appear>
          <View style={s.userBubble}>
            {item.file ? (
              isImage(item.file) && item.file.uri ? (
                <Image source={{ uri: item.file.uri }} style={s.msgImage} />
              ) : (
                <View style={s.fileRow}>
                  <FileThumb file={item.file} size={36} />
                  <Text style={s.fileName} numberOfLines={1}>{item.file.name}</Text>
                </View>
              )
            ) : null}
            {!!item.text && <Text style={s.userText} selectable>{item.text}</Text>}
          </View>
          {!!item.text && (
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 3, marginRight: 4 }}>
              <TouchableOpacity
                onPress={() => copyText(item.text)}
                hitSlop={10}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 8 }}
              >
                <Ionicons name={copied === item.text ? 'checkmark' : 'copy-outline'} size={13} color={copied === item.text ? C.accent : C.muted} />
                <Text style={{ fontSize: 11, color: copied === item.text ? C.accent : C.muted, fontWeight: '600' }}>
                  {copied === item.text ? 'Көшірілді' : 'Көшіру'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </Appear>
      );
    }
    const isLast = index === messages.length - 1;
    return (
      <Appear>
        <View style={s.botRow}>
          <Image source={require('./assets/dux-icon.png')} style={s.botAvatar} />
          <View style={s.botBody}>
            <RichText text={item.text || ''} onCopy={copyText} copied={copied} />
            {!!item.imageData && <Image source={{ uri: item.imageData }} style={s.generatedImage} resizeMode="contain" />}
            <View style={[s.actions, { gap: 8, marginTop: 8, flexWrap: 'wrap' }]}>
              {!!item.text && (
                <TouchableOpacity
                  onPress={() => copyText(item.text)}
                  hitSlop={8}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border }}
                >
                  <Ionicons name={copied === item.text ? 'checkmark' : 'copy-outline'} size={14} color={copied === item.text ? C.accent : C.muted} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: copied === item.text ? C.accent : C.muted }}>
                    {copied === item.text ? 'Көшірілді' : 'Көшіру'}
                  </Text>
                </TouchableOpacity>
              )}
              {!!item.text && (
                <TouchableOpacity
                  onPress={() => Share.share({ message: item.text }).catch(() => {})}
                  hitSlop={8}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border }}
                >
                  <Ionicons name="share-outline" size={14} color={C.muted} />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: C.muted }}>Бөлісу / Сақтау</Text>
                </TouchableOpacity>
              )}
              {isLast && !loading && (
                <TouchableOpacity
                  onPress={regen}
                  hitSlop={8}
                  accessibilityLabel={tr.regen}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border }}
                >
                  <Ionicons name="refresh" size={14} color={C.muted} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Appear>
    );
  };

  const modelRows = MODEL_IDS.map((id) => {
    const locked = id === 'pro' && !premium && !dev;
    return (
      <TouchableOpacity key={id} style={s.sheetRow} onPress={() => chooseModel(id)}>
        <View style={s.sheetIcon}><Ionicons name={MODEL_ICON[id]} size={22} color={C.accent} /></View>
        <View style={s.flex}>
          <Text style={s.sheetText}>{modelName(id)}</Text>
          <Text style={s.cardHint}>{modelDesc(id)}</Text>
        </View>
        {locked ? (
          <Ionicons name="lock-closed" size={18} color={C.muted} />
        ) : model === id ? (
          <Ionicons name="checkmark-circle" size={22} color={C.accent} />
        ) : null}
      </TouchableOpacity>
    );
  });

  let body;
  if (!ready || !authReady) {
    body = <ActivityIndicator style={s.flex} color={C.accent} />;
  } else if (!session) {
    body = (
      <KeyboardAvoidingView style={[s.flex, s.loginWrap]} behavior="padding">
        <Image source={require('./assets/dux-icon.png')} style={s.logo} />
        <Text style={s.hello}>Dux AI</Text>
        <Text style={s.hint}>{mode === 'up' ? tr.signup : tr.signin}</Text>
        {!configured && (
          <Text style={[s.hint, { color: C.danger }]}>
            {tr.notConfigured}
          </Text>
        )}
        {mode === 'up' && (
          <View style={s.authField}>
            <TextInput
              style={s.loginInput}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder={tr.name}
              placeholderTextColor={C.muted}
              maxLength={30}
            />
          </View>
        )}
        <View style={s.authField}>
          <TextInput
            style={s.loginInput}
            value={emailInput}
            onChangeText={setEmailInput}
            placeholder="Email"
            placeholderTextColor={C.muted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
        <View style={s.authField}>
          <TextInput
            style={s.loginInput}
            value={passInput}
            onChangeText={setPassInput}
            placeholder={tr.password}
            placeholderTextColor={C.muted}
            secureTextEntry
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={submitAuth}
          />
        </View>
        <TouchableOpacity style={[s.newBtn, s.loginBtn, busy && s.sendOff]} onPress={submitAuth} disabled={busy}>
          {busy ? <ActivityIndicator color={C.accentInk} /> : <Text style={s.newBtnText}>{mode === 'up' ? tr.signUpBtn : tr.signInBtn}</Text>}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setMode(mode === 'up' ? 'in' : 'up')} hitSlop={10}>
          <Text style={s.authSwitch}>{mode === 'up' ? tr.haveAcc : tr.noAcc}</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    );
  } else {
    body = (
      <KeyboardAvoidingView style={s.flex} behavior="padding">
        <View style={s.header}>
          <TouchableOpacity style={s.iconBtn} onPress={openDrawer}>
            <Ionicons name="menu" size={26} color={C.text} />
          </TouchableOpacity>
          <Text style={s.headerTitle} numberOfLines={1}>{active ? active.title : 'Dux AI'}</Text>
          <View style={{ flexDirection: 'row' }}>
            <TouchableOpacity style={s.iconBtn} onPress={() => { setNotifOpen(true); loadNotifs(); }}>
              <Ionicons name="notifications-outline" size={24} color={C.text} />
              {unread > 0 && (
                <View style={s.bellBadge}><Text style={s.bellBadgeText}>{unread > 9 ? '9+' : unread}</Text></View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={s.iconBtn} onPress={newChat} disabled={loading}>
              <Ionicons name="create-outline" size={24} color={C.text} />
            </TouchableOpacity>
          </View>
        </View>

        <FlatList
          key={activeId || 'new'}
          ref={list}
          style={s.flex}
          contentContainerStyle={s.list}
          data={messages}
          extraData={theme + iconColor + winter + lang + loading + copied}
          keyExtractor={(_, i) => String(i)}
          onContentSizeChange={() => list.current && list.current.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={s.empty}>
              <View style={winter ? { marginTop: 26 } : null}>
                <Image source={require('./assets/dux-icon.png')} style={s.logo} />
                {winter && <SantaHat />}
              </View>
              <Text style={s.hello}>{tr.hello}, {profile ? profile.name : ''}</Text>
              <Text style={s.hint}>{tr.helloHint}</Text>
              <View style={[s.chips, winter && s.chipsGrid]}>
                {tr.suggestions.map((x) => (
                  <TouchableOpacity key={x.t} style={[s.chip, winter && s.chipTile]} onPress={() => setInput(x.t)}>
                    <View style={s.chipIcon}>
                      <Ionicons name={x.icon} size={20} color={C.accent} />
                    </View>
                    <Text style={[s.chipText, winter && s.chipTileText]}>{x.t}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          }
          renderItem={renderMessage}
          ListFooterComponent={
            loading ? (
              <View style={s.botRow}>
                <Image source={require('./assets/dux-icon.png')} style={s.botAvatar} />
                <GeneratingPill />
              </View>
            ) : null
          }
        />

        {(file || picking) && (
          <View style={s.preview}>
            {picking ? (
              <>
                <ActivityIndicator color={C.accent} />
                <Text style={s.previewName}>{tr.preparing}</Text>
              </>
            ) : (
              <>
                <FileThumb file={file} size={44} />
                <Text style={s.previewName} numberOfLines={1}>{file.name}</Text>
                <TouchableOpacity onPress={() => setFile(null)} style={s.iconBtn}>
                  <Ionicons name="close-circle" size={24} color={C.muted} />
                </TouchableOpacity>
              </>
            )}
          </View>
        )}

        {(recording || transcribing) && (
          <View style={s.recBanner}>
            {transcribing ? <ActivityIndicator color={C.accent} /> : <View style={s.recDot} />}
            <Text style={s.recText}>
              {transcribing ? tr.micWork : tr.micRec + '  ' + Math.floor(recSec / 60) + ':' + String(recSec % 60).padStart(2, '0')}
            </Text>
          </View>
        )}
        <View style={s.bar}>
          <TouchableOpacity style={s.modelPill} onPress={() => setModelSheet(true)} disabled={loading}>
            <Ionicons name={MODEL_ICON[model]} size={15} color={C.accent} />
            <Text style={s.modelPillText}>{modelName(model)}</Text>
            <Ionicons name="chevron-down" size={14} color={C.muted} />
          </TouchableOpacity>
          <View style={s.inputWrap}>
            <TouchableOpacity style={s.plusBtn} onPress={() => setSheet(true)} disabled={loading}>
              <Ionicons name="add" size={24} color={C.text} />
            </TouchableOpacity>
            <TextInput
              style={s.input}
              value={input}
              onChangeText={setInput}
              multiline
              placeholder={tr.msgPh}
              placeholderTextColor={C.muted}
            />
            {!loading && (!canSend || recording) ? (
              <TouchableOpacity style={[s.micBtn, recording && s.micOn]} onPress={toggleMic} disabled={transcribing}>
                <Ionicons name={recording ? 'stop' : 'mic'} size={20} color={recording ? '#fff' : C.accent} />
              </TouchableOpacity>
            ) : null}
            {loading ? (
              <TouchableOpacity style={s.sendBtn} onPress={stop} accessibilityLabel={tr.stop}>
                <Ionicons name="stop" size={18} color={C.accentInk} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[s.sendBtn, !canSend && s.sendOff]}
                onPress={send}
                disabled={!canSend}
              >
                <Ionicons name="arrow-up" size={20} color={canSend ? C.accentInk : C.muted} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  // 1) Іске қосылып жатыр
  if (stage === 'loading') return <View style={s.screen} />;

  // 2) Бірінші ашқанда: тіл таңдау
  if (stage === 'lang') {
    return (
      <SafeAreaView style={[s.screen, s.introWrap]}>
        <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
        <Image source={require('./assets/dux-icon.png')} style={s.logo} />
        <Text style={s.hello}>Dux AI</Text>
        <Text style={s.hint}>Тілді таңдаңыз · Выберите язык · Choose language</Text>
        <View style={s.langList}>
          {LANGS.map((l) => (
            <TouchableOpacity
              key={l.id}
              style={s.langItem}
              onPress={() => {
                chooseLang(l.id);
                setStage('logo');
              }}
            >
              <Text style={s.langItemText}>{l.label}</Text>
              <Ionicons name="chevron-forward" size={20} color={C.muted} />
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  // 3) Логотип экраны
  if (stage === 'logo') {
    return (
      <SafeAreaView style={[s.screen, s.introWrap]}>
        <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
        <Image source={require('./assets/dux-icon.png')} style={s.splashLogo} />
        <Text style={s.hello}>Dux AI</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.screen}>
      <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
      {winter && <WinterOverlay theme={theme} snow={snow} />}
      {body}

      {drawerOpen && (
        <View style={StyleSheet.absoluteFill}>
          <Animated.View
            style={[s.backdrop, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }) }]}
          >
            <Pressable style={s.flex} onPress={closeDrawer} />
          </Animated.View>
          <Animated.View
            style={[
              s.drawer,
              {
                width: DRAWER_W,
                paddingTop: topPad + 14,
                paddingBottom: insets.bottom + 8,
                transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-DRAWER_W, 0] }) }],
              },
            ]}
          >
            <View style={s.drawerHead}>
              <Image source={require('./assets/dux-icon.png')} style={s.drawerLogo} />
              <Text style={[s.drawerTitle, s.flex]}>Dux AI</Text>
              <TouchableOpacity
                onPress={() => chooseTheme(theme === 'dark' ? 'light' : 'dark')}
                hitSlop={10}
                style={s.themeBtn}
              >
                <Ionicons name={theme === 'dark' ? 'sunny-outline' : 'moon-outline'} size={22} color={C.text} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={s.newBtn} onPress={newChat} disabled={loading}>
              <Ionicons name="add" size={22} color={C.accentInk} />
              <Text style={s.newBtnText}>{tr.newChat}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.codeNav}
              onPress={() => {
                closeDrawer();
                setTimeout(() => setCodeOpen(true), 250);
              }}
            >
              <Ionicons name="code-slash-outline" size={20} color={C.accent} />
              <Text style={s.codeNavText}>{tr.codeTitle}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[s.codeNav, { marginTop: 8 }]}
              onPress={() => {
                closeDrawer();
                setTimeout(() => setImgOpen(true), 250);
              }}
            >
              <Ionicons name="image-outline" size={20} color={C.accent} />
              <Text style={s.codeNavText}>{tr.imgTitle}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[s.codeNav, { marginTop: 8 }]}
              onPress={() => {
                closeDrawer();
                setTimeout(() => setTlOpen(true), 250);
              }}
            >
              <Ionicons name="language-outline" size={20} color={C.accent} />
              <Text style={s.codeNavText}>{tr.tlTitle}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[s.codeNav, { marginTop: 8, borderColor: '#DC2626', backgroundColor: '#DC2626' }]}
              onPress={() => {
                closeDrawer();
                setTimeout(() => setNyOpen(true), 250);
              }}
            >
              <Text style={{ fontSize: 18 }}>🎄</Text>
              <Text style={[s.codeNavText, { color: '#FFFFFF', fontWeight: '800' }]}>New Year 2027</Text>
            </TouchableOpacity>

            {dev && (
              <TouchableOpacity
                style={[s.codeNav, { marginTop: 8, borderColor: '#3B82F6' }]}
                onPress={() => {
                  closeDrawer();
                  setTimeout(() => setAdminOpen(true), 250);
                }}
              >
                <Ionicons name="shield-checkmark-outline" size={20} color="#3B82F6" />
                <Text style={s.codeNavText}>{tr.admTitle}</Text>
              </TouchableOpacity>
            )}

            <Text style={s.section}>{tr.recent}</Text>
            <View style={s.searchBox}>
              <Ionicons name="search" size={18} color={C.muted} />
              <TextInput
                style={s.searchInput}
                value={chatQuery}
                onChangeText={setChatQuery}
                placeholder={tr.search}
                placeholderTextColor={C.muted}
                autoCorrect={false}
              />
              {!!chatQuery && (
                <TouchableOpacity onPress={() => setChatQuery('')} hitSlop={10}>
                  <Ionicons name="close-circle" size={18} color={C.muted} />
                </TouchableOpacity>
              )}
            </View>
            <FlatList
              data={shownChats}
              keyExtractor={(c) => c.id}
              style={s.flex}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<Text style={s.noChats}>{chatQuery ? tr.noMatch : tr.noChats}</Text>}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[s.chatItem, item.id === activeId && s.chatItemActive]}
                  onPress={() => openChat(item.id)}
                  onLongPress={() => deleteChat(item.id)}
                >
                  <Ionicons name="chatbubble-outline" size={18} color={C.muted} />
                  <Text style={s.chatTitle} numberOfLines={1}>{item.title}</Text>
                  <TouchableOpacity onPress={() => startRename(item)} hitSlop={8} accessibilityLabel={tr.rename}>
                    <Ionicons name="pencil-outline" size={17} color={C.muted} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => deleteChat(item.id)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={18} color={C.muted} />
                  </TouchableOpacity>
                </TouchableOpacity>
              )}
            />

            <View style={s.profileRow}>
              <View style={s.avatar}>
                <Text style={s.avatarText}>{profile ? profile.name.charAt(0).toUpperCase() : ''}</Text>
              </View>
              <Text style={s.profileName} numberOfLines={1}>
                {dev && <Text style={s.devTag}>DEV </Text>}
                {profile ? profile.name : ''}
              </Text>
              <Text style={[s.badge, dev ? s.badgeDev : premium && s.badgePro]}>{dev ? 'DEV' : premium ? 'PRO' : limit >= 99999 ? '∞' : left + '/' + limit}</Text>
              <TouchableOpacity
                onPress={() => {
                  closeDrawer();
                  setTimeout(() => setSettings(true), 250);
                }}
                hitSlop={10}
              >
                <Ionicons name="settings-outline" size={22} color={C.muted} />
              </TouchableOpacity>
              <TouchableOpacity onPress={logout} hitSlop={10}>
                <Ionicons name="log-out-outline" size={22} color={C.muted} />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      )}

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <Pressable style={s.sheetBackdrop} onPress={() => setSheet(false)}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <View style={s.grabber} />
            <TouchableOpacity style={s.sheetRow} onPress={() => choose(() => pickMedia(true, 'photo'))}>
              <View style={s.sheetIcon}><Ionicons name="camera" size={22} color={C.accent} /></View>
              <Text style={s.sheetText}>{tr.camera}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.sheetRow} onPress={() => choose(() => pickMedia(true, 'video'))}>
              <View style={s.sheetIcon}><Ionicons name="videocam" size={22} color={C.accent} /></View>
              <Text style={s.sheetText}>{tr.videoOpt}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.sheetRow} onPress={() => choose(() => pickMedia(false))}>
              <View style={s.sheetIcon}><Ionicons name="images" size={22} color={C.accent} /></View>
              <Text style={s.sheetText}>{tr.gallery}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.sheetRow} onPress={() => choose(pickDocument)}>
              <View style={s.sheetIcon}><Ionicons name="document-text" size={22} color={C.accent} /></View>
              <Text style={s.sheetText}>{tr.fileOpt}</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={modelSheet} transparent animationType="slide" onRequestClose={() => setModelSheet(false)}>
        <Pressable style={s.sheetBackdrop} onPress={() => setModelSheet(false)}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <View style={s.grabber} />
            <Text style={[s.cardTitle, { paddingHorizontal: 8, paddingTop: 4 }]}>{tr.modelTitle}</Text>
            {modelRows}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={renameId !== null} transparent animationType="fade" onRequestClose={() => setRenameId(null)}>
        <Pressable style={s.centerBackdrop} onPress={() => setRenameId(null)}>
          <Pressable style={s.renameBox} onPress={() => {}}>
            <Text style={s.cardTitle}>{tr.renameTitle}</Text>
            <TextInput
              style={s.renameInput}
              value={renameText}
              onChangeText={setRenameText}
              maxLength={40}
              autoFocus
              selectTextOnFocus
              onSubmitEditing={saveRename}
              placeholder={tr.renameTitle}
              placeholderTextColor={C.muted}
            />
            <View style={s.renameBtns}>
              <TouchableOpacity style={[s.ghostBtn, s.flex]} onPress={() => setRenameId(null)}>
                <Text style={s.ghostText}>{tr.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.newBtn, s.flex]} onPress={saveRename}>
                <Text style={s.newBtnText}>{tr.save}</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={nyOpen} animationType="slide" onRequestClose={() => setNyOpen(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <View style={s.header}>
              <TouchableOpacity style={s.iconBtn} onPress={() => setNyOpen(false)}>
                <Ionicons name="close" size={24} color={C.text} />
              </TouchableOpacity>
              <Text style={[s.brand, { color: C.gold }]}>{tr.nyTitle || 'Жаңа жылдық оқиға'}</Text>
              <View style={{ width: 40 }} />
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
              <View style={[s.card, { borderColor: C.gold, borderWidth: 1 }]}>
                <View style={{ alignItems: 'center', marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
                    <Text style={{ fontSize: 30 }}>🎅</Text>
                    <Text style={{ fontSize: 54 }}>🎄</Text>
                    <Text style={{ fontSize: 30 }}>🎅</Text>
                  </View>
                  <Text style={{ color: '#EF4444', fontSize: 13, fontWeight: '800', letterSpacing: 0.6, marginTop: 4 }}>
                    NEW YEAR 2027
                  </Text>
                </View>
                <Text style={{ color: C.text, fontSize: 20, fontWeight: '800', textAlign: 'center' }}>
                  {nyActive
                    ? (lang === 'ru' ? 'Подарки каждый день до 5 января! (осталось ' + nyDaysLeft + ' дн.)' : lang === 'en' ? 'Daily gifts until Jan 5! (' + nyDaysLeft + ' days left)' : '5 қаңтарға дейін күн сайын сыйлық! (' + nyDaysLeft + ' күн қалды)')
                    : (lang === 'ru' ? 'Событие завершено — с Новым 2027!' : lang === 'en' ? 'Event ended — Happy 2027!' : 'Оқиға аяқталды — 2027 құтты болсын!')}
                </Text>
                <Text style={{ color: C.muted, fontSize: 13.5, marginTop: 4, lineHeight: 19 }}>
                  {lang === 'ru'
                    ? 'Открывайте новогодние подарки и запускайте праздничные инструменты Dux AI.'
                    : lang === 'en'
                    ? 'Open your holiday gifts and try festive Dux AI tools.'
                    : 'Жаңа жылдық сыйлықтарды ашып, мерекелік Dux AI мүмкіндіктерін қолдан.'}
                </Text>
              </View>

              {[
                {
                  id: 'daily_' + nyToday,
                  icon: 'gift-outline',
                  color: '#EF4444',
                  title: lang === 'ru' ? 'Подарок дня (' + nyToday + ')' : lang === 'en' ? 'Daily Gift (' + nyToday + ')' : 'Бүгінгі сыйлық (' + nyToday + ')',
                  desc: nyTodayGift[lang] || nyTodayGift.kk,
                  reward: (lang === 'ru' ? 'Твой личный промокод на сегодня: ' : lang === 'en' ? 'Your personal promo code today: ' : 'Бүгінгі жеке промокодың: ') + nyDailyPromo,
                  prompt: lang === 'ru' ? 'Напиши красивое тёплое поздравление с Новым 2027 годом' : lang === 'en' ? 'Write a warm New Year 2027 wish' : '2027 жылға әдемі, жылы қазақша жаңа жылдық тілек жазып бер',
                },
                {
                  id: 'gift_goals',
                  icon: 'trophy-outline',
                  color: C.accent,
                  title: lang === 'ru' ? 'Подарок 2: План на 2027 год' : lang === 'en' ? 'Gift 2: 2027 Goals Plan' : 'Сыйлық 2: 2027 мақсаттар жоспары',
                  desc: lang === 'ru' ? '5 реальных целей и пошаговый план' : lang === 'en' ? '5 practical goals with steps' : '5 нақты мақсат және қадам-қадам жоспар',
                  reward: lang === 'ru' ? 'Открыто! Теперь можно нажать «Запустить».' : lang === 'en' ? 'Unlocked! Tap Run to start.' : 'Ашылды! «Іске қосу» батырмасын басуға болады.',
                  prompt: lang === 'ru' ? 'Помоги составить 5 крутых и реальных целей на 2027 год по шагам' : lang === 'en' ? 'Help me create 5 realistic goals for 2027 step by step' : '2027 жылға 5 нақты әрі пайдалы мақсат пен жоспар құрып бер',
                },
                {
                  id: 'gift_card',
                  icon: 'image-outline',
                  color: '#34D399',
                  title: lang === 'ru' ? 'Подарок 3: Новогодняя открытка' : lang === 'en' ? 'Gift 3: Holiday Postcard' : 'Сыйлық 3: Жаңа жылдық ашықхат',
                  desc: lang === 'ru' ? 'Открывает генератор фото с праздничной идеей' : lang === 'en' ? 'Opens image generator with a festive prompt' : 'Сурет генераторын мерекелік идеямен ашады',
                  reward: lang === 'ru' ? 'Открыто! Нажми «Создать открытку».' : lang === 'en' ? 'Unlocked! Tap to create your card.' : 'Ашылды! «Ашықхат жасау» батырмасын бас.',
                  openImg: true,
                  imgPrompt: 'Cozy winter night New Year 2027 postcard, glowing Christmas tree, soft snow, warm gold lights, modern clean illustration',
                },
                {
                  id: 'gift_stats',
                  icon: 'sparkles-outline',
                  color: '#60A5FA',
                  title: lang === 'ru' ? 'Подарок 4: Итоги 2026 года' : lang === 'en' ? 'Gift 4: 2026 Recap' : 'Сыйлық 4: 2026 қорытындысы',
                  desc: lang === 'ru' ? 'Всего чатов: ' + chats.length + ' · Вопросов сегодня: ' + used : lang === 'en' ? 'Total chats: ' + chats.length + ' · Used today: ' + used : 'Барлық чат: ' + chats.length + ' · Бүгінгі сұрақ: ' + used,
                  reward: lang === 'ru' ? 'Спасибо, что пользуетесь Dux AI в 2026 году!' : lang === 'en' ? 'Thanks for using Dux AI in 2026!' : '2026 жылы Dux AI-ды қолданғаныңа рақмет!',
                },
              ].map((g) => {
                const got = !!nyClaimed[g.id];
                return (
                  <View key={g.id} style={[s.card, { borderWidth: 1, borderColor: got ? g.color : C.border, gap: 8 }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Ionicons name={g.icon} size={24} color={g.color} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: C.text, fontSize: 15.5, fontWeight: '700' }}>{g.title}</Text>
                        <Text style={{ color: C.muted, fontSize: 12.5, marginTop: 2 }}>{g.desc}</Text>
                      </View>
                      <Text style={{ color: got ? g.color : C.muted, fontSize: 11.5, fontWeight: '700' }}>
                        {got ? (lang === 'ru' ? 'ОТКРЫТО' : lang === 'en' ? 'OPEN' : 'АШЫҚ') : (lang === 'ru' ? 'ЗАКРЫТО' : lang === 'en' ? 'GIFT' : 'СЫЙЛЫҚ')}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {!got ? (
                        <TouchableOpacity
                          style={{ flex: 1, backgroundColor: C.gold, paddingVertical: 10, borderRadius: 12, alignItems: 'center' }}
                          onPress={() => claimNyGift(g.id, g.reward)}
                        >
                          <Text style={{ color: '#241900', fontWeight: '700', fontSize: 13.5 }}>
                            {lang === 'ru' ? 'Открыть подарок' : lang === 'en' ? 'Open gift' : 'Сыйлықты ашу'}
                          </Text>
                        </TouchableOpacity>
                      ) : g.openImg ? (
                        <TouchableOpacity
                          style={{ flex: 1, backgroundColor: C.accent, paddingVertical: 10, borderRadius: 12, alignItems: 'center' }}
                          onPress={() => {
                            setNyOpen(false);
                            setImgPrompt(g.imgPrompt);
                            setTimeout(() => setImgOpen(true), 220);
                          }}
                        >
                          <Text style={{ color: C.accentInk, fontWeight: '700', fontSize: 13.5 }}>
                            {lang === 'ru' ? 'Создать открытку' : lang === 'en' ? 'Create card' : 'Ашықхат жасау'}
                          </Text>
                        </TouchableOpacity>
                      ) : g.prompt ? (
                        <TouchableOpacity
                          style={{ flex: 1, backgroundColor: C.accent, paddingVertical: 10, borderRadius: 12, alignItems: 'center' }}
                          onPress={() => {
                            setNyOpen(false);
                            setInput(g.prompt);
                          }}
                        >
                          <Text style={{ color: C.accentInk, fontWeight: '700', fontSize: 13.5 }}>
                            {lang === 'ru' ? 'Запустить в чате' : lang === 'en' ? 'Run in chat' : 'Чатта іске қосу'}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <Modal visible={tlOpen} animationType="slide" onRequestClose={() => setTlOpen(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <View style={s.header}>
              <View style={s.iconBtn} />
              <Text style={s.headerTitle}>{tr.tlTitle}</Text>
              <TouchableOpacity style={s.iconBtn} onPress={() => setTlOpen(false)}>
                <Ionicons name="close" size={26} color={C.text} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={s.setList} keyboardShouldPersistTaps="handled">
              <TextInput
                style={s.codePrompt}
                value={tlText}
                onChangeText={setTlText}
                multiline
                placeholder={tr.tlAsk}
                placeholderTextColor={C.muted}
              />
              <Text style={s.cardHint}>{tr.tlTo}</Text>
              <View style={s.tlRow}>
                {TL_LANGS.map((l) => (
                  <TouchableOpacity
                    key={l.id}
                    style={[s.tlChip, tlTarget === l.id && s.langBtnOn]}
                    onPress={() => setTlTarget(l.id)}
                  >
                    <Text style={[s.langText, tlTarget === l.id && s.langTextOn]}>{l.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity
                style={[s.newBtn, (tlBusy || !tlText.trim()) && s.sendOff]}
                onPress={runTranslate}
                disabled={tlBusy || !tlText.trim()}
              >
                {tlBusy ? (
                  <ActivityIndicator color={C.accentInk} />
                ) : (
                  <Text style={[s.newBtnText, !tlText.trim() && s.newBtnTextOff]}>{tr.tlRun}</Text>
                )}
              </TouchableOpacity>
              {!!tlResult && (
                <View style={s.card}>
                  <Text style={s.cardHint}>{tr.tlResult}</Text>
                  <Text style={s.botText} selectable>{tlResult}</Text>
                  <TouchableOpacity onPress={() => copyText(tlResult)} hitSlop={10} style={s.copyBtn}>
                    <Ionicons name={copied === tlResult ? 'checkmark' : 'copy-outline'} size={18} color={C.muted} />
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <Modal visible={notifOpen} animationType="slide" onRequestClose={() => setNotifOpen(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <View style={s.header}>
              <TouchableOpacity style={s.iconBtn} onPress={() => setNotifOpen(false)}>
                <Ionicons name="arrow-back" size={24} color={C.text} />
              </TouchableOpacity>
              <Text style={s.headerTitle}>{tr.notifTitle}</Text>
              <View style={s.iconBtn} />
            </View>
            <View style={s.tabs}>
              {['all', 'unread'].map((t) => (
                <TouchableOpacity key={t} onPress={() => setNotifTab(t)} style={[s.tab, notifTab === t && s.tabOn]}>
                  <Text style={[s.tabText, notifTab === t && { color: C.text, fontWeight: '700' }]}>
                    {t === 'all' ? tr.nAll : tr.nUnread}{t === 'unread' && unread ? ' (' + unread + ')' : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <FlatList
              data={shownNotifs}
              keyExtractor={(n) => String(n.id)}
              contentContainerStyle={{ padding: 16, gap: 12 }}
              ListEmptyComponent={<Text style={[s.hint, { textAlign: 'center', marginTop: 40 }]}>{tr.nNone}</Text>}
              renderItem={({ item }) => (
                <Appear>
                  <View style={[s.nCard, !item.is_read && s.nCardNew]}>
                    <Ionicons name="notifications" size={20} color={item.is_read ? C.muted : C.accent} style={{ marginTop: 2 }} />
                    <View style={s.flex}>
                      <View style={s.nTop}>
                        <Text style={s.nTitle} numberOfLines={1}>{item.title}</Text>
                        <Text style={s.nTime}>{ago(item.created_at)}</Text>
                      </View>
                      <Text style={s.nBody}>{item.body}</Text>
                      {!item.is_read && (
                        <TouchableOpacity onPress={() => markRead(item.id)} style={{ alignSelf: 'flex-end', marginTop: 8 }} hitSlop={8}>
                          <Text style={s.nMark}>{tr.nMarkRead}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </Appear>
              )}
            />
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <ErrorDialog error={errInfo} lang={lang} C={C} onClose={() => setErrInfo(null)} />

      <AdminPanel visible={adminOpen && dev} onClose={() => setAdminOpen(false)} C={C} s={s} lang={lang} />

      <Modal visible={reportOpen} animationType="slide" onRequestClose={() => setReportOpen(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <View style={s.header}>
              <View style={s.iconBtn} />
              <Text style={s.headerTitle}>{tr.report}</Text>
              <TouchableOpacity style={s.iconBtn} onPress={() => setReportOpen(false)}>
                <Ionicons name="close" size={26} color={C.text} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={s.setList} keyboardShouldPersistTaps="handled">
              <TextInput
                style={s.codePrompt}
                value={reportText}
                onChangeText={setReportText}
                multiline
                maxLength={4000}
                placeholder={tr.reportAsk}
                placeholderTextColor={C.muted}
              />
              <TouchableOpacity
                style={[s.newBtn, (reportBusy || !reportText.trim()) && s.sendOff]}
                onPress={sendReport}
                disabled={reportBusy || !reportText.trim()}
              >
                {reportBusy ? (
                  <ActivityIndicator color={C.accentInk} />
                ) : (
                  <Text style={[s.newBtnText, !reportText.trim() && s.newBtnTextOff]}>{tr.reportSend}</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <Modal visible={ghOpen} animationType="slide" onRequestClose={() => { ghCancel.current = true; setGhOpen(false); }}>
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <View style={s.header}>
              <View style={s.iconBtn} />
              <Text style={s.headerTitle}>{ghName ? 'GitHub · ' + ghName : 'GitHub'}</Text>
              <TouchableOpacity style={s.iconBtn} onPress={() => { ghCancel.current = true; setGhOpen(false); }}>
                <Ionicons name="close" size={26} color={C.text} />
              </TouchableOpacity>
            </View>
            {!ghToken ? (
              <View style={{ padding: 20, gap: 16 }}>
                {ghLogin ? (
                  <>
                    <Text style={{ color: C.muted, fontSize: 15 }}>{tr.ghCodeHint}</Text>
                    <Text selectable style={{ color: C.accent, fontSize: 38, fontWeight: '800', letterSpacing: 4, textAlign: 'center' }}>{ghLogin.user_code}</Text>
                    <TouchableOpacity style={s.newBtn} onPress={() => Linking.openURL(ghLogin.verification_uri)}>
                      <Text style={s.newBtnText}>{tr.ghOpen}</Text>
                    </TouchableOpacity>
                    <ActivityIndicator color={C.accent} />
                    <Text style={{ color: C.muted, textAlign: 'center' }}>{tr.ghWait}</Text>
                  </>
                ) : (
                  <TouchableOpacity style={s.newBtn} onPress={ghSignIn}>
                    <Text style={s.newBtnText}>{tr.ghLogin}</Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <FlatList
                  style={{ flex: 1 }}
                  contentContainerStyle={{ padding: 16, gap: 12 }}
                  data={ghMsgs}
                  keyExtractor={(_, i) => String(i)}
                  renderItem={({ item }) =>
                    item.role === 'user' ? (
                      <View style={{ alignSelf: 'flex-end', maxWidth: '85%', backgroundColor: C.accent, padding: 12, borderRadius: 16 }}>
                        <Text style={s.userText}>{item.text}</Text>
                      </View>
                    ) : (
                      <RichText text={item.text} onCopy={copyText} copied={copied} />
                    )
                  }
                  ListFooterComponent={ghBusy ? (
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <ActivityIndicator color={C.accent} />
                      <Text style={{ color: C.muted }}>{ghStatus}</Text>
                    </View>
                  ) : null}
                />
                <View style={{ flexDirection: 'row', gap: 8, padding: 12, alignItems: 'flex-end' }}>
                  <TextInput
                    style={[s.codePrompt, { flex: 1, minHeight: 48, maxHeight: 140 }]}
                    value={ghInput}
                    onChangeText={setGhInput}
                    multiline
                    placeholder={tr.ghAsk}
                    placeholderTextColor={C.muted}
                  />
                  <TouchableOpacity style={[s.sendBtn, (!ghInput.trim() || ghBusy) && s.sendOff]} onPress={ghSend} disabled={!ghInput.trim() || ghBusy}>
                    <Ionicons name="arrow-up" size={20} color={C.accentInk} />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity onPress={ghSignOut} style={{ alignItems: 'center', paddingBottom: 10 }}>
                  <Text style={{ color: C.muted, fontSize: 13 }}>{tr.ghLogout}</Text>
                </TouchableOpacity>
              </KeyboardAvoidingView>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <Modal visible={imgOpen} animationType="slide" onRequestClose={() => setImgOpen(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <View style={s.header}>
              <View style={s.iconBtn} />
              <Text style={s.headerTitle}>{tr.imgTitle}</Text>
              <TouchableOpacity style={s.iconBtn} onPress={() => setImgOpen(false)}>
                <Ionicons name="close" size={26} color={C.text} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={s.setList} keyboardShouldPersistTaps="handled">
              <TextInput
                style={s.codePrompt}
                value={imgPrompt}
                onChangeText={setImgPrompt}
                multiline
                placeholder={tr.imgAsk}
                placeholderTextColor={C.muted}
              />
              <TouchableOpacity
                style={[s.newBtn, (imgBusy || !imgPrompt.trim()) && s.sendOff]}
                onPress={makeImage}
                disabled={imgBusy || !imgPrompt.trim()}
              >
                {imgBusy ? (
                  <ActivityIndicator color={C.accentInk} />
                ) : (
                  <Text style={[s.newBtnText, !imgPrompt.trim() && s.newBtnTextOff]}>{tr.imgRun}</Text>
                )}
              </TouchableOpacity>
              {!!imgUrl && (
                <Image
                  source={{ uri: imgUrl }}
                  style={{ width: '100%', aspectRatio: 1, borderRadius: 18, backgroundColor: C.surface }}
                  onLoadEnd={() => setImgBusy(false)}
                  onError={() => { setImgBusy(false); setImgUrl(''); Alert.alert(tr.error, tr.imgFail); }}
                />
              )}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <Modal visible={codeOpen} animationType="slide" onRequestClose={() => setCodeOpen(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <View style={s.header}>
              <View style={s.iconBtn} />
              <Text style={s.headerTitle}>{tr.codeTitle}</Text>
              <TouchableOpacity style={s.iconBtn} onPress={() => setCodeOpen(false)}>
                <Ionicons name="close" size={26} color={C.text} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={s.setList} keyboardShouldPersistTaps="handled">
              <TextInput
                style={s.codePrompt}
                value={codePrompt}
                onChangeText={setCodePrompt}
                multiline
                placeholder={tr.codeAsk}
                placeholderTextColor={C.muted}
              />
              <TouchableOpacity
                style={[s.newBtn, (codeBusy || !codePrompt.trim()) && s.sendOff]}
                onPress={runCode}
                disabled={codeBusy || !codePrompt.trim()}
              >
                {codeBusy ? (
                  <ActivityIndicator color={C.accentInk} />
                ) : (
                  <Text style={[s.newBtnText, !codePrompt.trim() && s.newBtnTextOff]}>{tr.codeRun}</Text>
                )}
              </TouchableOpacity>
              {!!codeAnswer && (
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => copyText(codeAnswer)}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border }}
                    >
                      <Ionicons name={copied === codeAnswer ? 'checkmark' : 'copy-outline'} size={16} color={copied === codeAnswer ? C.accent : C.text} />
                      <Text style={{ color: copied === codeAnswer ? C.accent : C.text, fontWeight: '700', fontSize: 13 }}>
                        {copied === codeAnswer ? 'Көшірілді' : 'Көшіру'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => Share.share({ message: codeAnswer, title: 'Dux AI Code Project' }).catch(() => {})}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 14, backgroundColor: C.accent }}
                    >
                      <Ionicons name="folder-open-outline" size={16} color={C.accentInk} />
                      <Text style={{ color: C.accentInk, fontWeight: '700', fontSize: 13 }}>Телефон / Termux</Text>
                    </TouchableOpacity>
                  </View>
                  <RichText text={codeAnswer} onCopy={copyText} copied={copied} />
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      <Modal visible={settings} animationType="slide" onRequestClose={() => setSettings(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={s.screen}>
            <View style={s.header}>
              <View style={s.iconBtn} />
              <Text style={s.headerTitle}>{tr.settings}</Text>
              <TouchableOpacity style={s.iconBtn} onPress={() => setSettings(false)}>
                <Ionicons name="close" size={26} color={C.text} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={s.setList} keyboardShouldPersistTaps="handled">
              <View style={s.card}>
                <View style={s.profileRow2}>
                  <View style={s.avatar}>
                    <Text style={s.avatarText}>{profile ? profile.name.charAt(0).toUpperCase() : ''}</Text>
                  </View>
                  <Text style={s.profileName} numberOfLines={1}>
                    {dev && <Text style={s.devTag}>DEV </Text>}
                    {profile ? profile.name : ''}
                  </Text>
                  <Text style={[s.badge, dev ? s.badgeDev : premium && s.badgePro]}>{dev ? 'DEVELOPER' : premium ? 'PREMIUM' : 'FREE'}</Text>
                </View>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>{tr.usageToday}</Text>
                <Text style={s.usageNum}>{dev || limit >= 99999 ? used + ' / ∞' : used + ' / ' + limit}</Text>
                <View style={s.bar2}>
                  <View style={[s.bar2Fill, { width: dev || limit >= 99999 ? '100%' : Math.min(100, (used / limit) * 100) + '%', backgroundColor: !dev && used / limit > 0.9 ? C.danger : premium ? C.gold : C.accent }]} />
                </View>
                <Text style={s.cardHint}>{tr.resetNote}</Text>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>{tr.connectors}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 }}>
                  <Ionicons name="logo-github" size={28} color={C.text} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>GitHub</Text>
                    <Text style={{ color: ghToken ? C.accent : C.muted, fontSize: 13 }} numberOfLines={1}>
                      {ghToken ? tr.connectedAs + (ghName ? ' · @' + ghName : '') : tr.notConnected}
                    </Text>
                  </View>
                  {ghToken ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        style={s.codeBtn}
                        onPress={() => { setSettings(false); setTimeout(() => setGhOpen(true), 300); }}
                      >
                        <Text style={s.newBtnText}>{tr.openIt}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[s.codeBtn, { backgroundColor: C.surface2 }]} onPress={ghSignOut}>
                        <Text style={[s.newBtnText, { color: C.danger }]}>{tr.disconnect}</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={s.codeBtn}
                      onPress={() => { setSettings(false); setTimeout(() => { setGhOpen(true); ghSignIn(); }, 300); }}
                    >
                      <Text style={s.newBtnText}>{tr.connect}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>{tr.theme}</Text>
                <View style={s.langRow}>
                  {['dark', 'light'].map((t) => (
                    <TouchableOpacity
                      key={t}
                      style={[s.langBtn, s.themeOpt, theme === t && s.langBtnOn]}
                      onPress={() => chooseTheme(t)}
                    >
                      <Ionicons
                        name={t === 'dark' ? 'moon-outline' : 'sunny-outline'}
                        size={16}
                        color={theme === t ? C.accentInk : C.text}
                      />
                      <Text style={[s.langText, theme === t && s.langTextOn]}>{t === 'dark' ? tr.dark : tr.light}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={s.card}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="snow-outline" size={20} color={C.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: C.text, fontSize: 15, fontWeight: '600' }}>{tr.winterTitle || 'Қысқы атмосфера'}</Text>
                      <Text style={{ color: C.muted, fontSize: 12, marginTop: 2 }}>{tr.winterHint || 'Жұмсақ қар және жоғарғы нәзік жарық'}</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={[s.langBtn, { flex: 0, paddingHorizontal: 14 }, winter && s.langBtnOn]}
                    onPress={toggleWinter}
                  >
                    <Text style={[s.langText, winter && s.langTextOn]}>
                      {winter ? (tr.winterOn || 'Қосулы') : (tr.winterOff || 'Өшірулі')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>{lang === 'ru' ? 'Падающий снег' : lang === 'en' ? 'Falling snow' : 'Жауатын қар'}</Text>
                <View style={s.langRow}>
                  {[true, false].map((v) => (
                    <TouchableOpacity key={String(v)} style={[s.langBtn, snow === v && s.langBtnOn]} onPress={() => { setSnow(v); AsyncStorage.setItem(SNOW_KEY, v ? '1' : '0').catch(() => {}); }}>
                      <Text style={[s.langText, snow === v && s.langTextOn]}>{v ? tr.winterOn : tr.winterOff}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>{lang === 'ru' ? 'Цвет значков' : lang === 'en' ? 'Icon color' : 'Иконка түсі'}</Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {ICON_COLORS.map((c) => (
                    <TouchableOpacity
                      key={c || 'default'}
                      accessibilityLabel={c || 'default'}
                      onPress={() => { setIconColor(c); AsyncStorage.setItem(ICON_KEY, c).catch(() => {}); }}
                      style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c || THEMES[theme].accent, borderWidth: iconColor === c ? 4 : 0, borderColor: C.text }}
                    />
                  ))}
                </View>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>{tr.modelTitle}</Text>
                <View style={s.langRow}>
                  {MODEL_IDS.map((id) => (
                    <TouchableOpacity
                      key={id}
                      style={[s.langBtn, model === id && s.langBtnOn]}
                      onPress={() => chooseModel(id)}
                    >
                      <Text style={[s.langText, model === id && s.langTextOn]}>
                        {modelName(id)}{id === 'pro' && !premium && !dev ? ' 🔒' : ''}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={s.cardHint}>{modelDesc(model)}</Text>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>{tr.language}</Text>
                <View style={s.langRow}>
                  {LANGS.map((l) => (
                    <TouchableOpacity
                      key={l.id}
                      style={[s.langBtn, lang === l.id && s.langBtnOn]}
                      onPress={() => chooseLang(l.id)}
                    >
                      <Text style={[s.langText, lang === l.id && s.langTextOn]}>{l.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {!premium ? (
                <View style={[s.card, s.cardPro]}>
                  <Text style={s.cardTitle}>Dux Premium</Text>
                  <Text style={s.perk}>{tr.perk1(PREMIUM_DAILY, FREE_DAILY)}</Text>
                  <Text style={s.perk}>{tr.perk2}</Text>
                  <Text style={s.perk}>{tr.perk3}</Text>
                  <Text style={s.perk}>{tr.perk4}</Text>
                  {!!BUY_URL && (
                    <TouchableOpacity style={s.newBtn} onPress={() => Linking.openURL(BUY_URL)}>
                      <Text style={s.newBtnText}>{tr.buy}</Text>
                    </TouchableOpacity>
                  )}
                  <View style={s.codeRow}>
                    <TextInput
                      style={s.codeInput}
                      value={codeInput}
                      onChangeText={setCodeInput}
                      placeholder={tr.codePh}
                      placeholderTextColor={C.muted}
                      autoCapitalize="characters"
                      autoCorrect={false}
                    />
                    <TouchableOpacity style={s.codeBtn} onPress={activate}>
                      <Text style={s.newBtnText}>OK</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={[s.card, s.cardPro]}>
                  <Text style={s.cardTitle}>{tr.premiumActive}</Text>
                  <Text style={s.perk}>{tr.premiumActiveMsg(PREMIUM_DAILY)}</Text>
                  {!!status.until && (
                    <Text style={s.cardHint}>{tr.until}: {new Date(status.until).toLocaleDateString()}</Text>
                  )}
                </View>
              )}

              <TouchableOpacity
                style={s.ghostBtn}
                onPress={() => {
                  setSettings(false);
                  setTimeout(() => setReportOpen(true), 300);
                }}
              >
                <Text style={s.ghostText}>{tr.report}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.ghostBtn} onPress={clearAll}>
                <Text style={[s.ghostText, { color: C.danger }]}>{tr.clearAll}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.ghostBtn}
                onPress={() => {
                  setSettings(false);
                  setTimeout(logout, 300);
                }}
              >
                <Text style={s.ghostText}>{tr.logoutBtn}</Text>
              </TouchableOpacity>
            </ScrollView>
            {settings && (
      <ConfirmModal
        visible={!!confirmDlg}
        title={confirmDlg ? confirmDlg.title : ''}
        message={confirmDlg ? confirmDlg.message : ''}
        confirmText={confirmDlg ? confirmDlg.confirmText : 'OK'}
        cancelText={confirmDlg ? confirmDlg.cancelText : ''}
        danger={!!(confirmDlg && confirmDlg.danger)}
        icon={confirmDlg ? confirmDlg.icon : null}
        C={C}
        onCancel={() => setConfirmDlg(null)}
        onConfirm={() => {
          const fn = confirmDlg && confirmDlg.onConfirm;
          setConfirmDlg(null);
          if (fn) fn();
        }}
      />
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
      {!settings && (
      <ConfirmModal
        visible={!!confirmDlg}
        title={confirmDlg ? confirmDlg.title : ''}
        message={confirmDlg ? confirmDlg.message : ''}
        confirmText={confirmDlg ? confirmDlg.confirmText : 'OK'}
        cancelText={confirmDlg ? confirmDlg.cancelText : ''}
        danger={!!(confirmDlg && confirmDlg.danger)}
        icon={confirmDlg ? confirmDlg.icon : null}
        C={C}
        onCancel={() => setConfirmDlg(null)}
        onConfirm={() => {
          const fn = confirmDlg && confirmDlg.onConfirm;
          setConfirmDlg(null);
          if (fn) fn();
        }}
      />
      )}
    </SafeAreaView>
  );
}

class Boundary extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (this.state.err) {
      return (
        <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: 24, paddingTop: 80 }}>
          <Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>Dux AI error</Text>
          <Text selectable style={{ color: C.danger, marginTop: 12 }}>{String(this.state.err && (this.state.err.stack || this.state.err.message || this.state.err))}</Text>
        </ScrollView>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Boundary>
        <UpdateGate>
          <SafeAreaProvider>
            <Main />
          </SafeAreaProvider>
        </UpdateGate>
      </Boundary>
    </View>
  );
}

// Стильдер әр тақырып үшін бір рет жасалады
const makeStyles = (C) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },

  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  headerTitle: { flex: 1, color: C.text, fontSize: 17, fontWeight: '700', letterSpacing: -0.3, textAlign: 'center', paddingHorizontal: 8 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },

  list: { padding: 16, paddingBottom: 12, gap: 22, flexGrow: 1 },

  userBubble: {
    alignSelf: 'flex-end', maxWidth: '82%', backgroundColor: C.accent,
    paddingHorizontal: 17, paddingVertical: 12, borderRadius: 24, borderBottomRightRadius: 7, gap: 8,
    shadowColor: C.accent, shadowOpacity: 0.22, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  userText: { color: C.accentInk, fontSize: 16, lineHeight: 23, fontWeight: '500' },
  msgImage: { width: 220, height: 220, borderRadius: 16 },
  generatedImage: { width: 280, height: 280, maxWidth: '100%', borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fileName: { color: C.accentInk, flexShrink: 1, fontWeight: '500' },
  thumbIcon: { backgroundColor: C.surface, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  botRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingRight: 8 },
  botAvatar: { width: 32, height: 32, borderRadius: 11, marginTop: 1 },
  botBody: { flex: 1, gap: 6 },
  rich: { gap: 12 },
  botText: { color: C.text, fontSize: 16.5, lineHeight: 26 },
  heading: { color: C.text, fontWeight: '700', fontSize: 18, letterSpacing: -0.2 },
  bold: { fontWeight: '700' },
  inlineCode: { fontFamily: MONO, fontSize: 14.5, backgroundColor: C.surface2, color: C.inlineInk },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  copyBtn: { alignSelf: 'flex-start', padding: 2 },

  codeBox: { backgroundColor: C.codeBg, borderColor: C.border, borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  codeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8, backgroundColor: C.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  codeLang: { color: C.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  codeCopy: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  codeCopyText: { color: C.muted, fontSize: 12 },
  codeText: { color: C.codeInk, fontFamily: MONO, fontSize: 13.5, lineHeight: 20, padding: 12 },

  genPill: { flexDirection: 'row', alignItems: 'center', gap: 14, alignSelf: 'flex-start', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  genTitle: { color: C.text, fontSize: 16, fontWeight: '700' },
  genSub: { color: C.muted, fontSize: 13, marginTop: 2 },

  bellBadge: { position: 'absolute', top: 3, right: 1, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#E5197D', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  bellBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: 22, paddingHorizontal: 20, paddingTop: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  tab: { paddingBottom: 10, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: '#E5197D' },
  tabText: { color: C.muted, fontSize: 15 },
  nCard: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  nCardNew: { borderColor: C.accent },
  nTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  nTitle: { flex: 1, color: C.text, fontSize: 15, fontWeight: '700' },
  nTime: { color: C.muted, fontSize: 12 },
  nBody: { color: C.muted, fontSize: 14, lineHeight: 21, marginTop: 4 },
  nMark: { color: '#E5197D', fontSize: 13, fontWeight: '600' },
  tlRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tlChip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: C.surface2 },
  devTag: { color: '#FFFFFF', backgroundColor: '#2563EB', fontSize: 11, fontWeight: '800', overflow: 'hidden', borderRadius: 5, paddingHorizontal: 5 },

  empty: { alignItems: 'flex-start', paddingTop: 36, gap: 10, paddingHorizontal: 4 },
  logo: { width: 60, height: 60, borderRadius: 18, marginBottom: 14 },
  hello: { color: C.text, fontSize: 36, lineHeight: 42, fontWeight: '800', letterSpacing: -1.1 },
  hint: { color: C.muted, fontSize: 16, lineHeight: 23 },
  chips: { marginTop: 26, gap: 10, alignSelf: 'stretch' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.surface, borderColor: C.border, borderWidth: 1, borderRadius: 20, padding: 15, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  chipsGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 18 },
  chipTile: { width: '48%', flexGrow: 1, flexDirection: 'column', alignItems: 'flex-start', gap: 10, borderTopWidth: 4, borderTopColor: C.accent },
  chipTileText: { flex: 0, fontSize: 14, lineHeight: 19 },
  chipIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  chipText: { flex: 1, color: C.text, fontSize: 15.5, lineHeight: 21 },

  preview: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginBottom: 6,
    padding: 8, backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border,
  },
  previewName: { flex: 1, color: C.text },

  bar: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10, gap: 6 },
  modelPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 7, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  modelPillText: { color: C.text, fontSize: 13, fontWeight: '600' },
  inputWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, backgroundColor: C.surface, borderRadius: 30, borderWidth: 1, borderColor: C.border, padding: 6, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  plusBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, color: C.text, fontSize: 16, maxHeight: 130, minHeight: 40, paddingVertical: 9, paddingHorizontal: 8 },
  micBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: C.danger },
  recBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginTop: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.danger },
  recText: { color: C.text, fontSize: 14, flex: 1 },
  sheetIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  sendBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center',
    shadowColor: C.accent, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  sendOff: { backgroundColor: C.surface2, opacity: 0.7, shadowOpacity: 0, elevation: 0 },

  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000' },
  drawer: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: C.surface, paddingHorizontal: 14, borderRightWidth: 1, borderRightColor: C.border, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 6, height: 0 }, elevation: 16 },
  drawerHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18, paddingHorizontal: 4 },
  drawerLogo: { width: 34, height: 34, borderRadius: 10 },
  drawerTitle: { color: C.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  themeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  newBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: C.accent, borderRadius: 18, paddingVertical: 14, shadowColor: C.accent, shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  newBtnText: { color: C.accentInk, fontSize: 16, fontWeight: '700' },
  newBtnTextOff: { color: C.muted },
  codeNav: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 14, marginTop: 10, borderRadius: 16, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border },
  codeNavText: { color: C.text, fontSize: 16, fontWeight: '600' },
  section: { color: C.muted, fontSize: 13, fontWeight: '600', marginTop: 22, marginBottom: 8, paddingHorizontal: 4 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface2, borderRadius: 14, paddingHorizontal: 12, marginBottom: 6 },
  searchInput: { flex: 1, color: C.text, fontSize: 15, minHeight: 40 },
  noChats: { color: C.muted, paddingHorizontal: 4, paddingTop: 6 },
  chatItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 12, borderRadius: 16 },
  chatItemActive: { backgroundColor: C.surface2 },
  chatTitle: { flex: 1, color: C.text, fontSize: 15 },

  loginWrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 12 },
  loginInput: { color: C.text, fontSize: 17, minHeight: 50 },
  loginBtn: { alignSelf: 'stretch' },
  authField: { alignSelf: 'stretch', backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border, paddingHorizontal: 16 },
  authSwitch: { color: C.accent, fontSize: 15, marginTop: 6 },

  introWrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 12 },
  splashLogo: { width: 110, height: 110, borderRadius: 28, marginBottom: 16 },
  langList: { alignSelf: 'stretch', gap: 10, marginTop: 20 },
  langItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.surface, borderRadius: 18, borderWidth: 1, borderColor: C.border, paddingHorizontal: 20, paddingVertical: 17 },
  langItemText: { color: C.text, fontSize: 18, fontWeight: '600' },

  codePrompt: { color: C.text, fontSize: 16, minHeight: 110, maxHeight: 220, textAlignVertical: 'top', padding: 14, backgroundColor: C.surface, borderRadius: 16, borderWidth: 1, borderColor: C.border },

  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 4, borderTopWidth: 1, borderTopColor: C.border },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.accentInk, fontSize: 16, fontWeight: '700' },
  profileName: { flex: 1, color: C.text, fontSize: 16 },
  badge: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.3, backgroundColor: C.surface2, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, overflow: 'hidden' },
  badgePro: { color: C.goldInk, backgroundColor: C.gold },
  badgeDev: { color: '#FFFFFF', backgroundColor: '#2563EB' },

  setList: { padding: 16, gap: 14 },
  card: { backgroundColor: C.surface, borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 16, gap: 8 },
  cardPro: { borderColor: C.gold, shadowColor: C.gold, shadowOpacity: 0.22, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  cardTitle: { color: C.text, fontSize: 17, fontWeight: '700' },
  cardHint: { color: C.muted, fontSize: 13 },
  profileRow2: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  usageNum: { color: C.text, fontSize: 28, fontWeight: '700' },
  bar2: { height: 10, borderRadius: 5, backgroundColor: C.surface2, overflow: 'hidden' },
  bar2Fill: { height: 10, borderRadius: 5, backgroundColor: C.accent },
  perk: { color: C.text, fontSize: 15, lineHeight: 22 },
  codeRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  codeInput: { flex: 1, color: C.text, fontSize: 16, minHeight: 46, paddingHorizontal: 14, backgroundColor: C.surface2, borderRadius: 14 },
  codeBtn: { width: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: C.accent, borderRadius: 14 },
  ghostBtn: { alignItems: 'center', paddingVertical: 14, borderRadius: 14, borderWidth: 1, borderColor: C.border },
  ghostText: { color: C.text, fontSize: 16 },

  langRow: { flexDirection: 'row', gap: 8 },
  langBtn: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 12, backgroundColor: C.surface2 },
  themeOpt: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  langBtnOn: { backgroundColor: C.accent },
  langText: { color: C.text, fontSize: 15 },
  langTextOn: { color: C.accentInk, fontWeight: '700' },

  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingBottom: 28, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.border, marginBottom: 10 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, paddingHorizontal: 8 },
  sheetText: { color: C.text, fontSize: 17 },

  centerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', paddingHorizontal: 24 },
  renameBox: { backgroundColor: C.surface, borderRadius: 24, borderWidth: 1, borderColor: C.border, padding: 18, gap: 14 },
  renameInput: { color: C.text, fontSize: 16, minHeight: 48, paddingHorizontal: 14, backgroundColor: C.surface2, borderRadius: 14 },
  renameBtns: { flexDirection: 'row', gap: 10 },
});

const STYLES = { dark: makeStyles(THEMES.dark), light: makeStyles(THEMES.light) };
let s = STYLES.dark;
