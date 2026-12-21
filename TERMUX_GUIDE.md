# Dux AI — Termux нұсқаулығы

## 1. Мұрағатты ашу
```bash
pkg update && pkg install unzip git nodejs -y
unzip Dux-ai-termux-ready.zip
cd Dux-ai-main
```

## 2. API кілттерді баптау
```bash
cp .env.example .env
nano .env
```
Ішіне өз кілттеріңізді бос орынсыз жазыңыз:
- `EXPO_PUBLIC_GEMINI_API_KEY=...`
- `EXPO_PUBLIC_GROQ_API_KEY=...`
- `EXPO_PUBLIC_MISTRAL_API_KEY=...`
- `EXPO_PUBLIC_CEREBRAS_API_KEY=...`

*(GitHub Actions арқылы APK/IPA жинасаңыз, дәл осы кілттерді **GitHub → Settings → Secrets and variables → Actions** бөліміне `GEMINI_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, `CEREBRAS_API_KEY` деп қосыңыз.)*

## 3. Ішіндегі дайын түзетулер
- `App.js`, `config.js`, `gemini.js` — барлық кілттерге `.trim()` қосылған (`401` бос орын қатесі болмайды).
- `gemini.js` — ағымдағы 2026 жыл/күн `SYSTEM` нұсқаулығына динамикалық түрде қосылған және Gemini сұрауларына `google_search` (live іздеу) қосылған.
- `.github/workflows/build-android.yml` және `build-ios.yml` — барлық 4 API кілті `.env` файлына автоматты жазылады.
- `previews/` — бастапқы (`dux_ai_preview.html`) және жеңіл Жаңа жылдық (`dux_ai_newyear_opt.html`) HTML алдын ала көріністері.

## 4. GitHub-қа жіберу (Push)
```bash
git init
git add .
git commit -m "Fix API keys, add 2026 search grounding, and Termux bundle"
git push
```
