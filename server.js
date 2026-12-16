import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.get('/stats', (req, res) => {
  if (req.headers['accept']?.includes('application/json')) {
    return res.json({
      artist: 'Joel Hart',
      location: 'Treasure Valley',
      artworks: 9,
      runtime: 'Node.js',
      cheapestModel: 'gemini-3.5-flash-lite',
      status: 'online'
    });
  }
  res.sendFile(path.join(__dirname, 'stats', 'index.html'));
});

app.use(express.static(__dirname));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
