# Fluent

Grammar checker, academic phrasing and translation for **Bahasa Melayu** (Malaysian standard, DBP) and **English**, as one dashboard.

- **Check grammar**: a Grammarly-style check. Problems are underlined (red = correctness, blue = clarity, violet = style & tone), and each has a card with the fix, a short reason and Accept / Dismiss. Modes for Academic writing, Student work (with written feedback for the student) and General text. A quick rule-based check runs instantly, even without AI.
- **Academic phrasing**: click any sentence for four versions (Formal academic, Concise, Cautious, Better flow), tuned to the thesis section. *Match my writing style* writes them in the voice of your own sample. A phrase bank gives starter phrases for each thesis section in BM and English.
- **Translate**: BM ↔ English in an academic or everyday register. Paragraphs and citations stay as they are, and key terms are listed so they stay consistent across chapters.
- **Files**: upload Word (.docx) or .txt files (several at once), switch between them and check them all in one go.
- **Natural voice**: every AI prompt avoids stock phrases typical of AI-generated text, and the checker flags them in your own writing.
- Light and dark themes, works on phones, installable as an app (PWA).

Everything you type stays in your browser (localStorage). Text goes to the AI provider only when you press Check, Suggest or Translate.

## Deploy on Vercel (free)

1. Go to [vercel.com/new](https://vercel.com/new), import this GitHub repository and deploy it (no build settings needed).
2. In **Project → Settings → Environment Variables**, add:
   - `FLUENT_AI_ACCESS_CODE`: a code of **at least 12 characters** that you make up. It is **not** an API key. Share it only with people you want to let use your AI quota.
   - At least one AI key:
     - `GEMINI_API_KEY`: free, from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) (the default).
     - `GROQ_API_KEY`: free, no card, from [console.groq.com/keys](https://console.groq.com/keys). Used automatically when Gemini's free limit is used up.
     - `ANTHROPIC_API_KEY` (Claude) or `OPENAI_API_KEY` (ChatGPT): optional, paid API credits.
3. **Redeploy** (Deployments → ⋯ → Redeploy) so the variables take effect.
4. Open the site → **Settings** → enter the access code → **Connect AI**. The badge turns to *AI connected*.

Without the variables the app still works in *quick check only* mode: the rule-based check, the phrase bank, file upload and the editor all run locally.

See [PANDUAN_BM.md](PANDUAN_BM.md) for the same steps in Bahasa Melayu. All options are listed in [.env.example](.env.example).

## Run it locally

```bash
cp .env.example .env   # then fill in FLUENT_AI_ACCESS_CODE and a key
npm start              # http://127.0.0.1:3000
npm test               # unit tests for the text logic and the API
```

No dependencies to install: Node 20 or newer is enough.

## Inside Claude

The `public/` folder also works as a Claude artifact. There, the AI comes from Claude itself and no keys or access code are needed.

## How it is built

```
public/      the app (plain HTML, CSS and JavaScript, no build step)
  index.html   dashboard shell: sidebar, statistics, editor, panels, settings
  app.js       interface, files (.docx reader), routing, AI connection
  core.js      text logic shared with the tests: quick rules, issue placement, sentence finder
  prompts.js   the AI prompts, shared by the browser and the server
api/[route].js one Vercel function for every /api/<name> route
handlers/      status, check, phrase, translate, feedback
lib/ai.js      AI gateway: Gemini, Groq, Claude, ChatGPT; access code, origin check, rate limit
tests/         node --test unit tests
```

The AI gateway is adapted from Talkademic. Requests need the access code in the `X-Fluent-Access` header, must come from the same site, and are limited to 30 a minute per visitor.
