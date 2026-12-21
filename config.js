// Тегін кілттер: cloud.cerebras.ai және console.groq.com (бос қалдырса, сол сервис өткізіледі)
export const CEREBRAS_KEY = (process.env.EXPO_PUBLIC_CEREBRAS_API_KEY || '').trim();
export const GROQ_KEY = (process.env.EXPO_PUBLIC_GROQ_API_KEY || '').trim();

// Supabase: Project Settings → API бөлімінен алыңыз (supabase/schema.sql іске қосылған болуы керек)
export const SUPABASE_URL = 'https://vzrdxujchwvgpeuixshq.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_Pi2GDlLRZeaRLqtcMfU_tw_yzXCpOJm';

// Premium сатып алу сілтемесі (WhatsApp, Telegram, Kaspi және т.б.). Бос болса, батырма жасырылады
export const BUY_URL = '';

// GitHub OAuth App → Client ID (github.com/settings/developers → New OAuth App, "Enable Device Flow" қосыңыз).
// Бұл құпия емес, ашық мән. Client secret КЕРЕК ЕМЕС.
export const GITHUB_CLIENT_ID = 'Ov23li6gSUvGM1RfCTWG';

// Mistral (console.mistral.ai) — тегін Experiment жоспары, ең көп сұрау
export const MISTRAL_KEY = (process.env.EXPO_PUBLIC_MISTRAL_API_KEY || '').trim();
