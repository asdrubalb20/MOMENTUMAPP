import './globals.css';

export const metadata = { title: 'Momentum', description: 'Centro de movimiento y fisioterapia', manifest: '/manifest.webmanifest', icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' } };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#262727' };

// aplica el tema guardado antes de pintar, para que no parpadee
const TEMA = `try{if(localStorage.getItem('tema')==='claro')document.documentElement.dataset.theme='claro'}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <link href="https://api.fontshare.com/v2/css?f[]=satoshi@300,400,500,700&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=Figtree:wght@300;400;500;700&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: TEMA }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
