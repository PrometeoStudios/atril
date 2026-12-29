import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' });
for (const s of [192, 512]) { const p = await b.newPage({ viewport: { width: s, height: s } });
 await p.setContent(`<body style="margin:0"><svg width="${s}" height="${s}" viewBox="0 0 100 100"><path fill="#0f4f3c" d="M0 0h100v100H0z"/><path fill="#fff" d="M50 34C42 28 31 27 23 29v35c8-2 19-1 27 5 8-6 19-7 27-5V29c-8-2-19-1-27 5z"/><path stroke="#0f4f3c" stroke-width="2.500" d="M50 34v35M29 38c5-1 10 0 15 2M29 46c5-1 10 0 15 2M29 54c5-1 10 0 15 2M56 40c5-2 10-3 15-2M56 48c5-2 10-3 15-2M56 56c5-2 10-3 15-2" fill="none"/><path stroke="#f5b800" stroke-width="4" stroke-linecap="round" d="M31 76h38" /></svg>`);
 await p.screenshot({ path: `public/icon-${s}.png` }); } await b.close();
