# ClearView — KYC & Due Diligence Intelligence Platform

Real-time adverse media search using 9 standard DD strings × all name variations.

## Project Structure
```
clearview/
├── backend/          ← Node.js API server (SerpAPI + Gemini)
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── frontend/
│   └── public/
│       └── index.html  ← Full ClearView UI
├── .gitignore
└── README.md
```

## Setup — Step by Step

### Step 1: GitHub pe daalo
```bash
git init
git add .
git commit -m "ClearView initial commit"
git remote add origin https://github.com/sharmayugg2052-crypto/clearview.git
git push -u origin main
```

### Step 2: Backend — Railway pe deploy karo (Free)
1. railway.app pe jao
2. "New Project" → "Deploy from GitHub repo" → ClearView select karo
3. "backend" folder select karo
4. Environment variables add karo:
   - `SERP_API_KEY` = tumhari SerpAPI key
   - `GEMINI_API_KEY` = tumhari Gemini key
5. Deploy ho jaayega — URL copy karo (jaise https://clearview-backend.railway.app)

### Step 3: Frontend URL update karo
frontend/public/index.html mein yeh line update karo:
```js
: 'https://YOUR-RAILWAY-URL.railway.app'
```
Railway URL se replace karo, phir git push karo.

### Step 4: Frontend — Vercel pe deploy karo (Free)
1. vercel.com pe jao
2. "New Project" → GitHub se ClearView import karo
3. Root Directory: `frontend/public`
4. Deploy — URL milega jaise https://clearview.vercel.app

## APIs Required
- **SerpAPI**: serpapi.com — 100 free searches/month
- **Google Gemini**: aistudio.google.com — Free

## How it works
1. User subject name + org enter karta hai
2. Name variations generate hoti hain (20+ NVs)
3. 9 adverse search strings × top 5 NVs = real Google searches via SerpAPI
4. Gemini AI results ko analyse karta hai — HIGH/MEDIUM/LOW severity
5. Real article links ke saath findings dikhata hai
