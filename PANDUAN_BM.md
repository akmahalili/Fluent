# Panduan memasang Fluent di Vercel

Fluent ialah penyemak tatabahasa, pencadang ayat akademik dan penterjemah BM ↔ English. Panduan ini menerangkan cara meletakkan aplikasi ini di internet secara percuma.

## 1. Deploy

1. Buka [vercel.com/new](https://vercel.com/new) dan log masuk dengan akaun GitHub.
2. Pilih repo **Fluent**, kemudian tekan **Deploy**. Tiada tetapan build yang perlu diubah.

## 2. Tambah kunci AI dan kod akses

Di Vercel, buka **Project → Settings → Environment Variables** dan tambah:

| Nama | Nilai | Wajib? |
|---|---|---|
| `FLUENT_AI_ACCESS_CODE` | Kod sendiri, sekurang-kurangnya 12 aksara. **Bukan** API key. | Ya |
| `GEMINI_API_KEY` | Kunci percuma dari [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Sekurang-kurangnya satu kunci AI |
| `GROQ_API_KEY` | Kunci percuma (tanpa kad) dari [console.groq.com/keys](https://console.groq.com/keys). Digunakan secara automatik apabila had percuma Gemini habis. | Pilihan |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | Claude / ChatGPT, guna kredit API berbayar | Pilihan |

Kod akses menghalang orang lain daripada menggunakan kuota AI anda. Kongsikan kod ini hanya dengan orang yang anda benarkan, contohnya pelajar anda.

## 3. Redeploy

Buka **Deployments**, tekan **⋯** pada deployment terbaru, kemudian pilih **Redeploy** supaya tetapan baharu digunakan.

## 4. Sambungkan AI dalam aplikasi

Buka laman aplikasi, kemudian **Settings** → masukkan kod akses → **Connect AI**. Lencana akan bertukar menjadi **AI connected**.

Tanpa kunci AI, Fluent masih boleh digunakan dalam mod *quick check only*: semakan pantas berasaskan peraturan, phrase bank, muat naik fail dan editor tetap berfungsi.

## Data pengguna

Semua teks, fail dan contoh tulisan disimpan dalam pelayar pengguna sahaja. Teks hanya dihantar kepada penyedia AI apabila pengguna menekan Check, Suggest atau Translate.
