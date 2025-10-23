// Backend: recibe audio, llama a OpenAI Whisper y luego a Chat Completions para resumir.
// Requiere: npm install
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const fetch = require('node-fetch');
const FormData = require('form-data');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());
const upload = multer({ dest: 'uploads/' });

const OPENAI_KEY = process.env.OPENAI_API_KEY;
if (!OPENAI_KEY) {
  console.warn('WARNING: set OPENAI_API_KEY in environment');
}

async function transcribeWithOpenAI(filePath) {
  const url = 'https://api.openai.com/v1/audio/transcriptions';
  const fd = new FormData();
  fd.append('file', fs.createReadStream(filePath));
  fd.append('model', 'whisper-1');
  // No 'language' param -> Whisper auto-detects language.

  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY}` },
    body: fd
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error('Transcription failed: ' + txt);
  }
  const data = await res.json();
  return data.text || '';
}

async function summarizeWithOpenAI(transcript) {
  // Prompt asks for JSON with structured notes (summary, notes array, questions array, glossary array)
  const system = "Eres un asistente que transforma transcripciones de clase en apuntes claros. Devuelve SOLO un JSON válido.";
  const user = `Dada la siguiente transcripción, genera un JSON con las claves:
- summary: resumen corto (3-6 líneas)
- notes: lista de bullets con secciones y puntos clave
- questions: preguntas para repaso
- glossary: array de objetos {term, definition}

Transcripción: """${transcript}"""`;

  const body = {
    model: "gpt-4o",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user }
    ],
    temperature: 0.2,
    max_tokens: 1000
  };

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${OPENAI_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error('Summarization failed: ' + txt);
  }
  const data = await res.json();
  const assistant = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || '';
  // Try parse JSON
  try {
    return JSON.parse(assistant);
  } catch (e) {
    // fallback: return raw text in summary
    return { summary: assistant, notes: [], questions: [], glossary: [] };
  }
}

app.post('/api/transcribe', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const filePath = req.file.path;
  try {
    const transcript = await transcribeWithOpenAI(filePath);
    const summaryObj = await summarizeWithOpenAI(transcript);
    res.json({ transcript, summary: summaryObj });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    try { fs.unlinkSync(filePath); } catch(e){ }
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Backend listening on https://grabador-pwa.onrender.com:${PORT}`));
