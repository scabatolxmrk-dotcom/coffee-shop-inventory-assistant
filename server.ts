import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json()); // Enable JSON body parsing

  // Initialize GoogleGenAI only when needed, not at module load time
  let ai: GoogleGenAI | null = null;
  function getGeminiClient(): GoogleGenAI {
    if (!ai) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY environment variable is required');
      }
      ai = new GoogleGenAI({ apiKey });
    }
    return ai;
  }

  // API routes
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const { message, history } = req.body;
      const geminiClient = getGeminiClient();

      const mappedHistory = history.map((entry: { role: string; parts: string }) => ({
        role: entry.role === 'user' ? 'user' : 'model',
        parts: [{ text: entry.parts }],
      }));

      const contents = [...mappedHistory, { role: 'user', parts: [{ text: message }] }];

      const result = await geminiClient.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: contents,
        config: {
          systemInstruction: "You are a helpful inventory assistant for a coffee shop. Provide concise and accurate information about stock levels, reorder suggestions, and usage summaries. When asked about stock, refer to coffee beans, milk, sugar, caramel, and vanilla. Assume initial stock: coffee beans: 15kg, milk: 30 liters, sugar: 25kg, caramel: 10 liters, vanilla: 12 liters. If asked to predict depletion, assume average daily usage: coffee beans: 1kg, milk: 5 liters, sugar: 2kg, caramel: 1 liter, vanilla: 1 liter.",
        },
      });
      const responseText = result.text;
      res.json({ response: responseText });
    } catch (error) {
      console.error('Gemini API error:', error);
      res.status(500).json({ error: 'Failed to get response from AI assistant' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
      root: process.cwd(),
    });
    app.use(vite.middlewares);
  } else {
    // In production, serve static files from the 'dist' directory
    app.use(express.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
